import '../payment.css'
import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { api, getUser, uploadFile } from '../api'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import PayBadge from '../components/PayBadge'
import QrImage from '../components/QrImage'
import { useToast } from '../components/Toast'
import { BANKS, buildVietQR } from '../payment'
import type { BankConfig, PaymentConfig, WalletConfig } from '../types'

type WalletKey = 'momo' | 'zalopay' | 'shopeepay'
const WALLETS: { key: WalletKey; code: string; name: string }[] = [
  { key: 'momo', code: 'MOMO', name: 'Ví MoMo' },
  { key: 'zalopay', code: 'ZALOPAY', name: 'Ví ZaloPay' },
  { key: 'shopeepay', code: 'SHOPEEPAY', name: 'Ví ShopeePay' },
]

export default function AdminPayments() {
  const toast = useToast()
  const canEdit = getUser()?.role === 'admin'
  const [cfg, setCfg] = useState<PaymentConfig | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState<WalletKey | null>(null)

  const load = useCallback(async () => {
    try { setCfg(await api<PaymentConfig>('/admin/payment-config')) } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { void load() }, [load])

  const setBank = (patch: Partial<BankConfig>) => setCfg((c) => (c ? { ...c, bank: { ...c.bank, ...patch } } : c))
  const setWallet = (key: WalletKey, patch: Partial<WalletConfig>) => setCfg((c) => (c ? { ...c, [key]: { ...c[key], ...patch } } : c))

  async function onQr(key: WalletKey, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(key); setError('')
    try { setWallet(key, { qrImageUrl: (await uploadFile<{ url: string }>('/admin/payment-config/upload-qr', file)).url }) }
    catch (err) { setError((err as Error).message) }
    finally { setUploading(null) }
  }

  async function save() {
    if (!cfg) return
    setBusy(true); setError('')
    try { await api('/admin/payment-config', { method: 'PUT', body: cfg }); toast.push('ok', 'Đã lưu cài đặt thanh toán'); await load() }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  if (!cfg) return <>{error ? <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div> : <p className="muted">Đang tải...</p>}</>

  const b = cfg.bank
  const knownBank = BANKS.find((x) => x.bin === b.bankBin)
  const bankSelect = knownBank ? knownBank.bin : b.bankBin || b.bankName ? 'other' : ''
  const bankQr = /^\d{6}$/.test(b.bankBin) && /^[A-Za-z0-9]{6,19}$/.test(b.accountNumber)
    ? buildVietQR({ bin: b.bankBin, account: b.accountNumber, amount: 10000, purpose: 'KIEM TRA' })
    : null

  return (
    <>
      <PageHeader title="Thanh toán" subtitle="Hình thức thanh toán khách chọn được khi đặt hàng trên website">
        {canEdit && <button className="btn primary" onClick={() => void save()} disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu cài đặt'}</button>}
      </PageHeader>
      {!canEdit && <div className="alert info" style={{ marginBottom: 16 }}><Icon name="alert" size={16} />Chỉ quản trị viên được thay đổi cài đặt thanh toán.</div>}
      {error && <div className="alert err" role="alert" style={{ marginBottom: 16 }}><Icon name="alert" size={16} />{error}</div>}

      <fieldset disabled={!canEdit} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <section className="card pay-admin-card">
          <div className="pay-admin-head">
            <PayBadge code="COD" /><h3 className="grow">Thanh toán khi nhận hàng (COD)</h3>
            <label className="check"><input type="checkbox" checked={cfg.codEnabled} onChange={(e) => setCfg({ ...cfg, codEnabled: e.target.checked })} />Đang bật</label>
          </div>
        </section>

        <section className="card pay-admin-card">
          <div className="pay-admin-head">
            <PayBadge code="BANK" /><h3 className="grow">Chuyển khoản ngân hàng (VietQR)</h3>
            <label className="check"><input type="checkbox" checked={b.enabled} onChange={(e) => setBank({ enabled: e.target.checked })} />Đang bật</label>
          </div>
          <p className="muted small" style={{ marginBottom: 12 }}>Sau khi khách đặt hàng, hệ thống tự tạo mã VietQR có sẵn số tiền và nội dung là mã đơn. Khách quét bằng ứng dụng ngân hàng để chuyển khoản.</p>
          <div className="form">
            <div className="grid2-form">
              <label className="field"><span>Ngân hàng</span>
                <select value={bankSelect} onChange={(e) => {
                  const v = e.target.value
                  if (v === 'other') setBank({ bankBin: '', bankName: '' })
                  else { const bank = BANKS.find((x) => x.bin === v); setBank({ bankBin: bank?.bin ?? '', bankName: bank?.name ?? '' }) }
                }}>
                  <option value="">Chọn ngân hàng</option>
                  {BANKS.map((x) => <option key={x.bin} value={x.bin}>{x.name}</option>)}
                  <option value="other">Ngân hàng khác (nhập mã BIN)</option>
                </select>
              </label>
              <label className="field"><span>Số tài khoản</span>
                <input value={b.accountNumber} onChange={(e) => setBank({ accountNumber: e.target.value })} inputMode="numeric" placeholder="vd: 0123456789" />
              </label>
            </div>
            {bankSelect === 'other' && (
              <div className="grid2-form">
                <label className="field"><span>Tên ngân hàng</span><input value={b.bankName} onChange={(e) => setBank({ bankName: e.target.value })} /></label>
                <label className="field"><span>Mã BIN (6 chữ số, tra trên trang của Ngân hàng Nhà nước)</span><input value={b.bankBin} onChange={(e) => setBank({ bankBin: e.target.value })} inputMode="numeric" maxLength={6} /></label>
              </div>
            )}
            <label className="field"><span>Tên chủ tài khoản (viết hoa không dấu, đúng như trên ngân hàng)</span>
              <input value={b.accountName} onChange={(e) => setBank({ accountName: e.target.value.toUpperCase() })} placeholder="vd: NGUYEN VAN A" />
            </label>
          </div>
          {bankQr && (
            <div className="pay-body" style={{ marginTop: 14, justifyContent: 'flex-start' }}>
              <div className="pay-qr"><QrImage text={bankQr} size={170} label="Mã VietQR thử" /></div>
              <div className="pay-info"><strong>Quét thử để kiểm tra</strong>
                <p className="muted small">Mở ứng dụng ngân hàng, quét mã này. Nếu hiện đúng tên chủ tài khoản, số tiền 10.000 ₫ và nội dung KIEM TRA thì cài đặt đã đúng. Đừng chuyển tiền thật nếu không cần.</p>
              </div>
            </div>
          )}
        </section>

        {WALLETS.map((w) => {
          const c = cfg[w.key]
          return (
            <section className="card pay-admin-card" key={w.key}>
              <div className="pay-admin-head">
                <PayBadge code={w.code} /><h3 className="grow">{w.name}</h3>
                <label className="check"><input type="checkbox" checked={c.enabled} onChange={(e) => setWallet(w.key, { enabled: e.target.checked })} />Đang bật</label>
              </div>
              <p className="muted small" style={{ marginBottom: 12 }}>Mở ứng dụng {w.name.replace('Ví ', '')}, vào mục nhận tiền / mã QR của tôi, lưu ảnh mã QR về máy rồi tải lên đây. Mã QR của ví thường không tự điền số tiền, khách sẽ tự nhập theo hướng dẫn hiện kèm.</p>
              <div className="form">
                <div className="grid2-form">
                  <label className="field"><span>Tên người nhận</span><input value={c.accountName} onChange={(e) => setWallet(w.key, { accountName: e.target.value })} /></label>
                  <label className="field"><span>Số điện thoại của ví</span><input value={c.phone} onChange={(e) => setWallet(w.key, { phone: e.target.value })} inputMode="tel" /></label>
                </div>
                <label className="field"><span>Ghi chú cho khách (không bắt buộc)</span>
                  <input value={c.note} onChange={(e) => setWallet(w.key, { note: e.target.value })} maxLength={300} placeholder="vd: Chuyển xong vui lòng chat với cửa hàng" />
                </label>
                <div className="field"><span>Ảnh mã QR</span>
                  <div className="pay-qr-admin">
                    <div className="thumb">{c.qrImageUrl ? <img src={c.qrImageUrl} alt={`Mã QR ${w.name}`} /> : <Icon name="image" size={28} />}</div>
                    <div>
                      <label className="btn sm" style={{ cursor: 'pointer' }}>
                        <Icon name="upload" size={14} />{uploading === w.key ? 'Đang tải lên...' : 'Chọn ảnh QR'}
                        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => void onQr(w.key, e)} disabled={!!uploading} />
                      </label>
                      {c.qrImageUrl && <button type="button" className="link-btn" style={{ marginLeft: 12 }} onClick={() => setWallet(w.key, { qrImageUrl: '', enabled: false })}>Bỏ ảnh</button>}
                      <p className="muted small" style={{ marginTop: 6 }}>JPG, PNG hoặc WebP, tối đa 4MB.</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )
        })}
      </fieldset>

      {canEdit && <div style={{ marginBottom: 24 }}><button className="btn primary" onClick={() => void save()} disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu cài đặt'}</button></div>}
      <div className="alert info"><Icon name="alert" size={16} />Hệ thống chưa tự biết khách đã chuyển tiền hay chưa. Khi thấy tiền về, nhân viên vào <strong>Đơn hàng</strong> và đổi trạng thái đơn sang "Đã thanh toán".</div>
    </>
  )
}
