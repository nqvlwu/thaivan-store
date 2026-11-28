import '../social-chat.css'
import { useEffect, useRef, useState } from 'react'
import { api, saveSession } from '../api'
import { useSiteConfig } from '../siteConfig'
import Icon from './Icon'

interface LoginResult { token: string; username: string; fullName: string | null; role: string }

const loaders: Record<string, Promise<void>> = {}
function loadScript(src: string): Promise<void> {
  if (!loaders[src]) {
    loaders[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = src; s.async = true; s.defer = true
      s.onload = () => resolve()
      s.onerror = () => { delete loaders[src]; reject(new Error('Không tải được ' + src)) }
      document.head.appendChild(s)
    })
  }
  return loaders[src]
}

let fbPromise: Promise<void> | null = null
function loadFacebook(appId: string): Promise<void> {
  if (!fbPromise) {
    fbPromise = new Promise<void>((resolve, reject) => {
      window.fbAsyncInit = () => {
        window.FB.init({ appId, cookie: false, xfbml: false, version: 'v24.0' })
        resolve()
      }
      loadScript('https://connect.facebook.net/vi_VN/sdk.js').catch(e => { fbPromise = null; reject(e) })
    })
  }
  return fbPromise
}

/** Logo "G" của Google (theo hướng dẫn thương hiệu của Google) */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

/** Nút "Tiếp tục với Google / Facebook". Chỉ hiện nút nào đã được cấu hình ở backend (appsettings.json). */
export default function SocialLogin({ onDone, label = 'hoặc tiếp tục với' }: { onDone: (role: string) => void; label?: string }) {
  const cfg = useSiteConfig()
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const googleClient = useRef<any>(null)
  const [googleReady, setGoogleReady] = useState(false)
  const [fbReady, setFbReady] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function finish(path: string, body: unknown) {
    setBusy(true); setError('')
    try {
      const r = await api<LoginResult>(path, { method: 'POST', body })
      saveSession(r.token, { username: r.username, fullName: r.fullName, role: r.role })
      doneRef.current(r.role)
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  const finishRef = useRef(finish)
  finishRef.current = finish

  // Google: khởi tạo sẵn để bấm là mở ngay cửa sổ chọn tài khoản
  useEffect(() => {
    const clientId = cfg?.googleClientId
    if (!clientId) return
    let cancelled = false
    loadScript('https://accounts.google.com/gsi/client').then(() => {
      if (cancelled || !window.google) return
      googleClient.current = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: (r: { access_token?: string; error?: string }) => {
          if (r.access_token) void finishRef.current('/auth/google-token', { accessToken: r.access_token })
          else if (r.error) setError('Google từ chối đăng nhập: ' + r.error)
        },
        error_callback: (e: { type?: string }) => {
          // người dùng tự đóng cửa sổ thì không báo lỗi
          if (e.type && e.type !== 'popup_closed') setError('Không mở được cửa sổ đăng nhập Google (' + e.type + '). Hãy cho phép cửa sổ bật lên (popup) cho trang này.')
        },
      })
      setGoogleReady(true)
    }).catch(() => setError('Không tải được đăng nhập Google. Kiểm tra kết nối mạng.'))
    return () => { cancelled = true }
  }, [cfg?.googleClientId])

  function googleLogin() {
    setError('')
    googleClient.current?.requestAccessToken({ prompt: 'select_account' })
  }

  // Facebook: tải SDK một lần duy nhất; nút chỉ sáng khi FB.init đã chạy xong
  useEffect(() => {
    const appId = cfg?.facebookAppId
    if (!appId) return
    let cancelled = false
    loadFacebook(appId).then(() => { if (!cancelled) setFbReady(true) })
      .catch(() => { if (!cancelled) setError('Không tải được đăng nhập Facebook. Kiểm tra kết nối mạng hoặc tiện ích chặn quảng cáo.') })
    return () => { cancelled = true }
  }, [cfg?.facebookAppId])

  function facebookLogin() {
    if (!window.FB) return
    // Facebook từ chối mở cửa sổ đăng nhập trên trang http:// (trừ localhost khi app đang ở chế độ phát triển) -> báo rõ cho người dùng
    const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    if (window.location.protocol !== 'https:' && !isLocal) {
      setError('Đăng nhập Facebook chỉ hoạt động khi website chạy HTTPS (địa chỉ bắt đầu bằng https://). Hiện bạn đang mở bằng ' + window.location.origin + '.')
      return
    }
    setError('')
    window.FB.login((resp: { authResponse?: { accessToken: string } }) => {
      if (resp.authResponse?.accessToken) void finishRef.current('/auth/facebook', { accessToken: resp.authResponse.accessToken })
      else setError('Chưa đăng nhập được bằng Facebook. Nếu cửa sổ Facebook báo lỗi, cần kiểm tra cài đặt ứng dụng trên Facebook.')
    }, { scope: 'public_profile' })
  }

  if (!cfg) return null
  if (!cfg.googleClientId && !cfg.facebookAppId) {
    // chỉ hiện khi đang chạy thử (npm run dev); khách trên website thật sẽ không thấy dòng này
    return import.meta.env.DEV ? (
      <div className="alert info" role="note">
        <Icon name="alert" size={16} />
        <span>Nút Google/Facebook chưa hiện vì chưa cấu hình. Điền <b>Auth:Google:ClientId</b> và <b>Auth:Facebook:AppId</b> trong appsettings.json rồi chạy lại backend. (Dòng này chỉ hiện khi chạy thử.)</span>
      </div>
    ) : null
  }

  return (
    <div className="social" aria-busy={busy}>
      <div className="divider"><span>{label}</span></div>
      {cfg.googleClientId && (
        <button type="button" className="g-btn" onClick={googleLogin} disabled={!googleReady || busy}>
          <GoogleLogo />
          Tiếp tục với Google
        </button>
      )}
      {cfg.facebookAppId && (
        <button type="button" className="fb-btn" onClick={facebookLogin} disabled={!fbReady || busy}>
          <span className="fb-logo" aria-hidden="true">f</span>
          Tiếp tục với Facebook
        </button>
      )}
      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
    </div>
  )
}
