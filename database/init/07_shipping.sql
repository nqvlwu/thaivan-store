-- =====================================================================
-- 07_shipping.sql  (phí vận chuyển theo khu vực)
-- Chạy trong pgAdmin: Query Tool trên database cokhithaivan > mở file > F5
-- An toàn khi chạy lại: không ghi đè phí bạn đã sửa.
-- =====================================================================
BEGIN;

-- Bảng phí theo khu vực (nhân viên quản trị sửa ở trang Vận chuyển)
CREATE TABLE IF NOT EXISTS shipping_zones (
    code        varchar(20)   PRIMARY KEY,
    name        varchar(100)  NOT NULL,
    fee         numeric(18,2) NOT NULL CHECK (fee >= 0),
    sort_order  int           NOT NULL DEFAULT 0,
    updated_at  timestamptz   NOT NULL DEFAULT now()
);

-- GIÁ MẶC ĐỊNH: nội thành 15.000, ngoại thành 30.000 theo yêu cầu của bạn.
-- Miền Nam / Trung / Bắc là giá TẠM do mình đặt, hãy sửa lại ở trang Vận chuyển cho đúng với bảng giá của bạn.
INSERT INTO shipping_zones (code, name, fee, sort_order) VALUES
    ('HCM_NOI',   'Nội thành TP.HCM',          15000, 1),
    ('HCM_NGOAI', 'Ngoại thành TP.HCM',        30000, 2),
    ('NAM',       'Các tỉnh miền Nam',         30000, 3),
    ('TRUNG',     'Miền Trung và Tây Nguyên',  40000, 4),
    ('BAC',       'Miền Bắc',                  50000, 5)
ON CONFLICT (code) DO NOTHING;

-- Đơn hàng: lưu tỉnh/thành và khu vực tính phí để nhân viên biết
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_province varchar(100);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_zone     varchar(20);

COMMIT;
