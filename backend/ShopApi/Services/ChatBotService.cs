using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using ShopApi.Data;
using ShopApi.Entities;

namespace ShopApi.Services;

public record BotReply(string Text, bool NeedsStaff);

/// Trợ lý tự động trả lời khách bằng dữ liệu thật của shop (giá, tồn kho, phí vận chuyển, mã giảm giá, đơn hàng)
/// và các câu hỏi thường gặp do chủ shop dạy. Không hiểu thì chuyển cho nhân viên.
/// Luôn xưng là "trợ lý tự động", không giả làm người thật.
public class ChatBotService(AppDbContext db, IConfiguration cfg, PaymentConfigService payments)
{
    public const string DefaultFallback =
        "Mình chưa hiểu rõ câu hỏi này nên đã chuyển tin nhắn cho nhân viên, bạn vui lòng chờ nhân viên phản hồi nhé. " +
        "Trong lúc chờ, bạn có thể hỏi mình về giá sản phẩm, phí vận chuyển, mã giảm giá hoặc tra cứu đơn hàng.";

    private static readonly TimeSpan StaffTakeover = TimeSpan.FromMinutes(30);

    private static readonly HashSet<string> Stop = new()
    {
        "gia", "bao", "nhieu", "con", "hang", "khong", "het", "cho", "minh", "toi", "em", "anh", "chi", "ban", "shop", "la", "co",
        "the", "loai", "nao", "can", "tu", "van", "mua", "xem", "hoi", "giup", "nhe", "oi", "di", "nha", "voi", "cua", "nay",
        "kia", "ma", "va", "nhu", "gi", "sao", "duoc", "muon", "tim", "san", "pham", "sp", "xin", "vui", "long", "a", "ah", "da"
    };

    private static readonly Dictionary<string, string> StatusText = new()
    {
        ["pending"] = "Chờ xử lý", ["paid"] = "Đã thanh toán", ["processing"] = "Đang xử lý", ["shipped"] = "Đang giao hàng",
        ["completed"] = "Hoàn thành", ["cancelled"] = "Đã hủy", ["returned"] = "Hoàn trả"
    };

    // ---------------- cài đặt ----------------
    private async Task<string?> SettingAsync(string key) =>
        await db.SiteSettings.AsNoTracking().Where(s => s.Key == key).Select(s => s.Value).FirstOrDefaultAsync();

    public async Task<bool> IsEnabledAsync() => (await SettingAsync("bot_enabled")) != "false";

    public async Task<string> FallbackAsync()
    {
        var v = await SettingAsync("bot_fallback");
        return string.IsNullOrWhiteSpace(v) ? DefaultFallback : v;
    }

    // ---------------- tiện ích chữ ----------------
    private static string Norm(string? s) => Regex.Replace(TextSearch.Fold(s), "[^a-z0-9]+", " ").Trim();
    private static bool Has(string norm, string kw) => (" " + norm + " ").Contains(" " + kw + " ");
    private static bool HasAny(string norm, params string[] kws) => kws.Any(k => Has(norm, k));
    private static string Money(decimal x) => x.ToString("N0", CultureInfo.InvariantCulture).Replace(",", ".") + " ₫";
    private static string PhoneKey(string digits) => digits.StartsWith("84") && digits.Length >= 11 ? "0" + digits[2..] : digits;

