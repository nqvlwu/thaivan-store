/** Hiệu ứng thêm vào giỏ: ảnh sản phẩm bay vòng cung lên biểu tượng giỏ hàng, giỏ nảy lên, rồi báo ở giữa màn hình.
 *  Dùng Web Animations API nên chạy được cả khi Windows tắt "Animation effects". */
import { showNotice } from './notice'

const CART_SELECTOR = '[data-cart-target]'

export interface AddedDetail { name: string; image?: string | null; qty: number }

export function notifyAdded(d: AddedDetail) {
  showNotice({ title: 'Đã thêm vào giỏ hàng', text: d.name + (d.qty > 1 ? ` (x${d.qty})` : '') })
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Điểm giữa của vùng nhìn thấy được và nằm dưới thanh đầu trang? */
function centerVisible(r: DOMRect) {
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  return r.width > 0 && cx > 0 && cx < window.innerWidth && cy > 100 && cy < window.innerHeight
}

/** Ảnh nhỏ bay từ `from` (hoặc `fallback` nếu `from` không nằm trong màn hình) lên giỏ hàng. Trả về khi bay xong. */
export async function flyToCart(opts: { from: HTMLElement | null; fallback?: HTMLElement | null; image?: string | null }): Promise<void> {
  const target = document.querySelector<HTMLElement>(CART_SELECTOR)
  if (!target) return
  let src = opts.from?.getBoundingClientRect()
  if (!src || !centerVisible(src)) src = opts.fallback?.getBoundingClientRect()
  if (!src) return
  const dst = target.getBoundingClientRect()

  const size = 96
  const startScale = clamp((Math.min(src.width, src.height) * 0.5) / size, 0.8, 2.4)
  const x0 = src.left + src.width / 2 - size / 2
  const y0 = src.top + src.height / 2 - size / 2
  const x1 = dst.left + dst.width / 2 - size / 2
  const y1 = dst.top + dst.height / 2 - size / 2
  const arcWanted = clamp(Math.abs(y1 - y0) * 0.35 + 50, 70, 170)   // độ cong: bay vọt lên rồi rơi vào giỏ

  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  Object.assign(el.style, {
    position: 'fixed', left: '0', top: '0', width: `${size}px`, height: `${size}px`, zIndex: '9999', pointerEvents: 'none',
    borderRadius: '16px', border: '3px solid #fff', boxShadow: '0 10px 28px rgba(15,20,26,.4)', willChange: 'transform, opacity',
    background: opts.image ? `#fff url("${opts.image}") center / cover no-repeat` : '#C8161D',
  })
  document.body.appendChild(el)

  // đường bay là một parabola (nhiều khung hình nhỏ để cong mượt). Giỏ nằm sát mép trên màn hình nên
  // hạ dần độ cong cho tới khi ảnh không bay ra khỏi màn hình.
  const steps = 28
  const build = (arc: number) => {
    const frames: Keyframe[] = []
    let minCenterY = Infinity
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = x0 + (x1 - x0) * t
      const y = y0 + (y1 - y0) * t - arc * 4 * t * (1 - t)
      const sc = startScale * (1 - t) + 0.14 * t
      minCenterY = Math.min(minCenterY, y + size / 2)
      frames.push({ transform: `translate(${x}px, ${y}px) scale(${sc}) rotate(${t * 20}deg)`, opacity: t < 0.85 ? 1 : 1 - ((t - 0.85) / 0.15) * 0.6 })
    }
    return { frames, minCenterY }
  }
  let built = build(arcWanted)
  for (let arc = arcWanted - 10; built.minCenterY < 36 && arc >= 0; arc -= 10) built = build(arc)
  const frames = built.frames
  try {
    await el.animate(frames, { duration: 850, easing: 'cubic-bezier(.45, .05, .55, .95)', fill: 'forwards' }).finished
  } catch { /* trình duyệt quá cũ: bỏ qua hiệu ứng */ }
  finally { el.remove() }
}

/** Giỏ hàng nảy lên và con số "bật" lên khi nhận được món hàng */
export function bumpCart() {
  const target = document.querySelector<HTMLElement>(CART_SELECTOR)
  if (!target) return
  try {
    target.animate(
      [{ scale: '1', rotate: '0deg' }, { scale: '1.25', rotate: '-10deg', offset: 0.3 }, { scale: '0.94', rotate: '6deg', offset: 0.6 }, { scale: '1', rotate: '0deg' }],
      { duration: 520, easing: 'ease-out' })
    target.querySelector<HTMLElement>('.cart-count')?.animate(
      [{ scale: '1' }, { scale: '1.6', offset: 0.4 }, { scale: '1' }], { duration: 450, easing: 'ease-out' })
  } catch { /* bỏ qua */ }
}
