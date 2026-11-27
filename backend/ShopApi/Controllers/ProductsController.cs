using System.Linq.Expressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

[ApiController]
[Route("api/products")]
[Authorize(Roles = "admin,staff")]
public class ProductsController(AppDbContext db, ImageSyncService images) : ControllerBase
{
    private static readonly string[] Statuses = ["draft", "active", "archived"];

    private static readonly Expression<Func<Product, ProductDto>> ToDto = p => new ProductDto(
        p.Id, p.CategoryId, p.Category == null ? null : p.Category.Name,
        p.Name, p.Slug, p.Brand, p.Description, p.Status, p.IsPublishedWeb,
        p.Variants.Where(v => v.IsActive).OrderBy(v => v.Id)
            .Select(v => new VariantDto(v.Id, v.Sku, v.Name, v.Barcode, v.CostPrice, v.Price, v.WeightGram, v.IsActive,
                v.Inventory == null ? 0 : v.Inventory.QuantityOnHand))
            .ToList(),
        p.Images.Where(i => i.MediaType == "image").OrderBy(i => i.SortOrder).Select(i => i.Url).FirstOrDefault(),
        p.ImageFolder, p.OptionNames);

    /// Quét lại thư mục ảnh của mọi sản phẩm (sau khi bạn thêm/sửa file trong backend/uploads/products)
    [HttpPost("sync-images")]
    public async Task<ImageSyncResult> SyncImages() => await images.SyncAsync();

