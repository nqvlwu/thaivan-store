export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }

export interface Category { id: number; name: string; slug: string; parentId: number | null; sortOrder: number; isActive: boolean; productCount: number }

export interface Variant { id: number; sku: string; name: string | null; barcode: string | null; costPrice: number; price: number; weightGram: number | null; isActive: boolean; stock: number }
export interface Product { id: number; categoryId: number | null; categoryName: string | null; name: string; slug: string; brand: string | null; description: string | null; status: string; isPublishedWeb: boolean; variants: Variant[]; imageUrl: string | null; imageFolder: string | null; optionNames: string | null }

export interface InventoryRow { variantId: number; sku: string; productName: string; variantName: string | null; price: number; onHand: number; reserved: number }

export interface Channel { id: number; code: string; name: string }
export interface OrderRow { id: number; orderNumber: string; channelCode: string; channelName: string; status: string; buyerName: string | null; totalAmount: number; orderedAt: string; itemCount: number }
export interface OrderItem { id: number; productName: string; sku: string | null; quantity: number; unitPrice: number; discount: number; lineTotal: number }
export interface OrderDetail { id: number; orderNumber: string; channelCode: string; channelName: string; status: string; buyerName: string | null; buyerPhone: string | null; shippingAddress: string | null; paymentMethod: string | null; subtotal: number; shippingFee: number; sellerDiscount: number; totalAmount: number; orderedAt: string; items: OrderItem[]; voucherCode: string | null }

export interface ReportSummary {
  from: string; to: string
  totals: { orders: number; cancelled: number; itemsSold: number; revenue: number; fees: number; netReceived: number; cogs: number; profit: number }
  byChannel: { code: string; name: string; orders: number; revenue: number; netReceived: number; profit: number }[]
  byDay: { date: string; orders: number; revenue: number; profit: number }[]
  topProducts: { sku: string; productName: string; qtySold: number; revenue: number }[]
}

export const ORDER_STATUS: Record<string, string> = {
  pending: 'Chờ xử lý', paid: 'Đã thanh toán', processing: 'Đang xử lý', shipped: 'Đang giao',
  completed: 'Hoàn thành', cancelled: 'Đã hủy', returned: 'Hoàn trả',
}
/** Màu huy hiệu theo trạng thái đơn */
export const ORDER_TONE: Record<string, string> = {
  pending: 'warn', paid: 'info', processing: 'info', shipped: 'info', completed: 'ok', cancelled: 'danger', returned: 'danger',
}
export const PRODUCT_STATUS: Record<string, string> = { draft: 'Nháp', active: 'Đang bán', archived: 'Lưu trữ' }
export const PRODUCT_TONE: Record<string, string> = { draft: 'warn', active: 'ok', archived: 'neutral' }

// ---- Cửa hàng (khách hàng)
export interface StoreCategory { id: number; name: string; slug: string; productCount: number }
export interface StoreCard { id: number; name: string; slug: string; categoryName: string | null; imageUrl: string | null; minPrice: number; maxPrice: number; inStock: boolean }
export interface StoreMedia { url: string; type: 'image' | 'video' | string }
export interface StoreVariant { id: number; sku: string; name: string | null; price: number; available: number }
export interface StoreDetail { id: number; name: string; slug: string; brand: string | null; description: string | null; categoryName: string | null; optionNames: string | null; media: StoreMedia[]; variants: StoreVariant[] }
export interface StoreCartItem { variantId: number; sku: string; productName: string; variantName: string | null; slug: string; price: number; available: number; imageUrl: string | null }
export interface MyOrder { id: number; orderNumber: string; status: string; totalAmount: number; orderedAt: string; paymentMethod: string | null; items: { productName: string; sku: string | null; quantity: number; unitPrice: number; lineTotal: number }[] }

// ---- Phí vận chuyển
export interface ShippingProvince { name: string; region: 'HCM' | 'NAM' | 'TRUNG' | 'BAC' | string }
export interface ShippingZone { code: string; name: string; fee: number }
export interface ShippingOptions { provinces: ShippingProvince[]; zones: ShippingZone[] }

// ---- Sổ địa chỉ
export interface Address { id: number; fullName: string; phone: string; province: string; hcmArea: 'inner' | 'outer' | null; addressLine: string; isDefault: boolean }

// ---- Mã giảm giá và quảng cáo
export interface StoreVoucher { code: string; description: string | null; type: 'percent' | 'fixed' | 'shipping' | string; value: number; maxDiscount: number | null; minOrder: number; endsAt: string | null }
export interface VoucherQuote { ok: boolean; message: string | null; discount: number; code: string | null; description: string | null }
export interface StoreBanner { id: number; placement: 'bar' | 'hero' | 'promo' | string; title: string; subtitle: string | null; buttonText: string | null; linkUrl: string | null; imageUrl: string | null; theme: 'red' | 'dark' | 'steel' | string }
export interface AdminVoucher { id: number; code: string; description: string | null; type: string; value: number; maxDiscount: number | null; minOrder: number; usageLimit: number | null; perUserLimit: number; usedCount: number; isPublic: boolean; isActive: boolean; startsAt: string | null; endsAt: string | null }
export interface AdminBanner extends StoreBanner { sortOrder: number; isActive: boolean; startsAt: string | null; endsAt: string | null }

// ---- Thanh toán
export interface StorePaymentMethod { code: string; name: string; kind: 'cod' | 'bank' | 'wallet' | string; bankBin: string | null; bankName: string | null; accountNumber: string | null; accountName: string | null; phone: string | null; qrImageUrl: string | null; note: string | null }
export interface BankConfig { enabled: boolean; bankBin: string; bankName: string; accountNumber: string; accountName: string }
export interface WalletConfig { enabled: boolean; accountName: string; phone: string; qrImageUrl: string; note: string }
export interface PaymentConfig { codEnabled: boolean; bank: BankConfig; momo: WalletConfig; zalopay: WalletConfig; shopeepay: WalletConfig }

export interface PaymentTransaction { id: number; provider: string; orderNumber: string | null; amount: number; content: string | null; result: string; note: string | null; createdAt: string }

export interface NotificationItem { id: number; kind: 'order' | 'voucher' | 'system' | string; title: string; body: string | null; link: string | null; createdAt: string; isNew: boolean }
export interface NotificationList { items: NotificationItem[]; unread: number }
