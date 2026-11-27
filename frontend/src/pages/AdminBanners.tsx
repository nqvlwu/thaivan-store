import '../promo.css'
import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { api, getUser, uploadFile } from '../api'
import { canvasToFile, renderBanner } from '../bannerImage'
import BannerImageMaker from '../components/BannerImageMaker'
import type { ImageDraft } from '../components/BannerImageMaker'
import Icon from '../components/Icon'
import LinkPicker from '../components/LinkPicker'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { AdminBanner, Paged, StoreCard, StoreCategory } from '../types'

interface Form {
  id?: number; placement: 'bar' | 'hero' | 'promo'; title: string; subtitle: string; buttonText: string; linkUrl: string
  imageUrl: string; theme: 'red' | 'dark' | 'steel'; sortOrder: string; isActive: boolean; startsAt: string; endsAt: string
}

const EMPTY: Form = {
  placement: 'hero', title: '', subtitle: '', buttonText: '', linkUrl: '', imageUrl: '', theme: 'red',
  sortOrder: '0', isActive: true, startsAt: '', endsAt: '',
}

const PLACEMENTS: { key: Form['placement']; title: string; hint: string }[] = [
  { key: 'bar', title: 'Thanh thông báo', hint: 'Dòng chữ mỏng trên cùng trang (chỉ hiện thông báo đầu tiên đang chạy).' },
  { key: 'hero', title: 'Banner lớn', hint: 'Đầu trang chủ, chỉ có hình, bấm vào mở sản phẩm. Nhiều banner sẽ tự trượt.' },
  { key: 'promo', title: 'Ô ưu đãi nhỏ', hint: 'Dưới banner lớn, hiển thị tối đa 3 ô.' },
]
const THEMES: Record<string, string> = { red: 'Đỏ', dark: 'Xám than', steel: 'Xám sáng' }

const pad = (n: number) => String(n).padStart(2, '0')
const toLocal = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fromLocal = (s: string) => (s ? new Date(s).toISOString() : null)

async function loadAllProducts() {
  const all: StoreCard[] = []
  for (let page = 1; page <= 6; page++) {
    const r = await api<Paged<StoreCard>>(`/store/products?page=${page}&pageSize=48`)
    all.push(...r.items)
    if (all.length >= r.total) break
  }
  return all
}

