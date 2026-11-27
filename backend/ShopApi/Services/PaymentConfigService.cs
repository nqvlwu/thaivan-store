using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;

namespace ShopApi.Services;

public class BankConfig
{
    public bool Enabled { get; set; }
    public string BankBin { get; set; } = "";
    public string BankName { get; set; } = "";
    public string AccountNumber { get; set; } = "";
    public string AccountName { get; set; } = "";
}

/// Ví điện tử: cửa hàng tải lên ảnh mã QR nhận tiền lấy từ ứng dụng của ví
public class WalletConfig
{
    public bool Enabled { get; set; }
    public string AccountName { get; set; } = "";
    public string Phone { get; set; } = "";
    public string QrImageUrl { get; set; } = "";
    public string Note { get; set; } = "";
}

public class PaymentConfig
{
    public bool CodEnabled { get; set; } = true;
    public BankConfig Bank { get; set; } = new();
    public WalletConfig Momo { get; set; } = new();
    public WalletConfig Zalopay { get; set; } = new();
    public WalletConfig Shopeepay { get; set; } = new();
}

/// Cài đặt các hình thức thanh toán (lưu dạng JSON trong bảng site_settings)
public class PaymentConfigService(AppDbContext db)
{
    private const string Key = "payment_config";
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static readonly Regex AccountRegex = new("^[A-Za-z0-9]{6,19}$");

    private static string S(string? s) => s ?? "";

    public async Task<PaymentConfig> GetAsync()
    {
        var raw = await db.SiteSettings.AsNoTracking().Where(s => s.Key == Key).Select(s => s.Value).FirstOrDefaultAsync();
        if (string.IsNullOrWhiteSpace(raw)) return new PaymentConfig();
        try
        {
            var c = JsonSerializer.Deserialize<PaymentConfig>(raw, Json) ?? new PaymentConfig();
            c.Bank ??= new BankConfig(); c.Momo ??= new WalletConfig(); c.Zalopay ??= new WalletConfig(); c.Shopeepay ??= new WalletConfig();
            return c;
        }
        catch (JsonException) { return new PaymentConfig(); }
    }

    public async Task SaveAsync(PaymentConfig c)
    {
        var json = JsonSerializer.Serialize(c, Json);
        var row = await db.SiteSettings.FirstOrDefaultAsync(s => s.Key == Key);
        if (row == null) db.SiteSettings.Add(new SiteSetting { Key = Key, Value = json, UpdatedAt = DateTime.UtcNow });
        else { row.Value = json; row.UpdatedAt = DateTime.UtcNow; }
        await db.SaveChangesAsync();
    }

    public static bool BankUsable(BankConfig b) =>
        b.Enabled && Regex.IsMatch(S(b.BankBin), @"^\d{6}$") && AccountRegex.IsMatch(S(b.AccountNumber));

    public static bool WalletUsable(WalletConfig w) =>
        w.Enabled && S(w.QrImageUrl).StartsWith("/uploads/payment/");

    /// Các hình thức khách chọn được: đã bật và đã điền đủ thông tin cần thiết để hiện mã QR
    public async Task<List<StorePaymentMethodDto>> MethodsAsync()
    {
        var c = await GetAsync();
        var list = new List<StorePaymentMethodDto>();
        if (c.CodEnabled)
            list.Add(new("COD", "Thanh toán khi nhận hàng (COD)", "cod", null, null, null, null, null, null, null));
        if (BankUsable(c.Bank))
            list.Add(new("BANK", "Chuyển khoản ngân hàng (VietQR)", "bank", c.Bank.BankBin, S(c.Bank.BankName), c.Bank.AccountNumber,
                S(c.Bank.AccountName), null, null, null));
        void Wallet(string code, string name, WalletConfig w)
        {
            if (WalletUsable(w)) list.Add(new(code, name, "wallet", null, null, null, S(w.AccountName), S(w.Phone), w.QrImageUrl, S(w.Note)));
        }
        Wallet("MOMO", "Ví MoMo", c.Momo);
        Wallet("ZALOPAY", "Ví ZaloPay", c.Zalopay);
        Wallet("SHOPEEPAY", "Ví ShopeePay", c.Shopeepay);
        return list;
    }

    public async Task<HashSet<string>> EnabledCodesAsync() => (await MethodsAsync()).Select(m => m.Code).ToHashSet();
}
