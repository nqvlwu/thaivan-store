import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from './api'
import type { StoreCartItem } from './types'

/** Giỏ hàng lưu trong trình duyệt (chỉ lưu mã biến thể + số lượng).
 *  Giá và tồn kho luôn lấy mới từ server, nên không thể sửa giá ở phía khách. */
interface Entry { variantId: number; quantity: number; selected?: boolean }   // selected: tích chọn để đặt hàng (mặc định có)
interface CartApi {
  entries: Entry[]
  count: number
  add: (variantId: number, qty: number) => void
  setQty: (variantId: number, qty: number) => void
  remove: (variantId: number) => void
  removeMany: (variantIds: number[]) => void
  toggle: (variantId: number) => void
  setAllSelected: (on: boolean) => void
  buyNow: (variantId: number, qty: number) => void
  clear: () => void
}

const KEY = 'shop_cart'
const read = (): Entry[] => {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as Entry[]) : []
    return Array.isArray(list) ? list.filter((e) => e && e.variantId > 0 && e.quantity > 0) : []
  } catch { return [] }
}

const Ctx = createContext<CartApi | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>(read)
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(entries)) } catch { /* bỏ qua nếu trình duyệt chặn lưu */ }
  }, [entries])

  const add = useCallback((variantId: number, qty: number) =>
    setEntries((l) => l.some((e) => e.variantId === variantId)
      ? l.map((e) => (e.variantId === variantId ? { ...e, quantity: Math.min(100, e.quantity + qty), selected: true } : e))
      : [...l, { variantId, quantity: Math.min(100, qty), selected: true }]), [])
  const setQty = useCallback((variantId: number, qty: number) =>
    setEntries((l) => l.map((e) => (e.variantId === variantId ? { ...e, quantity: Math.max(1, Math.min(100, qty)) } : e))), [])
  const remove = useCallback((variantId: number) => setEntries((l) => l.filter((e) => e.variantId !== variantId)), [])
  const removeMany = useCallback((ids: number[]) => setEntries((l) => l.filter((e) => !ids.includes(e.variantId))), [])
  const toggle = useCallback((variantId: number) =>
    setEntries((l) => l.map((e) => (e.variantId === variantId ? { ...e, selected: e.selected === false } : e))), [])
  const setAllSelected = useCallback((on: boolean) => setEntries((l) => l.map((e) => ({ ...e, selected: on }))), [])
  // "Mua ngay": thêm sản phẩm vào giỏ và chỉ tích chọn riêng sản phẩm đó
  const buyNow = useCallback((variantId: number, qty: number) =>
    setEntries((l) => {
      const has = l.some((e) => e.variantId === variantId)
      const next = has
        ? l.map((e) => (e.variantId === variantId ? { ...e, quantity: Math.min(100, e.quantity + qty) } : e))
        : [...l, { variantId, quantity: Math.min(100, qty) }]
      return next.map((e) => ({ ...e, selected: e.variantId === variantId }))
    }), [])
  const clear = useCallback(() => setEntries([]), [])

  const value = useMemo<CartApi>(() => ({
    entries, count: entries.reduce((s, e) => s + e.quantity, 0), add, setQty, remove, removeMany, toggle, setAllSelected, buyNow, clear,
  }), [entries, add, setQty, remove, removeMany, toggle, setAllSelected, buyNow, clear])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useCart(): CartApi {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCart phải nằm trong CartProvider')
  return c
}

export interface CartLine { variantId: number; quantity: number; item: StoreCartItem; ok: boolean; selected: boolean }

/** Giỏ hàng kèm thông tin mới nhất (tên, giá, ảnh, còn hàng) từ server */
export function useCartLines() {
  const { entries, remove } = useCart()
  const [info, setInfo] = useState<Record<number, StoreCartItem>>({})
  const [loading, setLoading] = useState(entries.length > 0)
  const [error, setError] = useState('')
  const key = entries.map((e) => e.variantId).sort((a, b) => a - b).join(',')

  useEffect(() => {
    if (!key) { setInfo({}); setLoading(false); setError(''); return }
    let cancelled = false
    setLoading(true)
    api<StoreCartItem[]>(`/store/cart-items?ids=${key}`)
      .then((list) => {
        if (cancelled) return
        setError('')
        setInfo(Object.fromEntries(list.map((i) => [i.variantId, i])))
        // sản phẩm không còn bán thì tự bỏ khỏi giỏ
        const have = new Set(list.map((i) => i.variantId))
        key.split(',').map(Number).filter((id) => !have.has(id)).forEach(remove)
      })
      .catch((e: Error) => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [key, remove])

  const lines: CartLine[] = entries
    .filter((e) => info[e.variantId])
    .map((e) => ({ variantId: e.variantId, quantity: e.quantity, item: info[e.variantId], ok: info[e.variantId].available >= e.quantity, selected: e.selected !== false }))
  // chỉ các sản phẩm được tích chọn mới được tính tiền và đặt hàng
  const chosen = lines.filter((l) => l.selected)
  const subtotal = chosen.reduce((s, l) => s + l.item.price * l.quantity, 0)
  const canCheckout = chosen.length > 0 && chosen.every((l) => l.ok)
  return { lines, chosen, loading, error, subtotal, canCheckout }
}
