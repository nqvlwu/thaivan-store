import { Link } from 'react-router-dom'
import { fmtMoney } from '../api'
import type { StoreCard } from '../types'
import Icon from './Icon'

export function priceText(min: number, max: number) {
  return min === max ? fmtMoney(min) : `${fmtMoney(min)} - ${fmtMoney(max)}`
}

export default function ProductCard({ p, badge }: { p: StoreCard; badge?: string }) {
  return (
    <Link to={`/san-pham/${p.slug}`} className="pcard">
      <div className="pcard-img">
        {p.imageUrl ? <img src={p.imageUrl} alt={p.name} loading="lazy" /> : <Icon name="image" size={34} />}
        {!p.inStock ? <span className="soldout">Hết hàng</span> : badge ? <span className="pcard-badge">{badge}</span> : null}
      </div>
      <div className="pcard-body">
        {p.categoryName && <span className="pcard-cat">{p.categoryName}</span>}
        <h3 title={p.name}>{p.name}</h3>
        <div className="pcard-price">{priceText(p.minPrice, p.maxPrice)}</div>
      </div>
    </Link>
  )
}
