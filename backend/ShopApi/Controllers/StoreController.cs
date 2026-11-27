using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

/// API công khai cho web bán hàng (khách xem sản phẩm, đặt hàng). Không dùng giá do trình duyệt gửi lên:
/// giá luôn lấy từ database.
[ApiController]
[Route("api/store")]
public class StoreController(AppDbContext db, WebOrderService orders, VoucherService vouchers, PaymentConfigService payments) : ControllerBase
{
    /// Sản phẩm đang bán, bật hiển thị trên web và còn ít nhất 1 biến thể
    private IQueryable<Product> Visible() => db.Products.AsNoTracking()
        .Where(p => p.Status == "active" && p.IsPublishedWeb && p.Variants.Any(v => v.IsActive));

    /// Đơn đã được xác nhận thanh toán chưa (trang "Đặt hàng thành công" hỏi mỗi vài giây để tự cập nhật)
    [HttpGet("orders/{orderNumber}/payment-status")]
    public async Task<IActionResult> PaymentStatus(string orderNumber)
    {
        var status = await db.Orders.AsNoTracking().Where(o => o.OrderNumber == orderNumber).Select(o => o.Status).FirstOrDefaultAsync();
        if (status == null) return NotFound();
        return Ok(new { paid = status is "paid" or "processing" or "shipped" or "completed" });
    }

    /// Mã giảm giá công khai đang dùng được (hiện trên trang chủ và trang đặt hàng)
    [HttpGet("vouchers")]
    public async Task<List<StoreVoucherDto>> Vouchers()
    {
        var now = DateTime.UtcNow;
        return await db.Vouchers.AsNoTracking()
            .Where(v => v.IsPublic && v.IsActive && (v.StartsAt == null || v.StartsAt <= now) && (v.EndsAt == null || v.EndsAt >= now)
                        && (v.UsageLimit == null || v.UsedCount < v.UsageLimit))
            .OrderByDescending(v => v.Id).Take(10)
            .Select(v => new StoreVoucherDto(v.Code, v.Description, v.Type, v.Value, v.MaxDiscount, v.MinOrder, v.EndsAt))
            .ToListAsync();
    }

    /// Xem trước số tiền được giảm khi áp mã (tính theo giá và phí vận chuyển thật ở server)
    [HttpPost("vouchers/quote")]
    public async Task<VoucherQuoteDto> QuoteVoucher(VoucherQuoteRequest req)
    {
        var code = VoucherService.Normalize(req.Code);
        if (code.Length == 0) return new(false, "Vui lòng nhập mã giảm giá", 0, null, null);
        var voucher = await db.Vouchers.AsNoTracking().FirstOrDefaultAsync(v => v.Code == code);
        if (voucher == null) return new(false, "Mã giảm giá không tồn tại", 0, null, null);

        var items = (req.Items ?? new List<StoreCheckoutItem>()).Take(50).ToList();
        var ids = items.Select(i => i.VariantId).Distinct().ToList();
        var prices = await db.ProductVariants.AsNoTracking().Where(v => ids.Contains(v.Id) && v.IsActive)
            .ToDictionaryAsync(v => v.Id, v => v.Price);
        decimal subtotal = 0;
        foreach (var i in items)
            if (i.Quantity > 0 && i.Quantity <= 100 && prices.TryGetValue(i.VariantId, out var price)) subtotal += price * i.Quantity;

        decimal ship = 0;
        var zoneCode = ShippingAreas.ZoneFor(req.Province, req.HcmArea);
        if (zoneCode != null)
            ship = await db.ShippingZones.AsNoTracking().Where(z => z.Code == zoneCode).Select(z => z.Fee).FirstOrDefaultAsync();

        long? userId = null;
        if (User.Identity?.IsAuthenticated == true && long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var uid)) userId = uid;

