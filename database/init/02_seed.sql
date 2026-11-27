INSERT INTO channels (code, name) VALUES
  ('WEB',    'Website riêng'),
  ('SHOPEE', 'Shopee'),
  ('TIKTOK', 'TikTok Shop'),
  ('LAZADA', 'Lazada')
ON CONFLICT (code) DO NOTHING;
