using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

/// Quản lý mã giảm giá. Nhân viên xem được, chỉ quản trị viên được tạo/sửa/xóa.
[ApiController]
[Route("api/admin/vouchers")]
[Authorize(Roles = "admin,staff")]
public class AdminVouchersController(AppDbContext db) : ControllerBase
{
    private static readonly string[] Types = ["percent", "fixed", "shipping"];
    private static readonly Regex CodeRegex = new("^[A-Z0-9_-]{3,40}$");

    private static VoucherDto ToDto(Voucher v) => new(v.Id, v.Code, v.Description, v.Type, v.Value, v.MaxDiscount, v.MinOrder,
        v.UsageLimit, v.PerUserLimit, v.UsedCount, v.IsPublic, v.IsActive, v.StartsAt, v.EndsAt);

    private static DateTime? Utc(DateTime? d) =>
        d.HasValue ? (d.Value.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(d.Value, DateTimeKind.Utc) : d.Value.ToUniversalTime()) : null;

    private static string? Validate(VoucherSaveRequest r, out string code)
    {
        code = VoucherService.Normalize(r.Code);
        if (!CodeRegex.IsMatch(code)) return "Mã gồm 3-40 ký tự: chữ không dấu, số, gạch ngang hoặc gạch dưới";
        if (!Types.Contains(r.Type)) return "Loại mã không hợp lệ";
        if (r.Value <= 0) return "Giá trị giảm phải lớn hơn 0";
        if (r.Type == "percent" && r.Value > 100) return "Giảm theo % không được quá 100";
        if (r.MaxDiscount is < 0 || r.MinOrder < 0) return "Số tiền không được âm";
        if (r.UsageLimit is < 1) return "Tổng số lượt dùng phải từ 1 trở lên (hoặc để trống nếu không giới hạn)";
        if (r.PerUserLimit < 0) return "Số lần mỗi người được dùng không hợp lệ";
        if (r.StartsAt.HasValue && r.EndsAt.HasValue && r.EndsAt < r.StartsAt) return "Ngày kết thúc phải sau ngày bắt đầu";
        if (r.Description != null && r.Description.Length > 300) return "Mô tả quá dài (tối đa 300 ký tự)";
        return null;
    }

    [HttpGet]
    public async Task<List<VoucherDto>> List()
    {
        var list = await db.Vouchers.AsNoTracking().OrderByDescending(v => v.Id).ToListAsync();
        return list.Select(ToDto).ToList();
    }

    [HttpPost]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> Create(VoucherSaveRequest req)
    {
        var error = Validate(req, out var code);
        if (error != null) return BadRequest(new { message = error });
        if (await db.Vouchers.AnyAsync(x => x.Code == code)) return Conflict(new { message = "Mã này đã tồn tại" });

        var v = new Voucher
        {
            Code = code, Description = req.Description?.Trim(), Type = req.Type, Value = req.Value, MaxDiscount = req.MaxDiscount,
            MinOrder = req.MinOrder, UsageLimit = req.UsageLimit, PerUserLimit = req.PerUserLimit, IsPublic = req.IsPublic,
            IsActive = req.IsActive, StartsAt = Utc(req.StartsAt), EndsAt = Utc(req.EndsAt), CreatedAt = DateTime.UtcNow
        };
        db.Vouchers.Add(v);
        await db.SaveChangesAsync();
        if (v.IsActive && v.IsPublic && (v.EndsAt == null || v.EndsAt > DateTime.UtcNow)) await Notify.NewVoucherAsync(db, v);
        return Ok(ToDto(v));
    }

