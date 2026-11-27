import type { StoreVoucher } from './types'

/** 50000 -> "50K", 1500000 -> "1,5tr" */
export function shortMoney(n: number) {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}tr`.replace('.', ',')
  if (n >= 1000) return `${Math.round(n / 1000)}K`
  return String(n)
}

/** Chữ ngắn gọn mô tả ưu đãi: "Giảm 10%", "Giảm 50K", "Giảm phí ship 15K" */
export function voucherLabel(v: Pick<StoreVoucher, 'type' | 'value'>) {
  if (v.type === 'percent') return `Giảm ${v.value}%`
  if (v.type === 'shipping') return `Giảm phí ship ${shortMoney(v.value)}`
  return `Giảm ${shortMoney(v.value)}`
}
