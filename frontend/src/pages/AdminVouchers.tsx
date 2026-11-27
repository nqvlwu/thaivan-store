import '../promo.css'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, fmtMoney, getUser } from '../api'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { AdminVoucher } from '../types'
import { voucherLabel } from '../voucher'

interface Form {
  id?: number; code: string; description: string; type: 'percent' | 'fixed' | 'shipping'
  value: string; maxDiscount: string; minOrder: string; usageLimit: string; perUserLimit: string
  isPublic: boolean; isActive: boolean; startsAt: string; endsAt: string
}

const EMPTY: Form = {
  code: '', description: '', type: 'percent', value: '10', maxDiscount: '', minOrder: '0', usageLimit: '', perUserLimit: '1',
  isPublic: true, isActive: true, startsAt: '', endsAt: '',
}

const pad = (n: number) => String(n).padStart(2, '0')
const toLocal = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fromLocal = (s: string) => (s ? new Date(s).toISOString() : null)
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '')

function statusOf(v: AdminVoucher): { text: string; tone: string } {
  const now = Date.now()
  if (!v.isActive) return { text: 'Đã tắt', tone: 'neutral' }
  if (v.endsAt && new Date(v.endsAt).getTime() < now) return { text: 'Hết hạn', tone: 'danger' }
  if (v.startsAt && new Date(v.startsAt).getTime() > now) return { text: 'Chưa bắt đầu', tone: 'warn' }
  if (v.usageLimit != null && v.usedCount >= v.usageLimit) return { text: 'Hết lượt', tone: 'danger' }
  return { text: 'Đang chạy', tone: 'ok' }
}

