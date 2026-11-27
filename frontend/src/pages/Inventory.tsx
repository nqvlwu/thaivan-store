import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, fmtMoney, fmtNum } from '../api'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { InventoryRow } from '../types'

const LOW = 5

export default function Inventory() {
  const toast = useToast()
  const [rows, setRows] = useState<InventoryRow[]>([])
  const [q, setQ] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [adj, setAdj] = useState<{ row: InventoryRow; qty: number; reason: string; note: string } | null>(null)
  const [adjError, setAdjError] = useState('')

  const load = useCallback(async () => {
    try {
      setRows(await api<InventoryRow[]>(`/inventory?q=${encodeURIComponent(q)}${lowOnly ? `&maxQty=${LOW}` : ''}`))
      setError('')
    } catch (e) { setError((e as Error).message) }
    finally { setLoading(false) }
  }, [q, lowOnly])
  useEffect(() => { const t = setTimeout(() => void load(), 250); return () => clearTimeout(t) }, [load])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!adj) return
    setAdjError('')
    try {
      await api('/inventory/adjust', { method: 'POST', body: { variantId: adj.row.variantId, changeQty: adj.qty, reason: adj.reason, note: adj.note || null } })
      toast.push('ok', `Đã cập nhật tồn kho ${adj.row.sku}`)
      setAdj(null); await load()
    } catch (err) { setAdjError((err as Error).message) }
  }

  return (
    <>
      <PageHeader title="Tồn kho" subtitle="Số lượng hàng đang có theo từng mã SKU" />

      <div className="toolbar">
        <div className="seg" role="tablist" aria-label="Lọc tồn kho">
          <button role="tab" aria-selected={!lowOnly} className={!lowOnly ? 'on' : ''} onClick={() => setLowOnly(false)}>Tất cả</button>
          <button role="tab" aria-selected={lowOnly} className={lowOnly ? 'on' : ''} onClick={() => setLowOnly(true)}>Sắp hết (từ {LOW} trở xuống)</button>
        </div>
        <label className="search">
          <Icon name="search" size={16} />
          <input placeholder="Tìm theo tên hoặc SKU" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}

      <section className="card flush">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Mã SKU</th><th>Sản phẩm</th><th className="r">Giá bán</th><th className="r">Tồn kho</th><th className="r">Đang giữ</th><th className="actions-col" /></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="muted center">Đang tải...</td></tr>}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={6} className="empty"><Icon name="warehouse" size={28} /><p>{lowOnly ? 'Không có mặt hàng nào sắp hết.' : 'Không có dữ liệu tồn kho.'}</p></td></tr>
              )}
              {rows.map((r) => (
                <tr key={r.variantId}>
                  <td><strong>{r.sku}</strong></td>
                  <td>
                    <div className="clamp1" title={r.productName}>{r.productName}</div>
                    {r.variantName && <div className="muted small">{r.variantName}</div>}
                  </td>
                  <td className="r nowrap">{fmtMoney(r.price)}</td>
                  <td className="r">
                    {r.onHand === 0 ? <span className="badge danger">Hết hàng</span>
                      : r.onHand <= LOW ? <span className="badge warn">Còn {r.onHand}</span>
                      : fmtNum(r.onHand)}
                  </td>
                  <td className="r">{fmtNum(r.reserved)}</td>
                  <td className="actions-col">
                    <button className="btn sm" onClick={() => { setAdjError(''); setAdj({ row: r, qty: 0, reason: 'purchase', note: '' }) }}>Nhập / điều chỉnh</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {adj && (
        <Modal title="Điều chỉnh tồn kho" onClose={() => setAdj(null)} size="sm"
          footer={<><button type="button" className="btn" onClick={() => setAdj(null)}>Hủy</button><button className="btn primary" form="adjust-form" disabled={adj.qty === 0}>Lưu thay đổi</button></>}>
          <form id="adjust-form" onSubmit={submit} className="form">
            <div className="summary">
              <strong>{adj.row.sku}</strong>
              <span className="muted">{adj.row.productName}{adj.row.variantName ? ` - ${adj.row.variantName}` : ''}</span>
            </div>
            <label className="field"><span>Số lượng thay đổi (dương là nhập thêm, âm là trừ bớt)</span>
              <input type="number" value={adj.qty} onChange={(e) => setAdj({ ...adj, qty: Number(e.target.value) })} autoFocus />
            </label>
            <label className="field"><span>Lý do</span>
              <select value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })}>
                <option value="purchase">Nhập hàng</option><option value="adjustment">Kiểm kê, điều chỉnh</option><option value="return">Khách trả hàng</option>
              </select>
            </label>
            <label className="field"><span>Ghi chú</span>
              <input value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} />
            </label>
            <div className="stock-preview">
              <span>Hiện có <strong>{fmtNum(adj.row.onHand)}</strong></span>
              <span className="muted">sau khi lưu</span>
              <strong className={adj.row.onHand + adj.qty < 0 ? 'neg' : ''}>{fmtNum(adj.row.onHand + adj.qty)}</strong>
            </div>
            {adjError && <div className="alert err" role="alert"><Icon name="alert" size={16} />{adjError}</div>}
          </form>
        </Modal>
      )}
    </>
  )
}
