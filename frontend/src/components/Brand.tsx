/** Logo chữ Cơ Khí Thái Vạn với biểu tượng đai ốc lục giác.
 *  tone: dark = đặt trên nền tối, red = đặt trên nền đỏ, ink = đặt trên nền sáng */
export default function Brand({ tone = 'dark' }: { tone?: 'dark' | 'red' | 'ink' }) {
  return (
    <div className={`brand brand-${tone}`}>
      <span className="brand-mark" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <polygon points="12 2.5 20.5 7.25 20.5 16.75 12 21.5 3.5 16.75 3.5 7.25" />
          <circle cx="12" cy="12" r="3.2" />
        </svg>
      </span>
      <span className="brand-text">
        <small>Cơ Khí</small>
        <strong>Thái Vạn</strong>
      </span>
    </div>
  )
}
