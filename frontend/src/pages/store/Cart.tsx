import { Link, useNavigate } from 'react-router-dom'
import { fmtMoney, getToken } from '../../api'
import { useCart, useCartLines } from '../../cart'
import CheckoutSteps from '../../components/CheckoutSteps'
import Icon from '../../components/Icon'
import RequireLogin from '../../components/RequireLogin'

/** Khách chưa đăng nhập chỉ được xem, vào giỏ hàng thì mời đăng nhập */
export default function Cart() {
  return getToken() ? <CartInner /> : <RequireLogin text="Vui lòng đăng nhập để xem giỏ hàng và đặt hàng." />
}

function CartInner() {
  const nav = useNavigate()
  const { setQty, remove, entries, toggle, setAllSelected } = useCart()
  const { lines, chosen, loading, error, subtotal, canCheckout } = useCartLines()
  const allOn = lines.length > 0 && chosen.length === lines.length

  if (entries.length === 0) {
    return (
      <div className="store-empty">
        <Icon name="cart" size={36} />
        <p>Giỏ hàng của bạn đang trống.</p>
        <Link className="btn primary" to="/">Tiếp tục mua sắm</Link>
      </div>
    )
  }

  return (
    <>
      <CheckoutSteps step={1} />
      <h1 className="store-title">Giỏ hàng</h1>
      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />Không tải được giỏ hàng: {error}</div>}
      {loading && lines.length === 0 && <p className="muted">Đang tải giỏ hàng...</p>}

      <div className="cart-layout">
        <section className="card">
          {lines.length > 0 && (
            <div className="cart-selectall">
              <label className="tick-row">
                <input type="checkbox" className="tick" checked={allOn} onChange={(e) => setAllSelected(e.target.checked)} />
                <span>Chọn tất cả ({lines.length})</span>
              </label>
              <span className="muted small">Tích chọn sản phẩm bạn muốn đặt hàng</span>
            </div>
          )}
          {lines.map((l) => (
            <div className={'cart-line' + (l.selected ? '' : ' off')} key={l.variantId}>
              <input type="checkbox" className="tick" checked={l.selected} onChange={() => toggle(l.variantId)}
                aria-label={`Chọn ${l.item.productName}${l.item.variantName ? ', ' + l.item.variantName : ''}`} />
              <Link to={`/san-pham/${l.item.slug}`} className="cart-img">
                {l.item.imageUrl ? <img src={l.item.imageUrl} alt="" /> : <Icon name="image" size={24} />}
              </Link>
              <div>
                <Link to={`/san-pham/${l.item.slug}`} className="cart-name">{l.item.productName}</Link>
                {l.item.variantName && <div className="muted small">{l.item.variantName}</div>}
                <div className="cart-meta">
                  <div className="qty">
                    <button type="button" aria-label="Giảm" disabled={l.quantity <= 1} onClick={() => setQty(l.variantId, l.quantity - 1)}><Icon name="minus" size={16} /></button>
                    <input type="number" min={1} value={l.quantity} aria-label="Số lượng"
                      onChange={(e) => setQty(l.variantId, Number(e.target.value) || 1)} />
                    <button type="button" aria-label="Tăng" disabled={l.quantity >= l.item.available} onClick={() => setQty(l.variantId, l.quantity + 1)}><Icon name="plus" size={16} /></button>
                  </div>
                  <button className="link-btn" onClick={() => remove(l.variantId)}>Xóa</button>
                </div>
                {!l.ok && (
                  <div className="stock-out small">
                    {l.item.available > 0 ? `Chỉ còn ${l.item.available} sản phẩm, vui lòng giảm số lượng.` : 'Sản phẩm đã hết hàng, vui lòng xóa khỏi giỏ.'}
                  </div>
                )}
              </div>
              <div className="cart-right">
                <strong>{fmtMoney(l.item.price * l.quantity)}</strong>
                {l.quantity > 1 && <div className="muted small">{fmtMoney(l.item.price)} / sản phẩm</div>}
              </div>
            </div>
          ))}
        </section>

        <aside className="card summary-card">
          <h3>Tóm tắt đơn hàng</h3>
          <div className="sum-row"><span>Đã chọn</span><span>{chosen.length} sản phẩm</span></div>
          <div className="sum-row"><span>Tạm tính</span><span>{fmtMoney(subtotal)}</span></div>
          <div className="sum-row muted"><span>Phí vận chuyển</span><span>Tính ở bước đặt hàng</span></div>
          <div className="sum-row sum-total"><span>Tổng cộng</span><span>{fmtMoney(subtotal)}</span></div>
          <button className="btn primary block" disabled={!canCheckout} onClick={() => nav('/thanh-toan')}>
            Tiến hành đặt hàng{chosen.length > 0 ? ` (${chosen.length})` : ''}
          </button>
          {chosen.length === 0 && lines.length > 0 && <p className="muted small center" style={{ marginTop: 8 }}>Hãy tích chọn sản phẩm bạn muốn đặt hàng.</p>}
          <Link className="btn block" style={{ marginTop: 10 }} to="/">Tiếp tục mua sắm</Link>
        </aside>
      </div>
    </>
  )
}
