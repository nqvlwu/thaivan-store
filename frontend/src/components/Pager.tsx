import Icon from './Icon'

export default function Pager({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return (
    <div className="pager">
      <span className="muted">Hiển thị {from}-{to} trên {total}</span>
      <div className="pager-btns">
        <button className="icon-btn" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước"><Icon name="chevronLeft" /></button>
        <span className="pager-num">{page} / {pages}</span>
        <button className="icon-btn" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Trang sau"><Icon name="chevronRight" /></button>
      </div>
    </div>
  )
}