export default function AdminVouchers() {
  const toast = useToast()
  const canEdit = getUser()?.role === 'admin'
  const [list, setList] = useState<AdminVoucher[] | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setList(await api<AdminVoucher[]>('/admin/vouchers')) } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { void load() }, [load])

  function edit(v: AdminVoucher) {
    setError('')
    setForm({
      id: v.id, code: v.code, description: v.description ?? '', type: v.type as Form['type'], value: String(v.value),
      maxDiscount: v.maxDiscount != null ? String(v.maxDiscount) : '', minOrder: String(v.minOrder),
      usageLimit: v.usageLimit != null ? String(v.usageLimit) : '', perUserLimit: String(v.perUserLimit),
      isPublic: v.isPublic, isActive: v.isActive, startsAt: toLocal(v.startsAt), endsAt: toLocal(v.endsAt),
    })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    const body = {
      code: form.code, description: form.description || null, type: form.type, value: Number(form.value),
      maxDiscount: form.type === 'percent' && form.maxDiscount !== '' ? Number(form.maxDiscount) : null,
      minOrder: Number(form.minOrder || 0), usageLimit: form.usageLimit !== '' ? Number(form.usageLimit) : null,
      perUserLimit: Number(form.perUserLimit || 0), isPublic: form.isPublic, isActive: form.isActive,
      startsAt: fromLocal(form.startsAt), endsAt: fromLocal(form.endsAt),
    }
    setBusy(true); setError('')
    try {
      if (form.id) await api(`/admin/vouchers/${form.id}`, { method: 'PUT', body })
      else await api('/admin/vouchers', { method: 'POST', body })
      toast.push('ok', form.id ? 'Đã lưu mã giảm giá' : 'Đã tạo mã giảm giá')
      setForm(null); await load()
    } catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  async function remove(v: AdminVoucher) {
    if (!confirm(`Xóa mã "${v.code}"?`)) return
    try { await api(`/admin/vouchers/${v.id}`, { method: 'DELETE' }); toast.push('ok', 'Đã xóa mã'); await load() }
    catch (e) { toast.push('err', (e as Error).message) }
  }

  return (
    <>
      <PageHeader title="Mã giảm giá" subtitle="Tạo mã để khách nhập khi đặt hàng trên website">
        {canEdit && <button className="btn primary" onClick={() => { setError(''); setForm({ ...EMPTY }) }}><Icon name="plus" size={16} />Tạo mã mới</button>}
      </PageHeader>
      {!canEdit && <div className="alert info" style={{ marginBottom: 16 }}><Icon name="alert" size={16} />Chỉ quản trị viên được tạo và sửa mã giảm giá.</div>}
      {error && !form && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}

      <section className="card flush">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Mã</th><th>Ưu đãi</th><th>Điều kiện</th><th className="r">Đã dùng</th><th>Thời gian</th><th>Trạng thái</th><th className="actions-col" /></tr></thead>
            <tbody>
              {list && list.length === 0 && (
                <tr><td colSpan={7} className="empty"><Icon name="tag" size={28} /><p>Chưa có mã giảm giá nào.{canEdit ? ' Bấm "Tạo mã mới" để bắt đầu.' : ''}</p></td></tr>
              )}
              {list?.map((v) => {
                const st = statusOf(v)
                return (
                  <tr key={v.id}>
                    <td>
                      <strong>{v.code}</strong>
                      <div className="muted small">{v.isPublic ? 'Hiện trên trang chủ' : 'Mã riêng (không hiện)'}</div>
                    </td>
                    <td>{voucherLabel(v)}{v.type === 'percent' && v.maxDiscount ? <div className="muted small">Tối đa {fmtMoney(v.maxDiscount)}</div> : null}</td>
                    <td className="small">
                      {v.minOrder > 0 ? `Đơn từ ${fmtMoney(v.minOrder)}` : 'Mọi đơn hàng'}
                      <div className="muted">{v.perUserLimit > 0 ? `Mỗi người ${v.perUserLimit} lần` : 'Không giới hạn mỗi người'}</div>
                    </td>
                    <td className="r">{v.usedCount}{v.usageLimit != null ? ` / ${v.usageLimit}` : ''}</td>
                    <td className="small">{v.startsAt || v.endsAt ? `${fmtDate(v.startsAt) || '...'} đến ${fmtDate(v.endsAt) || '...'}` : 'Không giới hạn'}</td>
                    <td><span className={`badge ${st.tone}`}>{st.text}</span></td>
                    <td className="actions-col">
                      {canEdit && (
                        <>
                          <button className="icon-btn" aria-label={`Sửa ${v.code}`} title="Sửa" onClick={() => edit(v)}><Icon name="edit" /></button>
                          <button className="icon-btn danger" aria-label={`Xóa ${v.code}`} title="Xóa" onClick={() => remove(v)}><Icon name="trash" /></button>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {form && (
        <Modal title={form.id ? 'Sửa mã giảm giá' : 'Tạo mã giảm giá'} onClose={() => setForm(null)} size="lg"
          footer={<>
            {error && <div className="alert err grow" role="alert"><Icon name="alert" size={16} />{error}</div>}
            <button type="button" className="btn" onClick={() => setForm(null)}>Hủy</button>
            <button className="btn primary" form="voucher-form" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu mã'}</button>
          </>}>
          <form id="voucher-form" className="form" onSubmit={save}>
            <div className="grid2-form">
              <label className="field"><span>Mã khách nhập <b className="req" aria-hidden="true">*</b></span>
                <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="vd: THAIVAN10" required autoFocus />
              </label>
              <label className="field"><span>Loại ưu đãi</span>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Form['type'] })}>
                  <option value="percent">Giảm theo %</option>
                  <option value="fixed">Giảm số tiền cố định</option>
                  <option value="shipping">Giảm phí vận chuyển</option>
                </select>
              </label>
            </div>
            <label className="field"><span>Mô tả (hiện cho khách)</span>
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="vd: Giảm 10% cho đơn đầu tiên" maxLength={300} />
            </label>
            <div className="grid3">
              <label className="field"><span>{form.type === 'percent' ? 'Giảm (%)' : 'Giảm (₫)'} <b className="req" aria-hidden="true">*</b></span>
                <input type="number" min={1} max={form.type === 'percent' ? 100 : undefined} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} required />
              </label>
              {form.type === 'percent' && (
                <label className="field"><span>Giảm tối đa (₫)</span>
                  <input type="number" min={0} value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} placeholder="Không giới hạn" />
                </label>
              )}
              <label className="field"><span>Đơn tối thiểu (₫)</span>
                <input type="number" min={0} value={form.minOrder} onChange={(e) => setForm({ ...form, minOrder: e.target.value })} />
              </label>
            </div>
            <div className="grid3">
              <label className="field"><span>Tổng số lượt dùng</span>
                <input type="number" min={1} value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} placeholder="Không giới hạn" />
              </label>
              <label className="field"><span>Số lần mỗi người được dùng</span>
                <input type="number" min={0} value={form.perUserLimit} onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })} />
              </label>
              <div />
            </div>
            <div className="grid2-form">
              <label className="field"><span>Bắt đầu (để trống = có hiệu lực ngay)</span>
                <input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
              </label>
              <label className="field"><span>Kết thúc (để trống = không hết hạn)</span>
                <input type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
              </label>
            </div>
            <label className="check"><input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />Hiện mã trên trang chủ và trang đặt hàng (bỏ tích nếu chỉ gửi mã riêng cho khách)</label>
            <label className="check"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Đang bật</label>
          </form>
        </Modal>
      )}
    </>
  )
}
