using Microsoft.EntityFrameworkCore;
using ShopApi.Entities;

namespace ShopApi.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Channel> Channels => Set<Channel>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>();
    public DbSet<ProductImage> ProductImages => Set<ProductImage>();
    public DbSet<Inventory> Inventories => Set<Inventory>();
    public DbSet<InventoryMovement> InventoryMovements => Set<InventoryMovement>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<DailySalesSummary> DailySalesSummaries => Set<DailySalesSummary>();
    public DbSet<AppUser> AppUsers => Set<AppUser>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<NotificationRead> NotificationReads => Set<NotificationRead>();
    public DbSet<ShippingZone> ShippingZones => Set<ShippingZone>();
    public DbSet<PaymentTransaction> PaymentTransactions => Set<PaymentTransaction>();
    public DbSet<ChatFaq> ChatFaqs => Set<ChatFaq>();
    public DbSet<SiteSetting> SiteSettings => Set<SiteSetting>();
    public DbSet<Voucher> Vouchers => Set<Voucher>();
    public DbSet<VoucherRedemption> VoucherRedemptions => Set<VoucherRedemption>();
    public DbSet<Banner> Banners => Set<Banner>();
    public DbSet<CustomerAddress> CustomerAddresses => Set<CustomerAddress>();
    public DbSet<ChatConversation> ChatConversations => Set<ChatConversation>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        // Tên bảng/cột snake_case được xử lý bởi UseSnakeCaseNamingConvention (Program.cs)
        b.Entity<NotificationRead>(e => { e.HasKey(x => x.UserId); e.Property(x => x.UserId).ValueGeneratedNever(); });
        b.Entity<Inventory>(e =>
        {
            e.ToTable("inventory");
            e.HasKey(x => x.VariantId);
            e.Property(x => x.VariantId).ValueGeneratedNever();
        });
        b.Entity<DailySalesSummary>(e =>
        {
            e.ToTable("daily_sales_summary");
            e.HasKey(x => new { x.SummaryDate, x.ChannelId, x.ShopConnectionId });
        });
        b.Entity<ProductVariant>(e =>
        {
            e.HasOne(v => v.Product).WithMany(p => p.Variants).HasForeignKey(v => v.ProductId);
            e.HasOne(v => v.Inventory).WithOne(i => i.Variant).HasForeignKey<Inventory>(i => i.VariantId);
        });
        b.Entity<Product>().HasMany(p => p.Images).WithOne().HasForeignKey(i => i.ProductId);
        b.Entity<Order>(e =>
        {
            e.Property(o => o.ShippingAddress).HasColumnType("jsonb");
            e.HasOne(o => o.Channel).WithMany().HasForeignKey(o => o.ChannelId);
            e.HasMany(o => o.Items).WithOne().HasForeignKey(i => i.OrderId);
        });
        b.Entity<AppUser>().HasIndex(u => u.Username).IsUnique();
        b.Entity<ShippingZone>().HasKey(z => z.Code);
        b.Entity<SiteSetting>().HasKey(s => s.Key);
        // cột search_text do database tự tính, EF chỉ đọc
        b.Entity<Product>().Property(p => p.SearchText).ValueGeneratedOnAddOrUpdate();
    }
}
