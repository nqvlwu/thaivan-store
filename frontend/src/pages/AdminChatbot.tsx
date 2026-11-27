import '../social-chat.css'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, getUser } from '../api'
import ChatBody from '../components/ChatBody'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'

interface Settings { enabled: boolean; fallback: string; defaultFallback: string }
interface Faq { id: number; keywords: string; answer: string; isActive: boolean; sortOrder: number }
interface FaqForm { id?: number; keywords: string; answer: string; isActive: boolean; sortOrder: string }

export default function AdminChatbot() {
  const toast = useToast()
  const canEdit = getUser()?.role === 'admin'
  const [settings, setSettings] = useState<Settings | null>(null)
  const [faqs, setFaqs] = useState<Faq[] | null>(null)
  const [form, setForm] = useState<FaqForm | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [testText, setTestText] = useState('')
  const [reply, setReply] = useState<{ text: string | null; needsStaff: boolean } | null>(null)
  const [testing, setTesting] = useState(false)

  const load = useCallback(async () => {
    try {
      setSettings(await api<Settings>('/admin/chatbot/settings'))
      setFaqs(await api<Faq[]>('/admin/chatbot/faq'))
    } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function saveSettings() {
    if (!settings) return
    setBusy(true)
    try {
      await api('/admin/chatbot/settings', { method: 'PUT', body: { enabled: settings.enabled, fallback: settings.fallback || null } })
      toast.push('ok', 'Đã lưu cài đặt trợ lý')
    } catch (e) { toast.push('err', (e as Error).message) }
    finally { setBusy(false) }
  }

  async function runTest(e: FormEvent) {
    e.preventDefault()
    if (!testText.trim()) return
    setTesting(true)
    try {
      const r = await api<{ reply: string | null; needsStaff: boolean }>('/admin/chatbot/test', { method: 'POST', body: { message: testText } })
      setReply({ text: r.reply, needsStaff: r.needsStaff })
    } catch (err) { toast.push('err', (err as Error).message) }
    finally { setTesting(false) }
  }

  async function saveFaq(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    const body = { keywords: form.keywords, answer: form.answer, isActive: form.isActive, sortOrder: Number(form.sortOrder || 0) }
    setBusy(true); setError('')
    try {
      if (form.id) await api(`/admin/chatbot/faq/${form.id}`, { method: 'PUT', body })
      else await api('/admin/chatbot/faq', { method: 'POST', body })
      toast.push('ok', form.id ? 'Đã lưu câu trả lời' : 'Đã thêm câu trả lời')
      setForm(null); await load()
    } catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  async function removeFaq(f: Faq) {
    if (!confirm('Xóa câu trả lời này?')) return
    try { await api(`/admin/chatbot/faq/${f.id}`, { method: 'DELETE' }); toast.push('ok', 'Đã xóa'); await load() }
    catch (e) { toast.push('err', (e as Error).message) }
  }

  return (
    <>
      <PageHeader title="Trợ lý chat" subtitle="Trợ lý tự động trả lời khách ngay trong khung chat, nhân viên tiếp nhận khi cần" />
      {error && !form && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
      {!canEdit && <div className="alert info" style={{ marginBottom: 16 }}><Icon name="alert" size={16} />Chỉ quản trị viên được sửa cài đặt và câu trả lời. Bạn vẫn dùng ô "Thử trợ lý" được.</div>}

      <section className="card">
        <h3>Cài đặt</h3>
        {settings && (
          <div className="form">
            <label className="check">
              <input type="checkbox" checked={settings.enabled} disabled={!canEdit} onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })} />
              Bật trợ lý tự động trả lời khách
            </label>
            <label className="field"><span>Câu trả lời khi trợ lý không hiểu (để trống = dùng câu mặc định)</span>
              <textarea rows={3} value={settings.fallback} disabled={!canEdit} placeholder={settings.defaultFallback} maxLength={600}
                onChange={(e) => setSettings({ ...settings, fallback: e.target.value })} />
            </label>
            {canEdit && <div><button className="btn primary" onClick={saveSettings} disabled={busy}>Lưu cài đặt</button></div>}
            <div className="muted small">
              Trợ lý tự trả lời về: giá và tình trạng sản phẩm, phí vận chuyển, mã giảm giá, thanh toán, thông tin liên hệ đã cấu hình, và tra cứu đơn (cần mã đơn và số điện thoại đặt hàng). Mọi tin của trợ lý đều ghi rõ là "Trợ lý tự động".
              Khi khách gõ "gặp nhân viên", hoặc nhân viên vừa trả lời trong 30 phút, trợ lý sẽ im lặng để nhân viên tiếp nhận.
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <h3>Thử trợ lý</h3>
        <form className="bot-test" onSubmit={runTest}>
          <input value={testText} onChange={(e) => setTestText(e.target.value)} placeholder='Gõ thử một câu khách hay hỏi, ví dụ: "ship về Hà Nội bao nhiêu"' aria-label="Câu thử" />
          <button className="btn primary" disabled={testing || !testText.trim()}>{testing ? 'Đang thử...' : 'Thử'}</button>
        </form>
        {reply && (
          <div className="bot-reply">
            {reply.text ? <ChatBody text={reply.text} external /> : 'Trợ lý đang tắt nên sẽ không trả lời.'}
            {reply.text && reply.needsStaff && <div className="small" style={{ marginTop: 8, opacity: .8 }}>(Trường hợp này trợ lý sẽ chuyển cho nhân viên.)</div>}
          </div>
        )}
      </section>

      <section className="card flush">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '16px 16px 4px' }}>
          <div>
            <h3 style={{ margin: 0 }}>Câu trả lời do bạn dạy</h3>
            <p className="muted small">Khách nhắn có chứa từ khóa nào thì trợ lý dùng câu trả lời đó. Áp dụng trước các câu có sẵn.</p>
          </div>
          {canEdit && <button className="btn primary" onClick={() => { setError(''); setForm({ keywords: '', answer: '', isActive: true, sortOrder: '0' }) }}><Icon name="plus" size={16} />Thêm</button>}
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Từ khóa</th><th>Câu trả lời</th><th>Trạng thái</th><th className="actions-col" /></tr></thead>
            <tbody>
              {faqs && faqs.length === 0 && (
                <tr><td colSpan={4} className="empty"><Icon name="bot" size={28} />
                  <p>Chưa có câu trả lời nào. Gợi ý nên dạy trợ lý:</p>
                  <ul className="bot-ideas" style={{ display: 'inline-block', textAlign: 'left' }}>
                    <li>Bảo hành, đổi trả (từ khóa: bảo hành, đổi trả)</li>
                    <li>Địa chỉ và giờ mở cửa (từ khóa: địa chỉ, giờ làm việc, mở cửa)</li>
                    <li>Thời gian giao hàng (từ khóa: bao lâu, mấy ngày, khi nào nhận)</li>
                    <li>Hướng dẫn lắp đặt khung biển số (từ khóa: lắp đặt, cách lắp)</li>
                  </ul>
                </td></tr>
              )}
              {faqs?.map((f) => (
                <tr key={f.id}>
                  <td style={{ maxWidth: 240 }}><div className="small">{f.keywords}</div></td>
                  <td style={{ maxWidth: 460 }}><div className="clamp2">{f.answer}</div></td>
                  <td><span className={'badge ' + (f.isActive ? 'ok' : 'neutral')}>{f.isActive ? 'Đang bật' : 'Đã tắt'}</span></td>
                  <td className="actions-col">
                    {canEdit && (
                      <>
                        <button className="icon-btn" aria-label="Sửa" title="Sửa" onClick={() => { setError(''); setForm({ id: f.id, keywords: f.keywords, answer: f.answer, isActive: f.isActive, sortOrder: String(f.sortOrder) }) }}><Icon name="edit" /></button>
                        <button className="icon-btn danger" aria-label="Xóa" title="Xóa" onClick={() => removeFaq(f)}><Icon name="trash" /></button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {form && (
        <Modal title={form.id ? 'Sửa câu trả lời' : 'Thêm câu trả lời'} onClose={() => setForm(null)} size="md"
          footer={<>
            {error && <div className="alert err grow" role="alert"><Icon name="alert" size={16} />{error}</div>}
            <button type="button" className="btn" onClick={() => setForm(null)}>Hủy</button>
            <button className="btn primary" form="faq-form" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
          </>}>
          <form id="faq-form" className="form" onSubmit={saveFaq}>
            <label className="field"><span>Từ khóa (cách nhau bằng dấu phẩy) <b className="req" aria-hidden="true">*</b></span>
              <input value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} placeholder="vd: bảo hành, đổi trả" required autoFocus />
            </label>
            <label className="field"><span>Câu trả lời <b className="req" aria-hidden="true">*</b></span>
              <textarea rows={5} value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} maxLength={1500} required />
            </label>
            <div className="grid2-form">
              <label className="field"><span>Thứ tự ưu tiên (số nhỏ xét trước)</span>
                <input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
              </label>
              <label className="check" style={{ alignSelf: 'end', paddingBottom: 10 }}>
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Đang bật
              </label>
            </div>
            <p className="muted small">Khách gõ có dấu hay không dấu đều khớp. Từ khóa dài và cụ thể được ưu tiên hơn từ khóa ngắn.</p>
          </form>
        </Modal>
      )}
    </>
  )
}
