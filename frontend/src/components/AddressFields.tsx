import '../shipping.css'
import type { ShippingProvince } from '../types'

export interface AddressValue {
  fullName: string
  phone: string
  province: string
  hcmArea: '' | 'inner' | 'outer'
  addressLine: string
}

export const emptyAddress = (fullName = '', province = ''): AddressValue => ({ fullName, phone: '', province, hcmArea: '', addressLine: '' })

const REQ = <b className="req" aria-hidden="true">*</b>

/** Các ô nhập địa chỉ nhận hàng, dùng chung cho sổ địa chỉ và trang đặt hàng */
export default function AddressFields({ value, onChange, provinces, idPrefix }: {
  value: AddressValue
  onChange: (v: AddressValue) => void
  provinces: ShippingProvince[]
  idPrefix: string
}) {
  const isHcm = provinces.find((p) => p.name === value.province)?.region === 'HCM'
  const set = (patch: Partial<AddressValue>) => onChange({ ...value, ...patch })

  return (
    <>
      <div className="grid2-form">
        <label className="field"><span>Họ và tên người nhận {REQ}</span>
          <input value={value.fullName} onChange={(e) => set({ fullName: e.target.value })} autoComplete="name" required />
        </label>
        <label className="field"><span>Số điện thoại {REQ}</span>
          <input value={value.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" autoComplete="tel" required />
        </label>
      </div>

      <label className="field"><span>Tỉnh / Thành phố {REQ}</span>
        <select value={value.province} onChange={(e) => set({ province: e.target.value, hcmArea: '' })} required>
          <option value="">Chọn tỉnh/thành phố</option>
          {provinces.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
        </select>
      </label>

      {isHcm && (
        <div className="field" role="radiogroup" aria-label="Khu vực trong TP.HCM">
          <span>Khu vực trong TP.HCM {REQ}</span>
          <div className="area-cards">
            <label className={'radio-card' + (value.hcmArea === 'inner' ? ' on' : '')}>
              <input type="radio" name={`${idPrefix}-hcm`} checked={value.hcmArea === 'inner'} onChange={() => set({ hcmArea: 'inner' })} required />
              <span><strong>Nội thành</strong><br /><span className="muted small">Khu vực trung tâm, các quận nội đô</span></span>
            </label>
            <label className={'radio-card' + (value.hcmArea === 'outer' ? ' on' : '')}>
              <input type="radio" name={`${idPrefix}-hcm`} checked={value.hcmArea === 'outer'} onChange={() => set({ hcmArea: 'outer' })} required />
              <span><strong>Ngoại thành</strong><br /><span className="muted small">Củ Chi, Hóc Môn, Bình Chánh, Nhà Bè, Cần Giờ và các khu vực xa trung tâm</span></span>
            </label>
          </div>
        </div>
      )}

      <label className="field"><span>Địa chỉ cụ thể {REQ}</span>
        <textarea rows={2} value={value.addressLine} onChange={(e) => set({ addressLine: e.target.value })} autoComplete="street-address"
          placeholder="Số nhà, đường, phường/xã, quận/huyện" required />
      </label>
    </>
  )
}
