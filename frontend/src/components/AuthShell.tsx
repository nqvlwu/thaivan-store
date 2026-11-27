import '../auth.css'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Brand from './Brand'
import Icon from './Icon'

/** Khung chung của trang Đăng nhập và Đăng ký: bảng thương hiệu bên trái, biểu mẫu bên phải */
export default function AuthShell({ mode, next, title, subtitle, children }: {
  mode: 'login' | 'register'
  next: string | null
  title: string
  subtitle: string
  children: ReactNode
}) {
  const q = next ? `?next=${encodeURIComponent(next)}` : ''
  return (
    <div className="auth">
      <section className="auth-art">
        <Brand tone="red" />
        <div className="auth-art-copy">
          <h2>Phụ kiện và chăm sóc xe máy</h2>
          <p>Khung biển số inox, hóa chất vệ sinh và bảo dưỡng xe.</p>
          <ul className="auth-points">
            <li><span className="pt-ic"><Icon name="truck" size={18} /></span>Giao hàng toàn quốc</li>
            <li><span className="pt-ic"><Icon name="wallet" size={18} /></span>Thanh toán khi nhận hàng hoặc quét mã QR</li>
            <li><span className="pt-ic"><Icon name="chat" size={18} /></span>Chat tư vấn trực tiếp với cửa hàng</li>
          </ul>
        </div>
      </section>

      <section className="auth-form">
        <div className="auth-card">
          <nav className="auth-tabs" aria-label="Đăng nhập hoặc đăng ký">
            <Link to={`/login${q}`} className={mode === 'login' ? 'on' : ''} aria-current={mode === 'login' ? 'page' : undefined}>Đăng nhập</Link>
            <Link to={`/register${q}`} className={mode === 'register' ? 'on' : ''} aria-current={mode === 'register' ? 'page' : undefined}>Đăng ký</Link>
          </nav>
          <div>
            <h1>{title}</h1>
            <p className="muted" style={{ marginTop: 4 }}>{subtitle}</p>
          </div>
          {children}
          <p className="center small"><Link to="/" className="back-link"><Icon name="chevronLeft" size={16} />Quay lại cửa hàng</Link></p>
        </div>
        <footer className="auth-foot">© 2026 Cơ Khí Thái Vạn</footer>
      </section>
    </div>
  )
}
