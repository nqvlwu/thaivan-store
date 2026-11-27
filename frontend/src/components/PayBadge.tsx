import '../payment.css'

const STYLE: Record<string, { bg: string; fg: string; text: string }> = {
  COD: { bg: '#E7F5EC', fg: '#1B7F43', text: 'COD' },
  BANK: { bg: '#E7EEFB', fg: '#1D4ED8', text: 'Bank\nQR' },
  MOMO: { bg: '#A50064', fg: '#FFFFFF', text: 'MoMo' },
  ZALOPAY: { bg: '#0068FF', fg: '#FFFFFF', text: 'Zalo\nPay' },
  SHOPEEPAY: { bg: '#EE4D2D', fg: '#FFFFFF', text: 'Shopee\nPay' },
}

/** Ô màu nhận diện hình thức thanh toán (chữ viết tắt, không dùng logo thương hiệu) */
export default function PayBadge({ code }: { code: string }) {
  const s = STYLE[code] ?? STYLE.COD
  return <span className="pay-badge" style={{ background: s.bg, color: s.fg }} aria-hidden="true">{s.text}</span>
}
