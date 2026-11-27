-- Tài khoản đăng nhập trang quản trị (API tự tạo user admin ở lần chạy đầu tiên)
CREATE TABLE IF NOT EXISTS app_users (
    id            bigserial PRIMARY KEY,
    username      varchar(100) NOT NULL UNIQUE,
    password_hash text         NOT NULL,
    full_name     varchar(200),
    role          varchar(20)  NOT NULL DEFAULT 'staff' CHECK (role IN ('admin','staff')),
    is_active     boolean      NOT NULL DEFAULT true,
    created_at    timestamptz  NOT NULL DEFAULT now()
);
