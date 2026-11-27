import '../payment.css'
import { useState } from 'react'
import { fmtMoney } from '../api'
import { buildVietQR } from '../payment'
import type { StorePaymentMethod } from '../types'
import PayBadge from './PayBadge'
import QrImage from './QrImage'

function Row({ label, value, copy }: { label: string; value: string; copy?: boolean | string }) {
  const [done, setDone] = useState(false)
  async function doCopy() {
    try {
      await navigator.clipboard.writeText(typeof copy === 'string' ? copy : value)
      setDone(true)
      window.setTimeout(() => setDone(false), 1500)
    } catch { /* trình duyệt không cho sao chép */ }
  }
  return (
    <div className="pay-row">
      <span className="muted">{label}</span>
      <strong>{value}</strong>
      {copy ? <button type="button" className="link-btn" onClick={() => void doCopy()}>{done ? 'Đã sao chép' : 'Sao chép'}</button> : <span />}
    </div>
  )
}

/** Hướng dẫn thanh toán: mã QR kèm thông tin chuyển tiền. Ngân hàng: mã VietQR điền sẵn số tiền và nội dung. Ví: ảnh QR của cửa hàng. */
export default function PaymentPanel({ method, orderNumber, amount }: { method: StorePaymentMethod; orderNumber: string; amount: number }) {
  const bank = method.kind === 'bank' && method.bankBin && method.accountNumber
    ? buildVietQR({ bin: method.bankBin, account: method.accountNumber, amount, purpose: orderNumber })
    : null

  return (
    <section className="pay-panel" aria-label={`Thanh toán: ${method.name}`}>
      <div className="pay-head">
        <PayBadge code={method.code} />
        <div>
          <h3>{method.kind === 'bank' ? 'Thanh toán chuyển khoản' : `Thanh toán bằng ${method.name}`}</h3>
          <p className="muted small">
            {method.kind === 'bank'
              ? 'Mở ứng dụng ngân hàng, chọn quét mã QR. Số tiền và nội dung đã được điền sẵn.'
              : 'Mở ứng dụng, chọn quét mã QR, rồi nhập đúng số tiền và nội dung bên dưới.'}
          </p>
        </div>
      </div>

      <div className="pay-body">
        <div className="pay-qr">
          {bank
            ? <QrImage text={bank} size={230} label="Mã VietQR thanh toán" />
            : method.qrImageUrl ? <img className="qr-img" src={method.qrImageUrl} alt={`Mã QR ${method.name}`} width={230} height={230} /> : null}
        </div>
        <div className="pay-info">
          {method.kind === 'bank' ? (
            <>
              {method.bankName && <Row label="Ngân hàng" value={method.bankName} />}
              {method.accountName && <Row label="Chủ tài khoản" value={method.accountName} />}
              <Row label="Số tài khoản" value={method.accountNumber ?? ''} copy />
            </>
          ) : (
            <>
              {method.accountName && <Row label="Người nhận" value={method.accountName} />}
              {method.phone && <Row label="Số điện thoại" value={method.phone} copy />}
            </>
          )}
          <Row label="Số tiền" value={fmtMoney(amount)} copy={String(Math.round(amount))} />
          <Row label="Nội dung" value={orderNumber} copy />
        </div>
      </div>

      {method.note && <p className="pay-note">{method.note}</p>}
      <p className="muted small">Vui lòng giữ nguyên số tiền và nội dung để cửa hàng đối soát. Đơn hàng được xác nhận khi cửa hàng nhận được tiền; nếu đã thanh toán mà chưa được xác nhận, hãy chat với cửa hàng.</p>
    </section>
  )
}
