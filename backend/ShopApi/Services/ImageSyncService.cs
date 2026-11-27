using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Entities;

namespace ShopApi.Services;

/// Vị trí thư mục uploads (mặc định: backend/uploads, ngang hàng với thư mục ShopApi)
public static class UploadsPath
{
    public static string Resolve(string contentRoot, string? configured) =>
        Path.GetFullPath(Path.Combine(contentRoot, string.IsNullOrWhiteSpace(configured) ? "../uploads" : configured));
}

public record ImageSyncResult(int Products, int Added, int Removed, List<string> MissingFolders);

/// Quét thư mục uploads/products/<ImageFolder> của từng sản phẩm và ghi danh sách ảnh/video vào bảng product_images.
/// Thứ tự: ảnh trước (sắp theo tên file, 01 < 02 < 10), video sau. Ảnh đầu tiên là ảnh đại diện.
public class ImageSyncService(AppDbContext db, IConfiguration cfg, IWebHostEnvironment env)
{
    private static readonly string[] ImageExt = [".webp", ".jpg", ".jpeg", ".png", ".gif", ".avif"];
    private static readonly string[] VideoExt = [".mp4", ".webm"];
    public static readonly Regex FolderRegex = new("^[A-Za-z0-9._-]{1,100}$");

    public async Task<ImageSyncResult> SyncAsync(long? productId = null, CancellationToken ct = default)
    {
        var root = Path.Combine(UploadsPath.Resolve(env.ContentRootPath, cfg["Uploads:Path"]), "products");

        var query = db.Products.Where(p => p.ImageFolder != null && p.ImageFolder != "");
        if (productId.HasValue) query = query.Where(p => p.Id == productId.Value);
        var products = await query.ToListAsync(ct);

        int count = 0, added = 0, removed = 0;
        var missing = new List<string>();

        foreach (var p in products)
        {
            var folder = p.ImageFolder!;
            if (!FolderRegex.IsMatch(folder) || folder.Contains("..")) { missing.Add(folder); continue; }
            var dir = Path.Combine(root, folder);
            if (!Directory.Exists(dir)) { missing.Add(folder); continue; }
            count++;

            var files = Directory.EnumerateFiles(dir)
                .Select(f => new { Name = Path.GetFileName(f), Ext = Path.GetExtension(f).ToLowerInvariant() })
                .Where(f => ImageExt.Contains(f.Ext) || VideoExt.Contains(f.Ext))
                .Select(f => new { f.Name, IsVideo = VideoExt.Contains(f.Ext) })
                .OrderBy(f => f.IsVideo)
                .ThenBy(f => Natural(f.Name), StringComparer.OrdinalIgnoreCase)
                .ToList();

            var existing = await db.ProductImages.Where(i => i.ProductId == p.Id).ToListAsync(ct);
            var wanted = new HashSet<string>();
            for (var idx = 0; idx < files.Count; idx++)
            {
                var url = $"/uploads/products/{folder}/{Uri.EscapeDataString(files[idx].Name)}";
                var type = files[idx].IsVideo ? "video" : "image";
                wanted.Add(url);
                var row = existing.FirstOrDefault(i => i.Url == url);
                if (row == null)
                {
                    db.ProductImages.Add(new ProductImage { ProductId = p.Id, Url = url, SortOrder = idx, MediaType = type });
                    added++;
                }
                else { row.SortOrder = idx; row.MediaType = type; }
            }
            // xóa các dòng ảnh cũ không còn file (hoặc thuộc thư mục cũ); không đụng tới ảnh có đường dẫn ngoài uploads
            foreach (var old in existing.Where(i => i.Url.StartsWith("/uploads/products/") && !wanted.Contains(i.Url)))
            {
                db.ProductImages.Remove(old);
                removed++;
            }
            await db.SaveChangesAsync(ct);
        }
        return new ImageSyncResult(count, added, removed, missing);
    }

    private static string Natural(string s) => Regex.Replace(s, @"\d+", m => m.Value.PadLeft(10, '0'));
}
