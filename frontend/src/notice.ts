/** Thông báo ở giữa màn hình (đăng nhập, đăng xuất, thêm vào giỏ...). Gọi được từ bất cứ đâu. */
export interface NoticeDetail { title: string; text?: string }

export function showNotice(d: NoticeDetail) {
  window.dispatchEvent(new CustomEvent<NoticeDetail>('app:notice', { detail: d }))
}
