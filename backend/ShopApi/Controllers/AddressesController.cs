using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

/// Sổ địa chỉ của khách đã đăng nhập: mỗi người chỉ thấy và sửa được địa chỉ của chính mình
[ApiController]
[Route("api/store/addresses")]
[Authorize]
public class AddressesController(AppDbContext db) : ControllerBase
{
    private const int MaxAddresses = 10;

    private long CurrentUserId => long.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private static AddressDto ToDto(CustomerAddress x) =>
        new(x.Id, x.FullName, x.Phone, x.Province, x.HcmArea, x.AddressLine, x.IsDefault);

    private static string? Validate(AddressSaveRequest r, out string phone, out string? hcmArea)
    {
        phone = new string((r.Phone ?? "").Where(char.IsDigit).ToArray());
        hcmArea = r.Province == ShippingAreas.Hcm ? r.HcmArea : null;
        if (string.IsNullOrWhiteSpace(r.FullName)) return "Vui lòng nhập họ tên người nhận";
        if (phone.Length < 9 || phone.Length > 11) return "Số điện thoại không hợp lệ";
        if (ShippingAreas.ZoneFor(r.Province, r.HcmArea) == null)
            return r.Province == ShippingAreas.Hcm ? "Vui lòng chọn nội thành hay ngoại thành TP.HCM" : "Vui lòng chọn tỉnh/thành phố";
        if (string.IsNullOrWhiteSpace(r.AddressLine)) return "Vui lòng nhập địa chỉ cụ thể";
        if (r.AddressLine.Length > 300) return "Địa chỉ quá dài (tối đa 300 ký tự)";
        return null;
    }

    [HttpGet]
    public async Task<List<AddressDto>> List()
    {
        var uid = CurrentUserId;
        return await db.CustomerAddresses.AsNoTracking().Where(x => x.UserId == uid)
            .OrderByDescending(x => x.IsDefault).ThenByDescending(x => x.UpdatedAt)
            .Select(x => new AddressDto(x.Id, x.FullName, x.Phone, x.Province, x.HcmArea, x.AddressLine, x.IsDefault))
            .ToListAsync();
    }

    [HttpPost]
    public async Task<IActionResult> Create(AddressSaveRequest req)
    {
        var error = Validate(req, out var phone, out var hcmArea);
        if (error != null) return BadRequest(new { message = error });

        var uid = CurrentUserId;
        var count = await db.CustomerAddresses.CountAsync(x => x.UserId == uid);
        if (count >= MaxAddresses) return BadRequest(new { message = $"Bạn chỉ lưu được tối đa {MaxAddresses} địa chỉ" });

        var makeDefault = req.IsDefault || count == 0;   // địa chỉ đầu tiên luôn là mặc định
        await using var tx = await db.Database.BeginTransactionAsync();
        if (makeDefault)
            await db.CustomerAddresses.Where(x => x.UserId == uid && x.IsDefault)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.IsDefault, false));

        var now = DateTime.UtcNow;
        var addr = new CustomerAddress
        {
            UserId = uid, FullName = req.FullName.Trim(), Phone = phone, Province = req.Province, HcmArea = hcmArea,
            AddressLine = req.AddressLine.Trim(), IsDefault = makeDefault, CreatedAt = now, UpdatedAt = now
        };
        db.CustomerAddresses.Add(addr);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(ToDto(addr));
    }

    [HttpPut("{id:long}")]
    public async Task<IActionResult> Update(long id, AddressSaveRequest req)
    {
        var error = Validate(req, out var phone, out var hcmArea);
        if (error != null) return BadRequest(new { message = error });

        var uid = CurrentUserId;
        var addr = await db.CustomerAddresses.FirstOrDefaultAsync(x => x.Id == id && x.UserId == uid);
        if (addr == null) return NotFound();

        await using var tx = await db.Database.BeginTransactionAsync();
        if (req.IsDefault && !addr.IsDefault)
        {
            await db.CustomerAddresses.Where(x => x.UserId == uid && x.IsDefault)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.IsDefault, false));
            addr.IsDefault = true;
        }
        addr.FullName = req.FullName.Trim();
        addr.Phone = phone;
        addr.Province = req.Province;
        addr.HcmArea = hcmArea;
        addr.AddressLine = req.AddressLine.Trim();
        addr.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(ToDto(addr));
    }

    [HttpPut("{id:long}/default")]
    public async Task<IActionResult> SetDefault(long id)
    {
        var uid = CurrentUserId;
        var addr = await db.CustomerAddresses.FirstOrDefaultAsync(x => x.Id == id && x.UserId == uid);
        if (addr == null) return NotFound();
        if (addr.IsDefault) return NoContent();

        await using var tx = await db.Database.BeginTransactionAsync();
        await db.CustomerAddresses.Where(x => x.UserId == uid && x.IsDefault)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.IsDefault, false));
        addr.IsDefault = true;
        addr.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return NoContent();
    }

    [HttpDelete("{id:long}")]
    public async Task<IActionResult> Delete(long id)
    {
        var uid = CurrentUserId;
        var addr = await db.CustomerAddresses.FirstOrDefaultAsync(x => x.Id == id && x.UserId == uid);
        if (addr == null) return NotFound();

        await using var tx = await db.Database.BeginTransactionAsync();
        var wasDefault = addr.IsDefault;
        db.CustomerAddresses.Remove(addr);
        await db.SaveChangesAsync();

        // xóa địa chỉ mặc định thì địa chỉ còn lại mới nhất trở thành mặc định
        if (wasDefault)
        {
            var next = await db.CustomerAddresses.Where(x => x.UserId == uid)
                .OrderByDescending(x => x.UpdatedAt).FirstOrDefaultAsync();
            if (next != null)
            {
                next.IsDefault = true;
                await db.SaveChangesAsync();
            }
        }
        await tx.CommitAsync();
        return NoContent();
    }
}
