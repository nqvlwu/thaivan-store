using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Entities;

namespace ShopApi.Services;

public record WebOrderLine(long VariantId, int Quantity, decimal? UnitPrice);
public record WebOrderInput(string BuyerName, string? BuyerPhone, string? Address, string? Note, string? PaymentMethod,
                            decimal ShippingFee, decimal Discount, long? UserId, string? Actor, List<WebOrderLine> Items,
                            string? Province = null, string? Zone = null, string? VoucherCode = null);
public record WebOrderResult(Order? Order, string? Error);

/// Tạo đơn hàng kênh WEB và trừ tồn kho. Dùng chung cho nhân viên tạo đơn và khách tự đặt hàng.
public class WebOrderService(AppDbContext db, ReportService reports, VoucherService vouchers)
{
    private static WebOrderResult Fail(string message) => new(null, message);

    public async Task<WebOrderResult> CreateAsync(WebOrderInput req)
    {
        if (string.IsNullOrWhiteSpace(req.BuyerName)) return Fail("Cần nhập tên người mua");
        if (req.Items.Count == 0) return Fail("Đơn hàng chưa có sản phẩm");
        if (req.Items.Any(i => i.Quantity <= 0)) return Fail("Số lượng phải lớn hơn 0");
        if (req.ShippingFee < 0 || req.Discount < 0) return Fail("Phí ship/giảm giá không được âm");

        var ids = req.Items.Select(i => i.VariantId).Distinct().ToList();
        var variants = await db.ProductVariants.Include(v => v.Product)
            .Where(v => ids.Contains(v.Id) && v.IsActive).ToListAsync();
        if (variants.Count != ids.Count) return Fail("Có sản phẩm không tồn tại hoặc đã ngừng bán");

        var qtyByVariant = req.Items.GroupBy(i => i.VariantId).ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));
        var web = await db.Channels.FirstAsync(c => c.Code == "WEB");
        var now = DateTime.UtcNow;

        await using var tx = await db.Database.BeginTransactionAsync();

        // Khóa các dòng tồn kho liên quan để hai khách đặt cùng lúc không làm tồn kho bị âm
        var idArray = ids.ToArray();
        var inventories = await db.Inventories
            .FromSqlInterpolated($"SELECT * FROM inventory WHERE variant_id = ANY({idArray}) FOR UPDATE")
            .ToListAsync();

        foreach (var (variantId, qty) in qtyByVariant)
        {
            var inv = inventories.FirstOrDefault(i => i.VariantId == variantId);
            var available = inv == null ? 0 : inv.QuantityOnHand - inv.QuantityReserved;
            if (available < qty)
            {
                var v = variants.First(x => x.Id == variantId);
                return Fail($"{v.Sku}: chỉ còn {Math.Max(0, available)} trong kho, không đủ {qty}");
            }
        }

        var address = new Dictionary<string, string>();
        if (!string.IsNullOrWhiteSpace(req.Address)) address["address"] = req.Address.Trim();
        if (!string.IsNullOrWhiteSpace(req.Note)) address["note"] = req.Note.Trim();

        var order = new Order
        {
            ChannelId = web.Id,
            OrderNumber = $"WEB{now:yyMMddHHmmss}{Random.Shared.Next(1000, 9999)}",
            Status = "pending",
            BuyerName = req.BuyerName.Trim(),
            BuyerPhone = req.BuyerPhone,
            ShippingAddress = address.Count == 0 ? null : JsonSerializer.Serialize(address),
            PaymentMethod = req.PaymentMethod,
            ShippingFee = req.ShippingFee,
            SellerDiscount = req.Discount,
            UserId = req.UserId,
            ShippingProvince = req.Province,
            ShippingZone = req.Zone,
            OrderedAt = now, CreatedAt = now, UpdatedAt = now
        };
        foreach (var item in req.Items)
        {
            var v = variants.First(x => x.Id == item.VariantId);
            var price = item.UnitPrice ?? v.Price;
            order.Items.Add(new OrderItem
            {
                VariantId = v.Id, ExternalSku = v.Sku,
                ProductName = v.Product!.Name + (string.IsNullOrWhiteSpace(v.Name) ? "" : " - " + v.Name),
                Quantity = item.Quantity, UnitPrice = price, CostPrice = v.CostPrice,
                LineTotal = price * item.Quantity
            });
        }
        order.Subtotal = order.Items.Sum(i => i.LineTotal);

        // Mã giảm giá: khóa dòng mã để hai khách dùng cùng lúc không vượt số lượt cho phép
        Voucher? voucher = null;
        if (!string.IsNullOrWhiteSpace(req.VoucherCode))
        {
            var code = VoucherService.Normalize(req.VoucherCode);
            voucher = (await db.Vouchers
                .FromSqlInterpolated($"SELECT * FROM vouchers WHERE upper(code) = {code} FOR UPDATE")
                .ToListAsync()).FirstOrDefault();
            if (voucher == null) return Fail("Mã giảm giá không tồn tại");
            var eval = await vouchers.EvaluateAsync(voucher, order.Subtotal, req.ShippingFee, req.UserId, req.BuyerPhone);
            if (!eval.Ok) return Fail(eval.Error ?? "Mã giảm giá không hợp lệ");
            order.SellerDiscount += eval.Discount;
            order.VoucherCode = voucher.Code;
        }
        order.TotalAmount = Math.Max(0, order.Subtotal - order.SellerDiscount + order.ShippingFee);

        db.Orders.Add(order);
        foreach (var (variantId, qty) in qtyByVariant)
        {
            var inv = inventories.First(i => i.VariantId == variantId);
            inv.QuantityOnHand -= qty;
            inv.UpdatedAt = now;
        }
        await db.SaveChangesAsync();

        foreach (var (variantId, qty) in qtyByVariant)
            db.InventoryMovements.Add(new InventoryMovement
            {
                VariantId = variantId, ChangeQty = -qty, Reason = "sale", RefType = "order", RefId = order.Id,
                CreatedBy = req.Actor, CreatedAt = now
            });
        if (voucher != null)
        {
            voucher.UsedCount++;
            db.VoucherRedemptions.Add(new VoucherRedemption
            {
                VoucherId = voucher.Id, OrderId = order.Id, UserId = req.UserId,
                Phone = VoucherService.Digits(req.BuyerPhone), CreatedAt = now
            });
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();

        var today = ReportService.VnToday();
        await reports.RefreshAsync(today, today);
        return new WebOrderResult(order, null);
    }
}
