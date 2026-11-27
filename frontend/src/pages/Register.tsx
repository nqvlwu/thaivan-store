import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api, getToken, getUser, roleHome, saveSession } from '../api'
import Brand from '../components/Brand'
import Icon from '../components/Icon'
import NutArt from '../components/NutArt'
import { showNotice } from '../notice'
import SocialLogin from '../components/SocialLogin'

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : null)

export default function Register() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const dest = (role: string) => (roleHome(role) === '/admin' ? '/admin' : next ?? '/')
  const existing = getUser()
  if (getToken() && existing) return <Navigate to={dest(existing.role)} replace />

  const lenOk = password.length >= 8
  const matchOk = confirm.length > 0 && password === confirm

  async function submit(e: FormEvent) {
    e.preventDefault()
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 9 || digits.length > 11) { setError('Số điện thoại không hợp lệ (9-11 chữ số)'); return }
    if (!lenOk) { setError('Mật khẩu phải từ 8 ký tự'); return }
    if (!matchOk) { setError('Mật khẩu nhập lại chưa khớp'); return }
    setBusy(true); setError('')
    try {
      const r = await api<{ token: string; username: string; fullName: string | null; role: string }>('/auth/register', {
        method: 'POST', body: { fullName, username, phone, email: email || null, password },
      })
      saveSession(r.token, { username: r.username, fullName: r.fullName, role: r.role })
      showNotice({ title: 'Đăng ký thành công', text: `Chào mừng ${r.fullName || r.username} đến với Cơ Khí Thái Vạn` })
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
            <h1>Tạo tài khoản</h1>
            <p className="muted" style={{ marginTop: 4 }}>Để theo dõi đơn hàng và đặt hàng nhanh hơn.</p>
          </div>

          <form className="auth-fields" onSubmit={submit}>
            <p className="muted small">Các mục có dấu <b className="req" aria-hidden="true">*</b> là bắt buộc.</p>
            <label className="field"><span>Họ và tên <b className="req" aria-hidden="true">*</b></span>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" autoFocus required />
            </label>
            <label className="field"><span>Tên đăng nhập <b className="req" aria-hidden="true">*</b></span>
              <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username"
                placeholder="chữ thường không dấu, số" required />
            </label>
            <div className="grid2-form">
              <label className="field"><span>Số điện thoại <b className="req" aria-hidden="true">*</b></span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" required />
              </label>
              <label className="field"><span>Email</span>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </label>
            </div>
            <label className="field"><span>Mật khẩu <b className="req" aria-hidden="true">*</b></span>
              <div className="input-wrap">
                <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password" required />
                <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                  <Icon name={show ? 'eyeOff' : 'eye'} />
                </button>
              </div>
              <span className={'hint' + (lenOk ? ' ok' : '')}>{lenOk ? 'Đủ 8 ký tự trở lên' : 'Cần từ 8 ký tự trở lên'}</span>
            </label>
            <label className="field"><span>Nhập lại mật khẩu <b className="req" aria-hidden="true">*</b></span>
              <input type={show ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
              {confirm.length > 0 && <span className={'hint' + (matchOk ? ' ok' : ' bad')}>{matchOk ? 'Mật khẩu khớp' : 'Mật khẩu chưa khớp'}</span>}
            </label>
            {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
            <button className="btn primary block" disabled={busy}>{busy ? 'Đang tạo tài khoản...' : 'Đăng ký'}</button>
          </form>

          <SocialLogin label="hoặc đăng ký nhanh bằng" onDone={(role) => {
            const u = getUser()
            showNotice({ title: 'Đăng nhập thành công', text: `Xin chào, ${u?.fullName || u?.username || 'bạn'}` })
            nav(dest(role), { replace: true })
          }} />

          <p className="muted center">
            Đã có tài khoản? <Link to={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}>Đăng nhập</Link>
          </p>
        </div>
        <footer className="auth-foot">© 2026 Cơ Khí Thái Vạn</footer>
      </section>
    </div>
  )
}
