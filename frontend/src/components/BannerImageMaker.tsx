import '../promo.css'
import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { api } from '../api'
import { BANNER_H, BANNER_W, loadImage, renderBanner } from '../bannerImage'
import type { Fit } from '../bannerImage'
import type { StoreCard, StoreDetail } from '../types'
import Icon from './Icon'

/** Ảnh vừa chọn, chưa tải lên. Khi lưu banner mới được chỉnh về 4:1 và tải lên. */
export interface ImageDraft { img: HTMLImageElement; file?: File; asIs: boolean; fit: Fit; focus: number }

/** Chọn ảnh banner lớn: lấy từ ảnh sản phẩm hoặc từ máy tính, tự chỉnh về đúng tỉ lệ 4:1 */
export default function BannerImageMaker({ currentUrl, products, onChange, onProductChosen }: {
  currentUrl: string
  products: StoreCard[]
  onChange: (d: ImageDraft | null) => void
  onProductChosen: (p: StoreCard) => void
}) {
  const [mode, setMode] = useState<'product' | 'upload'>('product')
  const [slug, setSlug] = useState('')
  const [urls, setUrls] = useState<string[]>([])
  const [picked, setPicked] = useState('')
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [file, setFile] = useState<File | undefined>()
  const [fit, setFit] = useState<Fit>('blur')
  const [focus, setFocus] = useState(0.5)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // ảnh tải từ máy đã đúng tỉ lệ 4:1 (sai số 8%) thì dùng nguyên bản
  const asIs = !!img && !!file && Math.abs(img.naturalWidth / img.naturalHeight - 4) / 4 < 0.08

  useEffect(() => { onChange(img ? { img, file, asIs, fit, focus } : null) }, [img, file, asIs, fit, focus]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!img || asIs || !canvasRef.current) return
    const out = renderBanner(img, fit, focus)
    const ctx = canvasRef.current.getContext('2d')
    ctx?.clearRect(0, 0, out.width, out.height)
    ctx?.drawImage(out, 0, 0)
  }, [img, asIs, fit, focus])

  async function useUrl(url: string) {
    setBusy(true); setError('')
    try { setImg(await loadImage(url)); setFile(undefined) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  async function chooseProduct(s: string) {
    setSlug(s); setUrls([]); setPicked(''); setImg(null)
    if (!s) return
    const product = products.find((p) => p.slug === s)
    if (product) onProductChosen(product)
    setBusy(true); setError('')
    try {
      const d = await api<StoreDetail>(`/store/products/${s}`)
      const list = d.media.filter((m) => m.type === 'image').map((m) => m.url)
      setUrls(list)
      if (list.length > 0) { setPicked(list[0]); await useUrl(list[0]) }
      else setError('Sản phẩm này chưa có ảnh')
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setBusy(true); setError('')
    try { const i = await loadImage(URL.createObjectURL(f)); setImg(i); setFile(f) }
    catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <div className="field">
      <span>Ảnh banner <b className="req" aria-hidden="true">*</b></span>

      <div className="maker-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'product'} className={mode === 'product' ? 'on' : ''} onClick={() => setMode('product')}>Từ ảnh sản phẩm</button>
        <button type="button" role="tab" aria-selected={mode === 'upload'} className={mode === 'upload' ? 'on' : ''} onClick={() => setMode('upload')}>Tải ảnh từ máy</button>
      </div>

      {mode === 'product' ? (
        <>
          <select value={slug} onChange={(e) => void chooseProduct(e.target.value)} aria-label="Chọn sản phẩm lấy ảnh">
            <option value="">Chọn sản phẩm</option>
            {products.map((p) => <option key={p.id} value={p.slug}>{p.name}</option>)}
          </select>
          {urls.length > 1 && (
            <div className="maker-thumbs" role="listbox" aria-label="Ảnh của sản phẩm">
              {urls.map((u) => (
                <button type="button" key={u} role="option" aria-selected={u === picked} className={u === picked ? 'on' : ''}
                  onClick={() => { setPicked(u); void useUrl(u) }}>
                  <img src={u} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <label className="btn sm" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}>
          <Icon name="upload" size={14} />Chọn ảnh từ máy tính
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => void onFile(e)} hidden />
        </label>
      )}

      {busy && <p className="muted small">Đang xử lý ảnh...</p>}
      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}

      {img && !asIs && (
        <div className="maker-fit">
          <label className="check"><input type="radio" name="fit" checked={fit === 'blur'} onChange={() => setFit('blur')} />
            Giữ trọn ảnh, hai bên là nền mờ <span className="muted small">(khuyên dùng cho ảnh vuông hoặc ảnh có chữ)</span></label>
          <label className="check"><input type="radio" name="fit" checked={fit === 'cover'} onChange={() => setFit('cover')} />
            Phủ kín khung, cắt bớt phần thừa</label>
          {fit === 'cover' && (
            <label className="field"><span>Giữ phần: trên ↔ dưới</span>
              <input type="range" min={0} max={1} step={0.01} value={focus} onChange={(e) => setFocus(Number(e.target.value))} />
            </label>
          )}
        </div>
      )}

      {img ? (
        <div className="maker-preview">
          {asIs
            ? <><img src={img.src} alt="Xem trước banner" /><p className="muted small">Ảnh đã đúng tỉ lệ banner nên dùng nguyên bản.</p></>
            : <><canvas ref={canvasRef} width={BANNER_W} height={BANNER_H} aria-label="Xem trước banner" /><p className="muted small">Xem trước banner (tỉ lệ 4:1). Khi lưu, ảnh được tự chỉnh và tải lên.</p></>}
        </div>
      ) : currentUrl ? (
        <div className="maker-preview"><img src={currentUrl} alt="Banner hiện tại" /><p className="muted small">Ảnh đang dùng. Chọn ảnh mới ở trên nếu muốn thay.</p></div>
      ) : (
        <p className="muted small">Chọn một sản phẩm để lấy ảnh, hoặc tải ảnh từ máy. Ảnh sẽ được tự chỉnh về đúng tỉ lệ banner 4:1.</p>
      )}
    </div>
  )
}
