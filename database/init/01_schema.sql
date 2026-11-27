-- =====================================================================
-- Schema: Quản lý bán hàng đa kênh (Web, Shopee, TikTok Shop, ...)
-- PostgreSQL 15+
-- Lưu ý: bảng người dùng/phân quyền do ASP.NET Identity (EF Core) tạo,
--        các cột *_by ở đây chỉ lưu Id người dùng (uuid/text), không FK.
-- =====================================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- tìm kiếm tên sản phẩm gần đúng

-- Hàm tự cập nhật updated_at
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- 1. KÊNH BÁN & KẾT NỐI SÀN
-- ---------------------------------------------------------------------
CREATE TABLE channels (
    id          smallserial PRIMARY KEY,
    code        varchar(30)  NOT NULL UNIQUE,      -- WEB, SHOPEE, TIKTOK, LAZADA
    name        varchar(100) NOT NULL,
    is_active   boolean      NOT NULL DEFAULT true
);

CREATE TABLE shop_connections (
    id                       bigserial PRIMARY KEY,
    channel_id               smallint     NOT NULL REFERENCES channels(id),
    external_shop_id         varchar(100) NOT NULL,   -- shop_id bên sàn
    shop_name                varchar(200),
    access_token             text,                    -- nên mã hóa ở tầng ứng dụng
    refresh_token            text,
    access_token_expires_at  timestamptz,
    refresh_token_expires_at timestamptz,
    status                   varchar(20)  NOT NULL DEFAULT 'active'
                             CHECK (status IN ('active','expired','revoked','disabled')),
    last_synced_at           timestamptz,
    extra                    jsonb        NOT NULL DEFAULT '{}',  -- region, cipher...
    created_at               timestamptz  NOT NULL DEFAULT now(),
    updated_at               timestamptz  NOT NULL DEFAULT now(),
    UNIQUE (channel_id, external_shop_id)
);
CREATE TRIGGER trg_shop_connections_upd BEFORE UPDATE ON shop_connections
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- 2. SẢN PHẨM
-- ---------------------------------------------------------------------
CREATE TABLE categories (
    id         serial PRIMARY KEY,
    parent_id  int REFERENCES categories(id) ON DELETE SET NULL,
    name       varchar(200) NOT NULL,
    slug       varchar(220) NOT NULL UNIQUE,
    sort_order int NOT NULL DEFAULT 0,
    is_active  boolean NOT NULL DEFAULT true
);

