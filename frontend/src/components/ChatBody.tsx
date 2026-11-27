import '../social-chat.css'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon'

interface CardData { url: string; image: string; name: string; price: string; stock: string }

/** Biến đường dẫn sản phẩm dạng chữ (tin cũ) thành liên kết bấm được */
function linkify(text: string): ReactNode[] {
  return text.split(/(\/san-pham\/[a-z0-9-]+)/g).map((part, i) =>
    part.startsWith('/san-pham/') ? <Link key={i} to={part} className="chat-link">xem chi tiết</Link> : part)
}

function Card({ c, external }: { c: CardData; external?: boolean }) {
  const inner = (
    <>
      {c.image ? <img src={c.image} alt="" loading="lazy" /> : <span className="cc-noimg"><Icon name="image" size={22} /></span>}
      <span className="cc-info">
        <span className="cc-name">{c.name}</span>
        <span className="cc-price">{c.price}</span>
        <span className={'cc-stock' + (c.stock === 'Còn hàng' ? '' : ' out')}>{c.stock}</span>
      </span>
    </>
  )
  // trong trang quản lý mở sản phẩm ở tab mới để không rời khỏi hộp thư
  return external
    ? <a className="chat-card" href={c.url} target="_blank" rel="noreferrer">{inner}</a>
    : <Link className="chat-card" to={c.url}>{inner}</Link>
}

/** Nội dung tin nhắn của trợ lý: chữ thường và thẻ sản phẩm có hình, bấm vào mở trang sản phẩm.
 *  Thẻ được gửi dưới dạng  [[card:/san-pham/slug|ảnh|tên|giá|tình trạng]] */
export default function ChatBody({ text, external }: { text: string; external?: boolean }) {
  const nodes: ReactNode[] = []
  let cards: CardData[] = []
  const flush = () => {
    if (cards.length === 0) return
    const list = cards
    cards = []
    nodes.push(<span className="chat-cards" key={`cards-${nodes.length}`}>{list.map((c) => <Card key={c.url} c={c} external={external} />)}</span>)
  }

  const re = /\[\[card:([^\]]*)\]\]/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const before = text.slice(last, m.index).trim()
    if (before) { flush(); nodes.push(<span className="chat-text" key={`t-${nodes.length}`}>{linkify(before)}</span>) }
    const [url = '', image = '', name = '', price = '', stock = ''] = m[1].split('|')
    cards.push({ url, image, name, price, stock })
    last = re.lastIndex
  }
  flush()
  const rest = text.slice(last).trim()
  if (rest) nodes.push(<span className="chat-text" key={`t-${nodes.length}`}>{linkify(rest)}</span>)
  return <>{nodes}</>
}