    // ---------------- trả lời ----------------
    /// conv = null khi thử trợ lý trong trang quản lý (không có ngữ cảnh cuộc chat).
    /// Trả về null nghĩa là trợ lý im lặng.
    public async Task<BotReply?> ReplyAsync(ChatConversation? conv, string text)
    {
        if (!await IsEnabledAsync()) return null;
        var now = DateTime.UtcNow;

        if (conv != null)
        {
            if (conv.BotPausedUntil.HasValue && conv.BotPausedUntil.Value > now) return null;
            var cutoff = now - StaffTakeover;
            // nhân viên vừa trả lời: nhường cho nhân viên
            if (await db.ChatMessages.AnyAsync(m => m.ConversationId == conv.Id && m.Sender == "staff" && m.CreatedAt > cutoff)) return null;
        }

        var norm = Norm(text);
        if (norm.Length == 0) return null;
        var words = norm.Split(' ', StringSplitOptions.RemoveEmptyEntries);

        // 1. Khách xin gặp nhân viên
        if (HasAny(norm, "nhan vien", "gap nguoi", "tu van vien", "nguoi that", "gap admin", "chat voi nguoi"))
        {
            if (conv != null) conv.BotPausedUntil = now.AddMinutes(30);
            return new BotReply("Mình đã báo nhân viên rồi, nhân viên sẽ trả lời bạn sớm nhất có thể nhé.", true);
        }

        // 2. Chào hỏi, cảm ơn (câu ngắn)
        if (words.Length <= 4 && (Has(norm, "xin chao") || words[0] is "chao" or "hello" or "hi" or "alo" or "hey"))
            return new BotReply(Intro(), false);
        if (words.Length <= 6 && HasAny(norm, "cam on", "thanks", "thank you"))
            return new BotReply("Rất vui được hỗ trợ bạn! Cần gì thêm bạn cứ nhắn nhé.", false);

        // 3. Tra cứu đơn hàng (cần mã đơn + số điện thoại đặt hàng)
        var context = norm;
        if (conv != null)
        {
            var recent = await db.ChatMessages.AsNoTracking()
                .Where(m => m.ConversationId == conv.Id && m.Sender == "visitor")
                .OrderByDescending(m => m.Id).Take(6).Select(m => m.Body).ToListAsync();
            context = string.Join(' ', recent.Select(Norm).Append(norm));
        }
        var orderMatch = Regex.Match(context, @"\bweb\d{8,}\b");
        var asksOrder = orderMatch.Success || HasAny(norm, "don hang", "ma don", "tra cuu don", "trang thai don", "kiem tra don", "don cua toi");
        if (asksOrder) return await OrderLookupAsync(context, orderMatch);

        // 4. Câu hỏi thường gặp do chủ shop dạy (ưu tiên hơn các câu trả lời có sẵn)
        var faq = await FindFaqAsync(norm);
        if (faq != null) return new BotReply(faq, false);

        // 5. Phí vận chuyển (không trả lời về thời gian giao vì shop chưa cung cấp)
        var timeCue = HasAny(norm, "bao lau", "may ngay", "bao gio", "khi nao");
        if (!timeCue && HasAny(norm, "ship", "phi ship", "van chuyen", "phi giao", "giao hang", "freeship", "free ship"))
            return new BotReply(await ShippingAsync(norm), false);

        // 6. Mã giảm giá
        if (HasAny(norm, "ma giam gia", "voucher", "khuyen mai", "uu dai", "coupon", "giam gia", "sale"))
            return new BotReply(await VouchersAsync(), false);

        // 7. Thanh toán
        if (HasAny(norm, "thanh toan", "cod", "chuyen khoan", "tra tien"))
            return new BotReply(await PaymentAsync(), false);

        // 8. Liên hệ
        if (HasAny(norm, "hotline", "so dien thoai", "sdt", "zalo", "lien he", "messenger", "fanpage"))
        {
            var contact = ContactText();
            if (contact != null) return new BotReply(contact, false);
        }

        // 9. Tìm sản phẩm: giá, còn hàng
        var hits = await FindProductsAsync(words);
        if (hits.Count > 0)
        {
            var sb = new StringBuilder("Mình tìm thấy các sản phẩm sau:");
            foreach (var h in hits)
            {
                var price = h.Min == h.Max ? Money(h.Min) : $"{Money(h.Min)} - {Money(h.Max)}";
                // thẻ sản phẩm: giao diện chat hiển thị thành ô có hình, bấm vào mở trang sản phẩm
                sb.Append($"\n[[card:/san-pham/{h.Slug}|{Cell(h.Image)}|{Cell(h.Name)}|{price}|{(h.InStock ? "Còn hàng" : "Tạm hết hàng")}]]");
            }
            sb.Append("\nBạn cần tư vấn thêm cứ nhắn mình hoặc gõ \"gặp nhân viên\" nhé.");
            return new BotReply(sb.ToString(), false);
        }

        // 10. Không hiểu: chuyển nhân viên (không lặp lại liên tục nếu vừa báo rồi)
        var fallback = await FallbackAsync();
        if (conv != null)
        {
            var lastOther = await db.ChatMessages.AsNoTracking()
                .Where(m => m.ConversationId == conv.Id && m.Sender != "visitor")
                .OrderByDescending(m => m.Id).FirstOrDefaultAsync();
            if (lastOther != null && lastOther.Sender == "bot" && lastOther.Body == fallback && lastOther.CreatedAt > now.AddMinutes(-15))
                return null;
        }
        return new BotReply(fallback, true);
    }

    private static string Intro() =>
        "Xin chào! Mình là trợ lý tự động của Cơ Khí Thái Vạn. Mình có thể giúp bạn:\n" +
        "- Xem giá và tình trạng sản phẩm (ví dụ: \"giá khung biển số\")\n" +
        "- Báo phí vận chuyển (ví dụ: \"ship về Hà Nội\")\n" +
        "- Xem mã giảm giá đang có\n" +
        "- Tra cứu đơn hàng (gửi mã đơn và số điện thoại đặt hàng)\n" +
        "Cần gặp nhân viên, bạn gõ \"gặp nhân viên\" nhé.";

