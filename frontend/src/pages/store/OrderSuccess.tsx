import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { api, fmtMoney, getToken } from '../../api'
import CheckoutSteps from '../../components/CheckoutSteps'
import Icon from '../../components/Icon'
import PaymentPanel from '../../components/PaymentPanel'
import type { StorePaymentMethod } from '../../types'

export default function OrderSuccess() {
  const state = useLocation().state as {
    orderNumber?: string; total?: number; shippingFee?: number; discount?: number; voucherCode?: string | null; paymentMethod?: string | null
  } | null
  const [methods, setMethods] = useState<StorePaymentMethod[]>([])
  useEffect(() => { api<StorePaymentMethod[]>('/store/payment-methods').then(setMethods).catch(() => undefined) }, [])

  if (!state?.orderNumber) return <Navigate to="/" replace />
  const method = methods.find((m) => m.code === state.paymentMethod)
  const needsPayment = !!method && method.kind !== 'cod' && typeof state.total === 'number'

  return (
    <>
    <CheckoutSteps step={3} />
    <div className="success card">
      <Icon name="checkCircle" size={56} />
      <h1>Đặt hàng thành công</h1>
      <p>Mã đơn hàng của bạn: <strong>{state.orderNumber}</strong></p>
      {typeof state.total === 'number' && (
        <p>Tổng tiền: <strong>{fmtMoney(state.total)}</strong>{typeof state.shippingFee === 'number' ? ` (đã gồm phí vận chuyển ${fmtMoney(state.shippingFee)})` : ''}</p>
      )}
      {!!state.discount && state.discount > 0 && <p>Đã áp dụng mã <strong>{state.voucherCode}</strong>, giảm <strong>{fmtMoney(state.discount)}</strong>.</p>}
      {needsPayment && method && <PaymentPanel method={method} orderNumber={state.orderNumber} amount={state.total as number} />}
      <p className="muted">Cơ Khí Thái Vạn sẽ liên hệ với bạn qua số điện thoại đã cung cấp để xác nhận đơn hàng.</p>
      <div className="success-actions">
        <Link className="btn primary" to="/">Tiếp tục mua sắm</Link>
        {getToken() && <Link className="btn" to="/tai-khoan">Xem đơn hàng của tôi</Link>}
      </div>
    </div>
    </>
  )
}
