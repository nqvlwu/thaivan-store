using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using ShopApi.Data;
using ShopApi.Entities;
using ShopApi.Services;

var builder = WebApplication.CreateBuilder(args);

// ---- Database (PostgreSQL, tên bảng/cột snake_case khớp với schema SQL)
builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseNpgsql(builder.Configuration.GetConnectionString("Default")).UseSnakeCaseNamingConvention());

builder.Services.AddHttpClient();
builder.Services.AddScoped<ReportService>();
builder.Services.AddScoped<VoucherService>();
builder.Services.AddScoped<PaymentConfigService>();
builder.Services.AddScoped<ChatBotService>();
builder.Services.AddScoped<WebOrderService>();
builder.Services.AddScoped<ImageSyncService>();
builder.Services.AddHostedService<SummaryRefreshService>();

// ---- JWT
var jwtKey = builder.Configuration["Jwt:Key"] ?? throw new InvalidOperationException("Thiếu Jwt:Key");
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuer = builder.Configuration["Jwt:Issuer"],
        ValidateAudience = false,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
        ClockSkew = TimeSpan.FromMinutes(1)
    };
});
builder.Services.AddAuthorization();

// ---- CORS cho React dev server
var origins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:5173"];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));

// ---- Chạy sau nginx/Caddy (Docker): tin các header X-Forwarded-* để biết đúng địa chỉ và giao thức của người dùng
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownNetworks.Clear();
    o.KnownProxies.Clear();
});

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

app.UseForwardedHeaders();

// Chạy thật (không phải Development): từ chối khóa ký token yếu hoặc còn là giá trị mẫu
if (!app.Environment.IsDevelopment() && (jwtKey.Length < 32 || jwtKey.Contains("ĐIỀN")))
    throw new InvalidOperationException("Jwt:Key phải là chuỗi ngẫu nhiên từ 32 ký tự trở lên và không được để giá trị mẫu.");

// Mọi lỗi không xử lý được: ghi vào terminal và trả JSON để giao diện hiện lý do (chi tiết chỉ hiện khi chạy thử)
app.UseExceptionHandler(errorApp => errorApp.Run(async ctx =>
{
    var ex = ctx.Features.Get<IExceptionHandlerFeature>()?.Error;
    ctx.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("ShopApi")
        .LogError(ex, "Lỗi không xử lý được khi gọi {Path}", ctx.Request.Path);
    ctx.Response.StatusCode = StatusCodes.Status500InternalServerError;
    var dev = ctx.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment();
    await ctx.Response.WriteAsJsonAsync(new { message = "Lỗi máy chủ", detail = dev ? ex?.GetBaseException().Message : null });
}));

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Phục vụ ảnh/video sản phẩm: backend/uploads  ->  /uploads/...
var uploadsRoot = UploadsPath.Resolve(builder.Environment.ContentRootPath, builder.Configuration["Uploads:Path"]);
Directory.CreateDirectory(Path.Combine(uploadsRoot, "products"));
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadsRoot),
    RequestPath = "/uploads",
    OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl = "public,max-age=3600"
});

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

// Kiểm tra sức khỏe cho Docker và hệ thống giám sát: /health (ứng dụng chạy) và /health/db (kết nối được database)
app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
app.MapGet("/health/db", async (AppDbContext db) =>
    await db.Database.CanConnectAsync() ? Results.Ok(new { status = "ok" }) : Results.StatusCode(StatusCodes.Status503ServiceUnavailable));

// ---- Tạo tài khoản admin lần đầu
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    try
    {
        if (!await db.AppUsers.AnyAsync())
        {
            var username = (builder.Configuration["Seed:AdminUsername"] ?? "admin").ToLowerInvariant();
            var password = builder.Configuration["Seed:AdminPassword"] ?? "Admin@123";
            if (!app.Environment.IsDevelopment() && (password == "Admin@123" || password.Length < 10 || password.Contains("ĐIỀN")))
            {
                // chạy thật mà mật khẩu còn yếu hoặc là giá trị mẫu: không tạo tài khoản
                app.Logger.LogCritical("Seed:AdminPassword quá yếu hoặc còn là giá trị mẫu nên KHÔNG tạo tài khoản admin. " +
                                       "Đặt mật khẩu từ 10 ký tự rồi chạy lại.");
            }
            else
            {
                db.AppUsers.Add(new AppUser
                {
                    Username = username,
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
                    FullName = "Quản trị viên",
                    Role = "admin",
                    CreatedAt = DateTime.UtcNow
                });
                await db.SaveChangesAsync();
                app.Logger.LogWarning("Đã tạo tài khoản admin '{User}'. Hãy đổi mật khẩu sau khi đăng nhập!", username);
            }
        }
    }
    catch (Exception ex)
    {
        app.Logger.LogError(ex, "Không truy cập được database. Kiểm tra ConnectionStrings:Default trong appsettings.json " +
                                "và đã chạy 03_users.sql chưa.");
    }
}

// Đồng bộ ảnh từ thư mục uploads vào database mỗi lần khởi động
using (var scope = app.Services.CreateScope())
{
    try
    {
        var r = await scope.ServiceProvider.GetRequiredService<ImageSyncService>().SyncAsync();
        app.Logger.LogInformation("Đồng bộ ảnh: {P} sản phẩm, thêm {A}, xóa {R}. Thư mục ảnh: {Dir}", r.Products, r.Added, r.Removed, uploadsRoot);
        if (r.MissingFolders.Count > 0)
            app.Logger.LogWarning("Không tìm thấy thư mục ảnh: {Folders}", string.Join(", ", r.MissingFolders));
    }
    catch (Exception ex)
    {
        app.Logger.LogError(ex, "Đồng bộ ảnh thất bại (đã chạy 05_storefront.sql chưa?)");
    }
}

app.Run();
