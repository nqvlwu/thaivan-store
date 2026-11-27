import '../social-chat.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { api, getToken, getUser } from '../api'
import { useSiteConfig } from '../siteConfig'
import ChatBody from './ChatBody'
import Icon from './Icon'

interface Msg { id: number; sender: 'visitor' | 'staff' | 'bot'; body: string; createdAt: string }

const KEY = 'chat_token'
const NOT_FOUND = 'CHAT_NOT_FOUND'
const QUICK = ['Phí vận chuyển', 'Mã giảm giá', 'Tra cứu đơn hàng', 'Gặp nhân viên']
const CLOSE_MS = 170

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' })
const authHeaders = (token: string) => ({ 'X-Chat-Token': token })
const senderLabel = (s: Msg['sender']) => (s === 'bot' ? 'Trợ lý tự động, ' : s === 'staff' ? 'Nhân viên, ' : '')

/** Bong bóng chat góc phải màn hình, kiểu Messenger: cửa sổ bật mở từ bong bóng, trợ lý hiện "đang trả lời" rồi mới gửi tin */
export default function ChatWidget() {
  const cfg = useSiteConfig()
  const user = getToken() ? getUser() : null

  const [open, setOpen] = useState(false)       // trạng thái đang mở hay đóng
  const [mounted, setMounted] = useState(false) // còn hiện cửa sổ trên màn hình (giữ thêm lúc đóng để chạy hiệu ứng)
  const [closing, setClosing] = useState(false)
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(KEY))
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [typing, setTyping] = useState(false)
  const [unread, setUnread] = useState(0)
  const [text, setText] = useState('')
  const [name, setName] = useState(user?.fullName ?? '')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const lastId = useRef(0)
  const seen = useRef(new Set<number>())
  const queue = useRef<Msg[]>([])
  const revealing = useRef(false)
  const live = useRef(false)   // true sau khi khách vừa gửi tin: tin của trợ lý sẽ hiện kèm hiệu ứng "đang trả lời"
  const openRef = useRef(open)
  openRef.current = open
  const endRef = useRef<HTMLDivElement>(null)

  const append = (m: Msg) => setMsgs((l) => (l.some((x) => x.id === m.id) ? l : [...l, m]))

  /** Hiện lần lượt các tin của trợ lý, mỗi tin sau một khoảng "đang gõ" */
  async function runQueue() {
    if (revealing.current) return
    revealing.current = true
    while (queue.current.length > 0) {
      const m = queue.current.shift()!
      setTyping(true)
      await sleep(Math.min(2200, 700 + m.body.length * 6))
      append(m)
      setTyping(false)
      if (!openRef.current) setUnread((u) => u + 1)
      if (queue.current.length > 0) await sleep(350)
    }
    revealing.current = false
    live.current = false
  }

  const pull = useCallback(async (tk: string) => {
    try {
      const list = await api<Msg[]>(`/chat/messages?after=${lastId.current}&read=${openRef.current}`, { headers: authHeaders(tk) })
      if (list.length === 0) return
      lastId.current = list[list.length - 1].id
      let queued = false
      for (const m of list) {
        if (seen.current.has(m.id)) continue
        seen.current.add(m.id)
        if (live.current && m.sender === 'bot' && openRef.current) { queue.current.push(m); queued = true }
        else {
          append(m)
          if (!openRef.current && m.sender !== 'visitor') setUnread((u) => u + 1)
        }
      }
      if (queued) void runQueue()
    } catch (e) {
      if ((e as Error).message === NOT_FOUND) {
        localStorage.removeItem(KEY); setToken(null); setMsgs([]); lastId.current = 0; seen.current.clear()
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // hỏi tin mới: 4 giây/lần khi đang mở khung chat, 20 giây/lần khi đang đóng
  useEffect(() => {
    if (!token) return
    void pull(token)
    const t = setInterval(() => void pull(token), open ? 4000 : 20000)
    return () => clearInterval(t)
  }, [token, open, pull])

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [msgs.length, typing, mounted])

  function toggle() {
    if (open) {
      setOpen(false); setClosing(true)
      setTimeout(() => { setMounted(false); setClosing(false) }, CLOSE_MS)
    } else {
      setOpen(true); setMounted(true); setClosing(false); setUnread(0)
    }
  }

  async function startChat(n: string, p: string) {
    setBusy(true); setError('')
    try {
      const r = await api<{ token: string }>('/chat/start', { method: 'POST', body: { name: n, phone: p || null } })
      localStorage.setItem(KEY, r.token)
      lastId.current = 0; seen.current.clear(); setMsgs([])
      setToken(r.token)
    } catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  // khách đã đăng nhập: tự kết nối, không cần hỏi tên
  useEffect(() => {
    if (open && !token && user && !busy) void startChat(user.fullName ?? user.username, '')
  }, [open, token]) // eslint-disable-line react-hooks/exhaustive-deps

  async function sendText(body: string) {
    if (!body || !token) return
    setError('')
    try {
      live.current = true
      const m = await api<Msg>('/chat/messages', { method: 'POST', body: { body }, headers: authHeaders(token) })
      lastId.current = Math.max(lastId.current, m.id)
      seen.current.add(m.id)
      append(m)
      void pull(token)   // lấy ngay câu trả lời của trợ lý (nếu có)
    } catch (err) { live.current = false; setError((err as Error).message) }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    void sendText(body)
  }

  const links = cfg && (cfg.zalo || cfg.messenger || cfg.hotline) ? cfg : null

  return (
    <>
      {mounted && (
        <section className={'chat-panel' + (closing ? ' closing' : '')} role="dialog" aria-label="Chat với cửa hàng">
          <header className="chat-head">
            <span className="chat-avatar" aria-hidden="true"><Icon name="bot" size={20} /></span>
            <div className="chat-title">
              <strong>Cơ Khí Thái Vạn</strong>
              <span><i className="online-dot" />Trợ lý tự động trả lời ngay</span>
            </div>
            <button className="icon-btn on-dark" aria-label="Đóng chat" onClick={toggle}><Icon name="x" /></button>
          </header>

          {!token ? (
            user ? (
              <div className="chat-body"><p className="chat-hint">{error || 'Đang kết nối...'}</p></div>
            ) : (
              <form className="chat-start" onSubmit={(e) => { e.preventDefault(); void startChat(name, phone) }}>
                <p>Cho chúng tôi biết tên bạn để bắt đầu trò chuyện.</p>
                <label className="field"><span>Tên của bạn <b className="req" aria-hidden="true">*</b></span>
                  <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
                </label>
                <label className="field"><span>Số điện thoại</span>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
                </label>
                {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
                <button className="btn primary block" disabled={busy}>{busy ? 'Đang kết nối...' : 'Bắt đầu chat'}</button>
              </form>
            )
          ) : (
            <>
              <div className="chat-body" aria-live="polite">
                {msgs.length === 0 && (
                  <>
                    <p className="chat-hint">Xin chào! Mình là trợ lý tự động của cửa hàng. Bạn muốn hỏi về gì? Cần gặp nhân viên, bạn bấm "Gặp nhân viên" nhé.</p>
                    <div className="quick-chips">
                      {QUICK.map((q) => <button key={q} type="button" className="quick-chip" onClick={() => void sendText(q)}>{q}</button>)}
                    </div>
                  </>
                )}

                {msgs.map((m) => (
                  <div key={m.id} className={'msg-row ' + (m.sender === 'visitor' ? 'mine' : 'theirs')}>
                    {m.sender !== 'visitor' && (
                      <span className={'msg-avatar ' + m.sender} aria-hidden="true"><Icon name={m.sender === 'bot' ? 'bot' : 'user'} size={15} /></span>
                    )}
                    <div className={'msg ' + (m.sender === 'visitor' ? 'mine' : 'theirs') + (m.sender === 'bot' ? ' bot' : '') + (m.body.includes('[[card:') ? ' wide' : '')}>
                      <div className="bubble">{m.sender === 'visitor' ? m.body : <ChatBody text={m.body} />}</div>
                      <span className="time">{senderLabel(m.sender)}{hhmm(m.createdAt)}</span>
                    </div>
                  </div>
                ))}

                {typing && (
                  <div className="msg-row theirs" role="status">
                    <span className="msg-avatar bot" aria-hidden="true"><Icon name="bot" size={15} /></span>
                    <div className="msg theirs bot typing">
                      <div className="bubble"><span className="dots" aria-hidden="true"><i /><i /><i /></span></div>
                      <span className="time">Trợ lý đang trả lời...</span>
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>
              {error && <div className="alert err chat-err" role="alert"><Icon name="alert" size={16} />{error}</div>}
              <form className="chat-input" onSubmit={submit}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nhập tin nhắn..." maxLength={1000} aria-label="Tin nhắn" autoFocus />
                <button className="btn primary" disabled={!text.trim()} aria-label="Gửi"><Icon name="send" size={18} /></button>
              </form>
            </>
          )}

          {links && (
            <footer className="chat-links">
              <span className="muted small">Hoặc liên hệ qua</span>
              {links.zalo && <a href={`https://zalo.me/${links.zalo}`} target="_blank" rel="noreferrer">Zalo</a>}
              {links.messenger && <a href={`https://m.me/${links.messenger}`} target="_blank" rel="noreferrer">Messenger</a>}
              {links.hotline && <a href={`tel:${links.hotline}`}><Icon name="phone" size={14} />{links.hotline}</a>}
            </footer>
          )}
        </section>
      )}

      <button className={'chat-bubble' + (!open && unread > 0 ? ' bounce' : '')} aria-label={open ? 'Đóng chat' : 'Mở chat với cửa hàng'} aria-expanded={open} onClick={toggle}>
        <span className={'ic' + (open ? ' off' : '')}><Icon name="chat" size={26} /></span>
        <span className={'ic ic-x' + (open ? '' : ' off')}><Icon name="x" size={26} /></span>
        {!open && unread > 0 && <span className="chat-badge" key={unread}>{unread}</span>}
      </button>
    </>
  )
}
