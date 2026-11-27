/** Thanh toán: danh sách ngân hàng, tạo chuỗi VietQR (chuẩn NAPAS/EMVCo) và tên hiển thị các hình thức thanh toán */

/** Mã BIN theo danh sách ngân hàng của Ngân hàng Nhà nước và các bộ thư viện VietQR công khai */
export interface Bank { name: string; bin: string }
export const BANKS: Bank[] = [
  { name: 'Vietcombank', bin: '970436' },
  { name: 'VietinBank', bin: '970415' },
  { name: 'BIDV', bin: '970418' },
  { name: 'Agribank', bin: '970405' },
  { name: 'Techcombank', bin: '970407' },
  { name: 'MB Bank', bin: '970422' },
  { name: 'ACB', bin: '970416' },
  { name: 'VPBank', bin: '970432' },
  { name: 'TPBank', bin: '970423' },
  { name: 'Sacombank', bin: '970403' },
  { name: 'HDBank', bin: '970437' },
  { name: 'VIB', bin: '970441' },
  { name: 'SHB', bin: '970443' },
  { name: 'Bac A Bank', bin: '970409' },
  { name: 'NCB', bin: '970419' },
]

const tlv = (tag: string, value: string) => tag + String(value.length).padStart(2, '0') + value

/** CRC16-CCITT (đa thức 0x1021, khởi tạo 0xFFFF), 4 ký tự hoa */
export function crc16(s: string) {
  let crc = 0xffff
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** Bỏ dấu tiếng Việt và ký tự lạ: nội dung chuyển khoản trong VietQR chỉ nên dùng ASCII */
export function toAscii(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\x20-\x7E]/g, '')
}

/** Chuỗi bên trong mã VietQR chuyển khoản đến tài khoản ngân hàng.
 *  Có số tiền thì là mã động (12), không có thì là mã tĩnh (11). Nội dung tối đa 25 ký tự. */
export function buildVietQR(o: { bin: string; account: string; amount?: number; purpose?: string }) {
  const beneficiary = tlv('00', o.bin) + tlv('01', o.account)
  const merchant = tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA')
  const amount = o.amount && o.amount > 0 ? String(Math.round(o.amount)) : ''
  const purpose = toAscii(o.purpose ?? '').slice(0, 25)
  let s = tlv('00', '01') + tlv('01', amount ? '12' : '11') + tlv('38', merchant) + tlv('53', '704')
  if (amount) s += tlv('54', amount)
  s += tlv('58', 'VN')
  if (purpose) s += tlv('62', tlv('08', purpose))
  s += '6304'
  return s + crc16(s)
}

export const PAYMENT_LABELS: Record<string, string> = {
  COD: 'Thanh toán khi nhận hàng (COD)',
  BANK: 'Chuyển khoản ngân hàng',
  MOMO: 'Ví MoMo',
  ZALOPAY: 'Ví ZaloPay',
  SHOPEEPAY: 'Ví ShopeePay',
  'Chuyển khoản': 'Chuyển khoản ngân hàng',   // đơn cũ
}

/** Tên hiển thị của hình thức thanh toán lưu trong đơn hàng */
export const paymentLabel = (code: string | null | undefined) => (code ? PAYMENT_LABELS[code] ?? code : 'Chưa rõ')
