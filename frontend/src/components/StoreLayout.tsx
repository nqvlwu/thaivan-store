import '../store.css'
import '../store2.css'
import '../social-chat.css'
import '../promo.css'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, getToken, getUser, isStaff } from '../api'
import { useCart } from '../cart'
import { useSiteConfig } from '../siteConfig'
import type { StoreCategory, StorePaymentMethod } from '../types'
import Brand from './Brand'
import ChatWidget from './ChatWidget'
import Icon from './Icon'
import NutArt from './NutArt'
import { useLogout } from './Logout'
import NotificationBell from './NotificationBell'
import PayBadge from './PayBadge'
import { AnnouncementBar } from './Promo'

export default function StoreLayout() {
  const nav = useNavigate()
  const loc = useLocation()
  const { count } = useCart()
  const cfg = useSiteConfig()
  const { askLogout, logoutDialog } = useLogout()
  const [q, setQ] = useState('')
  const [scrolled, setScrolled] = useState(false)
  const [showTop, setShowTop] = useState(false)
  const [cats, setCats] = useState<StoreCategory[]>([])
  const [pays, setPays] = useState<StorePaymentMethod[]>([])
  const user = getToken() ? getUser() : null
  // đang xem trong khung "Xem cửa hàng" của trang quản lý: không hiện nút Quản lý và Đăng xuất
  const inFrame = window.self !== window.top
  const activeCat = loc.pathname === '/' ? new URLSearchParams(loc.search).get('cat') ?? '' : null

  useEffect(() => {
    api<StoreCategory[]>('/store/categories').then(setCats).catch(() => undefined)
    api<StorePaymentMethod[]>('/store/payment-methods').then(setPays).catch(() => undefined)
  }, [])
  useEffect(() => {
    const onScroll = () => { setScrolled(window.scrollY > 8); setShowTop(window.scrollY > 600) }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  function search(e: FormEvent) {
    e.preventDefault()
    nav(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : '/')
  }

  const initial = (user?.fullName || user?.username || '?').trim().charAt(0).toUpperCase()
  // gian hàng trên các sàn và mạng xã hội (chỉ hiện những nơi đã có địa chỉ)
  const social = [
    cfg?.shopeeUrl && { label: 'Shopee', url: cfg.shopeeUrl, color: '#EE4D2D' },
    cfg?.tiktokUrl && { label: 'TikTok Shop', url: cfg.tiktokUrl, color: '#FFFFFF' },
    cfg?.facebookUrl && { label: 'Facebook', url: cfg.facebookUrl, color: '#1877F2' },
  ].filter((x): x is { label: string; url: string; color: string } => !!x)

  return (
    <div className="store">
      <AnnouncementBar />
      <header className={'store-header' + (scrolled ? ' scrolled' : '')}>
        <div className="store-header-in">
          <Link to="/" className="store-brand" aria-label="Cơ Khí Thái Vạn - trang chủ"><Brand tone="ink" /></Link>

          <form className="store-search" onSubmit={search} role="search">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm sản phẩm" aria-label="Tìm sản phẩm" />
            <button className="search-go" aria-label="Tìm kiếm"><Icon name="search" size={16} /></button>
          </form>

          <nav className="store-nav" aria-label="Tài khoản và giỏ hàng">
            {cfg?.hotline && (
              <a href={`tel:${cfg.hotline.replace(/[^0-9+]/g, '')}`} className="hotline-btn" aria-label={`Gọi tư vấn ${cfg.hotline}`} title={`Gọi tư vấn: ${cfg.hotline}`}>
                <Icon name="phone" size={20} />
              </a>
            )}
            {user && <NotificationBell />}
            {user ? (
              <>
                {isStaff(user) && !inFrame && <Link to="/admin" className="store-link-btn"><Icon name="dashboard" size={18} /><span className="hide-sm">Quản lý</span></Link>}
                <Link to="/tai-khoan" className="store-link-btn"><span className="avatar-s">{initial}</span><span className="hide-sm">{user.fullName || user.username}</span></Link>
                {!inFrame && (
                  <button className="store-link-btn" aria-label="Đăng xuất" title="Đăng xuất" onClick={askLogout}>
                    <Icon name="logout" size={18} />
                  </button>
                )}
              </>
            ) : (
              <Link to="/login" className="store-link-btn solid">Đăng nhập</Link>
            )}
            {user && (
              <Link to="/gio-hang" className="store-link-btn cart-btn" data-cart-target aria-label={`Giỏ hàng, ${count} sản phẩm`} title="Giỏ hàng">
                <Icon name="cart" size={24} />
                {count > 0 && <span className="cart-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
              </Link>
            )}
          </nav>
        </div>

        {cats.length > 0 && (
          <nav className="catbar" aria-label="Danh mục sản phẩm">
            <div className="catbar-in">
              <Link to="/" className={activeCat === '' ? 'on' : ''}>Tất cả sản phẩm</Link>
              {cats.map((c) => (
                <Link key={c.id} to={`/?cat=${c.id}`} className={activeCat === String(c.id) ? 'on' : ''}>{c.name}</Link>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="store-main"><Outlet /></main>

      <footer className="store-foot">
        <NutArt className="sf-nut" />
        <div className="sf-in">
          <div className="sf-grid">
            <div className="sf-brand">
              <Brand tone="red" />
              <p>Phụ kiện và chăm sóc xe máy: khung biển số inox, hóa chất vệ sinh và bảo dưỡng xe.</p>
              {pays.length > 0 && (
                <>
                  <h4>Thanh toán</h4>
                  <div className="sf-pay" aria-label="Hình thức thanh toán">
                    {pays.map((m) => <span key={m.code} title={m.name}><PayBadge code={m.code} /></span>)}
                  </div>
                </>
              )}
            </div>
            <div className="sf-col">
              <h4>Chăm sóc khách hàng</h4>
              <Link to="/huong-dan-mua-hang">Hướng dẫn mua hàng</Link>
              <Link to="/phi-van-chuyen">Bảng phí vận chuyển</Link>
              <Link to="/hinh-thuc-thanh-toan">Hình thức thanh toán</Link>
              <Link to={user ? '/tai-khoan' : '/login'}>{user ? 'Đơn hàng của tôi' : 'Đăng nhập'}</Link>
            </div>
            <div className="sf-col">
              <h4>Danh mục</h4>
              {cats.slice(0, 5).map((c) => <Link key={c.id} to={`/?cat=${c.id}`}>{c.name}</Link>)}
              {cats.length === 0 && <Link to="/">Tất cả sản phẩm</Link>}
            </div>
            <div className="sf-col">
              <h4>Liên hệ</h4>
              <span className="sf-note">Chat với nhân viên bằng nút góc phải màn hình.</span>
              {cfg?.hotline && <a href={`tel:${cfg.hotline}`}>Hotline: {cfg.hotline}</a>}
              {cfg?.zalo && <a href={`https://zalo.me/${cfg.zalo}`} target="_blank" rel="noreferrer">Zalo: {cfg.zalo}</a>}
              {cfg?.messenger && <a href={`https://m.me/${cfg.messenger}`} target="_blank" rel="noreferrer">Messenger</a>}
            </div>
            {social.length > 0 && (
              <div className="sf-col">
                <h4>Mua và theo dõi</h4>
                <div className="sf-social">
                  {social.map((s) => (
                    <a key={s.label} href={s.url} target="_blank" rel="noreferrer noopener"><i style={{ background: s.color }} />{s.label}</a>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="sf-bottom">
            <span>© 2026 Cơ Khí Thái Vạn. Giao hàng toàn quốc.</span>
            <nav aria-label="Liên kết nhanh">
              <Link to="/huong-dan-mua-hang">Hướng dẫn mua hàng</Link>
              <Link to="/phi-van-chuyen">Phí vận chuyển</Link>
              <Link to="/hinh-thuc-thanh-toan">Hình thức thanh toán</Link>
            </nav>
          </div>
        </div>
      </footer>

      {showTop && (
        <button type="button" className="to-top" aria-label="Lên đầu trang" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <Icon name="arrowUp" size={22} />
        </button>
      )}
      <ChatWidget />
      {logoutDialog}
    </div>
  )
}
