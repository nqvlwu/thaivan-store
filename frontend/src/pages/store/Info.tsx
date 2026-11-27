import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fmtMoney } from '../../api'
import PayBadge from '../../components/PayBadge'
import type { ShippingOptions, StorePaymentMethod } from '../../types'

/** Các trang hướng dẫn cho khách, nội dung lấy từ chính cách hoạt động và dữ liệu thật của website */

export function GuidePage() {
  useEffect(() => { document.title = 'Hướng dẫn mua hàng - Cơ Khí Thái Vạn' }, [])
  const steps = [
    ['Đăng nhập hoặc đăng ký', 'Bạn có thể xem sản phẩm mà không cần tài khoản. Để thêm vào giỏ hàng và đặt hàng, hãy đăng nhập. Chưa có tài khoản thì chọn "Đăng ký" ở trang đăng nhập.'],
    ['Chọn sản phẩm', 'Xem theo danh mục ở thanh phía trên hoặc gõ tên sản phẩm vào ô tìm kiếm (gõ có dấu hay không dấu đều được).'],
    ['Chọn phân loại và số lượng', 'Mở sản phẩm, chọn phân loại (ví dụ màu sắc), số lượng rồi bấm "Thêm vào giỏ" hoặc "Mua ngay".'],
    ['Chọn sản phẩm cần đặt trong giỏ hàng', 'Trong Giỏ hàng, tích chọn những sản phẩm bạn muốn đặt lần này, sản phẩm chưa tích vẫn được giữ lại trong giỏ. Sau đó bấm "Tiến hành đặt hàng".'],
    ['Nhập địa chỉ và thanh toán', 'Chọn địa chỉ đã lưu hoặc nhập địa chỉ mới, chọn tỉnh/thành phố để xem phí vận chuyển, nhập mã giảm giá nếu có, chọn hình thức thanh toán rồi bấm "Đặt hàng". Với chuyển khoản hoặc ví điện tử, mã QR hiện ngay sau khi đặt.'],
    ['Theo dõi đơn hàng', 'Xem trạng thái đơn trong Tài khoản, mục "Đơn hàng của tôi". Cần hỗ trợ, bấm nút chat ở góc phải màn hình.'],
  ]
  return (
    <>
      <h1 className="store-title">Hướng dẫn mua hàng</h1>
      <ol className="guide-steps">
        {steps.map(([title, text], i) => (
          <li key={title} className="card guide-step">
            <span className="guide-no">{i + 1}</span>
            <div><h3>{title}</h3><p className="muted">{text}</p></div>
          </li>
        ))}
      </ol>
      <p className="muted">Xem thêm <Link to="/phi-van-chuyen">bảng phí vận chuyển</Link> và <Link to="/hinh-thuc-thanh-toan">hình thức thanh toán</Link>.</p>
    </>
  )
}

export function ShippingInfoPage() {
  const [opts, setOpts] = useState<ShippingOptions | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { document.title = 'Phí vận chuyển - Cơ Khí Thái Vạn' }, [])
  useEffect(() => { api<ShippingOptions>('/store/shipping/options').then(setOpts).catch((e: Error) => setError(e.message)) }, [])
  return (
    <>
      <h1 className="store-title">Phí vận chuyển</h1>
      <section className="card info-card">
        <p>Cửa hàng giao hàng toàn quốc. Phí vận chuyển tính theo khu vực của địa chỉ nhận hàng. Riêng TP. Hồ Chí Minh chia thành nội thành và ngoại thành.</p>
        {error && <p className="stock-out">{error}</p>}
        {opts && (
          <div className="table-wrap">
            <table className="info-table">
              <thead><tr><th>Khu vực</th><th className="r">Phí vận chuyển</th></tr></thead>
              <tbody>{opts.zones.map((z) => <tr key={z.code}><td>{z.name}</td><td className="r"><strong>{fmtMoney(z.fee)}</strong></td></tr>)}</tbody>
            </table>
          </div>
        )}
        <p className="muted small">Số tiền áp dụng cho đơn hàng được hiển thị ở bước đặt hàng sau khi bạn chọn tỉnh/thành phố nhận hàng.</p>
      </section>
    </>
  )
}

const KIND_TEXT: Record<string, string> = {
  cod: 'Trả tiền mặt cho người giao hàng khi nhận hàng.',
  bank: 'Quét mã VietQR bằng ứng dụng ngân hàng, số tiền và nội dung chuyển khoản đã được điền sẵn.',
  wallet: 'Quét mã QR của ví, sau đó nhập đúng số tiền và nội dung chuyển khoản theo hướng dẫn.',
}

export function PaymentInfoPage() {
  const [methods, setMethods] = useState<StorePaymentMethod[] | null>(null)
  useEffect(() => { document.title = 'Hình thức thanh toán - Cơ Khí Thái Vạn' }, [])
  useEffect(() => { api<StorePaymentMethod[]>('/store/payment-methods').then(setMethods).catch(() => setMethods([])) }, [])
  return (
    <>
      <h1 className="store-title">Hình thức thanh toán</h1>
      <section className="card info-card">
        {methods && methods.length === 0 && <p className="muted">Hiện chưa có thông tin hình thức thanh toán.</p>}
        <ul className="pay-list">
          {methods?.map((m) => (
            <li key={m.code}>
              <PayBadge code={m.code} />
              <div><strong>{m.name}</strong><p className="muted">{KIND_TEXT[m.kind] ?? ''}</p></div>
            </li>
          ))}
        </ul>
        <p className="muted small">Với chuyển khoản và ví điện tử, đơn hàng được xác nhận khi cửa hàng nhận được tiền. Nếu bạn đã thanh toán mà chưa được xác nhận, hãy chat với cửa hàng.</p>
      </section>
    </>
  )
}
