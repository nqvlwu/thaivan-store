import '../promo.css'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { shortMoney, voucherLabel } from '../voucher'
import type { StoreBanner, StoreVoucher } from '../types'
import { useBanners } from '../banners'
import Icon from './Icon'
import SectionHead from './SectionHead'
import NutArt from './NutArt'
import { useToast } from './Toast'

/** Liên kết của banner: trang trong web (bắt đầu bằng /) hoặc trang ngoài (https://) */
function BannerLink({ url, className, children, tabIndex }: { url: string; className?: string; children: ReactNode; tabIndex?: number }) {
  return url.startsWith('/')
    ? <Link to={url} className={className} tabIndex={tabIndex}>{children}</Link>
    : <a href={url} className={className} tabIndex={tabIndex} target="_blank" rel="noreferrer noopener">{children}</a>
}

/** Thanh thông báo mỏng trên cùng trang (có nút đóng, nhớ trong phiên làm việc) */
export function AnnouncementBar() {
  const banners = useBanners()
  const bar = banners?.find((b) => b.placement === 'bar')
  const [dismissed, setDismissed] = useState<number>(() => Number(sessionStorage.getItem('bar_dismissed')) || 0)
  if (!bar || dismissed === bar.id) return null

  return (
    <div className={`ann-bar theme-${bar.theme}`} role="region" aria-label="Thông báo">
      <div className="ann-in">
        <span>{bar.title}{bar.subtitle ? ` ${bar.subtitle}` : ''}</span>
        {bar.linkUrl && <BannerLink url={bar.linkUrl} className="ann-link">{bar.buttonText || 'Xem ngay'}</BannerLink>}
      </div>
      <button className="ann-close" aria-label="Đóng thông báo"
        onClick={() => { sessionStorage.setItem('bar_dismissed', String(bar.id)); setDismissed(bar.id) }}>
        <Icon name="x" size={16} />
      </button>
    </div>
  )
}

/** Banner chữ (dùng khi banner chưa có ảnh, và cho banner mặc định) */
function TextSlide({ s }: { s: Pick<StoreBanner, 'title' | 'subtitle' | 'buttonText' | 'linkUrl' | 'theme'> }) {
  return (
    <div className={`hero-text theme-${s.theme}`}>
      <NutArt className="hs-nut" />
      <div className="ht-body">
        <h2>{s.title}</h2>
        {s.subtitle && <p>{s.subtitle}</p>}
        {s.linkUrl && <BannerLink url={s.linkUrl} className="hs-btn">{s.buttonText || 'Xem ngay'}</BannerLink>}
      </div>
    </div>
  )
}

/** Banner lớn đầu trang chủ: chỉ có hình, bấm vào hình mở sản phẩm.
 *  Nhiều banner thì tự trượt sang trái (5 giây/banner), vòng lặp liền mạch, vuốt được trên điện thoại. */
export function HeroCarousel({ slides }: { slides: StoreBanner[] }) {
  const n = slides.length
  const [i, setI] = useState(0)        // vị trí trên dải trượt: 0..n, vị trí n là bản sao của banner đầu để lặp liền mạch
  const [anim, setAnim] = useState(true)
  const [touching, setTouching] = useState(false)        // đang chạm/vuốt trên điện thoại thì tạm dừng
  const paused = touching
  const touchX = useRef<number | null>(null)

  useEffect(() => { setI(0); setAnim(true) }, [n])

  // tự trượt sau mỗi 5 giây; bấm tay chuyển banner thì đếm lại từ đầu. Không dừng khi rê chuột.
  useEffect(() => {
    if (n < 2 || paused || !anim) return
    const t = setTimeout(() => setI((x) => (x >= n ? x : x + 1)), 5000)
    return () => clearTimeout(t)
  }, [i, n, paused, anim])

  // trượt tới bản sao cuối thì nhảy ngay (không hiệu ứng) về banner đầu
  useEffect(() => {
    if (n < 2 || i !== n) return
    const t = setTimeout(() => { setAnim(false); setI(0) }, 700)
    return () => clearTimeout(t)
  }, [i, n])
  useEffect(() => {
    if (anim) return
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setAnim(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [anim])

  if (n === 0) return null

  function go(dir: 1 | -1) {
    if (n < 2) return
    if (dir === 1) { setI((x) => Math.min(x + 1, n)); return }
    if (i === 0) {   // lùi từ banner đầu: nhảy sang bản sao cuối rồi trượt lùi
      setAnim(false); setI(n)
      requestAnimationFrame(() => requestAnimationFrame(() => { setAnim(true); setI(n - 1) }))
    } else setI(i - 1)
  }

  const items = n > 1 ? [...slides, slides[0]] : slides
  const current = i % n

  return (
    <section className="hero-wrap" aria-roledescription="carousel" aria-label="Quảng cáo nổi bật"
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; setTouching(true) }}
      onTouchCancel={() => setTouching(false)}
      onTouchEnd={(e) => {
        setTouching(false)
        if (touchX.current == null) return
        const dx = e.changedTouches[0].clientX - touchX.current
        touchX.current = null
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
      }}>
      <div className={'hero-track' + (anim ? ' anim' : '')} style={{ transform: `translateX(-${i * 100}%)` }}>
        {items.map((s, idx) => {
          const active = idx === i
          const img = s.imageUrl
            ? <img src={s.imageUrl} alt={s.title} draggable={false} loading={idx === 0 ? 'eager' : 'lazy'} />
            : <TextSlide s={s} />
          return (
            <div className="hero-item" key={idx === n ? `clone-${s.id}` : s.id} role="group" aria-roledescription="slide"
              aria-label={`${(idx % n) + 1} trên ${n}`} aria-hidden={!active}>
              {s.imageUrl && s.linkUrl
                ? <BannerLink url={s.linkUrl} className="hero-link" tabIndex={active ? 0 : -1}>{img}</BannerLink>
                : img}
            </div>
          )
        })}
      </div>
      {n > 1 && (
        <>
          <button className="hs-nav prev" aria-label="Banner trước" onClick={() => go(-1)}><Icon name="chevronLeft" size={20} /></button>
          <button className="hs-nav next" aria-label="Banner sau" onClick={() => go(1)}><Icon name="chevronRight" size={20} /></button>
          <div className="hs-dots" role="tablist" aria-label="Chọn banner">
            {slides.map((b, idx) => (
              <button key={b.id} role="tab" aria-selected={idx === current} aria-label={`Banner ${idx + 1}`}
                className={idx === current ? 'on' : ''} onClick={() => setI(idx)} />
            ))}
          </div>
        </>
      )}
    </section>
  )
}

