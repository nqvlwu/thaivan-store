# ---- Bước 1: biên dịch ----
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY ShopApi.csproj ./
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /app/publish --no-restore

# ---- Bước 2: ảnh chạy thật (nhẹ hơn, không có bộ biên dịch) ----
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    TZ=Asia/Ho_Chi_Minh

COPY --from=build /app/publish ./

# thư mục ảnh/video sản phẩm và mã QR: compose gắn ổ lưu trữ vào đây để không mất khi khởi động lại
RUN mkdir -p /data/uploads && chown -R $APP_UID /data/uploads
USER $APP_UID

EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
    CMD curl -fsS http://localhost:8080/health || exit 1

ENTRYPOINT ["dotnet", "ShopApi.dll"]
