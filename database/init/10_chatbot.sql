-- =====================================================================
-- 10_chatbot.sql  (trợ lý tự động trả lời khách trong khung chat)
-- Chạy trong pgAdmin: Query Tool trên database cokhithaivan > mở file > F5
-- An toàn khi chạy lại nhiều lần.
-- =====================================================================
BEGIN;

-- Tin nhắn của trợ lý có người gửi là 'bot'
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_sender_check;
ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_sender_check CHECK (sender IN ('visitor', 'staff', 'bot'));

-- Khi khách xin gặp nhân viên, trợ lý tạm im lặng đến thời điểm này
ALTER TABLE chat_conversations ADD COLUMN IF NOT EXISTS bot_paused_until timestamptz;

-- Câu hỏi thường gặp do chủ shop tự dạy cho trợ lý
CREATE TABLE IF NOT EXISTS chat_faqs (
    id         bigserial PRIMARY KEY,
    keywords   text    NOT NULL,          -- các từ khóa cách nhau bằng dấu phẩy, vd: bảo hành, đổi trả
    answer     text    NOT NULL,
    is_active  boolean NOT NULL DEFAULT true,
    sort_order int     NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Cài đặt chung của website (dạng khóa - giá trị)
CREATE TABLE IF NOT EXISTS site_settings (
    key        varchar(60) PRIMARY KEY,
    value      text        NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO site_settings (key, value) VALUES ('bot_enabled', 'true') ON CONFLICT (key) DO NOTHING;

COMMIT;
