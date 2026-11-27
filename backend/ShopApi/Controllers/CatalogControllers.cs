using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Dtos;
using ShopApi.Entities;
using ShopApi.Services;

namespace ShopApi.Controllers;

[ApiController]
[Route("api/channels")]
[Authorize(Roles = "admin,staff")]
public class ChannelsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IEnumerable<object>> List() =>
        await db.Channels.AsNoTracking().Where(c => c.IsActive).OrderBy(c => c.Id)
            .Select(c => new { c.Id, c.Code, c.Name }).ToListAsync();
}

[ApiController]
[Route("api/categories")]
[Authorize(Roles = "admin,staff")]
public class CategoriesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<List<CategoryDto>> List() =>
        await db.Categories.AsNoTracking().OrderBy(c => c.SortOrder).ThenBy(c => c.Name)
            .Select(c => new CategoryDto(c.Id, c.Name, c.Slug, c.ParentId, c.SortOrder, c.IsActive,
                db.Products.Count(p => p.CategoryId == c.Id)))
            .ToListAsync();

    [HttpPost]
    public async Task<IActionResult> Create(CategorySaveRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name)) return BadRequest(new { message = "Tên danh mục không được trống" });
        var baseSlug = Slug.Slugify(req.Name);
        var slug = baseSlug;
        var i = 2;
        while (await db.Categories.AnyAsync(c => c.Slug == slug)) slug = $"{baseSlug}-{i++}";

        var cat = new Category
        {
            Name = req.Name.Trim(), Slug = slug, ParentId = req.ParentId,
            SortOrder = req.SortOrder, IsActive = req.IsActive
        };
        db.Categories.Add(cat);
        await db.SaveChangesAsync();
        return Ok(new CategoryDto(cat.Id, cat.Name, cat.Slug, cat.ParentId, cat.SortOrder, cat.IsActive, 0));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, CategorySaveRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name)) return BadRequest(new { message = "Tên danh mục không được trống" });
        if (req.ParentId == id) return BadRequest(new { message = "Danh mục cha không hợp lệ" });
        var cat = await db.Categories.FindAsync(id);
        if (cat == null) return NotFound();
        cat.Name = req.Name.Trim();
        cat.ParentId = req.ParentId;
        cat.SortOrder = req.SortOrder;
        cat.IsActive = req.IsActive;
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var cat = await db.Categories.FindAsync(id);
        if (cat == null) return NotFound();
        db.Categories.Remove(cat);   // sản phẩm thuộc danh mục sẽ được đặt category_id = NULL (ON DELETE SET NULL)
        await db.SaveChangesAsync();
        return NoContent();
    }
}
