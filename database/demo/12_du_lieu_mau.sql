-- =====================================================================
-- 12_du_lieu_mau.sql  -  DỮ LIỆU MẪU để xem trang Tổng quan có doanh thu và lợi nhuận
--
-- Tạo khoảng 500 đơn hàng giả của 4 kênh (Shopee, TikTok Shop, Lazada, Website) trong 90 ngày gần nhất,
-- dùng đúng sản phẩm và giá vốn bạn đã nhập. Mọi đơn mẫu có mã bắt đầu bằng "DEMO-".
-- Số liệu chỉ để DEMO (tỉ lệ phí sàn, trạng thái đơn là giả định), KHÔNG phải số thật của shop.
--
-- Chạy trong pgAdmin: Query Tool trên database cokhithaivan > mở file > F5.
-- Chạy lại nhiều lần được (mỗi lần xóa dữ liệu mẫu cũ rồi tạo lại, kết quả giống nhau).
-- Muốn xóa hết dữ liệu mẫu: chạy file 13_xoa_du_lieu_mau.sql. Đơn thật không bị động tới.
-- Không trừ tồn kho.
-- =====================================================================
DO $$
DECLARE
    v_days   int := 90;
    names    text[] := ARRAY['Nguyễn Văn An','Trần Thị Bích','Lê Hoàng Nam','Phạm Quốc Huy','Võ Thị Lan','Đặng Minh Tuấn',
        'Bùi Thanh Hà','Hoàng Gia Bảo','Phan Thị Mai','Ngô Đức Thịnh','Dương Khánh Linh','Lý Văn Long','Đỗ Thị Hạnh',
        'Trương Công Danh','Huỳnh Ngọc Anh','Vũ Hải Đăng','Đinh Thị Thu','Mai Xuân Trường','Lâm Bảo Châu','Tạ Quang Vinh'];
    provs    text[] := ARRAY['TP. Hồ Chí Minh','TP. Hồ Chí Minh','TP. Hồ Chí Minh','Hà Nội','Đà Nẵng','Cần Thơ','Bình Dương','Đồng Nai'];
    d        date;
    age      int;
    ch       record;
    rate     numeric;
    n        int;
    i        int;
    k        int;
    tries    int;
    r        numeric;
    v_status text;
    v_oid    bigint;
    v_pid    bigint;
    rec      record;
    used     bigint[];
    v_qty    int;
    v_unit   numeric;
    v_sub    numeric;
    v_ship   numeric;
    v_sdisc  numeric;
    v_pdisc  numeric;
    v_total  numeric;
    v_at     timestamptz;
    v_pay    text;
    v_comm   numeric; v_tx numeric; v_svc numeric; v_shipsel numeric; v_base numeric;
    seq      int := 0;
    mult     numeric;
    n_orders int := 0;
