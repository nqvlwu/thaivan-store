-- =====================================================================
-- 05_storefront.sql  (hình ảnh sản phẩm + tài khoản khách hàng + đơn của khách)
-- Chạy trong pgAdmin: Query Tool trên database cokhithaivan > mở file > F5
-- An toàn khi chạy lại nhiều lần.
-- =====================================================================
BEGIN;

-- 1. Sản phẩm: thư mục ảnh (trong backend/uploads/products/<tên thư mục>) và tên các nhóm lựa chọn
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_folder  varchar(100);
ALTER TABLE products ADD COLUMN IF NOT EXISTS option_names  varchar(200);   -- vd: 'Lỗ / Màu sắc'

-- 2. Ảnh / video: phân biệt ảnh và video, chống trùng
ALTER TABLE product_images ADD COLUMN IF NOT EXISTS media_type varchar(10) NOT NULL DEFAULT 'image';
CREATE UNIQUE INDEX IF NOT EXISTS ux_product_images_url ON product_images (product_id, url);

-- 3. Tài khoản: thêm vai trò khách hàng + số điện thoại
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS phone varchar(30);
ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check;
ALTER TABLE app_users ADD CONSTRAINT app_users_role_check CHECK (role IN ('admin','staff','customer'));

-- 4. Đơn hàng: gắn với tài khoản khách (để xem lịch sử đơn)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_id bigint REFERENCES app_users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ix_orders_user ON orders (user_id) WHERE user_id IS NOT NULL;

-- 5. Ghép thư mục ảnh với từng sản phẩm (theo file nhập Excel: cột "Thư mục ảnh")

UPDATE products SET image_folder = 'product1', option_names = 'Lỗ / Màu sắc' WHERE slug = 'khung-bien-so-xe-may-hao-hang-tu-lap-dat-thai-van';
UPDATE products SET image_folder = 'product2' WHERE slug = 'boc-cao-su-chan-chong-xe-may-tao-do-bam-tot-bao-ve-be-mat-san-kem-2-day-rut';
UPDATE products SET image_folder = 'product3', option_names = 'Lỗ / Màu sắc' WHERE slug = 'khung-bien-so-xe-may-hao-hang-tu-lap-dat-thai-van-2';
UPDATE products SET image_folder = 'product4' WHERE slug = 'phuc-hoi-nhua-nham-bong-nhua-nham-khoi-phuc-do-den-chong-bam-ban-bao-ve-lau-dai-powerful';
UPDATE products SET image_folder = 'product5' WHERE slug = 'phu-gia-injector-carbon-cleaner-ve-sinh-kim-phun-khu-muoi-carbon-tang-hieu-suat-van-hanh-powerful';
UPDATE products SET image_folder = 'product6' WHERE slug = 'xit-bong-lop-bong-nhua-nham-tang-do-bong-tu-nhien-chong-bam-ban-bao-ve-lau-dai-powerful';
UPDATE products SET image_folder = 'product7', option_names = 'Dung tích' WHERE slug = 'nhot-bao-ve-va-chong-hu-hop-so-giam-ma-sat-chong-mai-mon-hoat-dong-ben-bi-powerful';
UPDATE products SET image_folder = 'product8' WHERE slug = 've-sinh-xich-tay-dau-ban-loai-bo-can-bam-chong-ri-hieu-qua-powerful';

COMMIT;

-- Kiểm tra: SELECT id, name, image_folder, option_names FROM products ORDER BY id;
