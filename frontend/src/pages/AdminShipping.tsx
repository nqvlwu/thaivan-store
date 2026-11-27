import '../shipping.css'
import { useCallback, useEffect, useState } from 'react'
import { api, fmtMoney, getUser } from '../api'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { ShippingProvince, ShippingZone } from '../types'

interface AdminData { zones: ShippingZone[]; provinces: ShippingProvince[] }

const regionOf = (zone: string) => (zone.startsWith('HCM') ? 'HCM' : zone)

export default function AdminShipping() {
  const toast = useToast()
  const canEdit = getUser()?.role === 'admin'
  const [data, setData] = useState<AdminData | null>(null)
  const [fees, setFees] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const d = await api<AdminData>('/admin/shipping')
      setData(d)
      setFees(Object.fromEntries(d.zones.map((z) => [z.code, String(z.fee)])))
    } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function save(z: ShippingZone) {
    const fee = Number(fees[z.code])
    if (!Number.isFinite(fee) || fee < 0) { toast.push('err', 'Phí không hợp lệ'); return }
    setSaving(z.code)
    try {
      await api(`/admin/shipping/zones/${z.code}`, { method: 'PUT', body: { fee } })
      toast.push('ok', `Đã lưu phí "${z.name}"`)
      await load()
    } catch (e) { toast.push('err', (e as Error).message) }
    finally { setSaving('') }
  }

  const provincesOf = (zone: string) => {
    const region = regionOf(zone)
    if (region === 'HCM') return 'TP. Hồ Chí Minh (khách chọn nội thành hoặc ngoại thành khi đặt hàng)'
    return (data?.provinces ?? []).filter((p) => p.region === region).map((p) => p.name).join(', ')
  }

  return (
    <>
      <PageHeader title="Phí vận chuyển" subtitle="Phí tính tự động cho khách đặt hàng trên website theo tỉnh/thành" />

      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
      <div className="alert info zone-note">
        <Icon name="alert" size={16} />
        <span>Nhân viên vẫn sửa được phí của từng đơn trong chi tiết đơn hàng (khi đơn chưa giao), ví dụ với hàng nặng hoặc giao đặc biệt.{!canEdit && ' Chỉ quản trị viên được sửa bảng giá bên dưới.'}</span>
      </div>

      <section className="card flush">
        <div className="table-wrap">
          <table className="zone-table">
            <thead><tr><th>Khu vực</th><th>Gồm các tỉnh/thành</th><th className="r">Phí vận chuyển</th></tr></thead>
            <tbody>
              {data?.zones.map((z) => (
                <tr key={z.code}>
                  <td><strong>{z.name}</strong></td>
                  <td><div className="zone-provinces">{provincesOf(z.code)}</div></td>
                  <td>
                    <div className="zone-fee">
                      <input type="number" min={0} step={1000} value={fees[z.code] ?? ''} disabled={!canEdit}
                        onChange={(e) => setFees({ ...fees, [z.code]: e.target.value })} aria-label={`Phí ${z.name}`} />
                      <span className="muted">₫</span>
                      {canEdit && (
                        <button className="btn sm primary" disabled={saving === z.code || Number(fees[z.code]) === z.fee} onClick={() => save(z)}>
                          {saving === z.code ? 'Đang lưu...' : 'Lưu'}
                        </button>
                      )}
                    </div>
                    <div className="muted small r" style={{ marginTop: 4 }}>Đang áp dụng: {fmtMoney(z.fee)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
