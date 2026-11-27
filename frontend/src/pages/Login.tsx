import { useState } from 'react'
import type { FormEvent, SyntheticEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, getToken, getUser, roleHome, saveSession } from '../api'
import Brand from '../components/Brand'
import Icon from '../components/Icon'
import NutArt from '../components/NutArt'
import { showNotice } from '../notice'
import SocialLogin from '../components/SocialLogin'

/** Chỉ cho phép quay lại trang nội bộ (tránh bị lừa chuyển sang trang lạ) */
const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : null)

export default function Login() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  // vừa đăng xuất: hai ô để trống, trình duyệt không tự điền lúc mở trang (ô đang khóa chỉ-đọc).
  // Bấm vào ô thì mở khóa và trình duyệt vẫn hiện danh sách tài khoản đã lưu để bạn tự chọn.
  const fromLogout = !!(useLocation().state as { loggedOut?: boolean } | null)?.loggedOut
  const [unlocked, setUnlocked] = useState(!fromLogout)
  const unlock = (e: SyntheticEvent<HTMLInputElement>) => { e.currentTarget.readOnly = false; setUnlocked(true) }
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // nhân viên vào khu quản lý, khách quay lại trang đang xem
  const dest = (role: string) => (roleHome(role) === '/admin' ? '/admin' : next ?? '/')

  const welcome = () => {
    const u = getUser()
    showNotice({ title: 'Đăng nhập thành công', text: `Xin chào, ${u?.fullName || u?.username || 'bạn'}` })
  }

  const existing = getUser()
  if (getToken() && existing) return <Navigate to={dest(existing.role)} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const r = await api<{ token: string; username: string; fullName: string | null; role: string }>('/auth/login', {
        method: 'POST', body: { username, password },
      })
      saveSession(r.token, { username: r.username, fullName: r.fullName, role: r.role })
      welcome()
      nav(dest(r.role), { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally { setBusy(false) }
  }

  return (
    <div className="auth">
      <section className="auth-art">
        <Brand tone="red" />
        <NutArt className="auth-nut" />
        <div className="auth-art-copy">
          <h2>Phụ kiện và chăm sóc xe máy</h2>
          <p>Khung biển số inox, hóa chất vệ sinh và bảo dưỡng xe.</p>
        </div>
      </section>

      <section className="auth-form">
        <div className="auth-card">
          <div>
            <h1>Đăng nhập</h1>
            <p className="muted" style={{ marginTop: 4 }}>Chào mừng bạn đến với Cơ Khí Thái Vạn.</p>
          </div>

          <form className="auth-fields" onSubmit={submit}>
            <label className="field">
              <span>Tên đăng nhập</span>
              <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username"
                autoFocus={!fromLogout} readOnly={!unlocked} onPointerDown={unlock} onFocus={unlock} required />
            </label>
            <label className="field">
              <span>Mật khẩu</span>
              <div className="input-wrap">
                <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password" readOnly={!unlocked} onPointerDown={unlock} onFocus={unlock} required />
                <button type="button" className="icon-btn" onClick={() => setShow(!show)}
                  aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                  <Icon name={show ? 'eyeOff' : 'eye'} />
                </button>
              </div>
            </label>
            {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
            <button className="btn primary block" disabled={busy}>{busy ? 'Đang đăng nhập...' : 'Đăng nhập'}</button>
          </form>

          <SocialLogin label="hoặc đăng nhập bằng" onDone={(role) => { welcome(); nav(dest(role), { replace: true }) }} />

          <p className="muted center">
            Chưa có tài khoản? <Link to={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}>Đăng ký</Link>
          </p>
          <p className="center small"><Link to="/" className="muted">Quay lại cửa hàng</Link></p>
        </div>
        <footer className="auth-foot">© 2026 Cơ Khí Thái Vạn</footer>
      </section>
    </div>
  )
}
