-- Product photos are linked to the web sources in the catalog.
-- Fill placeholder media only, so existing shop photography is kept.
UPDATE product_variants AS variant
SET image_url = media.url
FROM (VALUES
    ('IP16PM-256-TITAN', 'https://cdn.tgdd.vn/Products/Images/42/329149/iphone-16-pro-max-tu-nhien-thumb.jpg'),
    ('IP16PM-512-DESERT', 'https://cdn.tgdd.vn/Products/Images/42/329149/iphone-16-pro-max-sa-mac-thumb-1.jpg'),
    ('IP16-128-BLUE', 'https://cdn.tgdd.vn/Products/Images/42/329135/iphone-16-blue.png'),
    ('S24U-256-GRAY', 'https://onewaymobile.vn/upload/1Samsung/S24%20Ultra/3.png'),
    ('XM14U-512-BLACK', 'https://i02.appmifile.com/670_item_sg/22/10/2024/cae7f0d9444906610c98edb55cdaaeca.png'),
    ('CASE-SPIGEN-IP16PM', 'https://shoplineimg.com/5c05d81b02dd95000178fef1/66dfb26d574ccbd3e7ba02e5/800x.jpg'),
    ('GLASS-MIPOW-IP16PM', 'https://beta-api.bachlongmobile.com/media/.renditions/wysiwyg/mipow-kingbull-hd-premium-silk-for-iphone-16-pro-max-6-9-inch-2024-bj604-bk-1.jpg'),
    ('CASE-SPIGEN-S24U', 'https://www.spigen.com/cdn/shop/files/detail_web_sp682_tougharmor_blk_01.jpg?v=1702678499&width=600'),
    ('CHG-ANKER-30W', 'https://cdn.shopify.com/s/files/1/0695/6531/7291/files/A2147T21_TD02_V1.jpg?v=1746693239'),
    ('CHG-SS-45W', 'https://images.samsung.com/kdp/goods/2022/02/10/1a88ec25-2bfb-4d2d-b2c2-cfec87245a95.png'),
    ('EAR-AIRPODS-PRO2', 'https://www.apple.com/newsroom/images/2023/09/apple-introduces-new-airpods-pro-2nd-generation/article/Apple-AirPods-Pro-2nd-generation-USB-C-connection-230912_inline.jpg.large.jpg'),
    ('EAR-BUDS3-PRO', 'https://service.pcconnection.com/images/inhouse/8EA0D4A3-E4F2-4E9F-B5EA-76D01301D3CA.jpg?downsize=800%3A%2A&interpolation=lanczos-none'),
    ('CHG-BASEUS-100W', 'https://b2b.e-baseus.com/341893-large_default/baseus-gan5-pro-ladowarka-sieciowa-zasilacz-usb-a-usb-c-pd-qc4-0-100w-kabel-usb-c.jpg'),
    ('SKU-IPHONE-17--38', 'https://www.apple.com/v/iphone-17/k/images/overview/product-viewer/viewer_display_endframe__c7nctsasv9m6_large.jpg')
) AS media(sku, url)
WHERE variant.sku = media.sku
  AND (variant.image_url IS NULL OR variant.image_url = '' OR strpos(variant.image_url, 'cdn.example.com') > 0);

