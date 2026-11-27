# thaivan-store

Website bán hàng và hệ thống quản lý bán hàng đa kênh cho cửa hàng **Cơ Khí Thái Vạn** (phụ kiện và chăm sóc xe máy).

*E-commerce storefront and admin dashboard built with ASP.NET Core 8, React and PostgreSQL.*

## Ảnh chụp màn hình

![Trang Tổng quan của phần quản lý (dữ liệu mẫu)](docs/images/tong-quan.jpg)

*Trang Tổng quan trong phần quản lý, hiển thị bằng dữ liệu mẫu.*

## Tính năng

### Cửa hàng (khách hàng)

- Xem sản phẩm theo danh mục, tìm kiếm có dấu hoặc không dấu, trang sản phẩm có nhiều phân loại, ảnh và video.
- Khách chưa đăng nhập chỉ xem được. Thêm vào giỏ hàng và đặt hàng cần đăng nhập (tài khoản thường, Google hoặc Facebook).
- Giỏ hàng có ô tích chọn: chỉ các sản phẩm đã chọn được đặt, phần còn lại giữ trong giỏ.
- Sổ địa chỉ, phí vận chuyển tính theo khu vực, mã giảm giá (giảm theo %, theo số tiền hoặc giảm phí vận chuyển).
- Thanh toán khi nhận hàng (COD), chuyển khoản bằng mã VietQR, quét mã QR ví (MoMo, ZaloPay, ShopeePay).
- Chat với nhân viên và trợ lý tự động (trả lời giá, tồn kho, phí vận chuyển, mã giảm giá, tra cứu đơn hàng).
- Chuông thông báo khi đơn hàng đổi trạng thái hoặc có mã giảm giá mới.
- Banner quảng cáo ở trang chủ, giao diện dùng được trên điện thoại.

### Trang quản lý (admin và staff)

- **Tổng quan:** doanh thu, lợi nhuận, đơn hàng theo kênh bán và theo ngày, sản phẩm bán chạy.
- **Đơn hàng, tin nhắn khách, trợ lý chat** (dạy thêm câu trả lời), **sản phẩm, danh mục, tồn kho**.
- **Vận chuyển** (bảng phí theo khu vực), **thanh toán** (tài khoản nhận tiền, mã QR), **mã giảm giá**, **quảng cáo** (banner).
- Hai vai trò: `admin` (toàn quyền) và `staff` (nhân viên).

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Backend | ASP.NET Core 8 Web API, Entity Framework Core, Npgsql, xác thực JWT, mã hóa mật khẩu BCrypt |
| Frontend | React, TypeScript, Vite |
| Cơ sở dữ liệu | PostgreSQL 16 (tìm kiếm không dấu dùng `pg_trgm`) |

## Cấu trúc thư mục

```
backend/ShopApi/   API ASP.NET Core (Controllers, Services, Entities, Data)
frontend/          React + TypeScript + Vite (src/pages, src/components)
database/
  init/            Script tạo bảng và dữ liệu nền, chạy theo số thứ tự
  demo/            Script tạo và xóa dữ liệu mẫu cho trang Tổng quan
  docker-compose.yml   Chỉ PostgreSQL (dùng khi phát triển)
docs/images/       Ảnh dùng trong README
docker-compose.yml Chạy cả hệ thống (database + backend + web) bằng Docker
.env.example       Mẫu biến môi trường cho Docker
.github/workflows/ GitHub Actions: tự build mỗi lần đẩy mã lên
```

## Chạy thử trên máy

**Yêu cầu:** .NET 8 SDK, Node.js 18 trở lên, PostgreSQL 14 trở lên (hoặc Docker).

### 1. Cơ sở dữ liệu

**Cách A, đã cài PostgreSQL:** tạo database tên `cokhithaivan`, sau đó chạy lần lượt các file trong `database/init` theo số thứ tự (pgAdmin: Query Tool, mở file, bấm F5; hoặc `psql -f`). Script `01_schema.sql` tạo extension `pg_trgm` nên cần tài khoản có quyền tạo extension (ví dụ `postgres`). Số `04` và `11` bị bỏ trống, không cần chạy.

