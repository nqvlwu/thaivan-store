import '../centerNotice.css'
import { useEffect, useRef, useState } from 'react'
import type { NoticeDetail } from '../notice'
import Icon from './Icon'

interface Shown extends NoticeDetail { id: number }

/** Thông báo thành công ở giữa màn hình, tự tắt sau 2 giây. Đặt một lần ở gốc ứng dụng nên vẫn hiện khi chuyển trang. */
export default function CenterNotice() {
  const [n, setN] = useState<Shown | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = [] }
    const on = (e: Event) => {
      const d = (e as CustomEvent<NoticeDetail>).detail
      clear()
      setN({ ...d, id: Date.now() })
      timers.current.push(
        window.setTimeout(() => card.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }), 1750),
        window.setTimeout(() => setN(null), 2000))
    }
    window.addEventListener('app:notice', on)
    return () => { window.removeEventListener('app:notice', on); clear() }
  }, [])

  // hiện ra: thẻ phóng lên có chút nảy, dấu tích bật sau một nhịp
  useEffect(() => {
    if (!n || !card.current) return
    try {
      card.current.animate(
        [{ opacity: 0, scale: '0.8', translate: '0 10px' }, { opacity: 1, scale: '1', translate: '0 0' }],
        { duration: 280, easing: 'cubic-bezier(.2, .9, .3, 1.25)', fill: 'both' })
      card.current.querySelector('.cn-check')?.animate(
        [{ scale: '0' }, { scale: '1.15', offset: 0.7 }, { scale: '1' }], { duration: 420, delay: 120, easing: 'ease-out', fill: 'backwards' })
    } catch { /* bỏ qua */ }
  }, [n?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!n) return null
  return (
    <div className="center-notice-wrap" role="status" aria-live="polite">
      <div className="center-notice" key={n.id} ref={card}>
        <span className="cn-check"><Icon name="check" size={32} /></span>
        <strong className="cn-title">{n.title}</strong>
        {n.text && <span className="cn-text">{n.text}</span>}
      </div>
    </div>
  )
}