UPDATE products AS product
SET description = content.description
FROM (VALUES
    ('iphone-16-pro-max-256gb', 'iPhone 16 Pro Max hướng đến người cần màn hình lớn để xem ảnh, dựng video và làm việc. Màn hình Super Retina XDR 6,9 inch hỗ trợ ProMotion; chip A18 Pro xử lý các tác vụ nặng. Hệ thống camera sau có ống kính tele zoom quang học 5×, hữu ích khi chụp chủ thể ở xa. Chọn màu và dung lượng lưu trữ ở phần phiên bản.'),
    ('iphone-16-128gb', 'iPhone 16 có màn hình Super Retina XDR 6,1 inch và chip A18. Camera Fusion 48 MP dùng cho ảnh góc rộng thường ngày, còn nút Điều Khiển Camera giúp mở nhanh camera. Phiên bản này có bộ nhớ 128 GB và màu Xanh Lưu Ly.'),
    ('samsung-galaxy-s24-ultra-256gb', 'Galaxy S24 Ultra kết hợp màn hình Dynamic AMOLED 2X 6,8 inch, bút S Pen tích hợp và camera chính 200 MP. Đây là lựa chọn phù hợp nếu bạn thường ghi chú trực tiếp trên màn hình hoặc cần nhiều tiêu cự khi chụp. Phiên bản Xám Titan trong danh mục có 256 GB bộ nhớ và 12 GB RAM.'),
    ('xiaomi-14-ultra-512gb', 'Xiaomi 14 Ultra sử dụng hệ thống camera Leica, với cảm biến chính 1 inch và khẩu độ thay đổi để linh hoạt hơn khi chụp. Máy có màn hình AMOLED 6,73 inch và chip Snapdragon 8 Gen 3. Bản màu đen tại cửa hàng có 16 GB RAM và bộ nhớ 512 GB.'),
    ('op-lung-spigen-iphone-16-pro-max', 'Ốp Ultra Hybrid MagFit có mặt lưng trong suốt để giữ vẻ ngoài của iPhone 16 Pro Max. Viền TPU và mặt lưng PC tạo kết cấu cứng ở mặt sau, mềm ở viền. Vòng nam châm hỗ trợ kết nối với các phụ kiện MagSafe tương thích.'),
    ('kinh-cuong-luc-mipow-iphone-16-pro-max', 'Kính cường lực MIPOW KINGBULL thiết kế theo màn hình iPhone 16 Pro Max. Mặt kính trong suốt giúp giữ khả năng quan sát nội dung và bảo vệ màn hình khỏi trầy xước trong quá trình sử dụng. Ảnh của dòng KINGBULL 6,9 inch dùng để minh họa hình thức sản phẩm.'),
    ('op-lung-spigen-samsung-s24-ultra', 'Ốp Tough Armor màu đen dành cho Galaxy S24 Ultra. Thiết kế có kết cấu nhiều lớp và chân đế để đặt điện thoại khi xem video. Các vị trí camera, cổng kết nối và khe bút S Pen được bố trí riêng cho mẫu máy này.'),
    ('cu-sac-nhanh-anker-nano-3-30w', 'Anker 511 Nano 3 là củ sạc USB-C nhỏ gọn với công suất tối đa 30 W. Hỗ trợ USB Power Delivery và PPS tùy theo thiết bị. Thiết bị và cáp đi kèm phải hỗ trợ chuẩn sạc phù hợp để đạt tốc độ tối đa.'),
    ('bo-sac-samsung-45w-kem-cap', 'Bộ sạc Samsung màu đen có công suất tối đa 45 W và hỗ trợ Super Fast Charging 2.0 trên thiết bị tương thích. Bộ sản phẩm có kèm cáp USB-C sang USB-C 5 A theo cấu hình của phiên bản.'),
    ('cu-sac-nhanh-baseus-gan5-pro-100w', 'Củ sạc Baseus GaN5 Pro được thiết kế để cấp nguồn cho nhiều thiết bị. Công suất sạc thực tế phụ thuộc vào cổng sử dụng, chuẩn sạc, cáp và số thiết bị kết nối đồng thời. Ảnh tham khảo của dòng GaN5 Pro 100 W. Kiểm tra mã phiên bản trên sản phẩm để xác nhận số cổng.'),
    ('airpods-pro-2-usb-c', 'AirPods Pro thế hệ 2 có chống ồn chủ động, chế độ Xuyên âm và đệm tai nhiều kích cỡ. Phiên bản này đi kèm hộp sạc MagSafe có cổng USB-C. Một số tính năng cần thiết bị Apple và phần mềm tương thích.'),
    ('samsung-galaxy-buds3-pro', 'Galaxy Buds3 Pro màu bạc có thiết kế tai nghe in-ear và chống ồn chủ động thích ứng. Tai nghe dùng hộp sạc đi kèm và kết nối Bluetooth. Một số tính năng âm thanh cần điện thoại Galaxy tương thích.'),
    ('iphone-17-751', 'iPhone 17 có màn hình Super Retina XDR 6,3 inch với ProMotion, chip A19 và camera trước Center Stage. Ảnh từ Apple minh họa mặt trước của dòng iPhone 17. Kiểm tra thông tin màu với cửa hàng khi chọn phiên bản.')
) AS content(slug, description)
WHERE product.slug = content.slug AND product.description IS NULL;
