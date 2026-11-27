import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { clearSession } from '../api'
import { showNotice } from '../notice'
import Modal from './Modal'

/** Hỏi xác nhận trước khi đăng xuất, sau đó báo "Đăng xuất thành công" giữa màn hình và về trang đăng nhập */
export function useLogout() {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)

  function confirmLogout() {
    clearSession()
    setOpen(false)
    showNotice({ title: 'Đăng xuất thành công', text: 'Hẹn gặp lại bạn!' })
    nav('/login', { state: { loggedOut: true } })
  }

  const logoutDialog = open ? (
    <Modal title="Đăng xuất" size="sm" onClose={() => setOpen(false)}
      footer={<>
        <button type="button" className="btn" onClick={() => setOpen(false)}>Ở lại</button>
        <button type="button" className="btn primary" onClick={confirmLogout}>Đăng xuất</button>
      </>}>
      <p>Bạn có muốn đăng xuất không?</p>
    </Modal>
  ) : null

  return { askLogout: () => setOpen(true), logoutDialog }
}
