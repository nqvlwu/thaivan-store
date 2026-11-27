import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, fmtMoney, fmtNum } from '../api'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import Pager from '../components/Pager'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import { PRODUCT_STATUS, PRODUCT_TONE } from '../types'
import type { Category, Paged, Product } from '../types'

interface VariantForm { id?: number; sku: string; name: string; costPrice: number; price: number; stock: number; initialStock: number }
interface ProductForm { id?: number; name: string; categoryId: number | null; brand: string; description: string; status: string; isPublishedWeb: boolean; imageFolder: string; optionNames: string; variants: VariantForm[] }

const emptyVariant = (): VariantForm => ({ sku: '', name: '', costPrice: 0, price: 0, stock: 0, initialStock: 0 })
const emptyForm = (): ProductForm => ({ name: '', categoryId: null, brand: '', description: '', status: 'active', isPublishedWeb: true, imageFolder: '', optionNames: '', variants: [emptyVariant()] })

const TABS = [{ v: '', l: 'Tất cả' }, { v: 'active', l: 'Đang bán' }, { v: 'draft', l: 'Ngừng bán' }]

function priceRange(p: Product) {
  const prices = p.variants.map((v) => v.price)
  if (prices.length === 0) return '-'
  const min = Math.min(...prices), max = Math.max(...prices)
  return min === max ? fmtMoney(min) : `${fmtMoney(min)} - ${fmtMoney(max)}`
}