BEGIN
    PERFORM setseed(0.37);   -- cố định kết quả: chạy lại vẫn ra cùng một bộ dữ liệu
    DELETE FROM orders WHERE order_number LIKE 'DEMO-%';

    -- sản phẩm có thể bán (kèm "độ bán chạy" giả định) và biến thể của chúng
    CREATE TEMP TABLE demo_products ON COMMIT DROP AS
        SELECT p.id AS product_id, 1.0 / power(row_number() OVER (ORDER BY random()), 0.9) AS w
        FROM products p
        WHERE p.status = 'active' AND EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active);
    CREATE TEMP TABLE demo_variants ON COMMIT DROP AS
        SELECT v.id, v.product_id, v.sku, p.name || COALESCE(' - ' || v.name, '') AS product_name, v.price,
               CASE WHEN v.cost_price > 0 THEN v.cost_price ELSE round(v.price * 0.6, -3) END AS cost
        FROM product_variants v JOIN products p ON p.id = v.product_id
        WHERE v.is_active AND p.status = 'active';
    IF (SELECT count(*) FROM demo_variants) = 0 THEN
        RAISE EXCEPTION 'Chưa có sản phẩm nào đang bán để tạo dữ liệu mẫu. Hãy nhập sản phẩm trước.';
    END IF;

    FOR d IN SELECT generate_series(current_date - (v_days - 1), current_date, interval '1 day')::date LOOP
        age := current_date - d;
        FOR ch IN SELECT c.id, c.code, c.name,
                         CASE c.code WHEN 'SHOPEE' THEN 3.2 WHEN 'TIKTOK' THEN 1.7 WHEN 'LAZADA' THEN 0.6 ELSE 0.6 END AS base
                  FROM channels c WHERE c.code IN ('SHOPEE','TIKTOK','LAZADA','WEB') LOOP
            -- số đơn trong ngày = mức cơ bản x tăng dần theo thời gian x cuối tuần đông hơn x ngày sale x ngẫu nhiên
            rate := ch.base * (0.7 + 0.45 * (v_days - 1 - age) / (v_days - 1.0))
                    * CASE WHEN extract(isodow FROM d) >= 6 THEN 1.25 ELSE 1.0 END
                    * CASE WHEN to_char(d, 'MM-DD') IN ('11-11', '12-12', '09-09', '10-10') THEN 3.0
                           WHEN to_char(d, 'MM-DD') IN ('11-24', '11-25', '11-26') THEN 1.8 ELSE 1.0 END
                    * (0.6 + random() * 0.8);
            n := floor(rate + random());
            FOR i IN 1..n LOOP
                seq := seq + 1;
                -- trạng thái phụ thuộc đơn mới hay cũ
                r := random();
                v_status := CASE
                    WHEN age >= 10 THEN CASE WHEN r < 0.87 THEN 'completed' WHEN r < 0.95 THEN 'cancelled' ELSE 'returned' END
                    WHEN age >= 4  THEN CASE WHEN r < 0.45 THEN 'completed' WHEN r < 0.85 THEN 'shipped' WHEN r < 0.94 THEN 'cancelled' ELSE 'returned' END
                    WHEN age >= 1  THEN CASE WHEN r < 0.35 THEN 'shipped' WHEN r < 0.70 THEN 'processing' WHEN r < 0.82 THEN 'paid' WHEN r < 0.92 THEN 'pending' ELSE 'cancelled' END
                    ELSE               CASE WHEN r < 0.40 THEN 'pending' WHEN r < 0.65 THEN 'paid' WHEN r < 0.95 THEN 'processing' ELSE 'cancelled' END
                END;
                v_at := LEAST(now() - interval '5 minutes',
                              (d::timestamp + (7 + random() * 16) * interval '1 hour') AT TIME ZONE 'Asia/Ho_Chi_Minh');
                v_pay := CASE WHEN ch.code = 'WEB'
                              THEN (ARRAY['COD','COD','COD','BANK','BANK','MOMO','ZALOPAY','SHOPEEPAY'])[1 + floor(random() * 8)::int]
                              ELSE 'Thanh toán qua sàn' END;

                INSERT INTO orders (channel_id, external_order_id, order_number, status, buyer_name, buyer_phone, shipping_address,
                                    subtotal, shipping_fee, seller_discount, platform_discount, total_amount, payment_method,
                                    ordered_at, paid_at, completed_at, cancelled_at, updated_at)
                VALUES (ch.id,
                        CASE WHEN ch.code = 'WEB' THEN NULL ELSE 'DEMO' || ch.code || to_char(d, 'YYMMDD') || lpad(seq::text, 5, '0') END,
                        'DEMO-' || ch.code || '-' || to_char(d, 'YYMMDD') || '-' || lpad(seq::text, 4, '0'),
                        v_status,
                        names[1 + floor(random() * array_length(names, 1))::int],
                        CASE WHEN ch.code = 'WEB' THEN '09' || lpad(floor(random() * 100000000)::text, 8, '0') END,
                        jsonb_build_object('address', 'Địa chỉ mẫu', 'province', provs[1 + floor(random() * array_length(provs, 1))::int]),
                        0, 0, 0, 0, 0, v_pay, v_at,
                        CASE WHEN v_status IN ('paid','processing','shipped','completed','returned') THEN v_at + interval '10 minutes' END,
                        CASE WHEN v_status = 'completed' THEN LEAST(now() - interval '1 hour', v_at + (3 + random() * 3) * interval '1 day') END,
                        CASE WHEN v_status = 'cancelled' THEN v_at + (1 + random() * 11) * interval '1 hour' END,
                        v_at)
                RETURNING id INTO v_oid;

                -- 1 đến 3 dòng hàng, mỗi dòng một biến thể khác nhau
                v_sub := 0; used := ARRAY[]::bigint[];
                k := CASE WHEN random() < 0.60 THEN 1 WHEN random() < 0.75 THEN 2 ELSE 3 END;
                FOR i IN 1..k LOOP
                    tries := 0;
                    LOOP
                        SELECT product_id INTO v_pid FROM (
                            SELECT product_id, sum(w) OVER (ORDER BY product_id) AS cum FROM demo_products) x
                        WHERE cum >= random() * (SELECT sum(w) FROM demo_products) ORDER BY cum LIMIT 1;
                        SELECT * INTO rec FROM demo_variants WHERE product_id = v_pid ORDER BY random() LIMIT 1;
                        tries := tries + 1;
                        EXIT WHEN NOT (rec.id = ANY (used)) OR tries >= 5;
                    END LOOP;
                    used := used || rec.id;
                    v_qty := CASE WHEN random() < 0.75 THEN 1 WHEN random() < 0.8 THEN 2 ELSE 3 END;
                    mult := CASE ch.code WHEN 'WEB' THEN 1.0 WHEN 'TIKTOK' THEN 0.90 + random() * 0.10 ELSE 0.95 + random() * 0.10 END;
                    v_unit := round(rec.price * mult, -3);
                    IF v_unit < 1000 THEN v_unit := rec.price; END IF;
                    INSERT INTO order_items (order_id, variant_id, external_sku, product_name, quantity, unit_price, discount, cost_price, line_total)
                    VALUES (v_oid, rec.id, rec.sku, rec.product_name, v_qty, v_unit, 0, rec.cost, v_unit * v_qty);
                    v_sub := v_sub + v_unit * v_qty;
                END LOOP;

                -- tiền ship khách trả, giảm giá shop chịu, giảm giá sàn chịu
                IF ch.code = 'WEB' THEN
                    v_ship  := (ARRAY[15000, 15000, 30000, 30000, 40000, 50000])[1 + floor(random() * 6)::int];
                    v_sdisc := CASE WHEN random() < 0.15 THEN round(v_sub * 0.10, -3) ELSE 0 END;
                    v_pdisc := 0;
                ELSE
                    v_ship  := CASE WHEN random() < 0.5 THEN 0 ELSE (ARRAY[15000, 20000, 25000, 30000])[1 + floor(random() * 4)::int] END;
                    v_sdisc := CASE WHEN random() < 0.30 THEN round(v_sub * (0.03 + random() * 0.05)::numeric, -3) ELSE 0 END;
                    v_pdisc := CASE WHEN random() < 0.25 THEN round(v_sub * (0.02 + random() * 0.04)::numeric, -3) ELSE 0 END;
                END IF;
                v_total := v_sub + v_ship - v_sdisc - v_pdisc;
                UPDATE orders SET subtotal = v_sub, shipping_fee = v_ship, seller_discount = v_sdisc,
                                  platform_discount = v_pdisc, total_amount = v_total WHERE id = v_oid;

                -- đơn sàn đã hoàn thành: có bảng đối soát (phí sàn, tiền thực nhận). Tỉ lệ phí là giả định cho dữ liệu mẫu.
                IF ch.code <> 'WEB' AND v_status = 'completed' THEN
                    v_base := v_sub - v_sdisc;
                    v_comm := round(v_base * CASE ch.code WHEN 'SHOPEE' THEN 0.060 WHEN 'TIKTOK' THEN 0.050 ELSE 0.060 END);
                    v_tx   := round(v_base * CASE ch.code WHEN 'SHOPEE' THEN 0.050 WHEN 'TIKTOK' THEN 0.030 ELSE 0.020 END);
                    v_svc  := CASE WHEN random() < 0.40 THEN round(v_base * 0.03) ELSE 0 END;
                    v_shipsel := CASE WHEN random() < 0.40 THEN (ARRAY[12000, 15000, 20000, 25000])[1 + floor(random() * 4)::int] ELSE 0 END;
                    INSERT INTO settlements (order_id, commission_fee, transaction_fee, service_fee, shipping_fee_seller, refund_amount, net_received, settled_at)
                    VALUES (v_oid, v_comm, v_tx, v_svc, v_shipsel, 0, v_base - v_comm - v_tx - v_svc - v_shipsel,
                            LEAST(now(), v_at + interval '8 days'));
                END IF;
                n_orders := n_orders + 1;
            END LOOP;
        END LOOP;
    END LOOP;

    PERFORM refresh_daily_sales_summary(current_date - (v_days - 1), current_date);
    RAISE NOTICE 'Đã tạo % đơn hàng mẫu (mã bắt đầu bằng DEMO-). Hãy tải lại trang Tổng quan.', n_orders;
END $$;