export default function AdminBanners() {
  const toast = useToast()
  const canEdit = getUser()?.role === 'admin'
  const [list, setList] = useState<AdminBanner[] | null>(null)
  const [products, setProducts] = useState<StoreCard[]>([])
  const [categories, setCategories] = useState<StoreCategory[]>([])
  const [form, setForm] = useState<Form | null>(null)
  const [draft, setDraft] = useState<ImageDraft | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)

  const load = useCallback(async () => {
    try { setList(await api<AdminBanner[]>('/admin/banners')) } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    void loadAllProducts().then(setProducts).catch(() => undefined)
    api<StoreCategory[]>('/store/categories').then(setCategories).catch(() => undefined)
  }, [])

  function openNew() { setError(''); setDraft(null); setForm({ ...EMPTY }) }

  function edit(b: AdminBanner) {
    setError(''); setDraft(null)
    setForm({
      id: b.id, placement: b.placement as Form['placement'], title: b.title, subtitle: b.subtitle ?? '', buttonText: b.buttonText ?? '',
      linkUrl: b.linkUrl ?? '', imageUrl: b.imageUrl ?? '', theme: b.theme as Form['theme'], sortOrder: String(b.sortOrder),
      isActive: b.isActive, startsAt: toLocal(b.startsAt), endsAt: toLocal(b.endsAt),
    })
  }

  // ảnh cho "Ô ưu đãi nhỏ": tải thẳng, không cần chỉnh tỉ lệ
  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !form) return
    setUploading(true); setError('')
    try {
      const r = await uploadFile<{ url: string }>('/admin/banners/upload', file)
      setForm((f) => (f ? { ...f, imageUrl: r.url } : f))
    } catch (err) { setError((err as Error).message) }
    finally { setUploading(false) }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    const hero = form.placement === 'hero'
    if (hero && !draft && !form.imageUrl) { setError('Hãy chọn ảnh cho banner lớn'); return }
    setBusy(true); setError('')
    try {
      let imageUrl = form.imageUrl
      if (hero && draft) {
        // chỉnh ảnh về 4:1 (trừ ảnh đã đúng tỉ lệ) rồi tải lên
        const file = draft.asIs && draft.file ? draft.file : await canvasToFile(renderBanner(draft.img, draft.fit, draft.focus))
        imageUrl = (await uploadFile<{ url: string }>('/admin/banners/upload', file)).url
      }
      const body = {
        placement: form.placement, title: form.title, subtitle: hero ? null : form.subtitle || null, buttonText: hero ? null : form.buttonText || null,
        linkUrl: form.linkUrl || null, imageUrl: form.placement === 'bar' ? null : imageUrl || null, theme: form.theme,
        sortOrder: Number(form.sortOrder || 0), isActive: form.isActive, startsAt: fromLocal(form.startsAt), endsAt: fromLocal(form.endsAt),
      }
      if (form.id) await api(`/admin/banners/${form.id}`, { method: 'PUT', body })
      else await api('/admin/banners', { method: 'POST', body })
      toast.push('ok', form.id ? 'Đã lưu quảng cáo' : 'Đã thêm quảng cáo')
      setForm(null); setDraft(null); await load()
    } catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  async function remove(b: AdminBanner) {
    if (!confirm(`Xóa quảng cáo "${b.title}"?`)) return
    try { await api(`/admin/banners/${b.id}`, { method: 'DELETE' }); toast.push('ok', 'Đã xóa quảng cáo'); await load() }
    catch (e) { toast.push('err', (e as Error).message) }
  }

  const running = (b: AdminBanner) => {
    const now = Date.now()
    return b.isActive && (!b.startsAt || new Date(b.startsAt).getTime() <= now) && (!b.endsAt || new Date(b.endsAt).getTime() >= now)
  }

  return (
    <>
      <PageHeader title="Quảng cáo" subtitle="Banner và thông báo hiển thị trên trang chủ cho khách hàng">
        {canEdit && <button className="btn primary" onClick={openNew}><Icon name="plus" size={16} />Thêm quảng cáo</button>}
      </PageHeader>
      {!canEdit && <div className="alert info" style={{ marginBottom: 16 }}><Icon name="alert" size={16} />Chỉ quản trị viên được thêm và sửa quảng cáo.</div>}
      {error && !form && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}

      {PLACEMENTS.map((p) => {
        const items = (list ?? []).filter((b) => b.placement === p.key)
        return (
          <section className="card flush" key={p.key} style={{ marginBottom: 20 }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--steel-200)' }}>
              <strong>{p.title}</strong> <span className="muted small">{p.hint}</span>
            </div>
            <div className="table-wrap">
              <table>
                <tbody>
                  {list && items.length === 0 && <tr><td className="muted">Chưa có quảng cáo nào ở vị trí này.</td></tr>}
                  {items.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <div className="banner-row">
                          <div className={'promo-admin-thumb' + (b.placement === 'hero' ? ' wide' : '')}>{b.imageUrl ? <img src={b.imageUrl} alt="" /> : <Icon name="image" size={18} />}</div>
                          <div><strong>{b.title}</strong>{b.subtitle && <div className="muted small">{b.subtitle}</div>}</div>
                        </div>
                      </td>
                      <td className="small">{b.placement !== 'hero' ? (THEMES[b.theme] ?? b.theme) : null}{b.linkUrl ? <div className="muted">{b.linkUrl}</div> : <div className="muted">Không liên kết</div>}</td>
                      <td><span className={'badge ' + (running(b) ? 'ok' : 'neutral')}>{running(b) ? 'Đang chạy' : b.isActive ? 'Chờ/đã hết hạn' : 'Đã tắt'}</span></td>
                      <td className="actions-col">
                        {canEdit && (
                          <>
                            <button className="icon-btn" aria-label={`Sửa ${b.title}`} title="Sửa" onClick={() => edit(b)}><Icon name="edit" /></button>
                            <button className="icon-btn danger" aria-label={`Xóa ${b.title}`} title="Xóa" onClick={() => remove(b)}><Icon name="trash" /></button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      })}

      {form && (
        <Modal title={form.id ? 'Sửa quảng cáo' : 'Thêm quảng cáo'} onClose={() => setForm(null)} size="lg"
          footer={<>
            {error && <div className="alert err grow" role="alert"><Icon name="alert" size={16} />{error}</div>}
            <button type="button" className="btn" onClick={() => setForm(null)}>Hủy</button>
            <button className="btn primary" form="banner-form" disabled={busy || uploading}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
          </>}>
          <form id="banner-form" className="form" onSubmit={save}>
            <div className="grid2-form">
              <label className="field"><span>Vị trí hiển thị</span>
                <select value={form.placement} onChange={(e) => setForm({ ...form, placement: e.target.value as Form['placement'] })}>
                  {PLACEMENTS.map((p) => <option key={p.key} value={p.key}>{p.title}</option>)}
                </select>
              </label>
              {form.placement !== 'hero' && (
                <label className="field"><span>Màu nền</span>
                  <select value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value as Form['theme'] })}>
                    {Object.entries(THEMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
              )}
            </div>

            {form.placement === 'hero' && (
              <BannerImageMaker key={form.id ?? 'new'} currentUrl={form.imageUrl} products={products} onChange={setDraft}
                onProductChosen={(p) => setForm((f) => (f ? { ...f, linkUrl: `/san-pham/${p.slug}`, title: f.title || p.name } : f))} />
            )}

            <label className="field">
              <span>{form.placement === 'hero' ? 'Tên banner (để bạn dễ nhận biết, không hiện lên banner)' : 'Tiêu đề'} <b className="req" aria-hidden="true">*</b></span>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} required
                placeholder={form.placement === 'bar' ? 'vd: Nhập mã THAIVAN10 giảm 10% cho đơn đầu tiên' : form.placement === 'hero' ? 'vd: Khung biển số inox cao cấp' : 'vd: Giao hàng toàn quốc'} />
            </label>

            {form.placement === 'promo' && (
              <label className="field"><span>Mô tả ngắn</span>
                <input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} maxLength={300} />
              </label>
            )}
            {form.placement !== 'hero' && (
              <label className="field"><span>Chữ trên nút</span>
                <input value={form.buttonText} onChange={(e) => setForm({ ...form, buttonText: e.target.value })} maxLength={60} placeholder="vd: Mua ngay" />
              </label>
            )}

            <LinkPicker value={form.linkUrl} onChange={(v) => setForm((f) => (f ? { ...f, linkUrl: v } : f))} products={products} categories={categories} />

            {form.placement === 'promo' && (
              <div className="field">
                <span>Ảnh (không bắt buộc)</span>
                <div className="upload-box">
                  <div className="upload-preview">{form.imageUrl ? <img src={form.imageUrl} alt="" /> : <Icon name="image" size={26} />}</div>
                  <div>
                    <label className="btn sm" style={{ cursor: 'pointer' }}>
                      <Icon name="upload" size={14} />{uploading ? 'Đang tải lên...' : 'Chọn ảnh'}
                      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => void onFile(e)} hidden disabled={uploading} />
                    </label>
                    {form.imageUrl && <button type="button" className="link-btn" style={{ marginLeft: 12 }} onClick={() => setForm({ ...form, imageUrl: '' })}>Bỏ ảnh</button>}
                    <p className="muted small" style={{ marginTop: 6 }}>JPG, PNG hoặc WebP, tối đa 5MB.</p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid3">
              <label className="field"><span>Thứ tự (nhỏ hiện trước)</span>
                <input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
              </label>
              <label className="field"><span>Bắt đầu</span>
                <input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
              </label>
              <label className="field"><span>Kết thúc</span>
                <input type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
              </label>
            </div>
            <label className="check"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Đang bật</label>
          </form>
        </Modal>
      )}
    </>
  )
}
