using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

[ApiController]
[Route("api/inventory")]
[Authorize(Roles = "admin,staff")]
public class InventoryController(AppDbContext db) : ControllerBase
{
    private static readonly string[] ManualReasons = ["purchase", "adjustment", "return"];

    [HttpGet]
    public async Task<List<InventoryRowDto>> List(string? q, int? maxQty)
    {
        var query = db.ProductVariants.AsNoTracking()
            .Where(v => v.IsActive && v.Product!.Status != "archived");
        if (!string.IsNullOrWhiteSpace(q))
        {
            var k = q.Trim().ToLower();
            var fk = TextSearch.Fold(q);
            query = query.Where(v => v.Sku.ToLower().Contains(k) || v.Product!.SearchText!.Contains(fk));
        }
        if (maxQty.HasValue)
            query = query.Where(v => (v.Inventory == null ? 0 : v.Inventory.QuantityOnHand) <= maxQty.Value);

        return await query.OrderBy(v => v.Product!.Name).ThenBy(v => v.Sku).Take(500)
            .Select(v => new InventoryRowDto(v.Id, v.Sku, v.Product!.Name, v.Name, v.Price,
                v.Inventory == null ? 0 : v.Inventory.QuantityOnHand,
                v.Inventory == null ? 0 : v.Inventory.QuantityReserved))
            .ToListAsync();
    }

    /// Nhập kho / điều chỉnh tồn (ChangeQty dương = nhập, âm = xuất)
    [HttpPost("adjust")]
    public async Task<IActionResult> Adjust(AdjustRequest req)
    {
        if (req.ChangeQty == 0) return BadRequest(new { message = "Số lượng thay đổi phải khác 0" });
        if (!ManualReasons.Contains(req.Reason)) return BadRequest(new { message = "Lý do không hợp lệ" });

        var now = DateTime.UtcNow;
        var inv = await db.Inventories.FirstOrDefaultAsync(i => i.VariantId == req.VariantId);
        if (inv == null)
        {
            if (!await db.ProductVariants.AnyAsync(v => v.Id == req.VariantId)) return NotFound();
            inv = new Inventory { VariantId = req.VariantId, UpdatedAt = now };
            db.Inventories.Add(inv);
        }
        if (inv.QuantityOnHand + req.ChangeQty < 0)
            return BadRequest(new { message = $"Tồn kho hiện tại {inv.QuantityOnHand}, không thể giảm {-req.ChangeQty}" });

        inv.QuantityOnHand += req.ChangeQty;
        inv.UpdatedAt = now;
        db.InventoryMovements.Add(new InventoryMovement
        {
            VariantId = req.VariantId, ChangeQty = req.ChangeQty, Reason = req.Reason, RefType = "manual",
            Note = req.Note, CreatedBy = User.Identity?.Name, CreatedAt = now
        });
        await db.SaveChangesAsync();
        return Ok(new { onHand = inv.QuantityOnHand });
    }
}
