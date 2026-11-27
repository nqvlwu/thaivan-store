import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import { useBanners } from '../../banners'
import Icon from '../../components/Icon'
import type { IconName } from '../../components/Icon'
import Pager from '../../components/Pager'
import ProductCard from '../../components/ProductCard'
import { DefaultHero, HeroCarousel, PromoTiles, TrustBar, VoucherCards } from '../../components/Promo'
import SectionHead from '../../components/SectionHead'
import type { Paged, StoreCard, StoreCategory, StoreVoucher } from '../../types'

const PAGE_SIZE = 12
const TILE_ICONS: IconName[] = ['package', 'folder', 'orders', 'tag']

export default function StoreHome() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const cat = params.get('cat') ?? ''
  const sort = params.get('sort') ?? ''
  const page = Number(params.get('page') ?? 1) || 1
  const filtered = !!q || !!cat || page > 1

  const banners = useBanners()
  const [cats, setCats] = useState<StoreCategory[]>([])
  const [vouchers, setVouchers] = useState<StoreVoucher[]>([])
  const [best, setBest] = useState<StoreCard[]>([])
  const [data, setData] = useState<Paged<StoreCard> | null>(null)
  const [error, setError] = useState('')

  useEffect(() => { document.title = 'Cơ Khí Thái Vạn' }, [])
  useEffect(() => { api<StoreCategory[]>('/store/categories').then(setCats).catch(() => undefined) }, [])
  useEffect(() => {
    api<StoreVoucher[]>('/store/vouchers').then(setVouchers).catch(() => undefined)
    api<StoreCard[]>('/store/best-sellers').then(setBest).catch(() => undefined)
  }, [])

  useEffect(() => {
    const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
    if (q) qs.set('q', q)
    if (cat) qs.set('categoryId', cat)
    if (sort) qs.set('sort', sort)
    let cancelled = false
    setData(null)
    api<Paged<StoreCard>>(`/store/products?${qs}`)
      .then((r) => { if (!cancelled) { setData(r); setError('') } })
      .catch((e: Error) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [q, cat, sort, page])

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    if (!('page' in patch)) next.delete('page')
    setParams(next)
  }

  const heroes = banners?.filter((b) => b.placement === 'hero') ?? []
  const promos = banners?.filter((b) => b.placement === 'promo') ?? []
  const catName = cats.find((c) => String(c.id) === cat)?.name
  const title = q ? 'Kết quả tìm kiếm' : catName ?? 'Tất cả sản phẩm'

  return (
    <>
      {!filtered && (
        <>
          {banners !== null && (heroes.length > 0 ? <HeroCarousel slides={heroes} /> : <DefaultHero />)}
          <TrustBar />
          <PromoTiles items={promos} />
          <VoucherCards vouchers={vouchers} />

          {cats.length > 0 && (
            <section aria-label="Danh mục sản phẩm">
              <SectionHead title="Danh mục sản phẩm" hint="Chọn nhóm sản phẩm bạn quan tâm" />
              <div className="cat-tiles">
                {cats.map((c, i) => (
                  <button key={c.id} type="button" className={`cat-tile t${i % 4}`} onClick={() => update({ cat: String(c.id) })}>
                    <span className="ct-ic"><Icon name={TILE_ICONS[i % TILE_ICONS.length]} size={22} /></span>
                    <span className="ct-name">{c.name}</span>
                    <span className="ct-count">{c.productCount} sản phẩm</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {best.length > 0 && (
            <section aria-label="Sản phẩm bán chạy">
              <SectionHead title="Sản phẩm bán chạy" hint="Được khách mua nhiều nhất" />
              <div className="pgrid best-grid">{best.slice(0, 4).map((p) => <ProductCard key={p.id} p={p} badge="Bán chạy" />)}</div>
            </section>
          )}
        </>
      )}

      <SectionHead title={title} hint={data ? `${data.total} sản phẩm` : undefined} />

      <div className="shop-bar">
        <div className="chips" role="group" aria-label="Danh mục">
          <button className={'cat-chip' + (!cat ? ' on' : '')} onClick={() => update({ cat: null })}>Tất cả</button>
          {cats.map((c) => (
            <button key={c.id} className={'cat-chip' + (cat === String(c.id) ? ' on' : '')} onClick={() => update({ cat: String(c.id) })}>
              {c.name}
            </button>
          ))}
        </div>
        <select value={sort} onChange={(e) => update({ sort: e.target.value || null })} aria-label="Sắp xếp">
          <option value="">Mới nhất</option>
          <option value="price_asc">Giá thấp đến cao</option>
          <option value="price_desc">Giá cao đến thấp</option>
        </select>
      </div>

      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}

      {data && data.items.length === 0 && (
        <div className="store-empty"><Icon name="search" size={32} /><p>Không tìm thấy sản phẩm phù hợp.</p>
          <button className="btn" onClick={() => setParams(new URLSearchParams())}>Xem tất cả sản phẩm</button></div>
      )}

      {!data && !error && (
        <div className="pgrid" aria-busy="true" aria-label="Đang tải sản phẩm">
          {Array.from({ length: 10 }, (_, i) => (
            <div className="pcard skel" key={i}><div className="pcard-img" /><div className="pcard-body"><i /><i /><i /></div></div>
          ))}
        </div>
      )}

      <div className="pgrid">
        {data?.items.map((p) => <ProductCard key={p.id} p={p} />)}
      </div>

      {data && data.total > PAGE_SIZE && (
        <div className="store-pager"><Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={(n) => update({ page: n > 1 ? String(n) : null })} /></div>
      )}
    </>
  )
}
