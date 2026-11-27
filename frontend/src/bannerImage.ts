/** Chỉnh ảnh về đúng tỉ lệ banner (4:1) ngay trên trình duyệt, không cần phần mềm thiết kế. */
export const BANNER_W = 1600
export const BANNER_H = 400
export type Fit = 'blur' | 'cover'

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Không mở được ảnh này'))
    img.src = src
  })
}

/** Nền mờ: phóng ảnh phủ kín khung rồi làm mờ. Trình duyệt không hỗ trợ làm mờ thì thu nhỏ rồi phóng lại. */
function blurredBackground(ctx: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number) {
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * 1.12
  const dw = img.naturalWidth * scale
  const dh = img.naturalHeight * scale
  // Safari cũ chưa hỗ trợ làm mờ khi vẽ: kiểm tra bằng giá trị thật thay vì kiểu dữ liệu
  const supportsFilter = typeof (ctx as unknown as { filter?: unknown }).filter === 'string'
  if (supportsFilter) {
    ctx.filter = 'blur(64px)'
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
    ctx.filter = 'none'
    return
  }
  const step = (w: number, h: number, src: CanvasImageSource, sw: number, sh: number, ox: number, oy: number) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const x = c.getContext('2d')!
    x.imageSmoothingQuality = 'high'
    x.drawImage(src, ox, oy, sw, sh)
    return c
  }
  const tiny = step(Math.round(W / 24), Math.round(H / 24), img, dw / 24, dh / 24, (W / 24 - dw / 24) / 2, (H / 24 - dh / 24) / 2)
  const mid = step(Math.round(W / 6), Math.round(H / 6), tiny, W / 6, H / 6, 0, 0)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(mid, 0, 0, W, H)
}

/** Vẽ banner 4:1 từ một ảnh.
 *  blur: giữ trọn ảnh ở giữa, hai bên là nền mờ cùng màu ảnh (hợp ảnh vuông, ảnh có chữ).
 *  cover: phủ kín khung, cắt bớt phần thừa (focus 0 = giữ phần trên, 1 = giữ phần dưới). */
export function renderBanner(img: HTMLImageElement, fit: Fit, focus = 0.5, W = BANNER_W, H = BANNER_H) {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  const iw = img.naturalWidth, ih = img.naturalHeight

  if (fit === 'cover') {
    const s = Math.max(W / iw, H / ih)
    const dw = iw * s, dh = ih * s
    ctx.drawImage(img, (W - dw) / 2, (H - dh) * focus, dw, dh)
    return c
  }

  blurredBackground(ctx, img, W, H)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)'      // tối nhẹ để ảnh chính nổi lên
  ctx.fillRect(0, 0, W, H)
  const s = Math.min(W / iw, H / ih)
  const dw = iw * s, dh = ih * s
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.4)'
  ctx.shadowBlur = 36
  ctx.shadowOffsetY = 8
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
  ctx.restore()
  return c
}

/** Xuất ảnh: ưu tiên WebP (nhẹ), trình duyệt không hỗ trợ thì dùng JPG */
export function canvasToFile(c: HTMLCanvasElement, name = 'banner'): Promise<File> {
  return new Promise((resolve, reject) => {
    c.toBlob((b) => {
      if (b && b.type === 'image/webp') return resolve(new File([b], `${name}.webp`, { type: b.type }))
      c.toBlob((j) => (j ? resolve(new File([j], `${name}.jpg`, { type: 'image/jpeg' })) : reject(new Error('Không tạo được ảnh banner'))), 'image/jpeg', 0.9)
    }, 'image/webp', 0.9)
  })
}
