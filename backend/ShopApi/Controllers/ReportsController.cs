using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Services;

namespace ShopApi.Controllers;

[ApiController]
[Route("api/reports")]
[Authorize(Roles = "admin,staff")]
public class ReportsController(AppDbContext db, ReportService reports, ILogger<ReportsController> log) : ControllerBase
{
    [HttpGet("summary")]
    public async Task<ReportSummaryDto> Summary([FromQuery(Name = "from")] DateOnly? fromDate, [FromQuery(Name = "to")] DateOnly? toDate)
    {
        var t = toDate ?? ReportService.VnToday();
        var f = fromDate ?? t.AddDays(-29);

        var rows = await db.DailySalesSummaries.AsNoTracking()
            .Where(s => s.SummaryDate >= f && s.SummaryDate <= t).ToListAsync();
        var channels = await db.Channels.AsNoTracking().Where(c => c.IsActive).OrderBy(c => c.Id).ToListAsync();

        var totals = new ReportTotals(
            rows.Sum(r => r.OrdersCount), rows.Sum(r => r.CancelledCount), rows.Sum(r => r.ItemsSold),
            rows.Sum(r => r.GrossRevenue), rows.Sum(r => r.PlatformFees), rows.Sum(r => r.NetReceived),
            rows.Sum(r => r.Cogs), rows.Sum(r => r.GrossProfit));

        var byChannel = channels.Select(c =>
        {
            var cr = rows.Where(r => r.ChannelId == c.Id).ToList();
            return new ChannelStat(c.Code, c.Name, cr.Sum(r => r.OrdersCount), cr.Sum(r => r.GrossRevenue),
                cr.Sum(r => r.NetReceived), cr.Sum(r => r.GrossProfit));
        }).ToList();

        var byDay = new List<DayStat>();
        for (var d = f; d <= t; d = d.AddDays(1))
        {
            var dr = rows.Where(r => r.SummaryDate == d).ToList();
            byDay.Add(new DayStat(d, dr.Sum(r => r.OrdersCount), dr.Sum(r => r.GrossRevenue), dr.Sum(r => r.GrossProfit)));
        }

        // Sản phẩm bán chạy: tính thẳng từ bảng đơn hàng và dòng hàng (đơn hủy/hoàn không tính), không phụ thuộc view báo cáo
        List<TopProductDto> top;
        try
        {
            // ngày theo giờ Việt Nam (UTC+7) đổi sang mốc thời gian chuẩn để so với giờ đặt đơn
            var startUtc = DateTime.SpecifyKind(f.ToDateTime(TimeOnly.MinValue).AddHours(-7), DateTimeKind.Utc);
            var endUtc = DateTime.SpecifyKind(t.AddDays(1).ToDateTime(TimeOnly.MinValue).AddHours(-7), DateTimeKind.Utc);
            var best = await (
                from i in db.OrderItems.AsNoTracking()
                join o in db.Orders.AsNoTracking() on i.OrderId equals o.Id
                where o.OrderedAt >= startUtc && o.OrderedAt < endUtc && o.Status != "cancelled" && o.Status != "returned"
                group i by new { i.ExternalSku, i.ProductName } into g
                select new { g.Key.ExternalSku, g.Key.ProductName, Qty = g.Sum(x => x.Quantity), Revenue = g.Sum(x => x.LineTotal) })
                .OrderByDescending(x => x.Revenue).Take(5).ToListAsync();
            top = best.Select(x => new TopProductDto { Sku = x.ExternalSku ?? "", ProductName = x.ProductName, QtySold = x.Qty, Revenue = x.Revenue }).ToList();
        }
        catch (Exception ex)
        {
            log.LogWarning(ex, "Không lấy được danh sách sản phẩm bán chạy");
            top = new List<TopProductDto>();
        }

        return new ReportSummaryDto(f, t, totals, byChannel, byDay, top);
    }

    /// Tính lại số liệu thủ công (mặc định 30 ngày gần nhất)
    [HttpPost("refresh")]
    public async Task<IActionResult> Refresh(int days = 30)
    {
        days = Math.Clamp(days, 1, 366);
        var today = ReportService.VnToday();
        await reports.RefreshAsync(today.AddDays(-(days - 1)), today);
        return NoContent();
    }
}
