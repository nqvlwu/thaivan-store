namespace ShopApi.Dtos;

public record PagedResult<T>(List<T> Items, int Total, int Page, int PageSize);

// ---- Auth
public record LoginRequest(string Username, string Password);
public record ChangePasswordRequest(string OldPassword, string NewPassword);
public record RegisterRequest(string Username, string Password, string FullName, string? Phone, string? Email = null);
public record GoogleLoginRequest(string Credential);
public record GoogleTokenLoginRequest(string AccessToken);
public record FacebookLoginRequest(string AccessToken);

// ---- Danh mục
public record CategoryDto(int Id, string Name, string Slug, int? ParentId, int SortOrder, bool IsActive, int ProductCount);
public record CategorySaveRequest(string Name, int? ParentId, int SortOrder, bool IsActive);

// ---- Sản phẩm
public record VariantDto(long Id, string Sku, string? Name, string? Barcode, decimal CostPrice, decimal Price, int? WeightGram, bool IsActive, int Stock);
public record ProductDto(long Id, int? CategoryId, string? CategoryName, string Name, string Slug, string? Brand,
                         string? Description, string Status, bool IsPublishedWeb, List<VariantDto> Variants,
                         string? ImageUrl, string? ImageFolder, string? OptionNames);
public record VariantSaveRequest(long? Id, string Sku, string? Name, string? Barcode, decimal CostPrice, decimal Price,
                                 int? WeightGram, bool IsActive, int? InitialStock);
public record ProductSaveRequest(int? CategoryId, string Name, string? Brand, string? Description, string Status,
                                 bool IsPublishedWeb, List<VariantSaveRequest> Variants,
                                 string? ImageFolder = null, string? OptionNames = null);

// ---- Kho
public record InventoryRowDto(long VariantId, string Sku, string ProductName, string? VariantName, decimal Price, int OnHand, int Reserved);
public record AdjustRequest(long VariantId, int ChangeQty, string Reason, string? Note);

// ---- Đơn hàng
public record OrderListDto(long Id, string OrderNumber, string ChannelCode, string ChannelName, string Status,
                           string? BuyerName, decimal TotalAmount, DateTime OrderedAt, int ItemCount);
public record OrderItemDto(long Id, string ProductName, string? Sku, int Quantity, decimal UnitPrice, decimal Discount, decimal LineTotal);
public record OrderDetailDto(long Id, string OrderNumber, string ChannelCode, string ChannelName, string Status,
                             string? BuyerName, string? BuyerPhone, string? ShippingAddress, string? PaymentMethod,
                             decimal Subtotal, decimal ShippingFee, decimal SellerDiscount, decimal TotalAmount,
                             DateTime OrderedAt, List<OrderItemDto> Items, string? VoucherCode = null);
public record CreateOrderItem(long VariantId, int Quantity, decimal? UnitPrice);
public record CreateOrderRequest(string BuyerName, string? BuyerPhone, string? ShippingAddress, decimal ShippingFee,
                                 decimal Discount, string? PaymentMethod, List<CreateOrderItem> Items);
public record UpdateStatusRequest(string Status);

// ---- Báo cáo
public record ReportTotals(int Orders, int Cancelled, int ItemsSold, decimal Revenue, decimal Fees, decimal NetReceived, decimal Cogs, decimal Profit);
public record ChannelStat(string Code, string Name, int Orders, decimal Revenue, decimal NetReceived, decimal Profit);
public record DayStat(DateOnly Date, int Orders, decimal Revenue, decimal Profit);
public class TopProductDto
{
    public string Sku { get; set; } = "";
    public string ProductName { get; set; } = "";
    public long QtySold { get; set; }
    public decimal Revenue { get; set; }
}
public record ReportSummaryDto(DateOnly From, DateOnly To, ReportTotals Totals, List<ChannelStat> ByChannel,
                               List<DayStat> ByDay, List<TopProductDto> TopProducts);

// ---- Cửa hàng (public)
public record StoreCategoryDto(int Id, string Name, string Slug, int ProductCount);
public record StoreProductCardDto(long Id, string Name, string Slug, string? CategoryName, string? ImageUrl,
                                  decimal MinPrice, decimal MaxPrice, bool InStock);
public record StoreMediaDto(string Url, string Type);
public record StoreVariantDto(long Id, string Sku, string? Name, decimal Price, int Available);
public record StoreProductDetailDto(long Id, string Name, string Slug, string? Brand, string? Description,
                                    string? CategoryName, string? OptionNames,
                                    List<StoreMediaDto> Media, List<StoreVariantDto> Variants);
public record StoreCartItemDto(long VariantId, string Sku, string ProductName, string? VariantName, string Slug,
                               decimal Price, int Available, string? ImageUrl);
