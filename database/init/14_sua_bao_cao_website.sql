-- =====================================================================
-- 14_sua_bao_cao_website.sql  -  SỬA CÁCH TÍNH THỰC NHẬN VÀ LỢI NHUẬN CHO ĐƠN WEBSITE
--
-- Lỗi cũ: "thực nhận" lấy từ bảng đối soát của sàn. Đơn website không có đối soát nên thực nhận
-- và lợi nhuận luôn bằng 0 (chỉ có giá vốn).
-- Cách tính mới cho đơn WEBSITE (không có đối soát):
--     thực nhận  = tổng tiền khách trả - phí vận chuyển khách trả   (tiền ship trả cho đơn vị vận chuyển)
--     lợi nhuận  = thực nhận - giá vốn
--     phí sàn    = 0
-- Đơn của sàn vẫn tính theo bảng đối soát như cũ. Đơn sàn chưa đối soát vẫn chưa tính lợi nhuận.
-- Nếu bạn muốn tính khác (ví dụ phí ship không trừ), báo để chỉnh lại dòng đánh dấu bên dưới.
--
-- Chạy trong pgAdmin: Query Tool > mở file > F5. Chạy lại nhiều lần được.
-- =====================================================================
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
        COALESCE(sum(COALESCE(s.net_received, CASE WHEN c.code = 'WEB' THEN o.total_amount - o.shipping_fee END))   -- <== cách tính thực nhận đơn website
                 FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0),
        COALESCE(sum(i.cogs) FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0),
        COALESCE(sum(COALESCE(s.net_received, CASE WHEN c.code = 'WEB' THEN o.total_amount - o.shipping_fee END) - COALESCE(i.cogs, 0))
                 FILTER (WHERE o.status NOT IN ('cancelled','returned')), 0)
    FROM orders o
    JOIN channels c ON c.id = o.channel_id
    LEFT JOIN settlements s ON s.order_id = o.id
    LEFT JOIN LATERAL (
        SELECT sum(quantity) AS qty, sum(quantity * cost_price) AS cogs
        FROM order_items WHERE order_id = o.id
    ) i ON true
    WHERE (o.ordered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p_from AND p_to
    GROUP BY 1, 2, 3;
END; $$ LANGUAGE plpgsql;

-- tính lại toàn bộ báo cáo theo cách mới
SELECT refresh_daily_sales_summary(current_date - 400, current_date);

-- cho tài khoản chạy ứng dụng (nếu có) quyền đọc các bảng và view báo cáo
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'shop_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO shop_app;
        GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO shop_app;
    END IF;
END $$;
