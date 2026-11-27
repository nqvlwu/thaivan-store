// Hình đai ốc lục giác (cùng họa tiết với trang đăng nhập)
const hex = (r: number) =>
  [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2
    return `${(300 + r * Math.cos(a)).toFixed(1)},${(300 + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')

export default function NutArt({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 600" aria-hidden="true">
      {[270, 225, 180].map((r) => <polygon key={r} points={hex(r)} />)}
      <circle cx="300" cy="300" r="72" />
      <circle cx="300" cy="300" r="50" />
    </svg>
  )
}
