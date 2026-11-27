-- =====================================================================
-- 08_addresses.sql  (sổ địa chỉ của khách hàng)
-- Chạy trong pgAdmin: Query Tool trên database cokhithaivan > mở file > F5
-- An toàn khi chạy lại nhiều lần.
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS customer_addresses (
    id           bigserial PRIMARY KEY,
    user_id      bigint       NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    full_name    varchar(200) NOT NULL,
    phone        varchar(30)  NOT NULL,
    province     varchar(100) NOT NULL,
    hcm_area     varchar(10)  CHECK (hcm_area IN ('inner', 'outer')),   -- chỉ dùng khi tỉnh/thành là TP.HCM
    address_line text         NOT NULL,
    is_default   boolean      NOT NULL DEFAULT false,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_customer_addresses_user ON customer_addresses (user_id);
-- mỗi khách chỉ có tối đa một địa chỉ mặc định
CREATE UNIQUE INDEX IF NOT EXISTS ux_customer_addresses_default ON customer_addresses (user_id) WHERE is_default;

COMMIT;