    private string? ContactText()
    {
        var lines = new List<string>();
        var hotline = cfg["Contact:Hotline"]; var zalo = cfg["Contact:Zalo"]; var mess = cfg["Contact:Messenger"];
        if (!string.IsNullOrWhiteSpace(hotline)) lines.Add($"- Hotline: {hotline.Trim()}");
        if (!string.IsNullOrWhiteSpace(zalo)) lines.Add($"- Zalo: {zalo.Trim()}");
        if (!string.IsNullOrWhiteSpace(mess)) lines.Add($"- Messenger: m.me/{mess.Trim()}");
        return lines.Count == 0 ? null : "Bạn có thể liên hệ cửa hàng qua:\n" + string.Join('\n', lines);
    }

    // ---------------- tra cứu đơn ----------------
    private async Task<BotReply> OrderLookupAsync(string context, Match orderMatch)
    {
        // bỏ mã đơn ra trước khi tìm số điện thoại để hai dãy số không dính vào nhau
        var withoutOrder = Regex.Replace(context, @"\bweb\d{8,}\b", " ");
        var phoneMatch = Regex.Match(withoutOrder, @"(?<!\d)(?:84|0)(?: ?\d){8,10}(?!\d)");
        if (!orderMatch.Success && !phoneMatch.Success)
            return new BotReply("Để tra cứu đơn hàng, bạn gửi giúp mình mã đơn (dạng WEB...) và số điện thoại đã dùng để đặt hàng nhé.", false);
        if (!orderMatch.Success)
            return new BotReply("Bạn gửi giúp mình mã đơn hàng (dạng WEB...) nhé.", false);
        if (!phoneMatch.Success)
            return new BotReply("Bạn gửi thêm số điện thoại đã dùng để đặt hàng giúp mình để mình tra cứu nhé.", false);

        var code = orderMatch.Value.ToUpperInvariant();
        var phone = PhoneKey(Regex.Replace(phoneMatch.Value, @"\D", ""));
        var order = await db.Orders.AsNoTracking().Where(o => o.OrderNumber == code)
            .Select(o => new { o.Status, o.TotalAmount, o.BuyerPhone, Items = o.Items.Count }).FirstOrDefaultAsync();
        if (order == null || PhoneKey(VoucherService.Digits(order.BuyerPhone)) != phone)
            return new BotReply("Mình không tìm thấy đơn nào khớp với mã và số điện thoại này. Bạn kiểm tra lại giúp mình nhé, hoặc gõ \"gặp nhân viên\" để được hỗ trợ.", false);

        var status = StatusText.TryGetValue(order.Status, out var s) ? s : order.Status;
        return new BotReply($"Đơn {code} đang ở trạng thái: {status}.\nGồm {order.Items} dòng sản phẩm, tổng tiền {Money(order.TotalAmount)}.", false);
    }

    // ---------------- câu hỏi thường gặp ----------------
    private async Task<string?> FindFaqAsync(string norm)
    {
        var faqs = await db.ChatFaqs.AsNoTracking().Where(f => f.IsActive).OrderBy(f => f.SortOrder).ToListAsync();
        string? best = null; var bestScore = 0;
        foreach (var f in faqs)
        {
            foreach (var raw in f.Keywords.Split(new[] { ',', ';', '\n' }, StringSplitOptions.RemoveEmptyEntries))
            {
                var kw = Norm(raw);
                if (kw.Length > 0 && Has(norm, kw) && kw.Length > bestScore) { best = f.Answer; bestScore = kw.Length; }
            }
        }
        return best;
    }

    // ---------------- phí vận chuyển ----------------
    private async Task<string> ShippingAsync(string norm)
    {
        var zones = await db.ShippingZones.AsNoTracking().OrderBy(z => z.SortOrder).ToListAsync();
        decimal Fee(string code) => zones.FirstOrDefault(z => z.Code == code)?.Fee ?? 0;

        var hcmAlias = HasAny(norm, "hcm", "tphcm", "tp hcm", "sai gon", "sg", "ho chi minh");
        if (hcmAlias || Has(norm, Norm(ShippingAreas.Hcm)))
            return $"Phí vận chuyển trong TP.HCM: nội thành {Money(Fee("HCM_NOI"))}, ngoại thành {Money(Fee("HCM_NGOAI"))}.";

        foreach (var p in ShippingAreas.Provinces.Where(pr => pr.Region != "HCM"))
        {
            if (!Has(norm, Norm(p.Name))) continue;
            var code = ShippingAreas.ZoneFor(p.Name, null);
            var zone = zones.FirstOrDefault(z => z.Code == code);
            if (zone != null) return $"Phí vận chuyển về {p.Name} (khu vực: {zone.Name}) là {Money(zone.Fee)}.";
        }

        var sb = new StringBuilder("Phí vận chuyển tính theo khu vực nhận hàng:");
        foreach (var z in zones) sb.Append($"\n- {z.Name}: {Money(z.Fee)}");
        sb.Append("\nBạn cho mình biết tỉnh/thành nhận hàng để mình báo chính xác nhé.");
        return sb.ToString();
    }

