import { useEffect, useState } from 'react'
import { api } from './api'
import type { StoreBanner } from './types'

let cache: { at: number; promise: Promise<StoreBanner[]> } | null = null

function loadBanners() {
  if (!cache || Date.now() - cache.at > 60_000) {
    cache = { at: Date.now(), promise: api<StoreBanner[]>('/store/banners').catch(() => [] as StoreBanner[]) }
  }
  return cache.promise
}

/** Banner quảng cáo đang chạy (null khi đang tải) */
export function useBanners() {
  const [banners, setBanners] = useState<StoreBanner[] | null>(null)
  useEffect(() => {
    let on = true
    void loadBanners().then((b) => { if (on) setBanners(b) })
    return () => { on = false }
  }, [])
  return banners
}
