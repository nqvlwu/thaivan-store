import '../social-chat.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../api'
import ChatBody from '../components/ChatBody'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'

interface Conv { id: number; visitorName: string | null; visitorPhone: string | null; hasAccount: boolean; status: string; lastMessageAt: string; lastMessagePreview: string | null; unreadByStaff: number }
interface Msg { id: number; sender: 'visitor' | 'staff' | 'bot'; body: string; createdAt: string }

const TZ = 'Asia/Ho_Chi_Minh'
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ })
const dayTime = (iso: string) => {
  const d = new Date(iso)
  const same = d.toLocaleDateString('vi-VN', { timeZone: TZ }) === new Date().toLocaleDateString('vi-VN', { timeZone: TZ })
  return same ? hhmm(iso) : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: TZ })
}

export default function AdminChat() {
  const toast = useToast()
  const [convs, setConvs] = useState<Conv[]>([])
  const [loaded, setLoaded] = useState(false)
  const [sel, setSel] = useState<number | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const lastId = useRef(0)
  const endRef = useRef<HTMLDivElement>(null)

  const loadList = useCallback(async () => {
    try { setConvs(await api<Conv[]>('/admin/chat/conversations')) } catch { /* thử lại ở lần sau */ }
    finally { setLoaded(true) }
  }, [])
  useEffect(() => { void loadList(); const t = setInterval(loadList, 8000); return () => clearInterval(t) }, [loadList])

  // mở một cuộc hội thoại: tải tin nhắn rồi hỏi tin mới mỗi 4 giây
  useEffect(() => {
    if (sel == null) return
    let stop = false
    setMsgs([]); lastId.current = 0
    const pull = async () => {
      try {
        const list = await api<Msg[]>(`/admin/chat/conversations/${sel}/messages?after=${lastId.current}`)
        if (stop || list.length === 0) return
        lastId.current = list[list.length - 1].id
        setMsgs((m) => { const ids = new Set(m.map((x) => x.id)); return [...m, ...list.filter((x) => !ids.has(x.id))] })
        void loadList()
      } catch { /* bỏ qua */ }
    }
    void pull()
    const t = setInterval(pull, 4000)
    return () => { stop = true; clearInterval(t) }
  }, [sel, loadList])

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [msgs.length, sel])

  const current = convs.find((c) => c.id === sel)

  async function send(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || sel == null) return
    setText('')
    try {
      const m = await api<Msg>(`/admin/chat/conversations/${sel}/messages`, { method: 'POST', body: { body } })
      lastId.current = Math.max(lastId.current, m.id)
      setMsgs((l) => (l.some((x) => x.id === m.id) ? l : [...l, m]))
      void loadList()
    } catch (err) { setText(body); toast.push('err', (err as Error).message) }
  }

  async function setStatus(status: 'open' | 'closed') {
    if (sel == null) return
    try {
      await api(`/admin/chat/conversations/${sel}/status`, { method: 'PUT', body: { status } })
      toast.push('ok', status === 'closed' ? 'Đã đóng hội thoại' : 'Đã mở lại hội thoại')
      void loadList()
    } catch (err) { toast.push('err', (err as Error).message) }
  }

  return (
    <>
      <PageHeader title="Tin nhắn" subtitle="Trò chuyện với khách hàng đang nhắn trên website" />
      <div className={'chat-admin' + (sel != null ? ' has-sel' : '')}>
        <div className="conv-list" role="list" aria-label="Danh sách hội thoại">
          {loaded && convs.length === 0 && (
            <div className="conv-empty"><Icon name="chat" size={28} /><p>Chưa có khách nào nhắn tin.</p></div>
          )}
          {convs.map((c) => (
            <button key={c.id} role="listitem" className={'conv' + (c.id === sel ? ' on' : '')} onClick={() => setSel(c.id)}>
              <div className="conv-top">
                <span className="conv-name">{c.visitorName || 'Khách'}{c.status === 'closed' && <span className="badge neutral" style={{ marginLeft: 8 }}>Đã đóng</span>}</span>
                <span className="muted small">{dayTime(c.lastMessageAt)}</span>
              </div>
              <div className="conv-bottom">
                <span className="conv-prev">{c.lastMessagePreview ?? 'Chưa có tin nhắn'}</span>
                {c.unreadByStaff > 0 && <span className="conv-badge">{c.unreadByStaff}</span>}
              </div>
            </button>
          ))}
        </div>

        <div className="thread">
          {!current ? (
            <div className="conv-empty"><Icon name="chat" size={32} /><p>Chọn một hội thoại ở bên trái để trả lời.</p></div>
          ) : (
            <>
              <div className="thread-head">
                <div>
                  <button className="link-btn back-btn" onClick={() => setSel(null)}>Quay lại</button>
                  <strong>{current.visitorName || 'Khách'}</strong>
                  <div className="muted small">
                    {current.visitorPhone ? <a href={`tel:${current.visitorPhone}`}>{current.visitorPhone}</a> : 'Chưa có số điện thoại'}
                    {current.hasAccount && <span className="badge ok" style={{ marginLeft: 8 }}>Có tài khoản</span>}
                  </div>
                </div>
                {current.status === 'open'
                  ? <button className="btn sm" onClick={() => setStatus('closed')}>Đóng hội thoại</button>
                  : <button className="btn sm" onClick={() => setStatus('open')}>Mở lại</button>}
              </div>
              <div className="thread-body">
                {msgs.map((m) => (
                  <div key={m.id} className={'msg ' + (m.sender === 'staff' ? 'mine' : 'theirs') + (m.sender === 'bot' ? ' bot' : '')}>
                    <div className="bubble">{m.sender === 'bot' ? <ChatBody text={m.body} external /> : m.body}</div>
                    <span className="time">{m.sender === 'bot' ? 'Trợ lý tự động, ' : ''}{hhmm(m.createdAt)}</span>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              <form className="thread-input" onSubmit={send}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nhập câu trả lời..." maxLength={2000} aria-label="Câu trả lời" />
                <button className="btn primary" disabled={!text.trim()}><Icon name="send" size={16} />Gửi</button>
              </form>
            </>
          )}
        </div>
      </div>
    </>
  )
}
