import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, clearSession, getUser, roleLabel } from '../api'
import Brand from './Brand'
import { useLogout } from './Logout'
import StorePreview from './StorePreview'
import Icon from './Icon'
import type { IconName } from './Icon'

const links: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/admin', label: 'Tổng quan', icon: 'dashboard', end: true },
  { to: '/admin/orders', label: 'Đơn hàng', icon: 'orders' },
  { to: '/admin/chat', label: 'Tin nhắn', icon: 'chat' },
  { to: '/admin/chatbot', label: 'Trợ lý chat', icon: 'bot' },
  { to: '/admin/products', label: 'Sản phẩm', icon: 'package' },
  { to: '/admin/categories', label: 'Danh mục', icon: 'folder' },
  { to: '/admin/inventory', label: 'Tồn kho', icon: 'warehouse' },
  { to: '/admin/shipping', label: 'Vận chuyển', icon: 'truck' },
  { to: '/admin/payments', label: 'Thanh toán', icon: 'wallet' },
  { to: '/admin/vouchers', label: 'Mã giảm giá', icon: 'tag' },
  { to: '/admin/banners', label: 'Quảng cáo', icon: 'megaphone' },
]

export default function Layout() {
  const nav = useNavigate()
  const loc = useLocation()
  const user = getUser()
  const { askLogout, logoutDialog } = useLogout()
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState(false)
  useEffect(() => setOpen(false), [loc.pathname])

  // số tin nhắn khách chưa được đọc (cập nhật mỗi 15 giây)
  const [chatUnread, setChatUnread] = useState(0)
  useEffect(() => {
    let stop = false
    const tick = () => api<{ count: number }>('/admin/chat/unread').then((r) => { if (!stop) setChatUnread(r.count) }).catch(() => undefined)
    void tick()
    const t = setInterval(tick, 15000)
    return () => { stop = true; clearInterval(t) }
  }, [])

  const name = user?.fullName || user?.username || ''
  const initials = name.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase() || '?'

  return (
    <div className="shell">
      <header className="topbar">
        <button className="icon-btn on-dark" onClick={() => setOpen(true)} aria-label="Mở menu"><Icon name="menu" size={22} /></button>
        <Brand tone="dark" />
      </header>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <aside className={'sidebar' + (open ? ' open' : '')}>
        <div className="sidebar-brand"><Brand tone="dark" /></div>
        <nav aria-label="Menu chính">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <Icon name={l.icon} />
              <span>{l.label}</span>
              {l.to === '/admin/chat' && chatUnread > 0 && <span className="nav-badge">{chatUnread}</span>}
            </NavLink>
          ))}
          <button type="button" className="nav-item store-link" onClick={() => { setOpen(false); setPreview(true) }}>
            <Icon name="store" />
            <span>Xem cửa hàng</span>
          </button>
        </nav>
        <div className="sidebar-user">
          <span className="avatar" aria-hidden="true">{initials}</span>
          <div className="who">
            <strong>{name}</strong>
            <span>{roleLabel(user?.role)}</span>
          </div>
          <button className="icon-btn on-dark" aria-label="Đăng xuất" title="Đăng xuất"
            onClick={askLogout}>
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      <main className="content"><Outlet /></main>
      {logoutDialog}
      {preview && <StorePreview onClose={() => setPreview(false)} />}
    </div>
  )
}
