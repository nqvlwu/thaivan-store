-- =====================================================================
-- 13_xoa_du_lieu_mau.sql  -  XÓA TOÀN BỘ DỮ LIỆU MẪU (đơn có mã bắt đầu bằng "DEMO-")
-- Đơn hàng thật của shop không bị động tới. Chạy trong pgAdmin: Query Tool > mở file > F5.
-- =====================================================================
DO $$
DECLARE n int;
BEGIN
    DELETE FROM orders WHERE order_number LIKE 'DEMO-%';   -- dòng hàng và đối soát bị xóa kèm theo
    GET DIAGNOSTICS n = ROW_COUNT;
    PERFORM refresh_daily_sales_summary(current_date - 400, current_date);
    RAISE NOTICE 'Đã xóa % đơn hàng mẫu và tính lại báo cáo.', n;
END $$;