**Cách B, dùng Docker:**

```powershell
cd database
Copy-Item .env.example .env      # rồi mở .env và đổi mật khẩu
docker compose up -d
```

Docker tự chạy các file trong `init/` ở lần đầu tạo dữ liệu. Chuỗi kết nối tương ứng:
`Host=localhost;Port=5432;Database=cokhithaivan;Username=<POSTGRES_USER>;Password=<POSTGRES_PASSWORD>`.

### 2. Backend

```powershell
cd backend/ShopApi
Copy-Item appsettings.example.json appsettings.json   # rồi điền giá trị thật, xem mục Cấu hình
dotnet run
```

API chạy ở http://localhost:5080, tài liệu API ở http://localhost:5080/swagger (chỉ bật ở môi trường Development). Lần chạy đầu tiên backend tự tạo tài khoản quản trị từ mục `Seed`.

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Mở http://localhost:5173. Vite chuyển các đường dẫn `/api` và `/uploads` về backend (cổng 5080). Nếu PowerShell chặn chạy script, dùng `npm.cmd` thay cho `npm`.

### 4. Đăng nhập quản lý

Vào `/login`, đăng nhập bằng tài khoản `Seed` đã cấu hình, rồi chọn **Quản lý** ở đầu trang (hoặc mở `/admin`).

## Chạy toàn bộ bằng Docker

Cài Docker Desktop, rồi ở thư mục gốc của dự án:

```powershell
Copy-Item .env.example .env      # mở .env và điền mật khẩu database, JWT_KEY, ADMIN_PASSWORD
docker compose up -d --build
```

Lần đầu mất vài phút để tải và build. Xong thì mở http://localhost:8080 (đổi cổng bằng `WEB_PORT` trong `.env`) và đăng nhập quản lý bằng `ADMIN_USERNAME` và `ADMIN_PASSWORD`. Database tự tạo bảng ở lần chạy đầu. Dữ liệu và ảnh tải lên nằm trong hai ổ lưu trữ Docker (`pgdata`, `uploads`) nên không mất khi khởi động lại.

Khi chạy thật (không phải Development), backend **từ chối khởi động** nếu `JWT_KEY` ngắn hơn 32 ký tự hoặc còn là giá trị mẫu, và **không tạo tài khoản admin** nếu `ADMIN_PASSWORD` ngắn hơn 10 ký tự hoặc là `Admin@123`.

| Việc cần làm | Lệnh |
| --- | --- |
| Xem trạng thái (cột `STATUS` phải là `healthy`) | `docker compose ps` |
| Xem nhật ký backend | `docker compose logs -f api` |
| Kiểm tra backend nối được database | `docker compose exec api curl -s http://localhost:8080/health/db` |
| Dừng, giữ nguyên dữ liệu | `docker compose down` |
| Dừng và **xóa toàn bộ dữ liệu** | `docker compose down -v` |
| Chạy thêm một file SQL mới | `docker compose exec db psql -U <POSTGRES_USER> -d <POSTGRES_DB> -f /docker-entrypoint-initdb.d/<tên file>.sql` |
| Sao lưu database | `docker compose exec -T db pg_dump -U <POSTGRES_USER> -d <POSTGRES_DB> -f /tmp/backup.sql` rồi `docker compose cp db:/tmp/backup.sql ./backup.sql` |
| Sao lưu ảnh tải lên | `docker compose cp api:/data/uploads ./uploads-backup` |

Các file trong `database/init` chỉ tự chạy ở **lần đầu** tạo dữ liệu. File SQL thêm về sau phải chạy tay bằng lệnh `psql` ở bảng trên.

## Cấu hình (`appsettings.json`)

File `appsettings.json` chứa bí mật nên **không đưa lên Git**. Hãy sao chép từ `appsettings.example.json`.

