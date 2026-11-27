# Hệ thống quản lý bán hàng đa kênh

Giai đoạn 1: trang quản trị (đăng nhập, sản phẩm, danh mục, tồn kho, đơn hàng Web, báo cáo doanh thu)
+ API công khai cho web bán hàng (`GET /api/store/products`).
Liên kết Shopee / TikTok Shop sẽ làm ở giai đoạn 2-3.

```
database/   SQL schema (01, 02, 03) + docker-compose (tùy chọn)
backend/    ASP.NET Core 8 Web API  (EF Core + Npgsql, JWT)
frontend/   React + TypeScript + Vite (trang quản trị)
```

## Cần cài sẵn
- PostgreSQL (bạn đã có), database `cokhithaivan` đã chạy `01_schema.sql`, `02_seed.sql`
- .NET 8 SDK: https://dotnet.microsoft.com/download  (kiểm tra: `dotnet --version`)
- Node.js 20+ (kiểm tra: `node -v`)

## Bước 1. Thêm bảng người dùng
Mở pgAdmin > database `cokhithaivan` > Query Tool > mở và chạy `database/init/03_users.sql`.

## Bước 2. Chạy backend
1. Mở `backend/ShopApi/appsettings.json`, sửa:
   - `ConnectionStrings:Default` -> đổi `DOI_MAT_KHAU_POSTGRES` thành mật khẩu user `postgres` của bạn
   - `Jwt:Key` -> đổi thành chuỗi ngẫu nhiên dài từ 32 ký tự
2. Chạy:
   ```bash
   cd backend/ShopApi
   dotnet run
   ```
3. Trình duyệt mở `http://localhost:5080/swagger` là API đã chạy.
   Lần đầu API tự tạo tài khoản **admin / Admin@123** (đổi sau khi đăng nhập qua `POST /api/auth/change-password`).

## Bước 3. Chạy frontend
```bash
cd frontend
npm install
npm run dev
```
Mở `http://localhost:5173`, đăng nhập bằng `admin` / `Admin@123`.

## Thử nhanh
1. Danh mục: thêm vài danh mục.
2. Sản phẩm: thêm sản phẩm, mỗi biến thể có SKU, giá vốn, giá bán, tồn đầu.
3. Đơn hàng: "Tạo đơn (Web)" -> tồn kho tự trừ, hủy đơn thì tự hoàn kho.
4. Tổng quan: doanh thu, lợi nhuận, theo kênh, sản phẩm bán chạy (số liệu tự cập nhật mỗi 5 phút
   và ngay khi tạo/đổi trạng thái đơn; nút "Cập nhật số liệu" để tính lại thủ công).

## Lỗi thường gặp
| Lỗi | Cách xử lý |
|---|---|
| `password authentication failed` | Sai mật khẩu trong `ConnectionStrings:Default` |
| `relation "app_users" does not exist` | Chưa chạy `03_users.sql` |
| `You must install or update .NET` | Cài .NET 8 SDK, hoặc đổi `TargetFramework` trong `ShopApi.csproj` thành bản bạn đang có (net9.0 / net10.0) |
| Frontend báo lỗi mạng / 500 | Backend chưa chạy ở cổng 5080 |
| Đăng nhập báo sai dù đúng | Đã có user `admin` từ trước với mật khẩu khác: xóa dòng trong bảng `app_users` rồi chạy lại API |

## Lộ trình tiếp theo
- Web bán hàng cho khách (storefront React: danh sách sản phẩm, giỏ hàng, đặt hàng)
- Kết nối Shopee, rồi TikTok Shop (worker kéo đơn, ánh xạ SKU, đối soát phí)
- Import đơn từ file Excel/CSV của Seller Center
- Dockerize backend + frontend
