import { useEffect, useState } from 'react'
import { api } from './api'

/** Cấu hình công khai từ backend: Google Client ID, Facebook App ID, kênh liên hệ */
export interface SiteConfig {
  googleClientId: string | null
  facebookAppId: string | null
  zalo: string | null
  messenger: string | null
  hotline: string | null
  shopeeUrl?: string | null
  tiktokUrl?: string | null
  facebookUrl?: string | null
}

const EMPTY: SiteConfig = { googleClientId: null, facebookAppId: null, zalo: null, messenger: null, hotline: null }
let cache: Promise<SiteConfig> | null = null

export function getSiteConfig(): Promise<SiteConfig> {
  if (!cache) cache = api<SiteConfig>('/config/public').catch(() => EMPTY)
  return cache
}

export function useSiteConfig(): SiteConfig | null {
  const [cfg, setCfg] = useState<SiteConfig | null>(null)
  useEffect(() => {
    let on = true
    void getSiteConfig().then((c) => { if (on) setCfg(c) })
    return () => { on = false }
  }, [])
  return cfg
}