| Khóa | Ý nghĩa |
| --- | --- |
| `ConnectionStrings:Default` | Chuỗi kết nối PostgreSQL |
| `Jwt:Key` | Khóa ký token, chuỗi ngẫu nhiên từ 32 ký tự, giữ bí mật |
| `Jwt:ExpireMinutes` | Thời hạn đăng nhập tính bằng phút (mặc định 480) |
| `Seed:AdminUsername`, `Seed:AdminPassword` | Tài khoản quản trị tạo ở lần chạy đầu. Hãy đặt mật khẩu mạnh |
| `Cors:Origins` | Địa chỉ web được phép gọi API (khi phát triển: `http://localhost:5173`) |
| `Auth:Google:ClientId` | Bật đăng nhập Google (để trống thì ẩn nút) |
| `Auth:Facebook:AppId`, `Auth:Facebook:AppSecret` | Bật đăng nhập Facebook |
| `Contact:Hotline`, `Contact:Zalo`, `Contact:Messenger` | Thông tin liên hệ hiện ở đầu trang và chân trang |
| `Contact:ShopeeUrl`, `Contact:TikTokUrl`, `Contact:FacebookUrl` | Liên kết gian hàng và mạng xã hội ở chân trang (bắt đầu bằng `https://`) |
| `Uploads:Path` | Thư mục lưu ảnh (mặc định `backend/uploads`) |

## Sản phẩm và ảnh

- Thêm sản phẩm, danh mục, phân loại và tồn kho trong trang quản lý.
- Ảnh và video đặt trong `backend/uploads/products/<thư mục ảnh của sản phẩm>/`. Tên thư mục ảnh khai báo ở trang sản phẩm, chỉ gồm chữ, số, dấu chấm, gạch ngang và gạch dưới. Backend quét thư mục này mỗi lần khởi động.
- Ảnh sắp theo tên file (`01`, `02`, `10`), ảnh đầu tiên là ảnh đại diện, video đứng sau ảnh. Định dạng nhận: `webp`, `jpg`, `jpeg`, `png`, `gif`, `avif`, `mp4`, `webm`.
- Thư mục `uploads/` chứa ảnh và mã QR của cửa hàng nên **không đưa lên Git**.

## Dữ liệu mẫu cho trang Tổng quan

Sau khi đã có ít nhất một sản phẩm, chạy `database/demo/12_du_lieu_mau.sql` để tạo khoảng 590 đơn hàng giả (mã bắt đầu bằng `DEMO-`) của bốn kênh trong 90 ngày, giúp trang Tổng quan có số liệu. Tỉ lệ phí sàn và trạng thái đơn trong dữ liệu mẫu là giả định. Chạy `database/demo/13_xoa_du_lieu_mau.sql` để xóa sạch, đơn thật không bị ảnh hưởng.

## Lưu ý khi triển khai thật

- Không đưa `appsettings.json`, `.env` và `uploads/` lên Git (đã có trong `.gitignore`).
- Đặt mật khẩu quản trị mạnh và `Jwt:Key` ngẫu nhiên.
- Chạy bằng HTTPS (đặt Caddy hoặc Cloudflare phía trước) và đặt `PUBLIC_URL` / `Cors:Origins` đúng tên miền.
- Sao lưu database và thư mục `uploads/` định kỳ.

## Chưa làm

- HTTPS và tên miền sẵn trong Docker (hiện cần tự đặt Caddy hoặc Cloudflare phía trước), sao lưu tự động.
- Quên mật khẩu, trang chính sách (bảo mật, đổi trả), quản lý tài khoản nhân viên trong trang quản lý.
- Kết nối Shopee, TikTok Shop, Lazada: cấu trúc dữ liệu và báo cáo đã có nhưng chưa có kết nối thật, số liệu các sàn hiện chỉ là dữ liệu mẫu.
- Giới hạn số lần đăng nhập sai, kiểm thử tự động.
