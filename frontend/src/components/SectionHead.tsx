import type { ReactNode } from 'react'

/** Tiêu đề mục trên trang cửa hàng: thanh nhấn đỏ, tiêu đề, mô tả ngắn và liên kết bên phải */
export default function SectionHead({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="sec-head2">
      <div>
        <h2><span className="sec-bar" aria-hidden="true" />{title}</h2>
        {hint && <p className="muted small">{hint}</p>}
      </div>
      {action}
    </div>
  )
}
