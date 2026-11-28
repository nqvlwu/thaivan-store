# Bật HTTPS với tên miền

## Chuẩn bị
1. Một máy chủ (VPS) chạy Docker, luôn bật, có IP công khai.
2. Một tên miền; tạo bản ghi **A** trỏ về IP máy chủ (ví dụ `shop.example.com`).
3. Mở cổng **80** và **443** trên tường lửa của máy chủ.

## Thiết lập
Trong file `.env` thêm (hoặc sửa) hai dòng:

```
DOMAIN=shop.example.com
PUBLIC_URL=https://shop.example.com
```

Chạy:

```
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
```

Mở `https://shop.example.com`. Lần đầu Caddy mất vài chục giây để xin chứng chỉ.

## Sau khi có HTTPS
- Google: thêm `https://shop.example.com` vào *Authorized JavaScript origins*.
- Facebook: điền tên miền vào *App domains*, *Site URL* và *Allowed Domains for the JavaScript SDK*.
- Đổi `ADMIN_PASSWORD`, `JWT_KEY` thành giá trị mạnh; sao lưu `pgdata` và `uploads` định kỳ.

## Lưu ý
- Không xóa volume `caddy_data` (chứa chứng chỉ), nếu không sẽ phải xin lại và có thể bị giới hạn số lần.
- Chạy thử trên máy cá nhân vẫn dùng lệnh cũ `docker compose up -d --build` (http://localhost:8080).
