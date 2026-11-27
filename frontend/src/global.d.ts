/// <reference types="vite/client" />
// Khai báo kiểu cho thư viện đăng nhập của Google và Facebook (được tải từ internet khi cần)
interface Window {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  google?: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  FB?: any
  fbAsyncInit?: () => void
}
