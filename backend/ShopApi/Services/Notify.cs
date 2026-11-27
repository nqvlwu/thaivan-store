using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Entities;

namespace ShopApi.Services;

/// Tạo thông báo cho khách. Lỗi khi tạo thông báo (ví dụ chưa chạy file SQL 15) KHÔNG làm hỏng việc đang làm
/// (đặt hàng, đổi trạng thái đơn, tạo mã giảm giá): chỉ ghi một dòng cảnh báo trong cửa sổ chạy backend.
public static class Notify
{
    private static async Task TrySaveAsync(AppDbContext db, Notification n)
    {
        try
        {
            db.Notifications.Add(n);
            await db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            db.Entry(n).State = EntityState.Detached;   // tránh bị lưu lại ở lần SaveChanges sau
            Console.Error.WriteLine($"[Thông báo] Không tạo được thông báo (đã chạy file 15_notifications.sql chưa?): {ex.Message}");
        }
    }

    /// Khách vừa đặt hàng xong
    public static Task OrderPlacedAsync(AppDbContext db, long? userId, string orderNumber)
    {
        if (userId == null) return Task.CompletedTask;
        return TrySaveAsync(db, new Notification
        {
            UserId = userId, Kind = "order", Title = "Đặt hàng thành công",
            Body = $"Đơn {orderNumber} đã được ghi nhận. Cửa hàng sẽ liên hệ để xác nhận với bạn.", Link = "/tai-khoan", CreatedAt = DateTime.UtcNow
        });
    }

    /// Nhân viên đổi trạng thái đơn: báo cho khách (nếu đơn thuộc về một tài khoản)
    public static Task OrderStatusAsync(AppDbContext db, long? userId, string orderNumber, string status)
    {
        if (userId == null) return Task.CompletedTask;
        var (title, body) = status switch
        {
            "paid" => ("Đã xác nhận thanh toán", $"Cửa hàng đã nhận được thanh toán cho đơn {orderNumber}."),
            "processing" => ("Đơn hàng đang được chuẩn bị", $"Cửa hàng đang chuẩn bị hàng cho đơn {orderNumber}."),
            "shipped" => ("Đơn hàng đang được giao", $"Đơn {orderNumber} đã được giao cho đơn vị vận chuyển."),
            "completed" => ("Giao hàng thành công", $"Đơn {orderNumber} đã hoàn tất. Cảm ơn bạn đã mua hàng!"),
            "cancelled" => ("Đơn hàng đã bị hủy", $"Đơn {orderNumber} đã được hủy. Hãy chat với cửa hàng nếu bạn cần hỗ trợ."),
            "returned" => ("Đơn hàng đã hoàn trả", $"Đơn {orderNumber} đã được ghi nhận hoàn trả."),
            _ => ((string?)null, (string?)null)
        };
        if (title == null) return Task.CompletedTask;
        return TrySaveAsync(db, new Notification { UserId = userId, Kind = "order", Title = title, Body = body, Link = "/tai-khoan", CreatedAt = DateTime.UtcNow });
    }

    /// Có mã giảm giá công khai mới (gửi cho mọi khách)
    public static Task NewVoucherAsync(AppDbContext db, Voucher v)
    {
        var offer = v.Type == "percent" ? $"Giảm {v.Value:0.##}%" : v.Type == "shipping" ? $"Giảm {v.Value:N0}đ phí vận chuyển" : $"Giảm {v.Value:N0}đ";
        var body = string.IsNullOrWhiteSpace(v.Description) ? offer : $"{offer}. {v.Description}";
        if (body.Length > 390) body = body[..390];
        return TrySaveAsync(db, new Notification
        {
            UserId = null, Kind = "voucher", Title = $"Mã giảm giá mới: {v.Code}", Body = body, Link = "/", CreatedAt = DateTime.UtcNow
        });
    }
}
