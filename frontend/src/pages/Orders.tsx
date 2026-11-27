import { useCallback, useEffect, useState } from 'react'
import { paymentLabel } from '../payment'
import type { FormEvent } from 'react'
import { api, fmtDateTime, fmtMoney } from '../api'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import Pager from '../components/Pager'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import { ORDER_STATUS, ORDER_TONE } from '../types'
import type { Channel, InventoryRow, OrderDetail, OrderRow, Paged } from '../types'

interface Line { text: string; variantId: number | null; quantity: number }

export default function Orders() {
  const toast = useToast()
  const [data, setData] = useState<Paged<OrderRow>>({ items: [], total: 0, page: 1, pageSize: 20 })
  const [channels, setChannels] = useState<Channel[]>([])
  const [channel, setChannel] = useState('')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<OrderDetail | null>(null)
  const [creating, setCreating] = useState(false)
  const [shipEdit, setShipEdit] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (channel) qs.set('channel', channel)
      if (status) qs.set('status', status)
      if (q) qs.set('q', q)
      setData(await api<Paged<OrderRow>>(`/orders?${qs}`))
      setError('')
    } catch (e) { setError((e as Error).message) }
    finally { setLoading(false) }
  }, [channel, status, q, page])

  useEffect(() => { const t = setTimeout(() => void load(), 250); return () => clearTimeout(t) }, [load])
  useEffect(() => { api<Channel[]>('/channels').then(setChannels).catch(() => undefined) }, [])

  async function open(id: number) {
    setShipEdit(null)
    try { setDetail(await api<OrderDetail>(`/orders/${id}`)) } catch (e) { toast.push('err', (e as Error).message) }
  }

  async function changeStatus(id: number, s: string) {
    try {
      await api(`/orders/${id}/status`, { method: 'PUT', body: { status: s } })
      toast.push('ok', `Đã chuyển đơn sang "${ORDER_STATUS[s]}"`)
      await open(id); await load()
    } catch (e) { toast.push('err', (e as Error).message) }
  }

  async function saveShipping() {
    if (!detail || shipEdit === null) return
    const fee = Number(shipEdit)
    if (!Number.isFinite(fee) || fee < 0) { toast.push('err', 'Phí vận chuyển không hợp lệ'); return }
    try {
      await api(`/orders/${detail.id}/shipping`, { method: 'PUT', body: { shippingFee: fee } })
      toast.push('ok', 'Đã cập nhật phí vận chuyển')
      await open(detail.id); await load()
    } catch (e) { toast.push('err', (e as Error).message) }
  }

  return (
    <>
      <PageHeader title="Đơn hàng" subtitle="Đơn từ website và các sàn thương mại điện tử">
        <button className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} />Tạo đơn website</button>
      </PageHeader>

      <div className="toolbar">
        <select value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1) }} aria-label="Lọc theo kênh">
          <option value="">Tất cả kênh</option>
          {channels.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="Lọc theo trạng thái">
          <option value="">Tất cả trạng thái</option>
          {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="search">
          <Icon name="search" size={16} />
          <input placeholder="Tìm theo mã đơn hoặc tên người mua" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        </label>
      </div>

      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}

      <section className="card flush">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Mã đơn</th><th>Kênh</th><th>Người mua</th><th>Thời gian</th><th className="r">Sản phẩm</th><th className="r">Tổng tiền</th><th>Trạng thái</th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={7} className="muted center">Đang tải...</td></tr>}
              {!loading && data.items.length === 0 && (
                <tr><td colSpan={7} className="empty"><Icon name="orders" size={28} /><p>{q || channel || status ? 'Không có đơn hàng nào khớp bộ lọc.' : 'Chưa có đơn hàng nào. Bấm "Tạo đơn website" để tạo đơn đầu tiên.'}</p></td></tr>
              )}
              {data.items.map((o) => (
                <tr key={o.id} className="click" tabIndex={0} onClick={() => open(o.id)} onKeyDown={(e) => { if (e.key === 'Enter') void open(o.id) }}>
                  <td><strong>{o.orderNumber}</strong></td>
                  <td><span className={`chip ch-${o.channelCode}`}>{o.channelName}</span></td>
                  <td>{o.buyerName ?? <span className="muted">Không rõ</span>}</td>
                  <td className="nowrap">{fmtDateTime(o.orderedAt)}</td>
                  <td className="r">{o.itemCount}</td>
                  <td className="r nowrap"><strong>{fmtMoney(o.totalAmount)}</strong></td>
                  <td><span className={`badge ${ORDER_TONE[o.status] ?? 'neutral'}`}>{ORDER_STATUS[o.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
      </section>

      {detail && (
        <Modal title={`Đơn ${detail.orderNumber}`} onClose={() => setDetail(null)} size="lg"
          footer={<>
            <label className="inline">Trạng thái đơn
              <select value={detail.status} onChange={(e) => changeStatus(detail.id, e.target.value)}>
                {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <span className="muted small grow">Hủy hoặc hoàn đơn website sẽ tự trả hàng về kho.</span>
            <button className="btn" onClick={() => setDetail(null)}>Đóng</button>
          </>}>
          <div className="info-grid">
            <div><span className="muted">Kênh bán</span><div><span className={`chip ch-${detail.channelCode}`}>{detail.channelName}</span></div></div>
            <div><span className="muted">Thời gian đặt</span><div>{fmtDateTime(detail.orderedAt)}</div></div>
            <div><span className="muted">Thanh toán</span><div>{paymentLabel(detail.paymentMethod)}</div></div>
            <div><span className="muted">Trạng thái</span><div><span className={`badge ${ORDER_TONE[detail.status] ?? 'neutral'}`}>{ORDER_STATUS[detail.status]}</span></div></div>
            <div><span className="muted">Người mua</span><div>{detail.buyerName ?? 'Không rõ'}{detail.buyerPhone ? `, ${detail.buyerPhone}` : ''}</div></div>
            <div><span className="muted">Địa chỉ giao hàng</span><div>{detail.shippingAddress ?? 'Chưa có'}</div></div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Sản phẩm</th><th>Mã SKU</th><th className="r">SL</th><th className="r">Đơn giá</th><th className="r">Thành tiền</th></tr></thead>
              <tbody>
                {detail.items.map((i) => (
                  <tr key={i.id}><td>{i.productName}</td><td>{i.sku}</td><td className="r">{i.quantity}</td><td className="r nowrap">{fmtMoney(i.unitPrice)}</td><td className="r nowrap">{fmtMoney(i.lineTotal)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="totals">
            <div><dt>Tạm tính</dt><dd>{fmtMoney(detail.subtotal)}</dd></div>
            <div><dt>Giảm giá{detail.voucherCode ? ` (mã ${detail.voucherCode})` : ''}</dt><dd>-{fmtMoney(detail.sellerDiscount)}</dd></div>
            <div>
              <dt>Phí vận chuyển</dt>
              <dd>
                {shipEdit === null ? (
                  <>
                    {fmtMoney(detail.shippingFee)}
                    {['pending', 'paid', 'processing'].includes(detail.status) && (
                      <button className="link-btn" style={{ marginLeft: 10 }} onClick={() => setShipEdit(String(detail.shippingFee))}>Sửa</button>
                    )}
                  </>
                ) : (
                  <span className="ship-edit">
                    <input type="number" min={0} step={1000} value={shipEdit} onChange={(e) => setShipEdit(e.target.value)} aria-label="Phí vận chuyển" autoFocus />
                    <button className="btn sm primary" onClick={saveShipping}>Lưu</button>
                    <button className="btn sm" onClick={() => setShipEdit(null)}>Hủy</button>
                  </span>
                )}
              </dd>
            </div>
            <div className="grand"><dt>Tổng cộng</dt><dd>{fmtMoney(detail.totalAmount)}</dd></div>
          </dl>
        </Modal>
      )}

      {creating && <CreateOrder onClose={() => setCreating(false)} onCreated={(n) => { setCreating(false); toast.push('ok', `Đã tạo đơn ${n}`); void load() }} />}
    </>
  )
}

const labelOf = (v: InventoryRow) =>
  `${v.sku} - ${v.productName}${v.variantName ? ` (${v.variantName})` : ''} - còn ${v.onHand - v.reserved}`

function CreateOrder({ onClose, onCreated }: { onClose: () => void; onCreated: (orderNumber: string) => void }) {
  const [variants, setVariants] = useState<InventoryRow[]>([])
  const [buyerName, setBuyerName] = useState('')
  const [buyerPhone, setBuyerPhone] = useState('')
  const [address, setAddress] = useState('')
  const [shippingFee, setShippingFee] = useState(0)
  const [discount, setDiscount] = useState(0)
  const [payment, setPayment] = useState('COD')
  const [lines, setLines] = useState<Line[]>([{ text: '', variantId: null, quantity: 1 }])
  const [error, setError] = useState('')

  useEffect(() => { api<InventoryRow[]>('/inventory').then(setVariants).catch((e: Error) => setError(e.message)) }, [])

  const priceOf = (l: Line) => variants.find((v) => v.variantId === l.variantId)?.price ?? 0
  const subtotal = lines.reduce((s, l) => s + priceOf(l) * l.quantity, 0)
  const total = Math.max(0, subtotal - discount + shippingFee)

  const setLine = (i: number, patch: Partial<Line>) => setLines(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)))
  const pick = (i: number, text: string) => {
    const hit = variants.find((v) => labelOf(v) === text)
    setLine(i, { text, variantId: hit ? hit.variantId : null })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (lines.some((l) => l.variantId === null)) { setError('Hãy chọn sản phẩm từ danh sách gợi ý ở mọi dòng (gõ mã SKU hoặc tên rồi bấm vào gợi ý).'); return }
    const items = lines.map((l) => ({ variantId: l.variantId as number, quantity: l.quantity, unitPrice: null }))
    try {
      const r = await api<{ id: number; orderNumber: string }>('/orders', {
        method: 'POST',
        body: { buyerName, buyerPhone: buyerPhone || null, shippingAddress: address || null, shippingFee, discount, paymentMethod: payment, items },
      })
      onCreated(r.orderNumber)
    } catch (err) { setError((err as Error).message) }
  }

  return (
    <Modal title="Tạo đơn hàng website" onClose={onClose} size="lg"
      footer={<>
        {error && <div className="alert err grow" role="alert"><Icon name="alert" size={16} />{error}</div>}
        <div className="foot-total"><span className="muted">Tổng cộng</span><strong>{fmtMoney(total)}</strong></div>
        <button type="button" className="btn" onClick={onClose}>Hủy</button>
        <button className="btn primary" form="order-form">Tạo đơn</button>
      </>}>
      <form id="order-form" onSubmit={submit} className="form">
        <div className="grid3">
          <label className="field"><span>Tên người mua</span><input value={buyerName} onChange={(e) => setBuyerName(e.target.value)} required autoFocus /></label>
          <label className="field"><span>Số điện thoại</span><input value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} inputMode="tel" /></label>
          <label className="field"><span>Thanh toán</span>
            <select value={payment} onChange={(e) => setPayment(e.target.value)}><option>COD</option><option>Chuyển khoản</option><option>Tiền mặt</option></select>
          </label>
        </div>
        <label className="field"><span>Địa chỉ giao hàng</span><input value={address} onChange={(e) => setAddress(e.target.value)} /></label>

        <div className="section-head">
          <h3>Sản phẩm</h3>
          <button type="button" className="btn sm" onClick={() => setLines([...lines, { text: '', variantId: null, quantity: 1 }])}><Icon name="plus" size={14} />Thêm dòng</button>
        </div>
        <datalist id="variant-options">{variants.map((v) => <option key={v.variantId} value={labelOf(v)} />)}</datalist>
        {lines.map((l, i) => (
          <div className="order-line" key={i}>
            <input list="variant-options" value={l.text} onChange={(e) => pick(i, e.target.value)} placeholder="Gõ mã SKU hoặc tên sản phẩm"
              className={l.variantId ? 'ok' : ''} aria-label="Sản phẩm" />
            <input type="number" min={1} value={l.quantity} onChange={(e) => setLine(i, { quantity: Math.max(1, Number(e.target.value)) })} aria-label="Số lượng" />
            <span className="line-total">{l.variantId ? fmtMoney(priceOf(l) * l.quantity) : '-'}</span>
            {lines.length > 1
              ? <button type="button" className="icon-btn danger" aria-label="Xóa dòng" onClick={() => setLines(lines.filter((_, idx) => idx !== i))}><Icon name="x" size={16} /></button>
              : <span />}
          </div>
        ))}

        <div className="grid3">
          <label className="field"><span>Giảm giá (₫)</span><input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></label>
          <label className="field"><span>Phí vận chuyển (₫)</span><input type="number" min={0} value={shippingFee} onChange={(e) => setShippingFee(Number(e.target.value))} /></label>
          <div className="field"><span>Tạm tính</span><div className="static">{fmtMoney(subtotal)}</div></div>
        </div>
      </form>
    </Modal>
  )
}
