import { useEffect, useRef, useState } from 'react'
import type { AddedDetail } from '../cartEffects'
import Icon from './Icon'

interface Shown extends AddedDetail { id: number }

/** Thông báo "Đã thêm vào giỏ hàng" hiện ở giữa màn hình rồi tự tắt sau 2 giây */
export default function CartNotice() {
  const [n, setN] = useState<Shown | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = [] }
    const on = (e: Event) => {
      const d = (e as CustomEvent<AddedDetail>).detail
      clear()
      setN({ ...d, id: Date.now() })
      timers.current.push(
        window.setTimeout(() => card.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }), 1750),
        window.setTimeout(() => setN(null), 2000))
    }
    window.addEventListener('cart:added', on)
    return () => { window.removeEventListener('cart:added', on); clear() }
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
    <div className="cart-notice-wrap" role="status" aria-live="polite">
      <div className="cart-notice" key={n.id} ref={card}>
        <span className="cn-check"><Icon name="check" size={32} /></span>
        <strong>Đã thêm vào giỏ hàng</strong>
        <span className="cn-name">{n.name}{n.qty > 1 ? ` (x${n.qty})` : ''}</span>
      </div>
    </div>
  )
}
