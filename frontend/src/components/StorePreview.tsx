import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

/** Xem cửa hàng ngay trong trang quản lý (khung nổi), không phải chuyển tab hay rời trang đang làm việc */
export default function StorePreview({ onClose }: { onClose: () => void }) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [reload, setReload] = useState(0)
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current() }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [])

  return (
    <div className="preview-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="preview-panel" role="dialog" aria-modal="true" aria-label="Xem trước cửa hàng">
        <header className="preview-head">
          <strong>Xem cửa hàng</strong>
          <div className="preview-devices" role="group" aria-label="Kích thước màn hình">
            <button type="button" aria-pressed={device === 'desktop'} className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}>Máy tính</button>
            <button type="button" aria-pressed={device === 'mobile'} className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}>Điện thoại</button>
          </div>
          <span className="preview-grow" />
          <button type="button" className="btn sm" onClick={() => setReload((k) => k + 1)}>Tải lại</button>
          <a className="btn sm" href="/" target="_blank" rel="noreferrer">Mở tab mới</a>
          <button type="button" ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Đóng"><Icon name="x" /></button>
        </header>
        <div className="preview-body">
          <iframe key={reload} className={'preview-frame ' + device} src="/" title="Xem trước cửa hàng" />
        </div>
      </div>
    </div>
  )
}
