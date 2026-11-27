using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

/// Chat phía khách hàng. Khách được nhận diện bằng mã bí mật gửi trong header X-Chat-Token
/// (không cần đăng nhập). Khách đã đăng nhập thì cuộc hội thoại gắn với tài khoản và giữ lại lịch sử.
[ApiController]
[Route("api/chat")]
public class ChatController(AppDbContext db, ChatBotService bot) : ControllerBase
{
    private const string NotFoundCode = "CHAT_NOT_FOUND";

    private async Task<ChatConversation?> FindConversation()
    {
        var token = Request.Headers["X-Chat-Token"].ToString();
        if (string.IsNullOrWhiteSpace(token) || token.Length > 100) return null;
        return await db.ChatConversations.FirstOrDefaultAsync(c => c.VisitorToken == token);
    }

    [HttpPost("start")]
    public async Task<IActionResult> Start(ChatStartRequest req)
    {
        long? userId = null;
        if (User.Identity?.IsAuthenticated == true && long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var uid))
            userId = uid;

        if (userId.HasValue)
        {
            var existing = await db.ChatConversations.Where(c => c.UserId == userId)
                .OrderByDescending(c => c.LastMessageAt).FirstOrDefaultAsync();
            if (existing != null) return Ok(new { token = existing.VisitorToken, id = existing.Id });
        }

        var name = (req.Name ?? "").Trim();
        if (userId.HasValue && name.Length == 0)
            name = (await db.AppUsers.AsNoTracking().Where(u => u.Id == userId).Select(u => u.FullName).FirstOrDefaultAsync()) ?? "";
        if (name.Length == 0) return BadRequest(new { message = "Vui lòng nhập tên của bạn" });
        if (name.Length > 100) name = name[..100];

        string? phone = null;
        if (!string.IsNullOrWhiteSpace(req.Phone))
        {
            phone = new string(req.Phone.Where(char.IsDigit).ToArray());
            if (phone.Length < 9 || phone.Length > 11) return BadRequest(new { message = "Số điện thoại không hợp lệ" });
        }

        var now = DateTime.UtcNow;
        var conv = new ChatConversation
        {
            VisitorToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant(),
            UserId = userId, VisitorName = name, VisitorPhone = phone,
            LastMessageAt = now, CreatedAt = now
        };
        db.ChatConversations.Add(conv);
        await db.SaveChangesAsync();
        return Ok(new { token = conv.VisitorToken, id = conv.Id });
    }

    /// Lấy tin nhắn mới (id lớn hơn `after`). read=true khi khách đang mở khung chat -> đánh dấu đã đọc.
    [HttpGet("messages")]
    public async Task<IActionResult> Messages(long after = 0, bool read = false)
    {
        var conv = await FindConversation();
        if (conv == null) return NotFound(new { message = NotFoundCode });

        var list = await db.ChatMessages.AsNoTracking()
            .Where(m => m.ConversationId == conv.Id && m.Id > after)
            .OrderBy(m => m.Id).Take(100)
            .Select(m => new ChatMessageDto(m.Id, m.Sender, m.Body, m.CreatedAt))
            .ToListAsync();

        if (read && conv.UnreadByVisitor > 0)
        {
            conv.UnreadByVisitor = 0;
            await db.SaveChangesAsync();
        }
        return Ok(list);
    }

    [HttpPost("messages")]
    public async Task<IActionResult> Send(ChatSendRequest req)
    {
        var conv = await FindConversation();
        if (conv == null) return NotFound(new { message = NotFoundCode });

        var body = (req.Body ?? "").Trim();
        if (body.Length == 0) return BadRequest(new { message = "Tin nhắn trống" });
        if (body.Length > 1000) return BadRequest(new { message = "Tin nhắn quá dài (tối đa 1000 ký tự)" });

        // chống gửi dồn dập
        var since = DateTime.UtcNow.AddMinutes(-1);
        var recent = await db.ChatMessages.CountAsync(m => m.ConversationId == conv.Id && m.Sender == "visitor" && m.CreatedAt > since);
        if (recent >= 15) return StatusCode(429, new { message = "Bạn gửi quá nhanh, vui lòng chờ một chút" });

        var now = DateTime.UtcNow;
        var msg = new ChatMessage { ConversationId = conv.Id, Sender = "visitor", Body = body, CreatedAt = now };
        db.ChatMessages.Add(msg);
        conv.LastMessageAt = now;
        conv.LastMessagePreview = body.Length > 120 ? body[..120] : body;
        conv.UnreadByStaff++;
        conv.Status = "open";
        await db.SaveChangesAsync();

        // Trợ lý tự động trả lời (im lặng nếu nhân viên đang trả lời hoặc đã tắt trợ lý)
        var reply = await bot.ReplyAsync(conv, body);
        if (reply != null)
        {
            db.ChatMessages.Add(new ChatMessage { ConversationId = conv.Id, Sender = "bot", Body = reply.Text, CreatedAt = DateTime.UtcNow });
            conv.UnreadByVisitor++;
            // trợ lý đã giải đáp xong thì không cần báo nhân viên; còn lại (không hiểu, xin gặp người) vẫn báo
            if (!reply.NeedsStaff) conv.UnreadByStaff = Math.Max(0, conv.UnreadByStaff - 1);
            await db.SaveChangesAsync();
        }
        return Ok(new ChatMessageDto(msg.Id, msg.Sender, msg.Body, msg.CreatedAt));
    }
}

