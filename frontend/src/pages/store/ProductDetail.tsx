import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, fmtMoney, getToken } from '../../api'
import { useCart } from '../../cart'
import { bumpCart, flyToCart, notifyAdded } from '../../cartEffects'
import Icon from '../../components/Icon'
import { useLoginPrompt } from '../../components/LoginPrompt'
import { priceText } from '../../components/ProductCard'
import type { StoreDetail, StoreVariant } from '../../types'

const partsOf = (v: StoreVariant) => (v.name ?? '').split(' / ').map((s) => s.trim())

export default function ProductDetail() {
  const { slug = '' } = useParams()
  const nav = useNavigate()
  const { add, buyNow } = useCart()

  const [p, setP] = useState<StoreDetail | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'notfound' | 'error'>('loading')
  const [active, setActive] = useState(0)
  const [sel, setSel] = useState<string[]>([])
  const [qty, setQty] = useState(1)
  const galleryRef = useRef<HTMLDivElement>(null)
  const addBtnRef = useRef<HTMLButtonElement>(null)
  const barBtnRef = useRef<HTMLButtonElement>(null)
  const { askLogin, loginDialog } = useLoginPrompt()

  // trang này có thanh mua hàng cố định ở đáy (điện thoại): đẩy bong bóng chat lên cao hơn
  useEffect(() => {
    document.body.classList.add('has-buybar')
    return () => document.body.classList.remove('has-buybar')
  }, [])

  useEffect(() => {
    let cancelled = false
    setState('loading'); setActive(0); setQty(1)
    api<StoreDetail>(`/store/products/${encodeURIComponent(slug)}`)
      .then((d) => {
        if (cancelled) return
        setP(d)
        const first = d.variants.find((v) => v.available > 0) ?? d.variants[0]
        setSel(first ? partsOf(first) : [])
        setState('ok')
        document.title = `${d.name} | Cơ Khí Thái Vạn`
      })
      .catch((e: Error) => { if (!cancelled) setState(e.message.includes('404') ? 'notfound' : 'error') })
    return () => { cancelled = true }
  }, [slug])

  const variants = useMemo(() => p?.variants ?? [], [p])
  // video luôn đứng đầu thư viện (giữ nguyên thứ tự các ảnh còn lại)
  const media = useMemo(
    () => [...(p?.media ?? [])].sort((a, b) => Number(b.type === 'video') - Number(a.type === 'video')),
    [p])
  const poster = media.find((m) => m.type === 'image')?.url
  const hasOptions = variants.some((v) => !!v.name)
  const groupCount = hasOptions ? Math.max(...variants.map((v) => partsOf(v).length)) : 0
  const labels = (p?.optionNames ?? '').split('/').map((s) => s.trim()).filter(Boolean)

  const selected = hasOptions
    ? variants.find((v) => { const parts = partsOf(v); return parts.length === sel.length && parts.every((x, i) => x === sel[i]) })
    : variants[0]

  useEffect(() => { setQty(1) }, [selected?.id])

  if (state === 'loading') return <p className="muted">Đang tải sản phẩm...</p>
  if (state === 'notfound' || (state === 'ok' && !p)) {
    return <div className="store-empty"><Icon name="search" size={32} /><p>Không tìm thấy sản phẩm này hoặc sản phẩm đã ngừng bán.</p><Link className="btn" to="/">Về trang chủ</Link></div>
  }
  if (state === 'error' || !p) {
    return <div className="alert err" role="alert"><Icon name="alert" size={16} />Không tải được sản phẩm. Vui lòng thử lại sau.</div>
  }

  const current = media[active]

  const valuesFor = (i: number) => Array.from(new Set(variants.map((v) => partsOf(v)[i]).filter(Boolean)))
  // lựa chọn còn hàng với các nhóm khác đang chọn?
  const inStockFor = (i: number, value: string) =>
    variants.some((v) => {
      const parts = partsOf(v)
      return parts[i] === value && v.available > 0 && parts.every((x, k) => k === i || sel[k] === undefined || x === sel[k])
    })

  function pick(i: number, value: string) {
    const next = [...sel]; next[i] = value
    const exact = variants.find((v) => { const parts = partsOf(v); return parts.length === next.length && parts.every((x, k) => x === next[k]) })
    if (exact) { setSel(next); return }
    // tổ hợp không tồn tại: nhảy sang biến thể gần nhất có lựa chọn vừa bấm
    const alt = variants.find((v) => partsOf(v)[i] === value && v.available > 0) ?? variants.find((v) => partsOf(v)[i] === value)
    if (alt) setSel(partsOf(alt))
  }

  const available = selected?.available ?? 0
  const canBuy = !!selected && available > 0

  async function addToCart(goCart: boolean) {
    if (!selected || !canBuy || !p) return
    if (!getToken()) { askLogin(); return }   // chưa đăng nhập: chỉ được xem, mời đăng nhập để đặt hàng
    const variantId = selected.id
    const count = qty
    if (goCart) { buyNow(variantId, count); nav('/thanh-toan'); return }

    // ảnh sản phẩm bay lên giỏ hàng; bay xong mới cập nhật số lượng, giỏ nảy lên và báo ở giữa màn hình
    const image = (current?.type === 'image' ? current.url : poster) ?? null
    const name = p.name
    const visibleBtn = [addBtnRef.current, barBtnRef.current].find((b) => b && b.offsetParent !== null) ?? null   // nút đang hiển thị (máy tính hoặc thanh đáy điện thoại)
    await flyToCart({ from: galleryRef.current, fallback: visibleBtn, image })
    add(variantId, count)
    bumpCart()
    notifyAdded({ name, image, qty: count })
  }

  const prices = variants.map((v) => v.price)

  return (
    <>
      <nav className="crumbs" aria-label="Đường dẫn"><Link to="/">Trang chủ</Link> / {p.categoryName ? <>{p.categoryName} / </> : null}<span>{p.name}</span></nav>

      <div className="detail">
        <section aria-label="Hình ảnh sản phẩm">
          <div className="gallery-main" ref={galleryRef}>
            {!current ? <Icon name="image" size={48} />
              : current.type === 'video'
                ? <video key={current.url} src={current.url} poster={poster} controls autoPlay muted playsInline preload="auto" />
                : <img key={current.url} src={current.url} alt={p.name} />}
          </div>
          {media.length > 1 && (
            <div className="thumbs">
              {media.map((m, i) => (
                <button key={m.url} className={'thumb-btn' + (i === active ? ' on' : '')} onClick={() => setActive(i)}
                  aria-label={m.type === 'video' ? 'Xem video' : `Xem ảnh ${i + 1}`} aria-current={i === active}>
                  {m.type === 'video'
                    ? <span className="play"><Icon name="play" size={22} /></span>
                    : <img src={m.url} alt="" loading="lazy" />}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="detail-info">
          {p.categoryName && <span className="muted">{p.categoryName}</span>}
          <h1>{p.name}</h1>
          <div className="price-box">
            <div className="detail-price">{selected ? fmtMoney(selected.price) : priceText(Math.min(...prices), Math.max(...prices))}</div>
            {selected && <span className={'stock-chip ' + (available > 0 ? 'ok' : 'out')}>{available > 0 ? 'Còn hàng' : 'Hết hàng'}</span>}
          </div>

          {hasOptions && Array.from({ length: groupCount }, (_, i) => (
            <div className="opt-group" key={i}>
              <span className="opt-label">{labels[i] ?? (groupCount === 1 ? 'Phân loại' : `Lựa chọn ${i + 1}`)}</span>
              <div className="opts" role="group" aria-label={labels[i] ?? `Lựa chọn ${i + 1}`}>
                {valuesFor(i).map((value) => (
                  <button key={value} type="button"
                    className={'opt' + (sel[i] === value ? ' on' : '') + (inStockFor(i, value) ? '' : ' out')}
                    aria-pressed={sel[i] === value} onClick={() => pick(i, value)}>
                    {value}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="opt-group">
            <span className="opt-label">Số lượng</span>
            <div className="row-gap">
              <div className="qty">
                <button type="button" aria-label="Giảm" disabled={qty <= 1} onClick={() => setQty(qty - 1)}><Icon name="minus" size={16} /></button>
                <input type="number" min={1} max={Math.max(available, 1)} value={qty} aria-label="Số lượng"
                  onChange={(e) => setQty(Math.max(1, Math.min(Math.max(available, 1), Number(e.target.value) || 1)))} />
                <button type="button" aria-label="Tăng" disabled={qty >= available} onClick={() => setQty(qty + 1)}><Icon name="plus" size={16} /></button>
              </div>
              <span className={available > 0 ? 'muted' : 'stock-out'}>
                {!selected ? 'Vui lòng chọn phân loại' : available > 0 ? `Còn ${available} sản phẩm` : 'Hết hàng'}
              </span>
            </div>
          </div>

          <div className="buy-row">
            <button className="btn" ref={addBtnRef} disabled={!canBuy} onClick={() => void addToCart(false)}><Icon name="cart" size={18} />Thêm vào giỏ</button>
            <button className="btn primary" disabled={!canBuy} onClick={() => void addToCart(true)}>Mua ngay</button>
          </div>

          <ul className="buy-trust">
            <li><Icon name="truck" size={18} />Giao hàng toàn quốc, phí tính theo khu vực</li>
            <li><Icon name="wallet" size={18} />Thanh toán khi nhận hàng hoặc quét mã QR</li>
            <li><Icon name="chat" size={18} />Hỗ trợ tư vấn trực tiếp qua chat</li>
          </ul>
        </section>
      </div>

      {p.description && (
        <section className="desc-card">
          <h2>Mô tả sản phẩm</h2>
          <div className="detail-desc">{p.description}</div>
        </section>
      )}

      {loginDialog}

      {/* thanh mua hàng cố định ở đáy màn hình điện thoại */}
      <div className="buybar">
        <div className="bb-price">
          <strong>{selected ? fmtMoney(selected.price) : priceText(Math.min(...prices), Math.max(...prices))}</strong>
          <small>{!selected ? 'Chọn phân loại' : available > 0 ? `Còn ${available} sản phẩm` : 'Hết hàng'}</small>
        </div>
        <button className="btn" ref={barBtnRef} disabled={!canBuy} onClick={() => void addToCart(false)} aria-label="Thêm vào giỏ"><Icon name="cart" size={18} /></button>
        <button className="btn primary" disabled={!canBuy} onClick={() => void addToCart(true)}>Mua ngay</button>
      </div>
    </>
  )
}
