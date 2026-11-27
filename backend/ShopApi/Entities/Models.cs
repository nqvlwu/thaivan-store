namespace ShopApi.Entities;

public class Channel
{
    public short Id { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public bool IsActive { get; set; } = true;
}

public class Category
{
    public int Id { get; set; }
    public int? ParentId { get; set; }
    public string Name { get; set; } = "";
    public string Slug { get; set; } = "";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public class Product
{
    public long Id { get; set; }
    public int? CategoryId { get; set; }
    public Category? Category { get; set; }
    public string Name { get; set; } = "";
    public string Slug { get; set; } = "";
    public string? Brand { get; set; }
    public string? Description { get; set; }
    public string Status { get; set; } = "draft";
    public bool IsPublishedWeb { get; set; }
    public string? ImageFolder { get; set; }     // thư mục ảnh trong uploads/products/<ImageFolder>
    public string? OptionNames { get; set; }     // tên các nhóm lựa chọn, vd "Lỗ / Màu sắc"
    public string? SearchText { get; set; }      // tên + thương hiệu không dấu (cột tự tính trong database, chỉ đọc)
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public List<ProductVariant> Variants { get; set; } = new();
    public List<ProductImage> Images { get; set; } = new();
}

public class ProductImage
{
    public long Id { get; set; }
    public long ProductId { get; set; }
    public long? VariantId { get; set; }
    public string Url { get; set; } = "";
    public int SortOrder { get; set; }
    public string MediaType { get; set; } = "image";   // image | video
}

public class ProductVariant
{
    public long Id { get; set; }
    public long ProductId { get; set; }
    public Product? Product { get; set; }
    public string Sku { get; set; } = "";
    public string? Name { get; set; }
    public string? Barcode { get; set; }
    public decimal CostPrice { get; set; }
    public decimal Price { get; set; }
    public int? WeightGram { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public Inventory? Inventory { get; set; }
}

public class Inventory
{
    public long VariantId { get; set; }
    public ProductVariant? Variant { get; set; }
    public int QuantityOnHand { get; set; }
    public int QuantityReserved { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class InventoryMovement
{
    public long Id { get; set; }
    public long VariantId { get; set; }
    public int ChangeQty { get; set; }
    public string Reason { get; set; } = "adjustment";
    public string? RefType { get; set; }
    public long? RefId { get; set; }
    public string? Note { get; set; }
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class Order
{
    public long Id { get; set; }
    public short ChannelId { get; set; }
    public Channel? Channel { get; set; }
    public long? ShopConnectionId { get; set; }
    public string? ExternalOrderId { get; set; }
    public string OrderNumber { get; set; } = "";
    public string Status { get; set; } = "pending";
    public string? BuyerName { get; set; }
    public string? BuyerPhone { get; set; }
    public string? ShippingAddress { get; set; }   // cột jsonb: {"address": "..."}
    public string Currency { get; set; } = "VND";
    public decimal Subtotal { get; set; }
    public decimal ShippingFee { get; set; }
    public decimal SellerDiscount { get; set; }
    public decimal PlatformDiscount { get; set; }
    public decimal TotalAmount { get; set; }
    public string? PaymentMethod { get; set; }
    public long? UserId { get; set; }            // tài khoản khách đã đặt đơn (nếu có)
    public string? ShippingProvince { get; set; }  // tỉnh/thành khách chọn khi đặt hàng
    public string? ShippingZone { get; set; }      // mã khu vực tính phí (HCM_NOI, NAM, BAC...)
    public string? VoucherCode { get; set; }       // mã giảm giá đã dùng (nếu có)
    public DateTime OrderedAt { get; set; }
    public DateTime? PaidAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime? CancelledAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public List<OrderItem> Items { get; set; } = new();
}

public class OrderItem
{
    public long Id { get; set; }
    public long OrderId { get; set; }
    public long? VariantId { get; set; }
    public string? ExternalSku { get; set; }
    public string ProductName { get; set; } = "";
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal Discount { get; set; }
    public decimal CostPrice { get; set; }
    public decimal LineTotal { get; set; }
}

public class DailySalesSummary
{
    public DateOnly SummaryDate { get; set; }
    public short ChannelId { get; set; }
    public long ShopConnectionId { get; set; }
    public int OrdersCount { get; set; }
    public int CancelledCount { get; set; }
    public int ItemsSold { get; set; }
    public decimal GrossRevenue { get; set; }
    public decimal PlatformFees { get; set; }
    public decimal NetReceived { get; set; }
    public decimal Cogs { get; set; }
    public decimal GrossProfit { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class AppUser
{
    public long Id { get; set; }
    public string Username { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string? FullName { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? GoogleId { get; set; }
    public string? FacebookId { get; set; }
    public string Role { get; set; } = "staff";
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }
}

public class ChatConversation
{
    public long Id { get; set; }
    public string VisitorToken { get; set; } = "";     // mã bí mật lưu trong trình duyệt của khách
    public long? UserId { get; set; }
    public string? VisitorName { get; set; }
    public string? VisitorPhone { get; set; }
    public string Status { get; set; } = "open";       // open | closed
    public DateTime LastMessageAt { get; set; }
    public string? LastMessagePreview { get; set; }
    public int UnreadByStaff { get; set; }
    public int UnreadByVisitor { get; set; }
    public DateTime? BotPausedUntil { get; set; }   // khách xin gặp nhân viên: trợ lý tạm im lặng đến lúc này
    public DateTime CreatedAt { get; set; }
}

public class ChatMessage
{
    public long Id { get; set; }
    public long ConversationId { get; set; }
    public string Sender { get; set; } = "visitor";    // visitor | staff
    public long? StaffUserId { get; set; }
    public string Body { get; set; } = "";
    public DateTime CreatedAt { get; set; }
}

/// Bảng phí vận chuyển theo khu vực
public class ShippingZone
{
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public decimal Fee { get; set; }
    public int SortOrder { get; set; }
    public DateTime UpdatedAt { get; set; }
}

/// Địa chỉ nhận hàng đã lưu của khách (sổ địa chỉ)
public class CustomerAddress
{
    public long Id { get; set; }
    public long UserId { get; set; }
    public string FullName { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Province { get; set; } = "";
    public string? HcmArea { get; set; }          // inner | outer (chỉ khi tỉnh/thành là TP.HCM)
    public string AddressLine { get; set; } = "";
    public bool IsDefault { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

/// Mã giảm giá. Type: percent (giảm %), fixed (giảm số tiền), shipping (giảm phí vận chuyển)
public class Voucher
{
    public long Id { get; set; }
    public string Code { get; set; } = "";
    public string? Description { get; set; }
    public string Type { get; set; } = "percent";
    public decimal Value { get; set; }
    public decimal? MaxDiscount { get; set; }
    public decimal MinOrder { get; set; }
    public int? UsageLimit { get; set; }
    public int PerUserLimit { get; set; } = 1;
    public int UsedCount { get; set; }
    public bool IsPublic { get; set; } = true;
    public bool IsActive { get; set; } = true;
    public DateTime? StartsAt { get; set; }
    public DateTime? EndsAt { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class VoucherRedemption
{
    public long Id { get; set; }
    public long VoucherId { get; set; }
    public long OrderId { get; set; }
    public long? UserId { get; set; }
    public string? Phone { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// Quảng cáo trên trang chủ. Placement: bar (thanh thông báo), hero (banner lớn), promo (ô ưu đãi nhỏ)
public class Banner
{
    public long Id { get; set; }
    public string Placement { get; set; } = "hero";
    public string Title { get; set; } = "";
    public string? Subtitle { get; set; }
    public string? ButtonText { get; set; }
    public string? LinkUrl { get; set; }
    public string? ImageUrl { get; set; }
    public string Theme { get; set; } = "red";
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime? StartsAt { get; set; }
    public DateTime? EndsAt { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// Câu hỏi thường gặp do chủ shop dạy cho trợ lý chat
public class ChatFaq
{
    public long Id { get; set; }
    public string Keywords { get; set; } = "";
    public string Answer { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// Cài đặt chung của website (khóa - giá trị)
public class SiteSetting
{
    public string Key { get; set; } = "";
    public string Value { get; set; } = "";
    public DateTime UpdatedAt { get; set; }
}

/// Nhật ký giao dịch tiền vào (từ SePay hoặc giả lập) dùng để tự xác nhận thanh toán
public class PaymentTransaction
{
    public long Id { get; set; }
    public string Provider { get; set; } = "";
    public string ProviderTxId { get; set; } = "";
    public long? OrderId { get; set; }
    public string? OrderNumber { get; set; }
    public decimal Amount { get; set; }
    public string? Content { get; set; }
    public string? ReferenceCode { get; set; }
    public DateTime? TransactionDate { get; set; }
    public string Result { get; set; } = "";
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// Thông báo cho khách (đơn hàng đổi trạng thái, mã giảm giá mới). UserId = null: gửi cho mọi khách.
public class Notification
{
    public long Id { get; set; }
    public long? UserId { get; set; }
    public string Kind { get; set; } = "system";
    public string Title { get; set; } = "";
    public string? Body { get; set; }
    public string? Link { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// Thời điểm khách đã đọc thông báo lần gần nhất
public class NotificationRead
{
    public long UserId { get; set; }
    public DateTime ReadAt { get; set; }
}