/// Hộp thư chat dành cho nhân viên
[ApiController]
[Route("api/admin/chat")]
[Authorize(Roles = "admin,staff")]
public class AdminChatController(AppDbContext db) : ControllerBase
{
    [HttpGet("unread")]
    public async Task<IActionResult> Unread()
    {
        var count = await db.ChatConversations.SumAsync(c => c.UnreadByStaff);
        return Ok(new { count });
    }

    [HttpGet("conversations")]
    public async Task<List<ChatConversationDto>> Conversations() =>
        await db.ChatConversations.AsNoTracking()
            .OrderByDescending(c => c.LastMessageAt).Take(100)
            .Select(c => new ChatConversationDto(c.Id, c.VisitorName, c.VisitorPhone, c.UserId != null, c.Status,
                c.LastMessageAt, c.LastMessagePreview, c.UnreadByStaff))
            .ToListAsync();

    [HttpGet("conversations/{id:long}/messages")]
    public async Task<IActionResult> Messages(long id, long after = 0)
    {
        var conv = await db.ChatConversations.FirstOrDefaultAsync(c => c.Id == id);
        if (conv == null) return NotFound();

        var list = await db.ChatMessages.AsNoTracking()
            .Where(m => m.ConversationId == id && m.Id > after)
            .OrderBy(m => m.Id).Take(200)
            .Select(m => new ChatMessageDto(m.Id, m.Sender, m.Body, m.CreatedAt))
            .ToListAsync();

        if (conv.UnreadByStaff > 0)
        {
            conv.UnreadByStaff = 0;
            await db.SaveChangesAsync();
        }
        return Ok(list);
    }

    [HttpPost("conversations/{id:long}/messages")]
    public async Task<IActionResult> Send(long id, ChatSendRequest req)
    {
        var conv = await db.ChatConversations.FirstOrDefaultAsync(c => c.Id == id);
        if (conv == null) return NotFound();

        var body = (req.Body ?? "").Trim();
        if (body.Length == 0) return BadRequest(new { message = "Tin nhắn trống" });
        if (body.Length > 2000) return BadRequest(new { message = "Tin nhắn quá dài (tối đa 2000 ký tự)" });

        long? staffId = long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var sid) ? sid : null;
        var now = DateTime.UtcNow;
        var msg = new ChatMessage { ConversationId = id, Sender = "staff", StaffUserId = staffId, Body = body, CreatedAt = now };
        db.ChatMessages.Add(msg);
        conv.LastMessageAt = now;
        conv.LastMessagePreview = body.Length > 120 ? body[..120] : body;
        conv.UnreadByVisitor++;
        conv.UnreadByStaff = 0;
        await db.SaveChangesAsync();
        return Ok(new ChatMessageDto(msg.Id, msg.Sender, msg.Body, msg.CreatedAt));
    }

    [HttpPut("conversations/{id:long}/status")]
    public async Task<IActionResult> SetStatus(long id, ChatStatusRequest req)
    {
        if (req.Status != "open" && req.Status != "closed") return BadRequest(new { message = "Trạng thái không hợp lệ" });
        var conv = await db.ChatConversations.FirstOrDefaultAsync(c => c.Id == id);
        if (conv == null) return NotFound();
        conv.Status = req.Status;
        await db.SaveChangesAsync();
        return NoContent();
    }
}
