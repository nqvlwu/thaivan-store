using System.Globalization;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Entities;

namespace ShopApi.Services;

public record VoucherResult(bool Ok, string? Error, decimal Discount);

/// Kiểm tra điều kiện và tính số tiền giảm của mã giảm giá (không ghi gì vào database)
public class VoucherService(AppDbContext db)
{
    public static string Normalize(string? code) => (code ?? "").Trim().ToUpperInvariant();
    public static string Digits(string? s) => new string((s ?? "").Where(char.IsDigit).ToArray());

    private static string Money(decimal x) => x.ToString("N0", CultureInfo.InvariantCulture).Replace(",", ".") + " ₫";
    private static VoucherResult Fail(string message) => new(false, message, 0);

    public async Task<VoucherResult> EvaluateAsync(Voucher v, decimal subtotal, decimal shippingFee, long? userId, string? phone)
    {
        var now = DateTime.UtcNow;
        if (!v.IsActive) return Fail("Mã giảm giá không còn hiệu lực");
        if (v.StartsAt.HasValue && now < v.StartsAt.Value) return Fail("Mã giảm giá chưa đến thời gian sử dụng");
        if (v.EndsAt.HasValue && now > v.EndsAt.Value) return Fail("Mã giảm giá đã hết hạn");
        if (v.UsageLimit.HasValue && v.UsedCount >= v.UsageLimit.Value) return Fail("Mã giảm giá đã hết lượt sử dụng");
        if (subtotal < v.MinOrder) return Fail($"Đơn hàng cần từ {Money(v.MinOrder)} để dùng mã này");

        // giới hạn số lần mỗi người dùng: theo tài khoản (nếu đã đăng nhập) hoặc theo số điện thoại
        if (v.PerUserLimit > 0)
        {
            var digits = Digits(phone);
            var used = await db.VoucherRedemptions.CountAsync(r => r.VoucherId == v.Id
                && ((userId != null && r.UserId == userId) || (digits != "" && r.Phone == digits)));
            if (used >= v.PerUserLimit) return Fail("Bạn đã dùng hết số lần cho phép của mã này");
        }

        decimal discount;
        switch (v.Type)
        {
            case "percent":
                discount = Math.Floor(subtotal * v.Value / 100m);
                if (v.MaxDiscount.HasValue) discount = Math.Min(discount, v.MaxDiscount.Value);
                break;
            case "fixed":
                discount = v.Value;
                break;
            case "shipping":
                if (shippingFee <= 0) return Fail("Hãy chọn khu vực nhận hàng để áp dụng mã giảm phí vận chuyển");
                discount = Math.Min(v.Value, shippingFee);
                break;
            default:
                return Fail("Loại mã giảm giá không hợp lệ");
        }
        if (v.Type != "shipping") discount = Math.Min(discount, subtotal);
        if (discount <= 0) return Fail("Mã giảm giá không áp dụng được cho đơn hàng này");
        return new VoucherResult(true, null, discount);
    }
}