        var r = await vouchers.EvaluateAsync(voucher, subtotal, ship, userId, req.Phone);
        return new(r.Ok, r.Error, r.Discount, voucher.Code, voucher.Description);
    }

    /// Banner quảng cáo đang chạy
    [HttpGet("banners")]
    public async Task<List<StoreBannerDto>> Banners()
    {
        var now = DateTime.UtcNow;
        return await db.Banners.AsNoTracking()
            .Where(b => b.IsActive && (b.StartsAt == null || b.StartsAt <= now) && (b.EndsAt == null || b.EndsAt >= now))
            .OrderBy(b => b.SortOrder).ThenByDescending(b => b.Id)
            .Select(b => new StoreBannerDto(b.Id, b.Placement, b.Title, b.Subtitle, b.ButtonText, b.LinkUrl, b.ImageUrl, b.Theme))
            .ToListAsync();
    }

    /// Sản phẩm bán chạy trong 90 ngày gần nhất (theo số lượng đã bán, không tính đơn hủy/hoàn)
    [HttpGet("best-sellers")]
    public async Task<List<StoreProductCardDto>> BestSellers()
    {
        var since = DateTime.UtcNow.AddDays(-90);
        var ranked = await db.OrderItems.AsNoTracking()
            .Where(i => i.VariantId != null
                        && db.Orders.Any(o => o.Id == i.OrderId && o.OrderedAt >= since && o.Status != "cancelled" && o.Status != "returned"))
            .Join(db.ProductVariants, i => i.VariantId!.Value, v => v.Id, (i, v) => new { v.ProductId, i.Quantity })
            .GroupBy(x => x.ProductId)
            .Select(g => new { ProductId = g.Key, Qty = g.Sum(x => x.Quantity) })
            .OrderByDescending(x => x.Qty).Take(8).ToListAsync();
        var ids = ranked.Select(r => r.ProductId).ToList();
        if (ids.Count == 0) return new List<StoreProductCardDto>();

        var cards = await Visible().Where(p => ids.Contains(p.Id))
            .Select(p => new StoreProductCardDto(
                p.Id, p.Name, p.Slug, p.Category == null ? null : p.Category.Name,
                p.Images.Where(i => i.MediaType == "image").OrderBy(i => i.SortOrder).Select(i => i.Url).FirstOrDefault(),
                p.Variants.Where(v => v.IsActive).Min(v => (decimal?)v.Price) ?? 0,
                p.Variants.Where(v => v.IsActive).Max(v => (decimal?)v.Price) ?? 0,
                p.Variants.Any(v => v.IsActive && v.Inventory != null && v.Inventory.QuantityOnHand - v.Inventory.QuantityReserved > 0)))
            .ToListAsync();
        return ids.Select(id => cards.FirstOrDefault(c => c.Id == id)).Where(c => c != null).Select(c => c!).ToList();
    }

    /// Danh sách tỉnh/thành và bảng phí vận chuyển theo khu vực
    [HttpGet("shipping/options")]
    public async Task<StoreShippingOptionsDto> ShippingOptions()
    {
        var zones = await db.ShippingZones.AsNoTracking().OrderBy(z => z.SortOrder)
            .Select(z => new ShippingZoneDto(z.Code, z.Name, z.Fee)).ToListAsync();
        var provinces = ShippingAreas.Provinces.Select(p => new ShippingProvinceDto(p.Name, p.Region)).ToList();
        return new StoreShippingOptionsDto(provinces, zones);
    }

    [HttpGet("categories")]
    public async Task<List<StoreCategoryDto>> Categories()
    {
        var list = await db.Categories.AsNoTracking().Where(c => c.IsActive)
            .OrderBy(c => c.SortOrder).ThenBy(c => c.Name)
            .Select(c => new StoreCategoryDto(c.Id, c.Name, c.Slug,
                db.Products.Count(p => p.CategoryId == c.Id && p.Status == "active" && p.IsPublishedWeb)))
            .ToListAsync();
        return list.Where(c => c.ProductCount > 0).ToList();
    }

    [HttpGet("products")]
    public async Task<PagedResult<StoreProductCardDto>> Products(string? q, int? categoryId, string? sort, int page = 1, int pageSize = 12)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 48);

        var query = Visible();
        if (!string.IsNullOrWhiteSpace(q))
        {
            // tìm không dấu và không cần đúng thứ tự từ: "so bien xe" vẫn ra "Khung Biển Số Xe Máy"
            foreach (var token in TextSearch.Tokens(q))
                query = query.Where(p => p.SearchText!.Contains(token));
        }
        if (categoryId.HasValue) query = query.Where(p => p.CategoryId == categoryId);

        var total = await query.CountAsync();
        IOrderedQueryable<Product> ordered = sort switch
        {
            "price_asc" => query.OrderBy(p => p.Variants.Where(v => v.IsActive).Min(v => (decimal?)v.Price)),
            "price_desc" => query.OrderByDescending(p => p.Variants.Where(v => v.IsActive).Min(v => (decimal?)v.Price)),
            _ => query.OrderByDescending(p => p.Id)
        };

        var items = await ordered.Skip((page - 1) * pageSize).Take(pageSize)
            .Select(p => new StoreProductCardDto(
                p.Id, p.Name, p.Slug, p.Category == null ? null : p.Category.Name,
                p.Images.Where(i => i.MediaType == "image").OrderBy(i => i.SortOrder).Select(i => i.Url).FirstOrDefault(),
                p.Variants.Where(v => v.IsActive).Min(v => (decimal?)v.Price) ?? 0,
                p.Variants.Where(v => v.IsActive).Max(v => (decimal?)v.Price) ?? 0,
                p.Variants.Any(v => v.IsActive && v.Inventory != null && v.Inventory.QuantityOnHand - v.Inventory.QuantityReserved > 0)))
            .ToListAsync();
        return new PagedResult<StoreProductCardDto>(items, total, page, pageSize);
    }

    [HttpGet("products/{slug}")]
    public async Task<ActionResult<StoreProductDetailDto>> Detail(string slug)
    {
        var dto = await Visible().Where(p => p.Slug == slug)
            .Select(p => new StoreProductDetailDto(
                p.Id, p.Name, p.Slug, p.Brand, p.Description,
                p.Category == null ? null : p.Category.Name, p.OptionNames,
                p.Images.OrderBy(i => i.SortOrder).Select(i => new StoreMediaDto(i.Url, i.MediaType)).ToList(),
                p.Variants.Where(v => v.IsActive).OrderBy(v => v.Id)
                    .Select(v => new StoreVariantDto(v.Id, v.Sku, v.Name, v.Price,
                        v.Inventory == null ? 0 : v.Inventory.QuantityOnHand - v.Inventory.QuantityReserved))
                    .ToList()))
            .FirstOrDefaultAsync();
        return dto == null ? NotFound() : dto;
    }

    /// Thông tin mới nhất (giá, còn hàng) của các biến thể trong giỏ: ?ids=1,2,3
    [HttpGet("cart-items")]
    public async Task<List<StoreCartItemDto>> CartItems(string? ids)
    {
        var idList = (ids ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(s => long.TryParse(s, out var n) ? n : 0).Where(n => n > 0).Distinct().Take(50).ToList();
        if (idList.Count == 0) return new List<StoreCartItemDto>();

        return await db.ProductVariants.AsNoTracking()
            .Where(v => idList.Contains(v.Id) && v.IsActive && v.Product!.Status == "active" && v.Product.IsPublishedWeb)
            .Select(v => new StoreCartItemDto(v.Id, v.Sku, v.Product!.Name, v.Name, v.Product.Slug, v.Price,
                v.Inventory == null ? 0 : v.Inventory.QuantityOnHand - v.Inventory.QuantityReserved,
                v.Product.Images.Where(i => i.MediaType == "image").OrderBy(i => i.SortOrder).Select(i => i.Url).FirstOrDefault()))
            .ToListAsync();
    }

    /// Khách đặt hàng: bắt buộc đăng nhập, đơn luôn gắn vào tài khoản của người đặt
    [HttpPost("orders")]
    [Authorize]
    public async Task<IActionResult> Checkout(StoreCheckoutRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.BuyerName)) return BadRequest(new { message = "Vui lòng nhập họ tên" });
        var phone = new string((req.BuyerPhone ?? "").Where(char.IsDigit).ToArray());
        if (phone.Length < 9 || phone.Length > 11) return BadRequest(new { message = "Số điện thoại không hợp lệ" });
        if (string.IsNullOrWhiteSpace(req.Address)) return BadRequest(new { message = "Vui lòng nhập địa chỉ nhận hàng" });
        if (req.Items == null || req.Items.Count == 0 || req.Items.Count > 50)
            return BadRequest(new { message = "Giỏ hàng trống hoặc quá lớn" });
        if (req.Items.Any(i => i.Quantity <= 0 || i.Quantity > 100))
            return BadRequest(new { message = "Số lượng không hợp lệ" });

        var ids = req.Items.Select(i => i.VariantId).Distinct().ToList();
        var okCount = await db.ProductVariants.CountAsync(v => ids.Contains(v.Id) && v.IsActive
            && v.Product!.Status == "active" && v.Product.IsPublishedWeb);
        if (okCount != ids.Count) return BadRequest(new { message = "Có sản phẩm trong giỏ không còn được bán" });

        long? userId = null;
        if (User.Identity?.IsAuthenticated == true && long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var uid))
            userId = uid;

        // Phí vận chuyển luôn tính ở server theo tỉnh/thành khách chọn (không tin số tiền từ trình duyệt)
        var zoneCode = ShippingAreas.ZoneFor(req.Province, req.HcmArea);
        if (zoneCode == null)
            return BadRequest(new
            {
                message = req.Province == ShippingAreas.Hcm
                    ? "Vui lòng chọn khu vực trong TP.HCM (nội thành hay ngoại thành)"
                    : "Vui lòng chọn tỉnh/thành phố nhận hàng"
            });
        var zone = await db.ShippingZones.AsNoTracking().FirstOrDefaultAsync(z => z.Code == zoneCode);
        if (zone == null) return BadRequest(new { message = "Chưa cấu hình phí vận chuyển cho khu vực này" });

        // chỉ nhận các hình thức cửa hàng đang bật: COD, BANK, MOMO, ZALOPAY, SHOPEEPAY
        var payment = string.IsNullOrWhiteSpace(req.PaymentMethod) ? "COD" : req.PaymentMethod.Trim().ToUpperInvariant();
        if (payment == "CHUYỂN KHOẢN") payment = "BANK";   // tương thích bản cũ
        if (!(await payments.EnabledCodesAsync()).Contains(payment))
            return BadRequest(new { message = "Hình thức thanh toán này hiện không được hỗ trợ, vui lòng chọn lại" });
        var result = await orders.CreateAsync(new WebOrderInput(
            req.BuyerName.Trim(), phone, req.Address.Trim(), req.Note, payment,
            zone.Fee, 0, userId, User.Identity?.Name ?? "khach-hang",
            req.Items.Select(i => new WebOrderLine(i.VariantId, i.Quantity, null)).ToList(),
            req.Province, zoneCode, req.VoucherCode));

        if (result.Order == null) return BadRequest(new { message = result.Error });
        await Notify.OrderPlacedAsync(db, userId, result.Order.OrderNumber);
        return Ok(new
        {
            orderNumber = result.Order.OrderNumber,
            total = result.Order.TotalAmount,
            shippingFee = result.Order.ShippingFee,
            discount = result.Order.SellerDiscount,
            voucherCode = result.Order.VoucherCode,
            paymentMethod = result.Order.PaymentMethod
        });
    }

    /// Lịch sử đơn của người đang đăng nhập
    [HttpGet("my-orders")]
    [Authorize]
    public async Task<List<StoreMyOrderDto>> MyOrders()
    {
        var uid = long.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        return await db.Orders.AsNoTracking().Where(o => o.UserId == uid)
            .OrderByDescending(o => o.OrderedAt).Take(50)
            .Select(o => new StoreMyOrderDto(o.Id, o.OrderNumber, o.Status, o.TotalAmount, o.OrderedAt,
                o.Items.Select(i => new StoreOrderItemDto(i.ProductName, i.ExternalSku, i.Quantity, i.UnitPrice, i.LineTotal)).ToList(), o.PaymentMethod))
            .ToListAsync();
    }
}
