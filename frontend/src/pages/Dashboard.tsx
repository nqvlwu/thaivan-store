import '../dashboard.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, fmtMoney, fmtNum } from '../api'
import Icon from '../components/Icon'
import type { IconName } from '../components/Icon'
import NutArt from '../components/NutArt'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import type { Paged, ReportSummary } from '../types'

const DAY = 86400_000
const isoDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10)   // ngày theo giờ Việt Nam
const RANGES = [{ v: 7, l: '7 ngày' }, { v: 30, l: '30 ngày' }, { v: 90, l: '90 ngày' }]
const CHANNEL_COLOR: Record<string, string> = { WEB: '#C8161D', SHOPEE: '#EE4D2D', TIKTOK: '#2A343F', LAZADA: '#2A3FB0' }
const RED = '#C8161D'
const GREEN = '#15803D'

type Day = ReportSummary['byDay'][number]

/** Nhãn trục tiền: 900k, 1.8tr, và -900k khi có ngày lỗ */
const axisMoney = (v: number) => {
  const a = Math.abs(v)
  const t = a >= 1e6 ? `${+(a / 1e6).toFixed(1)}tr` : a >= 1e3 ? `${+(a / 1e3).toFixed(1)}k` : String(a)
  return v < 0 ? `-${t}` : t
}
const shortMoney = (v: number) => `${axisMoney(v).replace('.', ',')} ₫`
const pct = (v: number, digits = 1) => `${v.toFixed(digits).replace('.', ',')}%`
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Mức thay đổi so với kỳ trước: null nếu kỳ trước chưa có số liệu để so */
function change(cur: number, prev: number | undefined): number | null {
  if (prev === undefined || prev === 0) return null
  return ((cur - prev) / Math.abs(prev)) * 100
}

/** Các mốc tròn cho trục dọc (0, 1tr, 2tr, 3tr...), chừa chỗ nhỏ phía dưới nếu có ngày lỗ */
function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)))
  const n = raw / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}
function axisScale(days: Day[]) {
  const vals = days.flatMap((d) => [d.revenue, d.profit])
  const max = Math.max(0, ...vals)
  const min = Math.min(0, ...vals)
  if (max < 10) return { ticks: [0], domain: [0, 1] as [number, number] }
  const step = niceStep(max / 4)
  const top = Math.ceil(max / step) * step
  return { ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step), domain: [min < 0 ? min * 1.3 : 0, top] as [number, number] }
}

/** Đường mượt qua các điểm */
function smooth(pts: [number, number][]) {
  return pts.map(([x, y], i) => {
    if (i === 0) return `M${x.toFixed(2)},${y.toFixed(2)}`
    const [px, py] = pts[i - 1]
    const mx = ((px + x) / 2).toFixed(2)
    return `C${mx},${py.toFixed(2)} ${mx},${y.toFixed(2)} ${x.toFixed(2)},${y.toFixed(2)}`
  }).join(' ')
}

