using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Services;

namespace ShopApi.Controllers;

/// Quản lý bảng phí vận chuyển theo khu vực
[ApiController]
[Route("api/admin/shipping")]
[Authorize(Roles = "admin,staff")]
public class ShippingController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ShippingAdminDto> Get()
    {
        var zones = await db.ShippingZones.AsNoTracking().OrderBy(z => z.SortOrder)
            .Select(z => new ShippingZoneDto(z.Code, z.Name, z.Fee)).ToListAsync();
        var provinces = ShippingAreas.Provinces.Select(p => new ShippingProvinceDto(p.Name, p.Region)).ToList();
        return new ShippingAdminDto(zones, provinces);
    }

    /// Chỉ quản trị viên được đổi giá
    [HttpPut("zones/{code}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> UpdateFee(string code, UpdateFeeRequest req)
    {
        if (req.Fee < 0 || req.Fee > 10_000_000) return BadRequest(new { message = "Phí vận chuyển không hợp lệ" });
        var zone = await db.ShippingZones.FirstOrDefaultAsync(z => z.Code == code);
        if (zone == null) return NotFound();
        zone.Fee = req.Fee;
        zone.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return NoContent();
    }
}