/** Banner mặc định khi cửa hàng chưa tạo banner nào */
export function DefaultHero() {
  return (
    <section className="hero-wrap">
      <div className="hero-track">
        <div className="hero-item">
          <TextSlide s={{ title: 'Phụ kiện và chăm sóc xe máy', subtitle: 'Khung biển số inox, hóa chất vệ sinh và bảo dưỡng xe.', buttonText: null, linkUrl: null, theme: 'red' }} />
        </div>
      </div>
    </section>
  )
}

/** Các ô ưu đãi nhỏ dưới banner lớn */
export function PromoTiles({ items }: { items: StoreBanner[] }) {
  if (items.length === 0) return null
  const tiles = items.slice(0, 3)
  return (
    <div className="promo-tiles">
      {tiles.map((b) => {
        const inner = (
          <>
            <div className="pt-text">
              <strong>{b.title}</strong>
              {b.subtitle && <span>{b.subtitle}</span>}
              {b.linkUrl && <em>{b.buttonText || 'Xem ngay'}</em>}
            </div>
            {b.imageUrl && <img src={b.imageUrl} alt="" loading="lazy" />}
          </>
        )
        return b.linkUrl
          ? <BannerLink key={b.id} url={b.linkUrl} className={`promo-tile theme-${b.theme}`}>{inner}</BannerLink>
          : <div key={b.id} className={`promo-tile theme-${b.theme}`}>{inner}</div>
      })}
    </div>
  )
}

/** Thẻ mã giảm giá với nút sao chép */
export function VoucherCards({ vouchers }: { vouchers: StoreVoucher[] }) {
  const toast = useToast()
  if (vouchers.length === 0) return null

  async function copy(code: string) {
    try { await navigator.clipboard.writeText(code); toast.push('ok', `Đã sao chép mã ${code}`) }
    catch { toast.push('err', `Hãy nhập mã ${code} ở bước đặt hàng`) }
  }

  return (
    <section aria-label="Mã giảm giá">
      <SectionHead title="Mã giảm giá cho bạn" hint="Sao chép mã rồi nhập ở bước đặt hàng" />
      <div className="voucher-cards">
        {vouchers.map((v) => (
          <div className="voucher-card" key={v.code}>
            <div className="vc-left"><Icon name="tag" size={20} /><strong>{voucherLabel(v)}</strong></div>
            <div className="vc-body">
              <div className="vc-desc">{v.description || 'Nhập mã ở bước đặt hàng để được giảm'}</div>
              <div className="vc-cond">
                {v.minOrder > 0 ? `Đơn từ ${shortMoney(v.minOrder)}` : 'Mọi đơn hàng'}
                {v.type === 'percent' && v.maxDiscount ? `, tối đa ${shortMoney(v.maxDiscount)}` : ''}
                {v.endsAt ? `, HSD ${new Date(v.endsAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : ''}
              </div>
              <div className="vc-code">
                <code>{v.code}</code>
                <button type="button" className="link-btn" onClick={() => void copy(v.code)}><Icon name="copy" size={14} /> Sao chép</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Dải cam kết phục vụ (chỉ ghi những gì cửa hàng thật sự có) */
export function TrustBar() {
  const items = [
    { icon: 'truck' as const, title: 'Giao hàng toàn quốc', text: 'Phí tính theo khu vực nhận hàng' },
    { icon: 'wallet' as const, title: 'Thanh toán khi nhận hàng', text: 'Hỗ trợ COD và chuyển khoản' },
    { icon: 'chat' as const, title: 'Tư vấn trực tiếp', text: 'Chat với nhân viên ngay trên web' },
  ]
  return (
    <div className="trust-bar">
      {items.map((t) => (
        <div className="trust-item" key={t.title}>
          <span className="trust-icon"><Icon name={t.icon} size={22} /></span>
          <div><strong>{t.title}</strong><div className="muted small">{t.text}</div></div>
        </div>
      ))}
    </div>
  )
}
