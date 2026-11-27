using System.Globalization;
using System.Text;

namespace ShopApi.Services;

/// Tìm kiếm không dấu: "Khung Biển Số" và "khung bien so" cho cùng kết quả "khung bien so"
/// (cùng quy tắc với hàm vn_unaccent trong database).
public static class TextSearch
{
    public static string Fold(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return "";
        var decomposed = input.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var c in decomposed)
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) sb.Append(c);
        var plain = sb.ToString().Replace('đ', 'd').Normalize(NormalizationForm.FormC);
        return string.Join(' ', plain.Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }

    /// Tách các từ (tối đa `max` từ) để tìm sản phẩm chứa đủ mọi từ, không cần đúng thứ tự
    public static string[] Tokens(string? q, int max = 5) =>
        Fold(q).Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(max).ToArray();
}
