-- =====================================================================
-- 06_social_chat.sql  (đăng nhập Google/Facebook + chat với nhân viên)
-- Chạy trong pgAdmin: Query Tool trên database cokhithaivan > mở file > F5
-- An toàn khi chạy lại nhiều lần.
-- =====================================================================
BEGIN;

-- 1. Tài khoản: email + mã tài khoản Google / Facebook
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS email       varchar(200);
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS google_id   varchar(100);
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS facebook_id varchar(100);
CREATE UNIQUE INDEX IF NOT EXISTS ux_app_users_google   ON app_users (google_id)   WHERE google_id   IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_app_users_facebook ON app_users (facebook_id) WHERE facebook_id IS NOT NULL;

-- 2. Chat: mỗi khách một cuộc hội thoại, định danh bằng mã bí mật lưu trong trình duyệt
CREATE TABLE IF NOT EXISTS chat_conversations (
    id                   bigserial PRIMARY KEY,
    visitor_token        varchar(64)  NOT NULL UNIQUE,
    user_id              bigint REFERENCES app_users(id) ON DELETE SET NULL,
    visitor_name         varchar(200),
    visitor_phone        varchar(30),
    status               varchar(10)  NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
    last_message_at      timestamptz  NOT NULL DEFAULT now(),
    last_message_preview varchar(200),
    unread_by_staff      int          NOT NULL DEFAULT 0,
    unread_by_visitor    int          NOT NULL DEFAULT 0,
    created_at           timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_chat_conv_last ON chat_conversations (last_message_at DESC);
CREATE INDEX IF NOT EXISTS ix_chat_conv_user ON chat_conversations (user_id) WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS chat_messages (
    id              bigserial PRIMARY KEY,
    conversation_id bigint      NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
    sender          varchar(10) NOT NULL CHECK (sender IN ('visitor','staff')),
    staff_user_id   bigint REFERENCES app_users(id) ON DELETE SET NULL,
    body            text        NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_chat_msg_conv ON chat_messages (conversation_id, id);

COMMIT;