CREATE TABLE products (
    id          bigserial PRIMARY KEY,
    category_id int REFERENCES categories(id) ON DELETE SET NULL,
    name        varchar(300) NOT NULL,
    slug        varchar(320) NOT NULL UNIQUE,
    brand       varchar(150),
    description text,
    status      varchar(20) NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft','active','archived')),
    is_published_web boolean NOT NULL DEFAULT false,  -- hiển thị trên web riêng
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_products_category ON products(category_id);
CREATE INDEX ix_products_name_trgm ON products USING gin (name gin_trgm_ops);
CREATE TRIGGER trg_products_upd BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE product_variants (
    id           bigserial PRIMARY KEY,
    product_id   bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku          varchar(100) NOT NULL UNIQUE,          -- SKU nội bộ (khóa liên kết các sàn)
    name         varchar(200),                          -- vd "Đỏ / Size M"
    attributes   jsonb NOT NULL DEFAULT '{}',           -- {"color":"Đỏ","size":"M"}
    barcode      varchar(100),
    cost_price   numeric(18,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),  -- giá vốn
    price        numeric(18,2) NOT NULL DEFAULT 0 CHECK (price >= 0),       -- giá bán web
    weight_gram  int,
    is_active    boolean NOT NULL DEFAULT true,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_variants_product ON product_variants(product_id);
CREATE TRIGGER trg_variants_upd BEFORE UPDATE ON product_variants
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE product_images (
    id         bigserial PRIMARY KEY,
    product_id bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id bigint REFERENCES product_variants(id) ON DELETE SET NULL,
    url        text NOT NULL,
    sort_order int NOT NULL DEFAULT 0
);
CREATE INDEX ix_images_product ON product_images(product_id);

-- Ánh xạ SKU nội bộ <-> SKU trên từng shop của sàn
CREATE TABLE channel_sku_mappings (
    id                   bigserial PRIMARY KEY,
    shop_connection_id   bigint NOT NULL REFERENCES shop_connections(id) ON DELETE CASCADE,
    variant_id           bigint NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    external_product_id  varchar(100) NOT NULL,
    external_sku_id      varchar(100),
    external_sku         varchar(150),
    last_synced_at       timestamptz,
    UNIQUE (shop_connection_id, external_product_id, external_sku_id)
);
CREATE INDEX ix_mapping_variant ON channel_sku_mappings(variant_id);

-- ---------------------------------------------------------------------
-- 3. KHO
-- ---------------------------------------------------------------------
CREATE TABLE inventory (
    variant_id       bigint PRIMARY KEY REFERENCES product_variants(id) ON DELETE CASCADE,
    quantity_on_hand int NOT NULL DEFAULT 0,
    quantity_reserved int NOT NULL DEFAULT 0,           -- đã giữ cho đơn chưa giao
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CHECK (quantity_reserved >= 0)
);
CREATE TRIGGER trg_inventory_upd BEFORE UPDATE ON inventory
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE inventory_movements (
    id          bigserial PRIMARY KEY,
    variant_id  bigint NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    change_qty  int NOT NULL,                           -- +nhập, -xuất
    reason      varchar(30) NOT NULL
                CHECK (reason IN ('purchase','sale','return','cancel','adjustment','sync')),
    ref_type    varchar(30),                            -- 'order', 'manual'...
    ref_id      bigint,
    note        text,
    created_by  varchar(100),
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_movements_variant_time ON inventory_movements(variant_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 4. KHÁCH HÀNG & ĐƠN HÀNG (gộp mọi kênh)
-- ---------------------------------------------------------------------
CREATE TABLE customers (
    id         bigserial PRIMARY KEY,
    full_name  varchar(200),
    phone      varchar(30),
    email      varchar(200),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_customers_phone ON customers(phone);
CREATE UNIQUE INDEX ux_customers_email ON customers(lower(email)) WHERE email IS NOT NULL;

CREATE TABLE orders (
    id                 bigserial PRIMARY KEY,
    channel_id         smallint NOT NULL REFERENCES channels(id),
    shop_connection_id bigint REFERENCES shop_connections(id),  -- NULL với đơn web riêng
    external_order_id  varchar(100),                            -- mã đơn trên sàn
    order_number       varchar(50) NOT NULL UNIQUE,             -- mã nội bộ hiển thị
    status             varchar(20) NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending','paid','processing','shipped',
                                         'completed','cancelled','returned')),
    customer_id        bigint REFERENCES customers(id) ON DELETE SET NULL,
    buyer_name         varchar(200),
    buyer_phone        varchar(30),
    shipping_address   jsonb,
    currency           char(3) NOT NULL DEFAULT 'VND',
    subtotal           numeric(18,2) NOT NULL DEFAULT 0,   -- tổng tiền hàng
    shipping_fee       numeric(18,2) NOT NULL DEFAULT 0,   -- khách trả
    seller_discount    numeric(18,2) NOT NULL DEFAULT 0,   -- shop chịu
    platform_discount  numeric(18,2) NOT NULL DEFAULT 0,   -- sàn chịu
    total_amount       numeric(18,2) NOT NULL DEFAULT 0,   -- khách thanh toán
    payment_method     varchar(50),
    ordered_at         timestamptz NOT NULL,
    paid_at            timestamptz,
    completed_at       timestamptz,
    cancelled_at       timestamptz,
    raw_data           jsonb,                              -- JSON gốc từ sàn
    synced_at          timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    -- chống kéo trùng đơn từ sàn
    UNIQUE (shop_connection_id, external_order_id)
);
CREATE INDEX ix_orders_channel_time ON orders(channel_id, ordered_at DESC);
CREATE INDEX ix_orders_status ON orders(status);
CREATE INDEX ix_orders_ordered_at ON orders(ordered_at);
CREATE TRIGGER trg_orders_upd BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE order_items (
    id            bigserial PRIMARY KEY,
    order_id      bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    variant_id    bigint REFERENCES product_variants(id) ON DELETE SET NULL, -- NULL nếu chưa map SKU
    external_sku  varchar(150),
    product_name  varchar(300) NOT NULL,                  -- snapshot tại thời điểm bán
    quantity      int NOT NULL CHECK (quantity > 0),
    unit_price    numeric(18,2) NOT NULL,
    discount      numeric(18,2) NOT NULL DEFAULT 0,
    cost_price    numeric(18,2) NOT NULL DEFAULT 0,       -- snapshot giá vốn để tính lãi
    line_total    numeric(18,2) NOT NULL
);
CREATE INDEX ix_order_items_order ON order_items(order_id);
CREATE INDEX ix_order_items_variant ON order_items(variant_id);

-- Đối soát: tiền thực nhận sau phí sàn
CREATE TABLE settlements (
    id                bigserial PRIMARY KEY,
    order_id          bigint NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
    commission_fee    numeric(18,2) NOT NULL DEFAULT 0,   -- phí hoa hồng
    transaction_fee   numeric(18,2) NOT NULL DEFAULT 0,   -- phí thanh toán
    service_fee       numeric(18,2) NOT NULL DEFAULT 0,   -- phí dịch vụ/voucher xtra...
    shipping_fee_seller numeric(18,2) NOT NULL DEFAULT 0, -- phí vận chuyển shop chịu
    refund_amount     numeric(18,2) NOT NULL DEFAULT 0,
    net_received      numeric(18,2) NOT NULL DEFAULT 0,   -- tiền thực nhận
    settled_at        timestamptz,
    raw_data          jsonb,
    created_at        timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 5. NHẬT KÝ ĐỒNG BỘ
-- ---------------------------------------------------------------------
CREATE TABLE sync_logs (
    id                 bigserial PRIMARY KEY,
    shop_connection_id bigint REFERENCES shop_connections(id) ON DELETE CASCADE,
    sync_type          varchar(30) NOT NULL
                       CHECK (sync_type IN ('orders','products','stock','settlements','token')),
    status             varchar(20) NOT NULL CHECK (status IN ('running','success','failed')),
    records_processed  int NOT NULL DEFAULT 0,
    error_message      text,
    started_at         timestamptz NOT NULL DEFAULT now(),
    finished_at        timestamptz
);
CREATE INDEX ix_sync_logs_shop_time ON sync_logs(shop_connection_id, started_at DESC);

-- Webhook thô từ sàn (để xử lý bất đồng bộ & retry)
CREATE TABLE webhook_events (
    id           bigserial PRIMARY KEY,
    channel_id   smallint NOT NULL REFERENCES channels(id),
    event_type   varchar(100),
    payload      jsonb NOT NULL,
    processed    boolean NOT NULL DEFAULT false,
    received_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_webhook_unprocessed ON webhook_events(received_at) WHERE processed = false;

-- ---------------------------------------------------------------------
-- 6. BÁO CÁO: bảng tổng hợp theo ngày + hàm làm mới
-- ---------------------------------------------------------------------
CREATE TABLE daily_sales_summary (
    summary_date       date     NOT NULL,                   -- theo giờ Việt Nam
    channel_id         smallint NOT NULL REFERENCES channels(id),
    shop_connection_id bigint   NOT NULL DEFAULT 0,         -- 0 = web riêng
    orders_count       int           NOT NULL DEFAULT 0,
    cancelled_count    int           NOT NULL DEFAULT 0,
    items_sold         int           NOT NULL DEFAULT 0,
    gross_revenue      numeric(18,2) NOT NULL DEFAULT 0,    -- doanh thu (total_amount)
    platform_fees      numeric(18,2) NOT NULL DEFAULT 0,
    net_received       numeric(18,2) NOT NULL DEFAULT 0,
    cogs               numeric(18,2) NOT NULL DEFAULT 0,    -- giá vốn hàng bán
    gross_profit       numeric(18,2) NOT NULL DEFAULT 0,    -- net_received - cogs
    updated_at         timestamptz   NOT NULL DEFAULT now(),
    PRIMARY KEY (summary_date, channel_id, shop_connection_id)
);

-- Tính lại báo cáo cho khoảng ngày (worker gọi định kỳ):
--   SELECT refresh_daily_sales_summary(current_date - 7, current_date);
CREATE OR REPLACE FUNCTION refresh_daily_sales_summary(p_from date, p_to date)
RETURNS void AS $$
BEGIN
    DELETE FROM daily_sales_summary WHERE summary_date BETWEEN p_from AND p_to;

    INSERT INTO daily_sales_summary
        (summary_date, channel_id, shop_connection_id, orders_count, cancelled_count,
         items_sold, gross_revenue, platform_fees, net_received, cogs, gross_profit)
    SELECT
        (o.ordered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
        o.channel_id,
        COALESCE(o.shop_connection_id, 0),
        count(*) FILTER (WHERE o.status NOT IN ('cancelled','returned')),
        count(*) FILTER (WHERE o.status IN ('cancelled','returned')),
        COALESCE(sum(i.qty) FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0),
        COALESCE(sum(o.total_amount) FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0),
        COALESCE(sum(s.commission_fee + s.transaction_fee + s.service_fee)
                 FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0),
        COALESCE(sum(s.net_received) FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0),
        COALESCE(sum(i.cogs) FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0),
        COALESCE(sum(s.net_received - COALESCE(i.cogs,0))
                 FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0)
    FROM orders o
    LEFT JOIN settlements s ON s.order_id = o.id
    LEFT JOIN LATERAL (
        SELECT sum(quantity) AS qty, sum(quantity * cost_price) AS cogs
        FROM order_items WHERE order_id = o.id
    ) i ON true
    WHERE (o.ordered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p_from AND p_to
    GROUP BY 1, 2, 3;
END; $$ LANGUAGE plpgsql;

-- View: doanh thu theo sản phẩm (chỉ đơn hợp lệ)
CREATE OR REPLACE VIEW v_sales_by_variant AS
SELECT
    i.variant_id,
    COALESCE(v.sku, i.external_sku) AS sku,
    i.product_name,
    o.channel_id,
    (o.ordered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS sale_date,
    sum(i.quantity)   AS qty_sold,
    sum(i.line_total) AS revenue
FROM order_items i
JOIN orders o ON o.id = i.order_id
LEFT JOIN product_variants v ON v.id = i.variant_id
WHERE o.status NOT IN ('cancelled','returned')
GROUP BY 1,2,3,4,5;
