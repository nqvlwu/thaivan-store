import '../../shipping.css'
import '../../promo.css'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { api, fmtMoney, getToken, getUser } from '../../api'
import { useCart, useCartLines } from '../../cart'
import AddressFields, { emptyAddress } from '../../components/AddressFields'
import type { AddressValue } from '../../components/AddressFields'
import CheckoutSteps from '../../components/CheckoutSteps'
import Icon from '../../components/Icon'
import RequireLogin from '../../components/RequireLogin'
import PayBadge from '../../components/PayBadge'
import { formatAddress, sortProvinces, useShippingOptions, zoneOf } from '../../shippingOptions'
import type { Address, StorePaymentMethod, StoreVoucher, VoucherQuote } from '../../types'
import { voucherLabel } from '../../voucher'

const PROVINCE_KEY = 'ship_province'
const PAY_HINT: Record<string, string> = {
  cod: 'Trả tiền mặt cho người giao hàng',
  bank: 'Hiện mã VietQR ngay sau khi đặt hàng, số tiền và nội dung điền sẵn',
  wallet: 'Hiện mã QR ngay sau khi đặt hàng',
}

interface Applied { code: string; discount: number; description: string | null }

/** Đặt hàng bắt buộc đăng nhập */
export default function Checkout() {
  return getToken() ? <CheckoutInner /> : <RequireLogin text="Vui lòng đăng nhập để đặt hàng." />
}