    [HttpPut("{id:long}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> Update(long id, VoucherSaveRequest req)
    {
        var error = Validate(req, out var code);
        if (error != null) return BadRequest(new { message = error });
        var v = await db.Vouchers.FirstOrDefaultAsync(x => x.Id == id);
        if (v == null) return NotFound();
        if (await db.Vouchers.AnyAsync(x => x.Code == code && x.Id != id)) return Conflict(new { message = "Mã này đã tồn tại" });

        var wasLive = v.IsActive && v.IsPublic;
        v.Code = code; v.Description = req.Description?.Trim(); v.Type = req.Type; v.Value = req.Value; v.MaxDiscount = req.MaxDiscount;
        v.MinOrder = req.MinOrder; v.UsageLimit = req.UsageLimit; v.PerUserLimit = req.PerUserLimit; v.IsPublic = req.IsPublic;
        v.IsActive = req.IsActive; v.StartsAt = Utc(req.StartsAt); v.EndsAt = Utc(req.EndsAt);
        await db.SaveChangesAsync();
        // chỉ báo khi mã vừa được bật công khai (không báo lại mỗi lần sửa)
        if (!wasLive && v.IsActive && v.IsPublic && (v.EndsAt == null || v.EndsAt > DateTime.UtcNow)) await Notify.NewVoucherAsync(db, v);
        return Ok(ToDto(v));
    }

    /// Mã đã có người dùng thì không xóa được (để giữ lịch sử đơn), hãy tắt mã thay vì xóa
    [HttpDelete("{id:long}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> Delete(long id)
    {
        var v = await db.Vouchers.FirstOrDefaultAsync(x => x.Id == id);
        if (v == null) return NotFound();
        if (v.UsedCount > 0) return BadRequest(new { message = "Mã đã được dùng nên không xóa được. Hãy tắt mã này thay vì xóa." });
        db.Vouchers.Remove(v);
        await db.SaveChangesAsync();
        return NoContent();
    }
}

/// Quản lý banner quảng cáo trên trang chủ. Nhân viên xem được, chỉ quản trị viên được sửa.
[ApiController]
[Route("api/admin/banners")]
[Authorize(Roles = "admin,staff")]
public class AdminBannersController(AppDbContext db, IConfiguration cfg, IWebHostEnvironment env) : ControllerBase
{
    private static readonly string[] Placements = ["bar", "hero", "promo"];
    private static readonly string[] Themes = ["red", "dark", "steel"];

    private static BannerDto ToDto(Banner b) => new(b.Id, b.Placement, b.Title, b.Subtitle, b.ButtonText, b.LinkUrl,
        b.ImageUrl, b.Theme, b.SortOrder, b.IsActive, b.StartsAt, b.EndsAt);

    private static DateTime? Utc(DateTime? d) =>
        d.HasValue ? (d.Value.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(d.Value, DateTimeKind.Utc) : d.Value.ToUniversalTime()) : null;

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    private static string? Validate(BannerSaveRequest r)
    {
        if (!Placements.Contains(r.Placement)) return "Vị trí quảng cáo không hợp lệ";
        if (!Themes.Contains(r.Theme)) return "Màu nền không hợp lệ";
        if (string.IsNullOrWhiteSpace(r.Title)) return "Vui lòng nhập tiêu đề";
        if (r.Title.Length > 200 || (r.Subtitle?.Length ?? 0) > 300 || (r.ButtonText?.Length ?? 0) > 60) return "Nội dung quá dài";
        var link = Clean(r.LinkUrl);
        if (link != null && !((link.StartsWith("/") && !link.StartsWith("//")) || link.StartsWith("https://")))
            return "Đường dẫn phải bắt đầu bằng / (trang trong web) hoặc https://";
        var image = Clean(r.ImageUrl);
        if (image != null && !image.StartsWith("/uploads/banners/")) return "Ảnh phải được tải lên từ trang quản lý";
        if (r.StartsAt.HasValue && r.EndsAt.HasValue && r.EndsAt < r.StartsAt) return "Ngày kết thúc phải sau ngày bắt đầu";
        return null;
    }

    [HttpGet]
    public async Task<List<BannerDto>> List()
    {
        var list = await db.Banners.AsNoTracking().OrderBy(b => b.Placement).ThenBy(b => b.SortOrder).ThenByDescending(b => b.Id).ToListAsync();
        return list.Select(ToDto).ToList();
    }

    [HttpPost]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> Create(BannerSaveRequest req)
    {
        var error = Validate(req);
        if (error != null) return BadRequest(new { message = error });
        var b = new Banner { CreatedAt = DateTime.UtcNow };
        Apply(b, req);
        db.Banners.Add(b);
        await db.SaveChangesAsync();
        return Ok(ToDto(b));
    }

    [HttpPut("{id:long}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> Update(long id, BannerSaveRequest req)
    {
        var error = Validate(req);
        if (error != null) return BadRequest(new { message = error });
        var b = await db.Banners.FirstOrDefaultAsync(x => x.Id == id);
        if (b == null) return NotFound();
        Apply(b, req);
        await db.SaveChangesAsync();
        return Ok(ToDto(b));
    }

    [HttpDelete("{id:long}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> Delete(long id)
    {
        var b = await db.Banners.FirstOrDefaultAsync(x => x.Id == id);
        if (b == null) return NotFound();
        db.Banners.Remove(b);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private static void Apply(Banner b, BannerSaveRequest r)
    {
        b.Placement = r.Placement; b.Title = r.Title.Trim(); b.Subtitle = Clean(r.Subtitle); b.ButtonText = Clean(r.ButtonText);
        b.LinkUrl = Clean(r.LinkUrl); b.ImageUrl = Clean(r.ImageUrl); b.Theme = r.Theme; b.SortOrder = r.SortOrder;
        b.IsActive = r.IsActive; b.StartsAt = Utc(r.StartsAt); b.EndsAt = Utc(r.EndsAt);
    }

    /// Tải ảnh banner lên (JPG, PNG, WebP, GIF, tối đa 5MB). Kiểm tra nội dung thật của file, không chỉ đuôi tên file.
    [HttpPost("upload")]
    [Authorize(Roles = "admin")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<IActionResult> Upload(IFormFile file)
    {
        if (file == null || file.Length == 0) return BadRequest(new { message = "Chưa chọn ảnh" });
        if (file.Length > 5 * 1024 * 1024) return BadRequest(new { message = "Ảnh quá lớn (tối đa 5MB)" });

        var head = new byte[12];
        int read;
        await using (var s = file.OpenReadStream()) read = await s.ReadAsync(head, 0, head.Length);
        var ext = read == head.Length ? DetectExtension(head) : null;
        if (ext == null) return BadRequest(new { message = "Chỉ nhận ảnh JPG, PNG, WebP hoặc GIF" });

        var dir = Path.Combine(UploadsPath.Resolve(env.ContentRootPath, cfg["Uploads:Path"]), "banners");
        Directory.CreateDirectory(dir);
        var name = $"{Guid.NewGuid():N}{ext}";
        await using (var fs = System.IO.File.Create(Path.Combine(dir, name))) await file.CopyToAsync(fs);
        return Ok(new { url = $"/uploads/banners/{name}" });
    }

    private static string? DetectExtension(byte[] h)
    {
        if (h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF) return ".jpg";
        if (h[0] == 0x89 && h[1] == 0x50 && h[2] == 0x4E && h[3] == 0x47) return ".png";
        if (h[0] == 0x47 && h[1] == 0x49 && h[2] == 0x46 && h[3] == 0x38) return ".gif";
        if (h[0] == 0x52 && h[1] == 0x49 && h[2] == 0x46 && h[3] == 0x46 && h[8] == 0x57 && h[9] == 0x45 && h[10] == 0x42 && h[11] == 0x50) return ".webp";
        return null;
    }
}
