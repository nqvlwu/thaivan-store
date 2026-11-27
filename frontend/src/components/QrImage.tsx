import { useEffect, useState } from 'react'
import { toDataURL } from 'qrcode'

/** Vẽ mã QR từ một chuỗi (ngay trên trình duyệt, không gửi dữ liệu ra ngoài) */
export default function QrImage({ text, size = 240, label }: { text: string; size?: number; label: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let on = true
    toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: size * 2 })
      .then((u) => { if (on) setSrc(u) })
      .catch(() => { if (on) setSrc('') })
    return () => { on = false }
  }, [text, size])
  return src
    ? <img className="qr-img" src={src} alt={label} width={size} height={size} />
    : <div className="qr-img qr-loading" style={{ width: size, height: size }} aria-hidden="true" />
}
