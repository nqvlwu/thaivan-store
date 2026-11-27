const TOKEN_KEY = 'shop_token'
const USER_KEY = 'shop_user'

export interface SessionUser { username: string; fullName: string | null; role: string }

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const getUser = (): SessionUser | null => {
  const raw = localStorage.getItem(USER_KEY)
  return raw ? (JSON.parse(raw) as SessionUser) : null
}
export const saveSession = (token: string, user: SessionUser) => {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}
export const clearSession = () => {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem('chat_token')   // không để người dùng sau đọc được cuộc chat trên máy dùng chung
}

/** Nhân viên và quản trị dùng khu quản lý; vai trò khác (khách hàng) về trang cửa hàng. */
export const isStaff = (u: SessionUser | null) => u?.role === 'admin' || u?.role === 'staff'
export const roleHome = (role?: string) => (role === 'admin' || role === 'staff' ? '/admin' : '/')
export const roleLabel = (role?: string) => (role === 'admin' ? 'Quản trị viên' : role === 'staff' ? 'Nhân viên' : 'Khách hàng')

export async function api<T>(path: string, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const token = getToken()
  const res = await fetch('/api' + path, {
    method: opts.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(opts.headers ?? {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })

  if (res.status === 401 && !path.startsWith('/auth/')) {
    clearSession()
    window.location.href = '/login'
    throw new Error('Phiên đăng nhập đã hết hạn')
  }
  if (!res.ok) {
    let msg = `Lỗi ${res.status}`
    try {
      const j = await res.json()
      msg = j.message || j.title || msg
      if (j.message && j.detail) msg += ` (Chi tiết: ${j.detail})`   // chỉ có khi backend chạy ở chế độ Development
    } catch { /* không có nội dung JSON */ }
    throw new Error(msg)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const fmtMoney = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' ₫'
export const fmtNum = (n: number) => new Intl.NumberFormat('vi-VN').format(n)
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Tải một file (ảnh) lên backend, trả về kết quả JSON */
export async function uploadFile<T>(path: string, file: File): Promise<T> {
  const token = getToken()
  const form = new FormData()
  form.append('file', file)
  const res = await fetch('/api' + path, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form })
  if (!res.ok) {
    let msg = `Lỗi ${res.status}`
    try { const j = await res.json(); msg = j.message || j.title || msg } catch { /* không có JSON */ }
    throw new Error(msg)
  }
  return (await res.json()) as T
}
