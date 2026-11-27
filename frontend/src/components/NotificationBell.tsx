import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { NotificationItem, NotificationList } from '../types'
import Icon from './Icon'
import type { IconName } from './Icon'

/** "5 phút trước", "2 giờ trước", "3 ngày trước", hoặc ngày tháng nếu đã lâu */
function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'Vừa xong'
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} ngày trước`
  return new Date(iso).toLocaleDateString('vi-VN')
}

const KIND: Record<string, { icon: IconName; cls: string }> = {
  order: { icon: 'package', cls: 'amber' },
  voucher: { icon: 'tag', cls: 'red' },
}

/** Chuông thông báo của khách đã đăng nhập: đơn hàng đổi trạng thái, mã giảm giá mới */
export default function NotificationBell() {
  const nav = useNavigate()
  const [data, setData] = useState<NotificationList | null>(null)   // null: chưa tải được (vd chưa cài bảng thông báo) thì ẩn chuông
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  const load = useCallback(() => {
    api<NotificationList>('/store/notifications').then(setData).catch(() => setData(null))
  }, [])

  // tải một lần lúc mở trang; sau đó mỗi phút một lần và khi quay lại tab (không tải lại lúc đang mở bảng để khỏi nhảy nội dung)
  const openRef = useRef(false)
  openRef.current = open
  useEffect(() => { load() }, [load])
  useEffect(() => {
    const t = window.setInterval(() => { if (!document.hidden && !openRef.current) load() }, 60_000)
    const onFocus = () => { if (!openRef.current) load() }
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(t); window.removeEventListener('focus', onFocus) }
  }, [load])

  // bấm ra ngoài hoặc nhấn Esc thì đóng
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  function toggle() {
    const next = !open
    setOpen(next)
    // mở bảng là coi như đã xem: số đỏ về 0 (các dòng mới vẫn được tô nổi cho tới khi đóng)
    if (next && data && data.unread > 0) {
      api('/store/notifications/read', { method: 'POST' }).then(() => setData((d) => (d ? { ...d, unread: 0 } : d))).catch(() => undefined)
    }
  }

  function go(n: NotificationItem) {
    setOpen(false)
    if (n.link) nav(n.link)
  }

  if (!data) return null

  return (
    <div className="bell-wrap" ref={box}>
      <button type="button" className="store-link-btn bell-btn" onClick={toggle} aria-haspopup="true" aria-expanded={open}
        aria-label={data.unread > 0 ? `Thông báo, ${data.unread} chưa đọc` : 'Thông báo'} title="Thông báo">
        <Icon name="bell" size={22} />
        {data.unread > 0 && <span className="cart-count bell-count" aria-hidden="true">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Thông báo">
          <div className="notif-head"><strong>Thông báo</strong></div>
          {data.items.length === 0 ? (
            <div className="notif-empty"><Icon name="bell" size={28} /><p>Chưa có thông báo nào.</p><span className="small">Cập nhật về đơn hàng và mã giảm giá mới sẽ hiện ở đây.</span></div>
          ) : (
            <ul className="notif-list">
              {data.items.map((n) => {
                const k = KIND[n.kind] ?? { icon: 'bell' as IconName, cls: 'slate' }
                return (
                  <li key={n.id}>
                    <button type="button" className={'notif-item' + (n.isNew ? ' new' : '')} onClick={() => go(n)}>
                      <span className={'notif-ic ' + k.cls}><Icon name={k.icon} size={18} /></span>
                      <span className="notif-text">
                        <strong>{n.title}</strong>
                        {n.body && <span className="notif-body">{n.body}</span>}
                        <span className="notif-time">{timeAgo(n.createdAt)}</span>
                      </span>
                      {n.isNew && <i className="notif-dot" aria-label="Mới" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
