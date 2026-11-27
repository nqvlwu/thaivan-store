using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace ShopApi.Services;

public static class Slug
{
    /// "Áo thun nam Đỏ" -> "ao-thun-nam-do"
    public static string Slugify(string input)
    {
        var decomposed = input.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder();
        foreach (var c in decomposed)
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) sb.Append(c);
        var t = sb.ToString().Replace('đ', 'd').Replace('Đ', 'D').ToLowerInvariant();
        t = Regex.Replace(t, "[^a-z0-9]+", "-").Trim('-');
        if (t.Length > 200) t = t[..200].Trim('-');
        return t.Length == 0 ? "san-pham" : t;
    }
}
