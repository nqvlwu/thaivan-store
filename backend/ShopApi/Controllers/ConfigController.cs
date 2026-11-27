using Microsoft.AspNetCore.Mvc;

namespace ShopApi.Controllers;

/// Cấu hình công khai cho giao diện khách hàng (chỉ trả những thông tin KHÔNG bí mật:
/// Google Client ID, Facebook App ID và các kênh liên hệ). App Secret không bao giờ được gửi ra ngoài.
[ApiController]
[Route("api/config")]
public class ConfigController(IConfiguration cfg) : ControllerBase
{
    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
    // chỉ nhận địa chỉ bắt đầu bằng https:// (tránh chèn liên kết lạ vào chân trang)
    private static string? HttpsUrl(string? s) => Clean(s) is { } v && v.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ? v : null;

    [HttpGet("public")]
    public object Public() => new
    {
        googleClientId = Clean(cfg["Auth:Google:ClientId"]),
        facebookAppId = Clean(cfg["Auth:Facebook:AppId"]),
        zalo = Clean(cfg["Contact:Zalo"]),
        messenger = Clean(cfg["Contact:Messenger"]),
        hotline = Clean(cfg["Contact:Hotline"]),
        // gian hàng trên Shopee (có sẵn địa chỉ gian hàng hiện tại, đổi được bằng Contact:ShopeeUrl trong appsettings.json)
        shopeeUrl = HttpsUrl(cfg["Contact:ShopeeUrl"]) ?? "https://shopee.vn/cokhithaivanirontech",
        tiktokUrl = HttpsUrl(cfg["Contact:TikTokUrl"]),
        facebookUrl = HttpsUrl(cfg["Contact:FacebookUrl"])
    };
}
