import { useEffect, useState } from 'react'
import type { StoreCard, StoreCategory } from '../types'

type Kind = 'none' | 'product' | 'category' | 'custom'

function parse(v: string): { kind: Kind; slug?: string; cat?: string } {
  if (!v) return { kind: 'none' }
  const p = v.match(/^\/san-pham\/([^/?#]+)$/)
  if (p) return { kind: 'product', slug: p[1] }
  const c = v.match(/^\/\?cat=(\d+)$/)
  if (c) return { kind: 'category', cat: c[1] }
  return { kind: 'custom' }
}

/** Chọn nơi mở ra khi khách bấm vào banner: một sản phẩm, một danh mục, hoặc đường dẫn khác */
export default function LinkPicker({ value, onChange, products, categories }: {
  value: string
  onChange: (v: string) => void
  products: StoreCard[]
  categories: StoreCategory[]
}) {
  const parsed = parse(value)
  const [kind, setKind] = useState<Kind>(parsed.kind)
  // liên kết được điền từ nơi khác (ví dụ chọn ảnh từ sản phẩm) thì đổi theo
  useEffect(() => { if (value) setKind(parse(value).kind) }, [value])

  return (
    <div className="field">
      <span>Khi khách bấm vào banner</span>
      <div className="grid2-form">
        <select value={kind} aria-label="Loại liên kết" onChange={(e) => { setKind(e.target.value as Kind); onChange('') }}>
          <option value="none">Không mở gì cả</option>
          <option value="product">Mở một sản phẩm</option>
          <option value="category">Mở một danh mục</option>
          <option value="custom">Mở đường dẫn khác</option>
        </select>

        {kind === 'product' && (
          <select value={parsed.slug ?? ''} aria-label="Sản phẩm" onChange={(e) => onChange(e.target.value ? `/san-pham/${e.target.value}` : '')}>
            <option value="">Chọn sản phẩm</option>
            {parsed.slug && !products.some((p) => p.slug === parsed.slug) && <option value={parsed.slug}>{parsed.slug} (không còn hiển thị)</option>}
            {products.map((p) => <option key={p.id} value={p.slug}>{p.name}</option>)}
          </select>
        )}
        {kind === 'category' && (
          <select value={parsed.cat ?? ''} aria-label="Danh mục" onChange={(e) => onChange(e.target.value ? `/?cat=${e.target.value}` : '')}>
            <option value="">Chọn danh mục</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        {kind === 'custom' && (
          <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="/gio-hang hoặc https://..." aria-label="Đường dẫn" />
        )}
        {kind === 'none' && <div />}
      </div>
    </div>
  )
}
