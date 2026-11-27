import { useEffect, useState } from 'react'
import { api } from './api'
import type { ShippingOptions, ShippingProvince, ShippingZone } from './types'

export const HCM = 'TP. Hồ Chí Minh'

/** Tải danh sách tỉnh/thành và bảng phí (luôn lấy mới để phí hiển thị đúng với bảng giá hiện tại) */
export function useShippingOptions() {
  const [opts, setOpts] = useState<ShippingOptions | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let on = true
    api<ShippingOptions>('/store/shipping/options')
      .then((o) => { if (on) setOpts(o) })
      .catch((e: Error) => { if (on) setError(e.message) })
    return () => { on = false }
  }, [])
  return { opts, error }
}

/** TP.HCM đứng đầu, các tỉnh còn lại xếp theo vần */
export const sortProvinces = (list: ShippingProvince[]) =>
  [...list].sort((a, b) => (a.region === 'HCM' ? -1 : b.region === 'HCM' ? 1 : a.name.localeCompare(b.name, 'vi')))

/** Khu vực tính phí và mức phí cho một địa chỉ */
export function zoneOf(opts: ShippingOptions | null, province: string, hcmArea: string): { region?: string; zone?: ShippingZone } {
  const region = opts?.provinces.find((p) => p.name === province)?.region
  const code = region === 'HCM' ? (hcmArea === 'outer' ? 'HCM_NGOAI' : hcmArea === 'inner' ? 'HCM_NOI' : null) : region ?? null
  return { region, zone: opts?.zones.find((z) => z.code === code) }
}

export function formatAddress(a: { addressLine: string; province: string; hcmArea: string | null }) {
  const area = a.province === HCM ? (a.hcmArea === 'outer' ? ' (ngoại thành)' : a.hcmArea === 'inner' ? ' (nội thành)' : '') : ''
  return `${a.addressLine}, ${a.province}${area}`
}