public record StoreCheckoutItem(long VariantId, int Quantity);
public record StoreCheckoutRequest(string BuyerName, string BuyerPhone, string Address, string? Note,
                                   string? PaymentMethod, List<StoreCheckoutItem> Items,
                                   string? Province = null, string? HcmArea = null, string? VoucherCode = null);
public record StoreOrderItemDto(string ProductName, string? Sku, int Quantity, decimal UnitPrice, decimal LineTotal);
public record StoreMyOrderDto(long Id, string OrderNumber, string Status, decimal TotalAmount, DateTime OrderedAt,
                              List<StoreOrderItemDto> Items, string? PaymentMethod = null);

// ---- Chat
public record ChatStartRequest(string? Name, string? Phone);
public record ChatSendRequest(string Body);
public record ChatStatusRequest(string Status);
public record ChatMessageDto(long Id, string Sender, string Body, DateTime CreatedAt);
public record ChatConversationDto(long Id, string? VisitorName, string? VisitorPhone, bool HasAccount, string Status,
                                  DateTime LastMessageAt, string? LastMessagePreview, int UnreadByStaff);

// ---- Phí vận chuyển
public record ShippingProvinceDto(string Name, string Region);          // Region: HCM | NAM | TRUNG | BAC
public record ShippingZoneDto(string Code, string Name, decimal Fee);
public record StoreShippingOptionsDto(List<ShippingProvinceDto> Provinces, List<ShippingZoneDto> Zones);
public record ShippingAdminDto(List<ShippingZoneDto> Zones, List<ShippingProvinceDto> Provinces);
public record UpdateFeeRequest(decimal Fee);
public record UpdateOrderShippingRequest(decimal ShippingFee);

// ---- Sổ địa chỉ
public record AddressDto(long Id, string FullName, string Phone, string Province, string? HcmArea, string AddressLine, bool IsDefault);
public record AddressSaveRequest(string FullName, string Phone, string Province, string? HcmArea, string AddressLine, bool IsDefault = false);

// ---- Mã giảm giá
public record VoucherDto(long Id, string Code, string? Description, string Type, decimal Value, decimal? MaxDiscount,
                         decimal MinOrder, int? UsageLimit, int PerUserLimit, int UsedCount, bool IsPublic, bool IsActive,
                         DateTime? StartsAt, DateTime? EndsAt);
public record VoucherSaveRequest(string Code, string? Description, string Type, decimal Value, decimal? MaxDiscount,
                                 decimal MinOrder, int? UsageLimit, int PerUserLimit, bool IsPublic, bool IsActive,
                                 DateTime? StartsAt, DateTime? EndsAt);
public record StoreVoucherDto(string Code, string? Description, string Type, decimal Value, decimal? MaxDiscount,
                              decimal MinOrder, DateTime? EndsAt);
public record VoucherQuoteRequest(string Code, List<StoreCheckoutItem> Items, string? Province, string? HcmArea, string? Phone);
public record VoucherQuoteDto(bool Ok, string? Message, decimal Discount, string? Code, string? Description);

// ---- Banner quảng cáo
public record BannerDto(long Id, string Placement, string Title, string? Subtitle, string? ButtonText, string? LinkUrl,
                        string? ImageUrl, string Theme, int SortOrder, bool IsActive, DateTime? StartsAt, DateTime? EndsAt);
public record BannerSaveRequest(string Placement, string Title, string? Subtitle, string? ButtonText, string? LinkUrl,
                                string? ImageUrl, string Theme, int SortOrder, bool IsActive, DateTime? StartsAt, DateTime? EndsAt);
public record StoreBannerDto(long Id, string Placement, string Title, string? Subtitle, string? ButtonText, string? LinkUrl,
                             string? ImageUrl, string Theme);

// ---- Trợ lý chat
public record ChatbotSettingsDto(bool Enabled, string Fallback, string DefaultFallback);
public record ChatbotSettingsRequest(bool Enabled, string? Fallback);
public record FaqDto(long Id, string Keywords, string Answer, bool IsActive, int SortOrder);
public record FaqSaveRequest(string Keywords, string Answer, bool IsActive, int SortOrder);
public record BotTestRequest(string Message);
public record BotTestDto(string? Reply, bool NeedsStaff);

// ---- Thanh toán
/// Hình thức thanh toán khách chọn được ở trang đặt hàng. Code: COD, BANK, MOMO, ZALOPAY, SHOPEEPAY. Kind: cod, bank, wallet.
public record StorePaymentMethodDto(string Code, string Name, string Kind, string? BankBin, string? BankName,
                                    string? AccountNumber, string? AccountName, string? Phone, string? QrImageUrl, string? Note);

public record PaymentTransactionDto(long Id, string Provider, string? OrderNumber, decimal Amount, string? Content, string Result, string? Note, DateTime CreatedAt);

public record NotificationDto(long Id, string Kind, string Title, string? Body, string? Link, DateTime CreatedAt, bool IsNew);
public record NotificationListDto(List<NotificationDto> Items, int Unread);
