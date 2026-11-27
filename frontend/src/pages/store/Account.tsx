import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api, fmtDateTime, fmtMoney, getToken, getUser, roleLabel } from '../../api'
import AddressBook from '../../components/AddressBook'
import Icon from '../../components/Icon'
import Modal from '../../components/Modal'
import PaymentPanel from '../../components/PaymentPanel'
import { paymentLabel } from '../../payment'
import { ORDER_STATUS, ORDER_TONE } from '../../types'
import type { MyOrder, StorePaymentMethod } from '../../types'

export default function Account() {
  const user = getToken() ? getUser() : null
  const [orders, setOrders] = useState<MyOrder[] | null>(null)
  const [error, setError] = useState('')
  const [methods, setMethods] = useState<StorePaymentMethod[]>([])
  const [paying, setPaying] = useState<MyOrder | null>(null)

  useEffect(() => { api<StorePaymentMethod[]>('/store/payment-methods').then(setMethods).catch(() => undefined) }, [])

  useEffect(() => {
    if (!user) return
    api<MyOrder[]>('/store/my-orders').then(setOrders).catch((e: Error) => setError(e.message))
  }, [user?.username]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return <Navigate to="/login" replace />

  return (
    <>
      <h1 className="store-title">Tài khoản của tôi</h1>
      <div className="card account-head">
        <span className="avatar big" aria-hidden="true">{(user.fullName || user.username).charAt(0).toUpperCase()}</span>
        <div>
          <strong>{user.fullName || user.username}</strong>
          <div className="muted small">{/^(g|fb)_/.test(user.username) ? roleLabel(user.role) : `${user.username} - ${roleLabel(user.role)}`}</div>
        </div>
      </div>

      <AddressBook />

      <h2 className="store-sub">Đơn hàng của tôi</h2>
      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
      {orders && orders.length === 0 && (
        <div className="store-empty"><Icon name="orders" size={32} /><p>Bạn chưa có đơn hàng nào.</p><Link className="btn primary" to="/">Mua sắm ngay</Link></div>
      )}
      {orders?.map((o) => {
        // đơn đang chờ thanh toán bằng chuyển khoản/ví: cho mở lại mã QR
        const payMethod = o.status === 'pending' ? methods.find((m) => m.code === o.paymentMethod && m.kind !== 'cod') : undefined
        return (
        <section className="card order-card" key={o.id}>
          <div className="order-head">
            <div><strong>{o.orderNumber}</strong><div className="muted small">{fmtDateTime(o.orderedAt)} - {paymentLabel(o.paymentMethod)}</div></div>
            <span className={`badge ${ORDER_TONE[o.status] ?? 'neutral'}`}>{ORDER_STATUS[o.status] ?? o.status}</span>
          </div>
          <ul className="order-items">
            {o.items.map((i, idx) => (
              <li key={idx}><span>{i.productName} <span className="muted">x{i.quantity}</span></span><span>{fmtMoney(i.lineTotal)}</span></li>
            ))}
          </ul>
          <div className="order-total"><span>Tổng cộng</span><strong>{fmtMoney(o.totalAmount)}</strong></div>
          {payMethod && <button className="btn primary sm" style={{ marginTop: 12 }} onClick={() => setPaying(o)}>Thanh toán bằng mã QR</button>}
        </section>
        )
      })}

      {paying && (
        <Modal title={`Thanh toán đơn ${paying.orderNumber}`} onClose={() => setPaying(null)} size="md">
          {methods.find((m) => m.code === paying.paymentMethod) && (
            <PaymentPanel method={methods.find((m) => m.code === paying.paymentMethod) as StorePaymentMethod} orderNumber={paying.orderNumber} amount={paying.totalAmount} />
          )}
        </Modal>
      )}
    </>
  )
}
