-- =====================================================================
-- 15_notifications.sql  (thông báo cho khách: đơn hàng đổi trạng thái, mã giảm giá mới)
-- Chạy trong pgAdmin: Query Tool trên database cokhithaivan > mở file > F5.
-- An toàn khi chạy lại nhiều lần.
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS notifications (
    id          bigserial PRIMARY KEY,
    user_id     bigint        REFERENCES app_users(id) ON DELETE CASCADE,   -- NULL = gửi cho mọi khách (vd mã giảm giá mới)
    kind        varchar(20)   NOT NULL,                                     -- order | voucher | system
    title       varchar(160)  NOT NULL,
    body        varchar(400),
    link        varchar(200),
    created_at  timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_notifications_user    ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_notifications_created ON notifications (created_at DESC);

-- thời điểm mỗi khách bấm "đã đọc": thông báo tạo sau mốc này được tính là mới
CREATE TABLE IF NOT EXISTS notification_reads (
    user_id  bigint      PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
    read_at  timestamptz NOT NULL DEFAULT now()
);

COMMIT;

DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'shop_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON notifications, notification_reads TO shop_app;
        GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO shop_app;
    END IF;
END $$;