    // ---------------- thanh toán ----------------
    private async Task<string> PaymentAsync()
    {
        var methods = await payments.MethodsAsync();
        if (methods.Count == 0) return "Bạn vui lòng chọn hình thức thanh toán ở bước đặt hàng nhé.";
        var text = "Cửa hàng nhận thanh toán bằng: " + string.Join(", ", methods.Select(m => m.Name)) + ".";
        if (methods.Any(m => m.Kind != "cod"))
            text += "\nVới chuyển khoản và ví điện tử, mã QR thanh toán hiện ngay sau khi bạn đặt hàng. Đơn được xác nhận khi cửa hàng nhận được tiền.";
        return text;
    }

    // ---------------- mã giảm giá ----------------
    private async Task<string> VouchersAsync()
    {
        var now = DateTime.UtcNow;
        var list = await db.Vouchers.AsNoTracking()
            .Where(v => v.IsPublic && v.IsActive && (v.StartsAt == null || v.StartsAt <= now) && (v.EndsAt == null || v.EndsAt >= now)
                        && (v.UsageLimit == null || v.UsedCount < v.UsageLimit))
            .OrderByDescending(v => v.Id).Take(5).ToListAsync();
        if (list.Count == 0) return "Hiện cửa hàng chưa có mã giảm giá nào đang chạy. Bạn theo dõi trang chủ để cập nhật ưu đãi mới nhé.";

        var sb = new StringBuilder("Các mã giảm giá đang có (nhập mã ở bước đặt hàng):");
        foreach (var v in list)
        {
            var what = v.Type switch
            {
                "percent" => $"giảm {v.Value:0.##}%" + (v.MaxDiscount.HasValue ? $", tối đa {Money(v.MaxDiscount.Value)}" : ""),
                "shipping" => $"giảm phí vận chuyển {Money(v.Value)}",
                _ => $"giảm {Money(v.Value)}"
            };
            var cond = v.MinOrder > 0 ? $", đơn từ {Money(v.MinOrder)}" : "";
            var hsd = v.EndsAt.HasValue ? $", hạn {v.EndsAt.Value.AddHours(7):dd/MM/yyyy}" : "";
            sb.Append($"\n- {v.Code}: {what}{cond}{hsd}");
        }
        return sb.ToString();
    }

    // ---------------- tìm sản phẩm ----------------
    private record ProductHit(string Name, string Slug, decimal Min, decimal Max, bool InStock, string? Image);

    /// Làm sạch chữ đưa vào thẻ sản phẩm (thẻ dùng dấu | và [[ ]] làm ký hiệu)
    private static string Cell(string? s) => (s ?? "").Replace("|", "/").Replace("[", "(").Replace("]", ")").Replace("\n", " ").Trim();

    private async Task<List<ProductHit>> FindProductsAsync(string[] words)
    {
        var tokens = words.Where(w => w.Length >= 2 && !Stop.Contains(w)).Distinct().Take(4).ToList();
        if (tokens.Count == 0) return new List<ProductHit>();

        var hits = await QueryProductsAsync(tokens);
        if (hits.Count == 0 && tokens.Count > 2) hits = await QueryProductsAsync(tokens.Take(2).ToList());
        if (hits.Count == 0 && tokens.Count > 1) hits = await QueryProductsAsync(new List<string> { tokens.OrderByDescending(t => t.Length).First() });
        return hits;
    }

    private async Task<List<ProductHit>> QueryProductsAsync(List<string> tokens)
    {
        var q = db.Products.AsNoTracking()
            .Where(p => p.Status == "active" && p.IsPublishedWeb && p.Variants.Any(v => v.IsActive));
        foreach (var token in tokens) q = q.Where(p => p.SearchText!.Contains(token));
        return await q.OrderByDescending(p => p.Id).Take(3)
            .Select(p => new ProductHit(p.Name, p.Slug,
                p.Variants.Where(v => v.IsActive).Min(v => (decimal?)v.Price) ?? 0,
                p.Variants.Where(v => v.IsActive).Max(v => (decimal?)v.Price) ?? 0,
                p.Variants.Any(v => v.IsActive && v.Inventory != null && v.Inventory.QuantityOnHand - v.Inventory.QuantityReserved > 0),
                p.Images.Where(i => i.MediaType == "image").OrderBy(i => i.SortOrder).Select(i => i.Url).FirstOrDefault()))
            .ToListAsync();
    }
}
