import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Icon from './Icon'
import Modal from './Modal'

/** Khách chưa đăng nhập bấm thêm giỏ hàng hoặc mua: hiện hộp thông báo mời đăng nhập, đăng nhập xong quay lại đúng trang này */
export function useLoginPrompt() {
  const nav = useNavigate()
  const loc = useLocation()
  const [open, setOpen] = useState(false)

  const loginDialog = open ? (
    <Modal title="Đăng nhập để đặt hàng" size="sm" onClose={() => setOpen(false)}
      footer={<>
        <button type="button" className="btn" onClick={() => setOpen(false)}>Để sau</button>
        <button type="button" className="btn primary" onClick={() => nav(`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`)}>Đăng nhập</button>
      </>}>
      <div className="prompt-body">
        <span className="prompt-ic"><Icon name="lock" size={22} /></span>
        <p>Bạn cần đăng nhập để thêm sản phẩm vào giỏ hàng và đặt hàng. Nếu chưa có tài khoản, bạn có thể đăng ký ngay ở trang đăng nhập.</p>
      </div>
    </Modal>
  ) : null

  return { askLogin: () => setOpen(true), loginDialog }
}