function CheckoutInner() {
  const nav = useNavigate()
  const { removeMany } = useCart()
  const { chosen: lines, loading, subtotal, canCheckout } = useCartLines()   // chỉ các sản phẩm đã tích chọn trong giỏ
  const user = getToken() ? getUser() : null
  const { opts, error: optsError } = useShippingOptions()
  const provinces = useMemo(() => sortProvinces(opts?.provinces ?? []), [opts])

  // sổ địa chỉ của khách đã đăng nhập (khách vãng lai không có)
  const [addresses, setAddresses] = useState<Address[] | null>(user ? null : [])
  const [selected, setSelected] = useState<number | 'new'>('new')
  const [form, setForm] = useState<AddressValue>(() => emptyAddress(user?.fullName ?? '', localStorage.getItem(PROVINCE_KEY) ?? ''))
  const [saveNew, setSaveNew] = useState(true)
  const [note, setNote] = useState('')
  const [methods, setMethods] = useState<StorePaymentMethod[]>([])
  const [payment, setPayment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState(false)

  // mã giảm giá
  const [vcode, setVcode] = useState('')
  const [applied, setApplied] = useState<Applied | null>(null)
  const [vmsg, setVmsg] = useState('')
  const [vbusy, setVbusy] = useState(false)
  const [publicVouchers, setPublicVouchers] = useState<StoreVoucher[]>([])

  useEffect(() => {
    if (!user) return
    api<Address[]>('/store/addresses')
      .then((list) => {
        setAddresses(list)
        const def = list.find((a) => a.isDefault) ?? list[0]
        if (def) setSelected(def.id)
      })
      .catch(() => setAddresses([]))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { api<StoreVoucher[]>('/store/vouchers').then(setPublicVouchers).catch(() => undefined) }, [])

  // hình thức thanh toán cửa hàng đang bật (COD, chuyển khoản VietQR, MoMo, ZaloPay, ShopeePay)
  useEffect(() => {
    api<StorePaymentMethod[]>('/store/payment-methods')
      .then((list) => { setMethods(list); setPayment((p) => (list.some((m) => m.code === p) ? p : list[0]?.code ?? '')) })
      .catch(() => undefined)
  }, [])

  const saved = typeof selected === 'number' ? addresses?.find((a) => a.id === selected) : undefined
  const eff: AddressValue = saved
    ? { fullName: saved.fullName, phone: saved.phone, province: saved.province, hcmArea: saved.hcmArea ?? '', addressLine: saved.addressLine }
    : form
  const { region, zone } = zoneOf(opts, eff.province, eff.hcmArea)
  const shipping = zone?.fee ?? null
  const discount = applied?.discount ?? 0
  const total = Math.max(0, subtotal + (shipping ?? 0) - discount)
  const hcmArea = region === 'HCM' ? eff.hcmArea || null : null

  const quote = (code: string) =>
    api<VoucherQuote>('/store/vouchers/quote', {
      method: 'POST',
      body: {
        code, items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
        province: eff.province || null, hcmArea, phone: eff.phone || null,
      },
    })

  // đã áp mã: tính lại khi đổi giỏ hàng hoặc khu vực nhận (phí ship đổi thì mã giảm phí ship cũng đổi)
  const appliedCode = applied?.code
  useEffect(() => {
    if (!appliedCode) return
    let cancelled = false
    quote(appliedCode)
      .then((r) => {
        if (cancelled) return
        if (r.ok) setApplied((a) => (a ? { ...a, discount: r.discount } : a))
        else { setApplied(null); setVmsg(r.message ?? 'Mã giảm giá không còn áp dụng được') }
      })
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [appliedCode, subtotal, eff.province, eff.hcmArea]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!placed && !loading && lines.length === 0) return <Navigate to="/gio-hang" replace />

  async function applyVoucher(code: string) {
    if (!code.trim()) return
    setVbusy(true); setVmsg('')
    try {
      const r = await quote(code)
      if (r.ok && r.code) { setApplied({ code: r.code, discount: r.discount, description: r.description }); setVcode('') }
      else setVmsg(r.message ?? 'Mã giảm giá không hợp lệ')
    } catch (e) { setVmsg((e as Error).message) }
    finally { setVbusy(false) }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!canCheckout) { setError('Có sản phẩm không đủ hàng. Vui lòng quay lại giỏ hàng để điều chỉnh.'); return }
    if (!payment) { setError('Vui lòng chọn hình thức thanh toán.'); return }
    if (shipping === null) { setError(region === 'HCM' ? 'Vui lòng chọn nội thành hay ngoại thành TP.HCM.' : 'Vui lòng chọn tỉnh/thành phố nhận hàng.'); return }
    setBusy(true); setError('')
    try {
      const r = await api<{ orderNumber: string; total: number; shippingFee: number; discount: number; voucherCode: string | null; paymentMethod: string | null }>('/store/orders', {
        method: 'POST',
        body: {
          buyerName: eff.fullName, buyerPhone: eff.phone, address: eff.addressLine, note: note || null, paymentMethod: payment,
          province: eff.province, hcmArea, voucherCode: applied?.code ?? null,
          items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
        },
      })
      // khách chọn "lưu địa chỉ này": thêm vào sổ địa chỉ (không ảnh hưởng đơn nếu lưu lỗi)
      if (user && !saved && saveNew) {
        await api('/store/addresses', { method: 'POST', body: { ...eff, hcmArea, isDefault: (addresses?.length ?? 0) === 0 } }).catch(() => undefined)
      }
      localStorage.setItem(PROVINCE_KEY, eff.province)
      setPlaced(true)
      removeMany(lines.map((l) => l.variantId))   // chỉ bỏ các sản phẩm đã đặt, sản phẩm khác vẫn ở trong giỏ
      nav('/dat-hang-thanh-cong', {
        replace: true,
        state: { orderNumber: r.orderNumber, total: r.total, shippingFee: r.shippingFee, discount: r.discount, voucherCode: r.voucherCode, paymentMethod: r.paymentMethod },
      })
    } catch (err) {
      setError((err as Error).message)
    } finally { setBusy(false) }
  }

  return (
    <>
      <CheckoutSteps step={2} />
      <h1 className="store-title">Đặt hàng</h1>
      <div className="cart-layout">
        <form id="checkout-form" className="card form" onSubmit={submit}>
          <h3>Địa chỉ nhận hàng</h3>

          {user && addresses === null && <p className="muted">Đang tải địa chỉ đã lưu...</p>}

          {user && addresses && addresses.length > 0 && (
            <div className="addr-pick" role="radiogroup" aria-label="Chọn địa chỉ nhận hàng">
              {addresses.map((a) => (
                <label key={a.id} className={'radio-card' + (selected === a.id ? ' on' : '')}>
                  <input type="radio" name="addr" checked={selected === a.id} onChange={() => setSelected(a.id)} />
                  <span>
                    <strong>{a.fullName}</strong>, {a.phone}
                    {a.isDefault && <span className="badge default" style={{ marginLeft: 8 }}>Mặc định</span>}
                    <br /><span className="muted small">{formatAddress(a)}</span>
                  </span>
                </label>
              ))}
              <label className={'radio-card' + (selected === 'new' ? ' on' : '')}>
                <input type="radio" name="addr" checked={selected === 'new'} onChange={() => setSelected('new')} />
                <span><strong>Dùng địa chỉ khác</strong></span>
              </label>
              <p className="muted small">Thêm, sửa hoặc xóa địa chỉ trong <Link to="/tai-khoan">Tài khoản</Link>.</p>
            </div>
          )}

          {selected === 'new' && addresses !== null && (
            <>
              <AddressFields value={form} onChange={setForm} provinces={provinces} idPrefix="checkout" />
              {user && (
                <label className="check">
                  <input type="checkbox" checked={saveNew} onChange={(e) => setSaveNew(e.target.checked)} />
                  Lưu địa chỉ này vào sổ địa chỉ
                </label>
              )}
            </>
          )}

          <label className="field"><span>Ghi chú</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: giao giờ hành chính" />
          </label>

          <div className="fee-line" aria-live="polite">
            <span>Phí vận chuyển{zone ? ` (${zone.name})` : ''}</span>
            <strong>{shipping === null ? 'Chọn khu vực để xem phí' : fmtMoney(shipping)}</strong>
          </div>

          <h3>Mã giảm giá</h3>
          {applied ? (
            <div className="voucher-applied" aria-live="polite">
              <div><strong>{applied.code}</strong><div className="muted small">{applied.description || 'Đã áp dụng mã giảm giá'}</div></div>
              <div className="va-right">-{fmtMoney(applied.discount)}
                <button type="button" className="link-btn" onClick={() => { setApplied(null); setVmsg('') }}>Bỏ mã</button>
              </div>
            </div>
          ) : (
            <>
              <div className="voucher-input">
                <input value={vcode} onChange={(e) => setVcode(e.target.value)} placeholder="Nhập mã giảm giá" aria-label="Mã giảm giá"
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void applyVoucher(vcode) } }} />
                <button type="button" className="btn" disabled={vbusy || !vcode.trim()} onClick={() => void applyVoucher(vcode)}>
                  {vbusy ? 'Đang kiểm tra...' : 'Áp dụng'}
                </button>
              </div>
              {publicVouchers.length > 0 && (
                <div className="voucher-chips" aria-label="Mã giảm giá có thể dùng">
                  {publicVouchers.map((v) => (
                    <button type="button" key={v.code} className="chip-btn" onClick={() => void applyVoucher(v.code)}>
                      {v.code} <span className="muted small">{voucherLabel(v)}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {vmsg && <div className="hint bad" role="alert">{vmsg}</div>}

          <h3>Hình thức thanh toán</h3>
          <div className="radio-cards" role="radiogroup" aria-label="Hình thức thanh toán">
            {methods.length === 0 && <p className="muted small">Đang tải hình thức thanh toán...</p>}
            {methods.map((m) => (
              <label key={m.code} className={'radio-card pay-card' + (payment === m.code ? ' on' : '')}>
                <input type="radio" name="pay" checked={payment === m.code} onChange={() => setPayment(m.code)} />
                <PayBadge code={m.code} />
                <span><strong>{m.name}</strong><br /><span className="muted small">{PAY_HINT[m.kind] ?? ''}</span></span>
              </label>
            ))}
          </div>

          {(error || optsError) && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error || optsError}</div>}
        </form>

        <aside className="card summary-card">
          <h3>Đơn hàng của bạn</h3>
          {lines.map((l) => (
            <div className="mini-line" key={l.variantId}>
              <div className="mini-img">{l.item.imageUrl ? <img src={l.item.imageUrl} alt="" /> : <Icon name="image" size={18} />}</div>
              <div className="mini-info">
                <div className="clamp2">{l.item.productName}</div>
                {l.item.variantName && <div className="muted small">{l.item.variantName}</div>}
                <div className="muted small">Số lượng: {l.quantity}</div>
              </div>
              <strong>{fmtMoney(l.item.price * l.quantity)}</strong>
            </div>
          ))}
          <div className="sum-row"><span>Tạm tính</span><span>{fmtMoney(subtotal)}</span></div>
          <div className="sum-row"><span>Phí vận chuyển</span><span>{shipping === null ? 'Chưa chọn khu vực' : fmtMoney(shipping)}</span></div>
          {applied && <div className="sum-row" style={{ color: 'var(--green)' }}><span>Giảm giá ({applied.code})</span><span>-{fmtMoney(discount)}</span></div>}
          <div className="sum-row sum-total"><span>Tổng cộng</span><span>{fmtMoney(total)}</span></div>
          <button className="btn primary block" form="checkout-form" disabled={busy || !canCheckout || shipping === null || !payment}>
            {busy ? 'Đang gửi đơn...' : 'Đặt hàng'}
          </button>
          <Link className="btn block" style={{ marginTop: 10 }} to="/gio-hang">Quay lại giỏ hàng</Link>
        </aside>
      </div>
    </>
  )
}
