namespace ShopApi.Services;

public record ShippingProvince(string Name, string Region);   // Region: HCM | NAM | TRUNG | BAC

/// 34 tỉnh/thành phố (sau sắp xếp đơn vị hành chính 2025) và nhóm khu vực tính phí vận chuyển.
public static class ShippingAreas
{
    public const string Hcm = "TP. Hồ Chí Minh";

    public static readonly ShippingProvince[] Provinces =
    [
        // TP.HCM: khách chọn thêm nội thành hoặc ngoại thành
        new(Hcm, "HCM"),
        // Miền Nam
        new("Đồng Nai", "NAM"), new("Tây Ninh", "NAM"), new("Cần Thơ", "NAM"), new("Vĩnh Long", "NAM"),
        new("Đồng Tháp", "NAM"), new("An Giang", "NAM"), new("Cà Mau", "NAM"),
        // Miền Trung và Tây Nguyên
        new("Thanh Hóa", "TRUNG"), new("Nghệ An", "TRUNG"), new("Hà Tĩnh", "TRUNG"), new("Quảng Trị", "TRUNG"),
        new("Huế", "TRUNG"), new("Đà Nẵng", "TRUNG"), new("Quảng Ngãi", "TRUNG"), new("Gia Lai", "TRUNG"),
        new("Khánh Hòa", "TRUNG"), new("Đắk Lắk", "TRUNG"), new("Lâm Đồng", "TRUNG"),
        // Miền Bắc
        new("Hà Nội", "BAC"), new("Hải Phòng", "BAC"), new("Quảng Ninh", "BAC"), new("Bắc Ninh", "BAC"),
        new("Hưng Yên", "BAC"), new("Ninh Bình", "BAC"), new("Phú Thọ", "BAC"), new("Thái Nguyên", "BAC"),
        new("Tuyên Quang", "BAC"), new("Lào Cai", "BAC"), new("Cao Bằng", "BAC"), new("Lạng Sơn", "BAC"),
        new("Lai Châu", "BAC"), new("Điện Biên", "BAC"), new("Sơn La", "BAC"),
    ];

    /// Mã khu vực tính phí. Với TP.HCM, hcmArea là "inner" (nội thành) hoặc "outer" (ngoại thành).
    /// Trả về null nếu tỉnh/thành không hợp lệ hoặc thiếu lựa chọn nội/ngoại thành.
    public static string? ZoneFor(string? province, string? hcmArea)
    {
        var p = Provinces.FirstOrDefault(x => x.Name == province);
        if (p == null) return null;
        return p.Region switch
        {
            "HCM" => hcmArea == "outer" ? "HCM_NGOAI" : hcmArea == "inner" ? "HCM_NOI" : null,
            "NAM" => "NAM",
            "TRUNG" => "TRUNG",
            _ => "BAC",
        };
    }
}
