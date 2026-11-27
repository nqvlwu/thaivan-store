using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;

namespace ShopApi.Controllers;

/// Thông báo của khách đang đăng nhập: thông báo riêng (đơn hàng) và thông báo chung (mã giảm giá mới)
[ApiController]
[Route("api/store/notifications")]
[Authorize]
public class NotificationsController(AppDbContext db) : ControllerBase
{
    private long Uid => long.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<NotificationListDto> List()
    {
        var uid = Uid;
        // mốc "đã đọc": lần bấm đọc gần nhất, nếu chưa từng bấm thì là lúc tạo tài khoản
        var readAt = await db.NotificationReads.AsNoTracking().Where(r => r.UserId == uid).Select(r => (DateTime?)r.ReadAt).FirstOrDefaultAsync();
        var seen = readAt ?? await db.AppUsers.AsNoTracking().Where(u => u.Id == uid).Select(u => u.CreatedAt).FirstOrDefaultAsync();

        var rows = await db.Notifications.AsNoTracking().Where(n => n.UserId == uid || n.UserId == null)
            .OrderByDescending(n => n.CreatedAt).Take(30).ToListAsync();
        var unread = await db.Notifications.AsNoTracking().CountAsync(n => (n.UserId == uid || n.UserId == null) && n.CreatedAt > seen);
        return new NotificationListDto(rows.Select(n => new NotificationDto(n.Id, n.Kind, n.Title, n.Body, n.Link, n.CreatedAt, n.CreatedAt > seen)).ToList(), unread);
    }

    /// Đánh dấu đã đọc tất cả
    [HttpPost("read")]
    public async Task<IActionResult> MarkRead()
    {
        var uid = Uid;
        var row = await db.NotificationReads.FirstOrDefaultAsync(r => r.UserId == uid);
        if (row == null) db.NotificationReads.Add(new NotificationRead { UserId = uid, ReadAt = DateTime.UtcNow });
        else row.ReadAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return NoContent();
    }
}
