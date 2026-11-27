using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

/// Quản lý trợ lý chat tự động. Nhân viên xem và thử được, chỉ quản trị viên được sửa.
[ApiController]
[Route("api/admin/chatbot")]
[Authorize(Roles = "admin,staff")]
public class ChatbotAdminController(AppDbContext db, ChatBotService bot) : ControllerBase
{
    private static FaqDto ToDto(ChatFaq f) => new(f.Id, f.Keywords, f.Answer, f.IsActive, f.SortOrder);

    [HttpGet("settings")]
    public async Task<ChatbotSettingsDto> GetSettings()
    {
        var fallback = await db.SiteSettings.AsNoTracking().Where(s => s.Key == "bot_fallback").Select(s => s.Value).FirstOrDefaultAsync();
        return new ChatbotSettingsDto(await bot.IsEnabledAsync(), fallback ?? "", ChatBotService.DefaultFallback);
    }

    [HttpPut("settings")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> PutSettings(ChatbotSettingsRequest req)
    {
        if ((req.Fallback?.Length ?? 0) > 600) return BadRequest(new { message = "Câu trả lời mặc định quá dài (tối đa 600 ký tự)" });
        await SetAsync("bot_enabled", req.Enabled ? "true" : "false");
        await SetAsync("bot_fallback", req.Fallback?.Trim() ?? "");
        await db.SaveChangesAsync();
        return NoContent();
    }

    private async Task SetAsync(string key, string value)
    {
        var s = await db.SiteSettings.FirstOrDefaultAsync(x => x.Key == key);
        if (s == null) db.SiteSettings.Add(new SiteSetting { Key = key, Value = value, UpdatedAt = DateTime.UtcNow });
        else { s.Value = value; s.UpdatedAt = DateTime.UtcNow; }
    }

    /// Thử xem trợ lý sẽ trả lời gì (không lưu vào cuộc chat nào)
    [HttpPost("test")]
    public async Task<BotTestDto> Test(BotTestRequest req)
    {
        var r = await bot.ReplyAsync(null, req.Message ?? "");
        return new BotTestDto(r?.Text, r?.NeedsStaff ?? false);
    }

    [HttpGet("faq")]
    public async Task<List<FaqDto>> ListFaq()
    {
        var list = await db.ChatFaqs.AsNoTracking().OrderBy(f => f.SortOrder).ThenBy(f => f.Id).ToListAsync();
        return list.Select(ToDto).ToList();
    }

    private static string? Validate(FaqSaveRequest r)
    {
        if (string.IsNullOrWhiteSpace(r.Keywords)) return "Vui lòng nhập ít nhất một từ khóa";
        if (string.IsNullOrWhiteSpace(r.Answer)) return "Vui lòng nhập câu trả lời";
        if (r.Keywords.Length > 500) return "Từ khóa quá dài";
        if (r.Answer.Length > 1500) return "Câu trả lời quá dài (tối đa 1500 ký tự)";
        return null;
    }

    [HttpPost("faq")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> CreateFaq(FaqSaveRequest req)
    {
        var error = Validate(req);
        if (error != null) return BadRequest(new { message = error });
        var f = new ChatFaq { Keywords = req.Keywords.Trim(), Answer = req.Answer.Trim(), IsActive = req.IsActive, SortOrder = req.SortOrder, CreatedAt = DateTime.UtcNow };
        db.ChatFaqs.Add(f);
        await db.SaveChangesAsync();
        return Ok(ToDto(f));
    }

    [HttpPut("faq/{id:long}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> UpdateFaq(long id, FaqSaveRequest req)
    {
        var error = Validate(req);
        if (error != null) return BadRequest(new { message = error });
        var f = await db.ChatFaqs.FirstOrDefaultAsync(x => x.Id == id);
        if (f == null) return NotFound();
        f.Keywords = req.Keywords.Trim(); f.Answer = req.Answer.Trim(); f.IsActive = req.IsActive; f.SortOrder = req.SortOrder;
        await db.SaveChangesAsync();
        return Ok(ToDto(f));
    }

    [HttpDelete("faq/{id:long}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> DeleteFaq(long id)
    {
        var f = await db.ChatFaqs.FirstOrDefaultAsync(x => x.Id == id);
        if (f == null) return NotFound();
        db.ChatFaqs.Remove(f);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