/** Biểu đồ nhỏ nằm dưới thẻ số liệu */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const w = 100, h = 40, pad = 4
  const min = Math.min(...values), max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i): [number, number] => [(i / (values.length - 1)) * w, h - pad - ((v - min) / span) * (h - pad * 2)])
  const line = smooth(pts)
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${line} L${w},${h} L0,${h} Z`} fill="currentColor" opacity=".16" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="delta flat">Chưa có kỳ trước</span>
  const up = value >= 0
  return <span className={'delta ' + (Math.abs(value) < 0.05 ? 'flat' : up ? 'up' : 'down')}>{up ? '▲' : '▼'} {pct(Math.abs(value))}</span>
}

interface KpiProps {
  hero?: boolean
  icon: IconName
  label: string
  value: string
  delta: number | null
  sub: string
  spark?: number[]
  meter?: { value: number; color: string }
}

function Kpi({ hero, icon, label, value, delta, sub, spark, meter }: KpiProps) {
  return (
    <div className={'kpi2' + (hero ? ' hero' : '')}>
      {hero && <NutArt className="kpi2-art" />}
      <div className="kpi2-top">
        <span className="kpi2-label">{label}</span>
        <span className="kpi2-icon"><Icon name={icon} size={18} /></span>
      </div>
      <div className="kpi2-value">{value}</div>
      <div className="kpi2-row"><Delta value={delta} /><span className="kpi2-sub">{sub}</span></div>
      {meter && <div className="meter" aria-hidden="true"><span style={{ width: `${Math.max(2, Math.min(100, meter.value))}%`, background: meter.color }} /></div>}
      {spark && <Spark values={spark} />}
    </div>
  )
}

function ChartTip({ active, payload, label }: { active?: boolean; payload?: { payload: Day }[]; label?: string }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="chart-tip">
      <div className="chart-tip-date">Ngày {dm(String(label ?? d.date))}</div>
      <div><span className="dot" style={{ background: RED }} />Doanh thu <strong>{fmtMoney(d.revenue)}</strong></div>
      <div><span className="dot" style={{ background: GREEN }} />Lợi nhuận <strong>{fmtMoney(d.profit)}</strong></div>
      <div className="muted small">{fmtNum(d.orders)} đơn</div>
    </div>
  )
}

export default function Dashboard() {
  const toast = useToast()
  const [days, setDays] = useState(30)
  const [data, setData] = useState<ReportSummary | null>(null)
  const [prev, setPrev] = useState<ReportSummary | null>(null)
  const [todo, setTodo] = useState<{ pending: number | null; unread: number | null }>({ pending: null, unread: null })
  const [show, setShow] = useState({ revenue: true, profit: true })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const to = new Date()
      const from = new Date(to.getTime() - (days - 1) * DAY)
      const prevTo = new Date(from.getTime() - DAY)
      const prevFrom = new Date(prevTo.getTime() - (days - 1) * DAY)
      const [cur, before] = await Promise.all([
        api<ReportSummary>(`/reports/summary?from=${isoDay(from)}&to=${isoDay(to)}`),
        api<ReportSummary>(`/reports/summary?from=${isoDay(prevFrom)}&to=${isoDay(prevTo)}`).catch(() => null),
      ])
      setData(cur); setPrev(before)
    } catch (e) { setError((e as Error).message) }
  }, [days])
  useEffect(() => { void load() }, [load])

  // việc cần làm: đơn chờ xử lý và tin nhắn chưa đọc (không có thì thôi, không báo lỗi)
  useEffect(() => {
    api<Paged<unknown>>('/orders?status=pending&page=1&pageSize=1').then((r) => setTodo((t) => ({ ...t, pending: r.total }))).catch(() => undefined)
    api<{ count: number }>('/admin/chat/unread').then((r) => setTodo((t) => ({ ...t, unread: r.count }))).catch(() => undefined)
  }, [])

  async function refresh() {
    setBusy(true)
    try {
      await api(`/reports/refresh?days=${days}`, { method: 'POST' })
      await load()
      toast.push('ok', 'Đã cập nhật số liệu')
    } catch (e) { toast.push('err', (e as Error).message) }
    finally { setBusy(false) }
  }

  const t = data?.totals
  const p = prev?.totals
  const empty = !!t && t.orders === 0 && t.cancelled === 0
  const margin = t && t.revenue > 0 ? (t.profit / t.revenue) * 100 : 0
  const netShare = t && t.revenue > 0 ? (t.netReceived / t.revenue) * 100 : 0
  const byDay = data?.byDay ?? []
  const scale = useMemo(() => axisScale(byDay), [byDay])

  const stats = useMemo(() => {
    if (byDay.length === 0) return null
    const peak = byDay.reduce((a, b) => (b.revenue > a.revenue ? b : a))
    return { peak, avg: byDay.reduce((s, d) => s + d.revenue, 0) / byDay.length }
  }, [byDay])

  const channelTotal = (data?.byChannel ?? []).reduce((s, c) => s + c.revenue, 0)
  const topMax = Math.max(1, ...(data?.topProducts ?? []).map((x) => x.revenue))
  const range = data ? `${dm(data.from)} đến ${dm(data.to)}/${data.to.slice(0, 4)}` : ''

  return (
    <>
      <PageHeader title="Tổng quan" subtitle={data ? `Doanh thu và lợi nhuận của các kênh bán, ${range}` : 'Doanh thu và lợi nhuận của các kênh bán'}>
        <div className="seg" role="tablist" aria-label="Khoảng thời gian">
          {RANGES.map((r) => (
            <button key={r.v} role="tab" aria-selected={days === r.v} className={days === r.v ? 'on' : ''} onClick={() => setDays(r.v)}>{r.l}</button>
          ))}
        </div>
        <button className="btn" onClick={refresh} disabled={busy}>
          <Icon name="refresh" size={16} />{busy ? 'Đang tính...' : 'Cập nhật số liệu'}
        </button>
      </PageHeader>

      {error && <div className="alert err" role="alert"><Icon name="alert" size={16} />{error}</div>}
      {empty && (
        <div className="alert info">
          <Icon name="inbox" size={16} />
          <span>Chưa có đơn hàng nào trong {days} ngày qua. Tạo đơn đầu tiên ở mục <Link to="/admin/orders">Đơn hàng</Link> để thấy số liệu tại đây.</span>
        </div>
      )}

      <div className="dash-kpis">
        <Kpi hero icon="trending" label="Doanh thu" value={t ? fmtMoney(t.revenue) : '-'} delta={t ? change(t.revenue, p?.revenue) : null}
          sub={t ? `${fmtNum(t.itemsSold)} sản phẩm đã bán` : ''} spark={byDay.map((d) => d.revenue)} />
        <Kpi icon="orders" label="Số đơn hàng" value={t ? fmtNum(t.orders) : '-'} delta={t ? change(t.orders, p?.orders) : null}
          sub={t ? `${fmtNum(t.cancelled)} đơn hủy hoặc hoàn` : ''} spark={byDay.map((d) => d.orders)} />
        <Kpi icon="wallet" label="Thực nhận sau phí" value={t ? fmtMoney(t.netReceived) : '-'} delta={t ? change(t.netReceived, p?.netReceived) : null}
          sub={t ? `${pct(netShare)} doanh thu, phí sàn ${shortMoney(t.fees)}` : ''} meter={{ value: netShare, color: '#1B4FB8' }} />
        <Kpi icon="coin" label="Lợi nhuận gộp" value={t ? fmtMoney(t.profit) : '-'} delta={t ? change(t.profit, p?.profit) : null}
          sub={t ? `Biên ${pct(margin)}, giá vốn ${shortMoney(t.cogs)}` : ''} spark={byDay.map((d) => d.profit)} />
      </div>
      {p && <p className="dash-compare muted small">So với {days} ngày trước đó ({dm(prev!.from)} đến {dm(prev!.to)}).</p>}

      <section className="dash-card">
        <div className="dash-card-head">
          <div>
            <h3>Doanh thu và lợi nhuận theo ngày</h3>
            {stats && (
              <div className="chart-stats">
                <span>Trung bình mỗi ngày <strong>{shortMoney(stats.avg)}</strong></span>
                <span>Ngày cao nhất <strong>{shortMoney(stats.peak.revenue)}</strong> ({dm(stats.peak.date)})</span>
              </div>
            )}
          </div>
          <div className="chart-legend" role="group" aria-label="Hiện hoặc ẩn đường trên biểu đồ">
            <button type="button" className={'legend-btn' + (show.revenue ? '' : ' off')} aria-pressed={show.revenue} onClick={() => setShow((s) => ({ ...s, revenue: !s.revenue }))}>
              <span className="dot" style={{ background: RED }} />Doanh thu
            </button>
            <button type="button" className={'legend-btn' + (show.profit ? '' : ' off')} aria-pressed={show.profit} onClick={() => setShow((s) => ({ ...s, profit: !s.profit }))}>
              <span className="dot" style={{ background: GREEN }} />Lợi nhuận
            </button>
          </div>
        </div>
        <div className="chart-box">
          <ResponsiveContainer>
            <AreaChart data={byDay} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={RED} stopOpacity={0.32} /><stop offset="100%" stopColor={RED} stopOpacity={0.02} /></linearGradient>
                <linearGradient id="gProfit" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={GREEN} stopOpacity={0.28} /><stop offset="100%" stopColor={GREEN} stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#E3E6EA" />
              <XAxis dataKey="date" tickFormatter={dm} fontSize={12} tickLine={false} axisLine={false} stroke="#7A8492" minTickGap={28} tickMargin={8} />
              <YAxis tickFormatter={axisMoney} fontSize={12} width={46} tickLine={false} axisLine={false} stroke="#7A8492" ticks={scale.ticks} domain={scale.domain} />
              <Tooltip content={(props) => <ChartTip {...(props as unknown as Parameters<typeof ChartTip>[0])} />} cursor={{ stroke: '#A3ABB6', strokeDasharray: '4 4' }} />
              {show.revenue && <Area type="monotone" dataKey="revenue" stroke={RED} strokeWidth={2.4} fill="url(#gRev)" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />}
              {show.profit && <Area type="monotone" dataKey="profit" stroke={GREEN} strokeWidth={2.4} fill="url(#gProfit)" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="dash-grid">
        <section className="dash-card">
          <div className="dash-card-head"><h3>Theo kênh bán</h3><span className="muted small">Tỷ trọng doanh thu</span></div>
          <div className="share-bar" role="img" aria-label="Tỷ trọng doanh thu theo kênh">
            {data?.byChannel.filter((c) => c.revenue > 0).map((c) => (
              <span key={c.code} style={{ width: `${(c.revenue / (channelTotal || 1)) * 100}%`, background: CHANNEL_COLOR[c.code] ?? '#7A8492' }} title={`${c.name}: ${pct((c.revenue / (channelTotal || 1)) * 100)}`} />
            ))}
          </div>
          <div className="ch-head"><span>Kênh</span><span className="r">Đơn</span><span className="r">Doanh thu</span><span className="r">Lợi nhuận</span><span className="r">Biên</span></div>
          {data?.byChannel.map((c) => (
            <div className="ch-row" key={c.code}>
              <span className="ch-name"><span className="dot" style={{ background: CHANNEL_COLOR[c.code] ?? '#7A8492' }} />{c.name}
                <em>{channelTotal ? pct((c.revenue / channelTotal) * 100) : '0%'}</em></span>
              <span className="r">{fmtNum(c.orders)}</span>
              <span className="r">{fmtMoney(c.revenue)}</span>
              <span className={'r ' + (c.profit < 0 ? 'neg' : '')}>{fmtMoney(c.profit)}</span>
              <span className="r muted">{c.revenue > 0 ? pct((c.profit / c.revenue) * 100) : '-'}</span>
            </div>
          ))}
          {t && (
            <div className="ch-row total">
              <span>Tổng cộng</span>
              <span className="r">{fmtNum(t.orders)}</span>
              <span className="r">{fmtMoney(t.revenue)}</span>
              <span className={'r ' + (t.profit < 0 ? 'neg' : '')}>{fmtMoney(t.profit)}</span>
              <span className="r">{t.revenue > 0 ? pct(margin) : '-'}</span>
            </div>
          )}
        </section>

        <section className="dash-card">
          <div className="dash-card-head"><h3>Sản phẩm bán chạy</h3><span className="muted small">Theo doanh thu</span></div>
          {data && data.topProducts.length === 0 ? (
            <p className="muted">Chưa có sản phẩm nào được bán trong khoảng thời gian này.</p>
          ) : (
            <ol className="top2">
              {data?.topProducts.map((x, i) => (
                <li key={x.sku + x.productName}>
                  <span className={'rank2 r' + (i + 1)}>{i + 1}</span>
                  <div className="top2-main">
                    <div className="clamp1" title={x.productName}>{x.productName}</div>
                    <div className="top2-bar" aria-hidden="true"><span style={{ width: `${(x.revenue / topMax) * 100}%` }} /></div>
                    <div className="muted small">{x.sku} · {fmtNum(x.qtySold)} đã bán</div>
                  </div>
                  <strong className="top2-rev">{fmtMoney(x.revenue)}</strong>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="dash-card todo-card">
        <div className="dash-card-head"><h3>Việc cần làm</h3></div>
        <div className="todo">
          <Link to="/admin/orders" className="todo-item">
            <span className="todo-icon amber"><Icon name="orders" size={18} /></span>
            <span><strong>{todo.pending === null ? '-' : fmtNum(todo.pending)}</strong><small>đơn chờ xử lý</small></span>
          </Link>
          <Link to="/admin/chat" className="todo-item">
            <span className="todo-icon blue"><Icon name="chat" size={18} /></span>
            <span><strong>{todo.unread === null ? '-' : fmtNum(todo.unread)}</strong><small>tin nhắn chưa đọc</small></span>
          </Link>
          <Link to="/admin/orders" className="todo-item">
            <span className="todo-icon slate"><Icon name="inbox" size={18} /></span>
            <span><strong>{t ? fmtNum(t.cancelled) : '-'}</strong><small>đơn hủy hoặc hoàn trong kỳ</small></span>
          </Link>
        </div>
      </section>
    </>
  )
}
