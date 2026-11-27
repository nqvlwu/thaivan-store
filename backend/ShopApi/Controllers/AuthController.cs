using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Google.Apis.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;

namespace ShopApi.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(AppDbContext db, IConfiguration cfg, IHttpClientFactory httpFactory, ILogger<AuthController> log,
    IWebHostEnvironment env) : ControllerBase
{
    /// Từ chối đăng nhập mạng xã hội. Khi chạy thử (Development) kèm lý do cụ thể để dễ tìm lỗi; khi chạy thật thì không lộ chi tiết.
    private IActionResult Reject(string message, string? reason = null)
    {
        if (env.IsDevelopment() && !string.IsNullOrEmpty(reason)) return Unauthorized(new { message, detail = reason });
        return Unauthorized(new { message });
    }

    private static readonly Regex UsernameRegex = new("^[a-z0-9._@-]{3,50}$");

    private object IssueToken(AppUser user)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(cfg["Jwt:Key"]!));
        var expires = DateTime.UtcNow.AddMinutes(cfg.GetValue("Jwt:ExpireMinutes", 480));
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.Username),
            new Claim(ClaimTypes.Role, user.Role)
        };
        var token = new JwtSecurityToken(cfg["Jwt:Issuer"], null, claims, expires: expires,
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));

        return new
        {
            token = new JwtSecurityTokenHandler().WriteToken(token),
            username = user.Username,
            fullName = user.FullName,
            role = user.Role,
            expiresAt = expires
        };
    }

    /// Đăng nhập dùng chung cho nhân viên, quản trị và khách hàng
    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login(LoginRequest req)
    {
        var username = req.Username.Trim().ToLowerInvariant();
        var user = await db.AppUsers.FirstOrDefaultAsync(u => u.Username == username && u.IsActive);
        if (user == null || !BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
            return Unauthorized(new { message = "Sai tên đăng nhập hoặc mật khẩu" });
        return Ok(IssueToken(user));
    }

    /// Khách hàng tự đăng ký (vai trò luôn là customer, không cho chọn)
    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register(RegisterRequest req)
    {
        var username = (req.Username ?? "").Trim().ToLowerInvariant();
        if (!UsernameRegex.IsMatch(username))
            return BadRequest(new { message = "Tên đăng nhập từ 3-50 ký tự, chỉ gồm chữ thường không dấu, số và . _ - @" });
        if (string.IsNullOrWhiteSpace(req.FullName)) return BadRequest(new { message = "Vui lòng nhập họ tên" });
        if ((req.Password ?? "").Length < 8) return BadRequest(new { message = "Mật khẩu phải từ 8 ký tự" });

        if (string.IsNullOrWhiteSpace(req.Phone)) return BadRequest(new { message = "Vui lòng nhập số điện thoại" });
        var phone = new string(req.Phone.Where(char.IsDigit).ToArray());
        if (phone.Length < 9 || phone.Length > 11) return BadRequest(new { message = "Số điện thoại không hợp lệ" });
        string? email = null;
        if (!string.IsNullOrWhiteSpace(req.Email))
        {
            email = req.Email.Trim().ToLowerInvariant();
            if (email.Length > 200 || !Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
                return BadRequest(new { message = "Email không hợp lệ" });
        }
        if (await db.AppUsers.AnyAsync(u => u.Username == username))
            return Conflict(new { message = "Tên đăng nhập đã được sử dụng" });

        var user = new AppUser
        {
            Username = username,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password),
            FullName = req.FullName.Trim(),
            Phone = phone,
            Email = email,
            Role = "customer",
            CreatedAt = DateTime.UtcNow
        };
        db.AppUsers.Add(user);
        await db.SaveChangesAsync();
        return Ok(IssueToken(user));
    }

    // ------------------------------------------------------------------
    // Đăng nhập bằng Google / Facebook
    // Tài khoản mạng xã hội luôn là khách hàng và chỉ khớp theo mã của chính nhà cung cấp.
    // KHÔNG tự động nối vào tài khoản có sẵn theo email, để không ai chiếm được tài khoản nhân viên.
    // ------------------------------------------------------------------
    [HttpPost("google")]
    [AllowAnonymous]
    public async Task<IActionResult> Google(GoogleLoginRequest req)
    {
        var clientId = cfg["Auth:Google:ClientId"]?.Trim();
        if (string.IsNullOrWhiteSpace(clientId))
            return BadRequest(new { message = "Chưa cấu hình đăng nhập Google" });

        GoogleJsonWebSignature.Payload payload;
        try
        {
            payload = await GoogleJsonWebSignature.ValidateAsync(req.Credential,
                new GoogleJsonWebSignature.ValidationSettings { Audience = new[] { clientId } });
        }
        catch (InvalidJwtException ex)
        {
            log.LogWarning("Xác thực Google thất bại. Lý do: {Reason}", ex.Message);
            return Reject("Không xác thực được tài khoản Google", ex.Message);
        }

        var user = await FindOrCreateSocial("google", payload.Subject, payload.Name,
            payload.EmailVerified ? payload.Email : null);
        if (!user.IsActive) return Unauthorized(new { message = "Tài khoản đã bị khóa" });
        return Ok(IssueToken(user));
    }

    /// Nút "Tiếp tục với Google" tự vẽ: giao diện nhận access token từ Google rồi gửi lên đây.
    /// Backend kiểm tra token do Google cấp đúng cho ứng dụng của bạn, rồi lấy thông tin người dùng.
    [HttpPost("google-token")]
    [AllowAnonymous]
    public async Task<IActionResult> GoogleToken(GoogleTokenLoginRequest req)
    {
        var clientId = cfg["Auth:Google:ClientId"]?.Trim();
        if (string.IsNullOrWhiteSpace(clientId))
            return BadRequest(new { message = "Chưa cấu hình đăng nhập Google" });

        try
        {
            var http = httpFactory.CreateClient();

            // 1. Token phải được cấp cho đúng Client ID của bạn
            var info = await http.GetFromJsonAsync<JsonElement>(
                $"https://oauth2.googleapis.com/tokeninfo?access_token={Uri.EscapeDataString(req.AccessToken)}");
            var aud = info.TryGetProperty("aud", out var audEl) ? audEl.GetString() : null;
            var azp = info.TryGetProperty("azp", out var azpEl) ? azpEl.GetString() : null;
            if (aud != clientId && azp != clientId)
            {
                log.LogWarning("Token Google không thuộc Client ID này. aud={Aud}, azp={Azp}", aud, azp);
                return Reject("Không xác thực được tài khoản Google",
                    $"Mã Google cấp cho Client ID khác (aud={aud}). Hãy kiểm tra Auth:Google:ClientId trong appsettings.json.");
            }

            // 2. Lấy tên, email của người dùng
            using var request = new HttpRequestMessage(HttpMethod.Get, "https://www.googleapis.com/oauth2/v3/userinfo");
            request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", req.AccessToken);
            using var response = await http.SendAsync(request);
            response.EnsureSuccessStatusCode();
            var me = await response.Content.ReadFromJsonAsync<JsonElement>();

            var sub = me.GetProperty("sub").GetString();
            if (string.IsNullOrEmpty(sub)) return Reject("Không xác thực được tài khoản Google", "Google không trả về mã người dùng.");
            var name = me.TryGetProperty("name", out var nameEl) ? nameEl.GetString() : null;
            var email = me.TryGetProperty("email", out var emailEl) ? emailEl.GetString() : null;
            var verified = me.TryGetProperty("email_verified", out var verEl) && verEl.ValueKind == JsonValueKind.True;

            var user = await FindOrCreateSocial("google", sub, name, verified ? email : null);
            if (!user.IsActive) return Unauthorized(new { message = "Tài khoản đã bị khóa" });
            return Ok(IssueToken(user));
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException)
        {
            log.LogWarning(ex, "Xác thực Google (access token) thất bại");
            return Reject("Không xác thực được tài khoản Google", ex.Message);
        }
    }

    [HttpPost("facebook")]
    [AllowAnonymous]
    public async Task<IActionResult> Facebook(FacebookLoginRequest req)
    {
        var appId = cfg["Auth:Facebook:AppId"]?.Trim();
        var secret = cfg["Auth:Facebook:AppSecret"]?.Trim();
        if (string.IsNullOrWhiteSpace(appId) || string.IsNullOrWhiteSpace(secret))
            return BadRequest(new { message = "Chưa cấu hình đăng nhập Facebook" });

        try
        {
            var http = httpFactory.CreateClient();
            // 1. Kiểm tra token thật sự do Facebook cấp cho đúng ứng dụng của bạn
            var debug = await http.GetFromJsonAsync<JsonElement>(
                $"https://graph.facebook.com/debug_token?input_token={Uri.EscapeDataString(req.AccessToken)}" +
                $"&access_token={Uri.EscapeDataString(appId + "|" + secret)}");
            var data = debug.GetProperty("data");
            if (!data.GetProperty("is_valid").GetBoolean() || data.GetProperty("app_id").GetString() != appId)
            {
                log.LogWarning("Facebook từ chối token hoặc sai App ID. Phản hồi: {Debug}", debug.ToString());
                return Reject("Không xác thực được tài khoản Facebook", "Facebook từ chối token hoặc App ID không khớp. Kiểm tra Auth:Facebook:AppId và AppSecret.");
            }

            // 2. Lấy thông tin người dùng
            var me = await http.GetFromJsonAsync<JsonElement>(
                $"https://graph.facebook.com/me?fields=id,name,email&access_token={Uri.EscapeDataString(req.AccessToken)}");
            var id = me.GetProperty("id").GetString();
            if (string.IsNullOrEmpty(id)) return Reject("Không xác thực được tài khoản Facebook", "Facebook không trả về mã người dùng.");
            var name = me.TryGetProperty("name", out var n) ? n.GetString() : null;
            var email = me.TryGetProperty("email", out var e) ? e.GetString() : null;

            var user = await FindOrCreateSocial("facebook", id, name, email);
            if (!user.IsActive) return Unauthorized(new { message = "Tài khoản đã bị khóa" });
            return Ok(IssueToken(user));
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException)
        {
            log.LogWarning(ex, "Xác thực Facebook thất bại");
            return Reject("Không xác thực được tài khoản Facebook", ex.Message);
        }
    }

    private async Task<AppUser> FindOrCreateSocial(string provider, string providerId, string? name, string? email)
    {
        var user = provider == "google"
            ? await db.AppUsers.FirstOrDefaultAsync(u => u.GoogleId == providerId)
            : await db.AppUsers.FirstOrDefaultAsync(u => u.FacebookId == providerId);
        if (user != null) return user;

        var fullName = string.IsNullOrWhiteSpace(name) ? "Khách hàng" : name.Trim();
        if (fullName.Length > 200) fullName = fullName[..200];
        user = new AppUser
        {
            Username = ((provider == "google" ? "g_" : "fb_") + providerId).ToLowerInvariant(),
            // mật khẩu ngẫu nhiên không ai biết: tài khoản này chỉ đăng nhập được qua Google/Facebook
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(Convert.ToHexString(RandomNumberGenerator.GetBytes(32))),
            FullName = fullName,
            Email = string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant(),
            Role = "customer",
            GoogleId = provider == "google" ? providerId : null,
            FacebookId = provider == "facebook" ? providerId : null,
            CreatedAt = DateTime.UtcNow
        };
        db.AppUsers.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    [HttpPost("change-password")]
    [Authorize]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest req)
    {
        if (req.NewPassword.Length < 8) return BadRequest(new { message = "Mật khẩu mới phải từ 8 ký tự" });
        var id = long.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await db.AppUsers.FindAsync(id);
        if (user == null || !BCrypt.Net.BCrypt.Verify(req.OldPassword, user.PasswordHash))
            return BadRequest(new { message = "Mật khẩu cũ không đúng" });
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
