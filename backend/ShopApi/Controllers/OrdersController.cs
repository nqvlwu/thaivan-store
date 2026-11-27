using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

[ApiController]
[Route("api/orders")]
[Authorize(Roles = "admin,staff")]
public class OrdersController(AppDbContext db, ReportService reports, WebOrderService orders) : ControllerBase
{
    private static readonly string[] Statuses = ["pending", "paid", "processing", "shipped", "completed", "cancelled", "returned"];
    private static readonly string[] Closed = ["cancelled", "returned"];

    [HttpGet]
    public async Task<PagedResult<OrderListDto>> List(string? channel, string? status, string? q,
        [FromQuery(Name = "from")] DateOnly? fromDate, [FromQuery(Name = "to")] DateOnly? toDate, int page = 1, int pageSize = 20)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Orders.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(channel)) query = query.Where(o => o.Channel!.Code == channel);
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(o => o.Status == status);
        if (!string.IsNullOrWhiteSpace(q))
        {
            var k = q.Trim().ToLower();
            query = query.Where(o => o.OrderNumber.ToLower().Contains(k)
                || (o.BuyerName != null && o.BuyerName.ToLower().Contains(k))
                || (o.ExternalOrderId != null && o.ExternalOrderId.ToLower().Contains(k)));
        }
        // lọc theo ngày giờ Việt Nam (UTC+7)
        if (fromDate.HasValue)
        {
            var fromUtc = DateTime.SpecifyKind(fromDate.Value.ToDateTime(TimeOnly.MinValue).AddHours(-7), DateTimeKind.Utc);
            query = query.Where(o => o.OrderedAt >= fromUtc);
        }
        if (toDate.HasValue)
        {
            var toUtc = DateTime.SpecifyKind(toDate.Value.AddDays(1).ToDateTime(TimeOnly.MinValue).AddHours(-7), DateTimeKind.Utc);
            query = query.Where(o => o.OrderedAt < toUtc);
        }

        var total = await query.CountAsync();
        var items = await query.OrderByDescending(o => o.OrderedAt).Skip((page - 1) * pageSize).Take(pageSize)
            .Select(o => new OrderListDto(o.Id, o.OrderNumber, o.Channel!.Code, o.Channel.Name, o.Status,
                o.BuyerName, o.TotalAmount, o.OrderedAt, o.Items.Count))
            .ToListAsync();
        return new PagedResult<OrderListDto>(items, total, page, pageSize);
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<OrderDetailDto>> Get(long id)
    {
        var o = await db.Orders.AsNoTracking().Include(x => x.Channel).Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (o == null) return NotFound();

        string? address = null;
        if (!string.IsNullOrEmpty(o.ShippingAddress))
        {
            try
            {
                var root = JsonDocument.Parse(o.ShippingAddress).RootElement;
                address = root.TryGetProperty("address", out var a) ? a.GetString() : null;
                if (root.TryGetProperty("note", out var n) && !string.IsNullOrWhiteSpace(n.GetString()))
                    address = $"{address} (Ghi chú của khách: {n.GetString()})";
            }
            catch { address = o.ShippingAddress; }
        }
        if (!string.IsNullOrEmpty(o.ShippingProvince))
        {
            var zoneName = await db.ShippingZones.AsNoTracking().Where(z => z.Code == o.ShippingZone)
                .Select(z => z.Name).FirstOrDefaultAsync();
            address = $"{address} | Tỉnh/thành: {o.ShippingProvince}" + (zoneName == null ? "" : $" (khu vực tính phí: {zoneName})");
        }
        return new OrderDetailDto(o.Id, o.OrderNumber, o.Channel!.Code, o.Channel.Name, o.Status, o.BuyerName,
            o.BuyerPhone, address, o.PaymentMethod, o.Subtotal, o.ShippingFee, o.SellerDiscount, o.TotalAmount,
            o.OrderedAt,
            o.Items.Select(i => new OrderItemDto(i.Id, i.ProductName, i.ExternalSku, i.Quantity, i.UnitPrice, i.Discount, i.LineTotal)).ToList(),
            o.VoucherCode);
    }

    /// Nhân viên tạo đơn kênh WEB và trừ tồn kho
    [HttpPost]
    public async Task<IActionResult> Create(CreateOrderRequest req)
    {
        var result = await orders.CreateAsync(new WebOrderInput(
            req.BuyerName, req.BuyerPhone, req.ShippingAddress, null, req.PaymentMethod,
            req.ShippingFee, req.Discount, null, User.Identity?.Name,
            req.Items.Select(i => new WebOrderLine(i.VariantId, i.Quantity, i.UnitPrice)).ToList()));
        if (result.Order == null) return BadRequest(new { message = result.Error });
        return Ok(new { result.Order.Id, result.Order.OrderNumber });
    }

    private static readonly string[] FeeEditable = ["pending", "paid", "processing"];

    /// Nhân viên điều chỉnh phí vận chuyển của đơn (khi đơn chưa giao), tổng tiền tự tính lại
    [HttpPut("{id:long}/shipping")]
    public async Task<IActionResult> UpdateShipping(long id, UpdateOrderShippingRequest req)
    {
        if (req.ShippingFee < 0 || req.ShippingFee > 10_000_000)
            return BadRequest(new { message = "Phí vận chuyển không hợp lệ" });
        var order = await db.Orders.FirstOrDefaultAsync(o => o.Id == id);
        if (order == null) return NotFound();
        if (!FeeEditable.Contains(order.Status))
            return BadRequest(new { message = "Chỉ sửa được phí vận chuyển khi đơn chưa giao" });

        order.ShippingFee = req.ShippingFee;
        order.TotalAmount = Math.Max(0, order.Subtotal - order.SellerDiscount + order.ShippingFee);
        order.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();

        var day = DateOnly.FromDateTime(order.OrderedAt.AddHours(7));
        await reports.RefreshAsync(day, day);
        return NoContent();
    }

    [HttpPut("{id:long}/status")]
    public async Task<IActionResult> UpdateStatus(long id, UpdateStatusRequest req)
    {
        if (!Statuses.Contains(req.Status)) return BadRequest(new { message = "Trạng thái không hợp lệ" });
        var order = await db.Orders.Include(o => o.Channel).Include(o => o.Items).FirstOrDefaultAsync(o => o.Id == id);
        if (order == null) return NotFound();
        if (order.Status == req.Status) return NoContent();

        var now = DateTime.UtcNow;
        var wasClosed = Closed.Contains(order.Status);
        var willClose = Closed.Contains(req.Status);
        if (wasClosed && !willClose)
            return BadRequest(new { message = "Đơn đã hủy/hoàn không thể mở lại. Hãy tạo đơn mới." });

        // Hủy/hoàn đơn WEB -> trả hàng về kho
        if (!wasClosed && willClose && order.Channel!.Code == "WEB")
        {
            foreach (var item in order.Items.Where(i => i.VariantId.HasValue))
            {
                var inv = await db.Inventories.FirstOrDefaultAsync(i => i.VariantId == item.VariantId!.Value);
                if (inv == null) continue;
                inv.QuantityOnHand += item.Quantity;
                inv.UpdatedAt = now;
                db.InventoryMovements.Add(new InventoryMovement
                {
                    VariantId = item.VariantId!.Value, ChangeQty = item.Quantity,
                    Reason = req.Status == "returned" ? "return" : "cancel",
                    RefType = "order", RefId = order.Id, CreatedBy = User.Identity?.Name, CreatedAt = now
                });
            }
        }

        order.Status = req.Status;
        order.UpdatedAt = now;
        if (req.Status == "paid") order.PaidAt ??= now;
        if (req.Status == "completed") { order.PaidAt ??= now; order.CompletedAt = now; }
        if (req.Status == "cancelled") order.CancelledAt = now;
        await db.SaveChangesAsync();
        await Notify.OrderStatusAsync(db, order.UserId, order.OrderNumber, req.Status);   // báo cho khách (nếu đơn thuộc về một tài khoản)

        var day = DateOnly.FromDateTime(order.OrderedAt.AddHours(7));
        await reports.RefreshAsync(day, day);
        return NoContent();
    }
}