    [HttpGet]
    public async Task<PagedResult<ProductDto>> List(string? q, int? categoryId, string? status, int page = 1, int pageSize = 20)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Products.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(q))
        {
            var k = q.Trim().ToLower();
            var fk = TextSearch.Fold(q);   // không dấu: "bien so" tìm ra "Biển Số"
            query = query.Where(p => p.SearchText!.Contains(fk) || p.Variants.Any(v => v.Sku.ToLower().Contains(k)));
        }
        if (categoryId.HasValue) query = query.Where(p => p.CategoryId == categoryId);
        query = string.IsNullOrWhiteSpace(status)
            ? query.Where(p => p.Status != "archived")
            : query.Where(p => p.Status == status);

        var total = await query.CountAsync();
        var items = await query.OrderByDescending(p => p.Id).Skip((page - 1) * pageSize).Take(pageSize)
            .Select(ToDto).ToListAsync();
        return new PagedResult<ProductDto>(items, total, page, pageSize);
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<ProductDto>> Get(long id)
    {
        var dto = await db.Products.AsNoTracking().Where(p => p.Id == id).Select(ToDto).FirstOrDefaultAsync();
        return dto == null ? NotFound() : dto;
    }

    [HttpPost]
    public async Task<IActionResult> Create(ProductSaveRequest req)
    {
        var error = Validate(req);
        if (error != null) return BadRequest(new { message = error });

        var skus = req.Variants.Select(v => v.Sku.Trim()).ToList();
        var existing = await db.ProductVariants.Where(v => skus.Contains(v.Sku)).Select(v => v.Sku).ToListAsync();
        if (existing.Count > 0) return Conflict(new { message = $"SKU đã tồn tại: {string.Join(", ", existing)}" });

        var now = DateTime.UtcNow;
        var baseSlug = Slug.Slugify(req.Name);
        var slug = baseSlug;
        var i = 2;
        while (await db.Products.AnyAsync(p => p.Slug == slug)) slug = $"{baseSlug}-{i++}";

        var product = new Product
        {
            CategoryId = req.CategoryId, Name = req.Name.Trim(), Slug = slug, Brand = req.Brand,
            Description = req.Description, Status = req.Status, IsPublishedWeb = req.IsPublishedWeb,
            ImageFolder = string.IsNullOrWhiteSpace(req.ImageFolder) ? null : req.ImageFolder.Trim(),
            OptionNames = string.IsNullOrWhiteSpace(req.OptionNames) ? null : req.OptionNames.Trim(),
            CreatedAt = now, UpdatedAt = now
        };
        foreach (var v in req.Variants) product.Variants.Add(NewVariant(v, now));
        db.Products.Add(product);
        await db.SaveChangesAsync();

        AddOpeningStockMovements(product.Variants, now);
        await db.SaveChangesAsync();
        await images.SyncAsync(product.Id);

        return CreatedAtAction(nameof(Get), new { id = product.Id }, await db.Products.AsNoTracking()
            .Where(p => p.Id == product.Id).Select(ToDto).FirstAsync());
    }

    [HttpPut("{id:long}")]
    public async Task<IActionResult> Update(long id, ProductSaveRequest req)
    {
        var error = Validate(req);
        if (error != null) return BadRequest(new { message = error });

        var product = await db.Products.Include(p => p.Variants).ThenInclude(v => v.Inventory)
            .FirstOrDefaultAsync(p => p.Id == id);
        if (product == null) return NotFound();

        var skus = req.Variants.Select(v => v.Sku.Trim()).ToList();
        var ownIds = product.Variants.Select(v => v.Id).ToList();
        var conflicts = await db.ProductVariants.Where(v => skus.Contains(v.Sku) && !ownIds.Contains(v.Id))
            .Select(v => v.Sku).ToListAsync();
        if (conflicts.Count > 0) return Conflict(new { message = $"SKU đã tồn tại: {string.Join(", ", conflicts)}" });

        var now = DateTime.UtcNow;
        product.CategoryId = req.CategoryId;
        product.Name = req.Name.Trim();
        product.Brand = req.Brand;
        product.Description = req.Description;
        product.Status = req.Status;
        product.IsPublishedWeb = req.IsPublishedWeb;
        product.ImageFolder = string.IsNullOrWhiteSpace(req.ImageFolder) ? null : req.ImageFolder.Trim();
        product.OptionNames = string.IsNullOrWhiteSpace(req.OptionNames) ? null : req.OptionNames.Trim();
        product.UpdatedAt = now;

        var keepIds = new HashSet<long>();
        var added = new List<ProductVariant>();
        foreach (var r in req.Variants)
        {
            if (r.Id.HasValue)
            {
                var v = product.Variants.FirstOrDefault(x => x.Id == r.Id.Value);
                if (v == null) return BadRequest(new { message = $"Biến thể #{r.Id} không thuộc sản phẩm này" });
                v.Sku = r.Sku.Trim(); v.Name = r.Name; v.Barcode = r.Barcode;
                v.CostPrice = r.CostPrice; v.Price = r.Price; v.WeightGram = r.WeightGram;
                v.IsActive = r.IsActive; v.UpdatedAt = now;
                keepIds.Add(v.Id);
            }
            else
            {
                var nv = NewVariant(r, now);
                product.Variants.Add(nv);
                added.Add(nv);
            }
        }
        // Biến thể bị xóa khỏi form -> ngừng bán (giữ lại để không mất lịch sử đơn hàng)
        foreach (var v in product.Variants.Where(v => !added.Contains(v) && !keepIds.Contains(v.Id)))
            v.IsActive = false;

        await db.SaveChangesAsync();
        AddOpeningStockMovements(added, now);
        await db.SaveChangesAsync();
        await images.SyncAsync(product.Id);
        return NoContent();
    }

    /// Không xóa cứng: chuyển sang trạng thái lưu trữ
    [HttpDelete("{id:long}")]
    public async Task<IActionResult> Archive(long id)
    {
        var product = await db.Products.FindAsync(id);
        if (product == null) return NotFound();
        product.Status = "archived";
        product.IsPublishedWeb = false;
        product.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---------------------------------------------------------------
    private static string? Validate(ProductSaveRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name)) return "Tên sản phẩm không được trống";
        if (!Statuses.Contains(req.Status)) return "Trạng thái không hợp lệ";
        if (!string.IsNullOrWhiteSpace(req.ImageFolder)
            && (!ImageSyncService.FolderRegex.IsMatch(req.ImageFolder.Trim()) || req.ImageFolder.Contains("..")))
            return "Thư mục ảnh chỉ gồm chữ không dấu, số, gạch ngang, gạch dưới (vd: product1)";
        if (req.Variants.Count == 0) return "Cần ít nhất 1 biến thể (SKU)";
        if (req.Variants.Any(v => string.IsNullOrWhiteSpace(v.Sku))) return "SKU không được trống";
        if (req.Variants.Any(v => v.Price < 0 || v.CostPrice < 0)) return "Giá không được âm";
        if (req.Variants.Any(v => (v.InitialStock ?? 0) < 0)) return "Tồn kho không được âm";
        var dup = req.Variants.GroupBy(v => v.Sku.Trim().ToLowerInvariant()).FirstOrDefault(g => g.Count() > 1);
        if (dup != null) return $"SKU bị trùng trong form: {dup.Key}";
        return null;
    }

    private static ProductVariant NewVariant(VariantSaveRequest r, DateTime now) => new()
    {
        Sku = r.Sku.Trim(), Name = r.Name, Barcode = r.Barcode, CostPrice = r.CostPrice, Price = r.Price,
        WeightGram = r.WeightGram, IsActive = r.IsActive, CreatedAt = now, UpdatedAt = now,
        Inventory = new Inventory { QuantityOnHand = r.InitialStock ?? 0, UpdatedAt = now }
    };

    private void AddOpeningStockMovements(IEnumerable<ProductVariant> variants, DateTime now)
    {
        foreach (var v in variants.Where(v => v.Inventory is { QuantityOnHand: > 0 }))
            db.InventoryMovements.Add(new InventoryMovement
            {
                VariantId = v.Id, ChangeQty = v.Inventory!.QuantityOnHand, Reason = "adjustment",
                RefType = "manual", Note = "Tồn đầu kỳ", CreatedBy = User.Identity?.Name, CreatedAt = now
            });
    }
}
