-- =====================================================================
-- 09_search_voucher_banner.sql
--   1) tìm kiếm sản phẩm không dấu   2) mã giảm giá (voucher)   3) banner quảng cáo
-- Chạy trong pgAdmin: Query Tool trên database cokhithaivan > mở file > F5
-- An toàn khi chạy lại nhiều lần.
-- =====================================================================
BEGIN;

-- 1. Hàm bỏ dấu tiếng Việt (không cần cài thêm tiện ích nào)
CREATE OR REPLACE FUNCTION vn_unaccent(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT lower(translate(t,
        'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ',
        'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyydaaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'))
$$;

-- Cột tìm kiếm tự tính từ tên + thương hiệu (không dấu, chữ thường); tự cập nhật khi sửa sản phẩm
ALTER TABLE products ADD COLUMN IF NOT EXISTS search_text text
    GENERATED ALWAYS AS (vn_unaccent(name || ' ' || coalesce(brand, ''))) STORED;
CREATE INDEX IF NOT EXISTS ix_products_search_trgm ON products USING gin (search_text gin_trgm_ops);

-- 2. Mã giảm giá
CREATE TABLE IF NOT EXISTS vouchers (
    id             bigserial PRIMARY KEY,
    code           varchar(40)   NOT NULL,
    description    varchar(300),
    type           varchar(10)   NOT NULL CHECK (type IN ('percent', 'fixed', 'shipping')),
    value          numeric(18,2) NOT NULL CHECK (value >= 0),   -- % (percent) hoặc số tiền (fixed, shipping)
    max_discount   numeric(18,2),                               -- trần giảm tối đa (cho loại percent)
    min_order      numeric(18,2) NOT NULL DEFAULT 0,
    usage_limit    int,                                         -- tổng số lượt dùng (NULL = không giới hạn)
    per_user_limit int           NOT NULL DEFAULT 1,            -- số lần mỗi người được dùng (0 = không giới hạn)
    used_count     int           NOT NULL DEFAULT 0,
    is_public      boolean       NOT NULL DEFAULT true,         -- hiện trên trang chủ cho khách thấy
    is_active      boolean       NOT NULL DEFAULT true,
    starts_at      timestamptz,
    ends_at        timestamptz,
    created_at     timestamptz   NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_vouchers_code ON vouchers (upper(code));

CREATE TABLE IF NOT EXISTS voucher_redemptions (
    id         bigserial PRIMARY KEY,
    voucher_id bigint NOT NULL REFERENCES vouchers(id),
    order_id   bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id    bigint REFERENCES app_users(id) ON DELETE SET NULL,
    phone      varchar(30),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_voucher_redemptions_voucher ON voucher_redemptions (voucher_id);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS voucher_code varchar(40);

-- 3. Banner quảng cáo trên trang chủ
CREATE TABLE IF NOT EXISTS banners (
    id          bigserial PRIMARY KEY,
    placement   varchar(10)  NOT NULL CHECK (placement IN ('bar', 'hero', 'promo')),  -- thanh thông báo | banner lớn | ô ưu đãi nhỏ
    title       varchar(200) NOT NULL,
    subtitle    varchar(300),
    button_text varchar(60),
    link_url    varchar(300),
    image_url   varchar(300),
    theme       varchar(10)  NOT NULL DEFAULT 'red' CHECK (theme IN ('red', 'dark', 'steel')),
    sort_order  int          NOT NULL DEFAULT 0,
    is_active   boolean      NOT NULL DEFAULT true,
    starts_at   timestamptz,
    ends_at     timestamptz,
    created_at  timestamptz  NOT NULL DEFAULT now()
);

COMMIT;
