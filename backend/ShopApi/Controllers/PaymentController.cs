using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShopApi.Dtos;
using ShopApi.Services;

namespace ShopApi.Controllers;

/// Cài đặt thanh toán: khách xem các hình thức đang bật; quản trị viên chỉnh tài khoản nhận tiền và ảnh QR ví
[ApiController]
public class PaymentController(PaymentConfigService payments, IConfiguration cfg, IWebHostEnvironment env) : ControllerBase
{
    private const string QrPrefix = "/uploads/payment/";

    [HttpGet("/api/store/payment-methods")]
    public async Task<List<StorePaymentMethodDto>> Methods() => await payments.MethodsAsync();

    [HttpGet("/api/admin/payment-config")]
    [Authorize(Roles = "admin,staff")]
    public async Task<PaymentConfig> Get() => await payments.GetAsync();

    [HttpPut("/api/admin/payment-config")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> Put(PaymentConfig c)
    {
        var error = Normalize(c);
        if (error != null) return BadRequest(new { message = error });
        await payments.SaveAsync(c);
        return NoContent();
    }

    private static string Clean(string? s, int max) { var t = (s ?? "").Trim(); return t.Length > max ? t[..max] : t; }

    private static string? CheckWallet(string label, WalletConfig w)
    {
        w.AccountName = Clean(w.AccountName, 100);
        w.Phone = Clean(w.Phone, 20);
        w.Note = Clean(w.Note, 300);
        w.QrImageUrl = Clean(w.QrImageUrl, 300);
        if (w.QrImageUrl.Length > 0 && (!w.QrImageUrl.StartsWith(QrPrefix) || w.QrImageUrl.Contains("..")))
            return $"{label}: ảnh QR phải được tải lên từ trang này";
        if (w.Enabled && w.QrImageUrl.Length == 0) return $"{label}: hãy tải lên ảnh mã QR nhận tiền trước khi bật";
        return null;
    }

    /// Làm sạch và kiểm tra cấu hình trước khi lưu. Trả về thông báo lỗi nếu có.
    private static string? Normalize(PaymentConfig c)
    {
        c.Bank ??= new BankConfig(); c.Momo ??= new WalletConfig(); c.Zalopay ??= new WalletConfig(); c.Shopeepay ??= new WalletConfig();
        var b = c.Bank;
        b.BankBin = new string((b.BankBin ?? "").Where(char.IsDigit).ToArray());
        b.AccountNumber = new string((b.AccountNumber ?? "").Where(char.IsLetterOrDigit).ToArray());
        b.BankName = Clean(b.BankName, 80);
        b.AccountName = Clean(b.AccountName, 100);
        if (b.Enabled)
        {
            if (b.BankBin.Length != 6) return "Ngân hàng: mã BIN phải gồm 6 chữ số (hãy chọn ngân hàng trong danh sách)";
            if (b.AccountNumber.Length is < 6 or > 19) return "Ngân hàng: số tài khoản gồm 6 đến 19 ký tự chữ hoặc số";
            if (b.AccountName.Length == 0) return "Ngân hàng: vui lòng nhập tên chủ tài khoản";
            if (b.BankName.Length == 0) return "Ngân hàng: vui lòng nhập tên ngân hàng";
        }
        var error = CheckWallet("MoMo", c.Momo) ?? CheckWallet("ZaloPay", c.Zalopay) ?? CheckWallet("ShopeePay", c.Shopeepay);
        if (error != null) return error;
        var any = c.CodEnabled || PaymentConfigService.BankUsable(b) || PaymentConfigService.WalletUsable(c.Momo)
                  || PaymentConfigService.WalletUsable(c.Zalopay) || PaymentConfigService.WalletUsable(c.Shopeepay);
        return any ? null : "Cần bật ít nhất một hình thức thanh toán để khách còn đặt hàng được";
    }

    /// Tải ảnh mã QR của ví lên (JPG, PNG, WebP, GIF, tối đa 4MB). Kiểm tra nội dung thật của file.
    [HttpPost("/api/admin/payment-config/upload-qr")]
    [Authorize(Roles = "admin")]
    [RequestSizeLimit(5 * 1024 * 1024)]
    public async Task<IActionResult> UploadQr(IFormFile file)
    {
        if (file == null || file.Length == 0) return BadRequest(new { message = "Chưa chọn ảnh" });
        if (file.Length > 4 * 1024 * 1024) return BadRequest(new { message = "Ảnh quá lớn (tối đa 4MB)" });

        var head = new byte[12];
        int read;
        await using (var s = file.OpenReadStream()) read = await s.ReadAsync(head, 0, head.Length);
        var ext = read == head.Length ? DetectExtension(head) : null;
        if (ext == null) return BadRequest(new { message = "Chỉ nhận ảnh JPG, PNG, WebP hoặc GIF" });

        var dir = Path.Combine(UploadsPath.Resolve(env.ContentRootPath, cfg["Uploads:Path"]), "payment");
        Directory.CreateDirectory(dir);
        var name = $"{Guid.NewGuid():N}{ext}";
        await using (var fs = System.IO.File.Create(Path.Combine(dir, name))) await file.CopyToAsync(fs);
        return Ok(new { url = $"{QrPrefix}{name}" });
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
