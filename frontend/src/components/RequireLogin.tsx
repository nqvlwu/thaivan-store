import { Link, useLocation } from 'react-router-dom'
import Icon from './Icon'

/** Trang thay thế khi khách chưa đăng nhập mà vào trang cần đăng nhập (giỏ hàng, đặt hàng) */
export default function RequireLogin({ text = 'Vui lòng đăng nhập để đặt hàng.' }: { text?: string }) {
  const loc = useLocation()
  return (
    <div className="store-empty require-login">
      <Icon name="lock" size={40} />
      <h1>Bạn cần đăng nhập</h1>
      <p>{text}</p>
      <Link className="btn primary" to={`/login?next=${encodeURIComponent(loc.pathname)}`}>Đăng nhập</Link>
      <Link className="link-btn" to="/">Tiếp tục xem sản phẩm</Link>
    </div>
  )
}
