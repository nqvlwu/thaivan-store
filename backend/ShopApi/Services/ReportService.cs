using Microsoft.EntityFrameworkCore;
using ShopApi.Data;

namespace ShopApi.Services;

public class ReportService(AppDbContext db)
{
    /// Ngày hiện tại theo giờ Việt Nam (UTC+7)
    public static DateOnly VnToday() => DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));

    /// Tính lại bảng daily_sales_summary cho khoảng ngày (hàm SQL trong database)
    public Task<int> RefreshAsync(DateOnly fromDate, DateOnly toDate, CancellationToken ct = default) =>
        db.Database.ExecuteSqlInterpolatedAsync($"SELECT refresh_daily_sales_summary({fromDate}, {toDate})", ct);
}

/// Tự làm mới báo cáo 7 ngày gần nhất mỗi 5 phút
public class SummaryRefreshService(IServiceScopeFactory scopes, ILogger<SummaryRefreshService> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                using var scope = scopes.CreateScope();
                var svc = scope.ServiceProvider.GetRequiredService<ReportService>();
                var today = ReportService.VnToday();
                await svc.RefreshAsync(today.AddDays(-7), today, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Làm mới báo cáo thất bại");
            }

            try { await Task.Delay(TimeSpan.FromMinutes(5), ct); }
            catch (OperationCanceledException) { break; }
        }
    }
}