export default function Products() {
  const toast = useToast()
  const [data, setData] = useState<Paged<Product>>({ items: [], total: 0, page: 1, pageSize: 20 })
  const [cats, setCats] = useState<Category[]>([])
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState<ProductForm | null>(null)
  const [bulk, setBulk] = useState({ cost: '', price: '', stock: '' })

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (q) qs.set('q', q)
      if (status) qs.set('status', status)
      if (categoryId) qs.set('categoryId', categoryId)
      setData(await api<Paged<Product>>(`/products?${qs}`))
      setError('')
    } catch (e) { setError((e as Error).message) }
    finally { setLoading(false) }
  }, [q, status, categoryId, page])

  useEffect(() => { const t = setTimeout(() => void load(), 250); return () => clearTimeout(t) }, [load])
  useEffect(() => { api<Category[]>('/categories').then(setCats).catch(() => undefined) }, [])

  function openForm(f: ProductForm) { setError(''); setBulk({ cost: '', price: '', stock: '' }); setForm(f) }

  function edit(p: Product) {
    openForm({
      id: p.id, name: p.name, categoryId: p.categoryId, brand: p.brand ?? '', description: p.description ?? '',
      status: p.status, isPublishedWeb: p.isPublishedWeb, imageFolder: p.imageFolder ?? '', optionNames: p.optionNames ?? '',
      variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, name: v.name ?? '', costPrice: v.costPrice, price: v.price, stock: v.stock, initialStock: 0 })),
    })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setError('')
    const body = {
      categoryId: form.categoryId, name: form.name, brand: form.brand || null, description: form.description || null,
      status: form.status, isPublishedWeb: form.isPublishedWeb, imageFolder: form.imageFolder || null, optionNames: form.optionNames || null,
      variants: form.variants.map((v) => ({
        id: v.id ?? null, sku: v.sku, name: v.name || null, barcode: null, costPrice: v.costPrice, price: v.price,
        weightGram: null, isActive: true, initialStock: v.id ? null : v.initialStock,
      })),
    }
    try {
      if (form.id) await api(`/products/${form.id}`, { method: 'PUT', body })
      else await api('/products', { method: 'POST', body })
      toast.push('ok', form.id ? 'Đã lưu sản phẩm' : 'Đã thêm sản phẩm')
      setForm(null); await load()
    } catch (err) { setError((err as Error).message) }
  }

  const [syncing, setSyncing] = useState(false)
  async function syncImages() {
    setSyncing(true)
    try {
      const r = await api<{ products: number; added: number; removed: number; missingFolders: string[] }>('/products/sync-images', { method: 'POST' })
      const miss = r.missingFolders.length ? `, không thấy thư mục: ${r.missingFolders.join(', ')}` : ''
      toast.push(r.missingFolders.length ? 'err' : 'ok', `Đã quét ${r.products} sản phẩm: thêm ${r.added}, bỏ ${r.removed} ảnh${miss}`)
      await load()
    } catch (e) { toast.push('err', (e as Error).message) }
    finally { setSyncing(false) }
  }

  async function archive(p: Product) {
    if (!confirm(`Lưu trữ sản phẩm "${p.name}"? Sản phẩm sẽ bị ẩn khỏi danh sách và website.`)) return
    try { await api(`/products/${p.id}`, { method: 'DELETE' }); toast.push('ok', 'Đã lưu trữ sản phẩm'); await load() }
    catch (e) { toast.push('err', (e as Error).message) }
  }

  const setVariant = (i: number, patch: Partial<VariantForm>) =>
    setForm((f) => (f ? { ...f, variants: f.variants.map((v, idx) => (idx === i ? { ...v, ...patch } : v)) } : f))

  function applyBulk() {
    setForm((f) => !f ? f : {
      ...f,
      variants: f.variants.map((v) => ({
        ...v,
        costPrice: bulk.cost !== '' ? Number(bulk.cost) : v.costPrice,
        price: bulk.price !== '' ? Number(bulk.price) : v.price,
        initialStock: bulk.stock !== '' && !v.id ? Number(bulk.stock) : v.initialStock,
      })),
    })
    toast.push('ok', 'Đã áp dụng cho tất cả biến thể')
  }

  return (
    <>
      <PageHeader title="Sản phẩm" subtitle="Quản lý sản phẩm, biến thể và giá bán">
        <button className="btn" onClick={syncImages} disabled={syncing} title="Quét lại thư mục backend/uploads/products để cập nhật ảnh">
          <Icon name="refresh" size={16} />{syncing ? 'Đang quét...' : 'Đồng bộ ảnh'}
        </button>
        <button className="btn primary" onClick={() => openForm(emptyForm())}><Icon name="plus" size={16} />Thêm sản phẩm</button>
      </PageHeader>

      <div className="toolbar">
        <div className="seg" role="tablist" aria-label="Trạng thái">
          {TABS.map((t) => (
            <button key={t.v} role="tab" aria-selected={status === t.v} className={status === t.v ? 'on' : ''}
              onClick={() => { setStatus(t.v); setPage(1) }}>{t.l}</button>
          ))}
        </div>
        <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1) }} aria-label="Lọc theo danh mục">
          <option value="">Tất cả danh mục</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="search">
          <Icon name="search" size={16} />
          <input placeholder="Tìm theo tên hoặc SKU" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        </label>
      </div>

      {error && !form && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}

      <section className="card flush">
        <div className="table-wrap">
          <table className="products">
            <thead>
              <tr><th>Sản phẩm</th><th>Biến thể</th><th className="r">Giá bán</th><th className="r">Tồn kho</th><th>Trạng thái</th><th className="actions-col" /></tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="muted center">Đang tải...</td></tr>}
              {!loading && data.items.length === 0 && (
                <tr><td colSpan={6} className="empty"><Icon name="package" size={28} /><p>{q || status || categoryId ? 'Không có sản phẩm nào khớp bộ lọc.' : 'Chưa có sản phẩm nào. Bấm "Thêm sản phẩm" để bắt đầu.'}</p></td></tr>
              )}
              {data.items.map((p) => {
                const stock = p.variants.reduce((s, v) => s + v.stock, 0)
                return (
                  <tr key={p.id}>
                    <td>
                      <div className="pcell">
                        <div className="thumb">{p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" /> : <Icon name="image" size={20} />}</div>
                        <div className="pinfo">
                          <div className="pname" title={p.name}>{p.name}</div>
                          <div className="muted small">{p.categoryName ?? 'Chưa phân loại'}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>{p.variants.length > 1 ? `${p.variants.length} biến thể` : p.variants[0]?.sku ?? '-'}</div>
                      {p.variants.length > 1 && <div className="muted small">{p.variants[0].sku} ...</div>}
                    </td>
                    <td className="r nowrap">{priceRange(p)}</td>
                    <td className="r">{stock === 0 ? <span className="badge danger">Hết hàng</span> : fmtNum(stock)}</td>
                    <td>
                      <span className={`badge ${PRODUCT_TONE[p.status] ?? 'neutral'}`}>{PRODUCT_STATUS[p.status] ?? p.status}</span>
                      {p.isPublishedWeb && p.status === 'active' && <span className="badge brand">Trên web</span>}
                    </td>
                    <td className="actions-col">
                      <button className="icon-btn" title="Sửa" aria-label={`Sửa ${p.name}`} onClick={() => edit(p)}><Icon name="edit" /></button>
                      <button className="icon-btn danger" title="Lưu trữ" aria-label={`Lưu trữ ${p.name}`} onClick={() => archive(p)}><Icon name="archive" /></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
      </section>

      {form && (
        <Modal title={form.id ? 'Sửa sản phẩm' : 'Thêm sản phẩm'} onClose={() => setForm(null)} size="lg"
          footer={<>
            {error && <div className="alert err grow" role="alert"><Icon name="alert" size={16} />{error}</div>}
            <button type="button" className="btn" onClick={() => setForm(null)}>Hủy</button>
            <button className="btn primary" form="product-form">Lưu sản phẩm</button>
          </>}>
          <form id="product-form" onSubmit={save} className="form">
            <label className="field"><span>Tên sản phẩm</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
            </label>
            <div className="grid3">
              <label className="field"><span>Danh mục</span>
                <select value={form.categoryId ?? ''} onChange={(e) => setForm({ ...form, categoryId: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Chưa phân loại</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="field"><span>Thương hiệu</span>
                <input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
              </label>
              <label className="field"><span>Trạng thái</span>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="draft">Nháp</option><option value="active">Đang bán</option>
                </select>
              </label>
            </div>
            <label className="field"><span>Mô tả</span>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
            <div className="grid2-form">
              <label className="field"><span>Thư mục ảnh (trong backend/uploads/products)</span>
                <input value={form.imageFolder} placeholder="vd: product1" onChange={(e) => setForm({ ...form, imageFolder: e.target.value })} />
              </label>
              <label className="field"><span>Tên các nhóm lựa chọn (cách nhau bằng dấu /)</span>
                <input value={form.optionNames} placeholder="vd: Lỗ / Màu sắc" onChange={(e) => setForm({ ...form, optionNames: e.target.value })} />
              </label>
            </div>
            <label className="check"><input type="checkbox" checked={form.isPublishedWeb} onChange={(e) => setForm({ ...form, isPublishedWeb: e.target.checked })} />Hiển thị trên website bán hàng</label>

            <div className="section-head">
              <h3>Biến thể và giá ({form.variants.length})</h3>
              <button type="button" className="btn sm" onClick={() => setForm({ ...form, variants: [...form.variants, emptyVariant()] })}><Icon name="plus" size={14} />Thêm biến thể</button>
            </div>

            {form.variants.length > 4 && (
              <div className="bulk">
                <span>Điền nhanh cho tất cả:</span>
                <input type="number" min={0} placeholder="Giá vốn" value={bulk.cost} onChange={(e) => setBulk({ ...bulk, cost: e.target.value })} aria-label="Giá vốn chung" />
                <input type="number" min={0} placeholder="Giá bán" value={bulk.price} onChange={(e) => setBulk({ ...bulk, price: e.target.value })} aria-label="Giá bán chung" />
                <input type="number" min={0} placeholder="Tồn đầu" value={bulk.stock} onChange={(e) => setBulk({ ...bulk, stock: e.target.value })} aria-label="Tồn đầu chung" />
                <button type="button" className="btn sm" onClick={applyBulk} disabled={!bulk.cost && !bulk.price && !bulk.stock}>Áp dụng</button>
              </div>
            )}

            <div className="var-scroll">
              <table className="variants">
                <thead><tr><th>Mã SKU</th><th>Tên biến thể</th><th>Giá vốn</th><th>Giá bán</th><th>{form.id ? 'Tồn kho' : 'Tồn đầu'}</th><th /></tr></thead>
                <tbody>
                  {form.variants.map((v, i) => (
                    <tr key={v.id ?? `new-${i}`}>
                      <td><input value={v.sku} placeholder="vd: SP09-DEN" onChange={(e) => setVariant(i, { sku: e.target.value })} required aria-label="Mã SKU" /></td>
                      <td><input value={v.name} placeholder="vd: Đen / 2cm" onChange={(e) => setVariant(i, { name: e.target.value })} aria-label="Tên biến thể" /></td>
                      <td><input type="number" min={0} value={v.costPrice} onChange={(e) => setVariant(i, { costPrice: Number(e.target.value) })} aria-label="Giá vốn" /></td>
                      <td><input type="number" min={0} value={v.price} onChange={(e) => setVariant(i, { price: Number(e.target.value) })} aria-label="Giá bán" /></td>
                      <td>
                        {v.id ? <span className="muted" title="Điều chỉnh ở mục Tồn kho">{v.stock}</span>
                          : <input type="number" min={0} value={v.initialStock} onChange={(e) => setVariant(i, { initialStock: Number(e.target.value) })} aria-label="Tồn đầu" />}
                      </td>
                      <td>
                        {form.variants.length > 1 && (
                          <button type="button" className="icon-btn danger" aria-label="Xóa biến thể" title="Xóa biến thể"
                            onClick={() => setForm({ ...form, variants: form.variants.filter((_, idx) => idx !== i) })}><Icon name="x" size={16} /></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small">Biến thể đã có đơn hàng sẽ không bị xóa hẳn mà chuyển sang ngừng bán. Tồn kho của biến thể đã có chỉnh ở mục Tồn kho.</p>
          </form>
        </Modal>
      )}
    </>
  )
}
