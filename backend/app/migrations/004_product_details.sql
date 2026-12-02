-- Source images and original editorial copy for the existing catalog.
-- Preserve custom descriptions and gallery entries on existing installations.
WITH images (sku, position, url, label) AS (
    VALUES
        ('IP16PM-256-TITAN', 1, 'https://cdn.tgdd.vn/Products/Images/42/329149/iphone-16-pro-max-tu-nhien-thumb.jpg', 'Mặt trước và mặt lưng'),
        ('IP16PM-256-TITAN', 2, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-tu-nhien-1-638638962808089301.jpg', 'Mặt trước'),
        ('IP16PM-256-TITAN', 3, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-tu-nhien-2-638638962819617092.jpg', 'Mặt lưng'),
        ('IP16PM-256-TITAN', 4, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-tu-nhien-3-638638962826053903.jpg', 'Góc màn hình và viền máy'),
        ('IP16PM-256-TITAN', 5, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-tu-nhien-4-638638962832419545.jpg', 'Cạnh bên và góc mặt lưng'),
        ('IP16PM-256-TITAN', 6, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-tu-nhien-8-638638962856849059.jpg', 'Phụ kiện trong hộp'),
        ('IP16PM-512-DESERT', 1, 'https://cdn.tgdd.vn/Products/Images/42/329149/iphone-16-pro-max-sa-mac-thumb-1.jpg', 'Mặt trước và mặt lưng'),
        ('IP16PM-512-DESERT', 2, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-sa-mac-1-638638962337813406.jpg', 'Mặt trước'),
        ('IP16PM-512-DESERT', 3, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-sa-mac-2-638638962343879149.jpg', 'Mặt lưng'),
        ('IP16PM-512-DESERT', 4, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-sa-mac-3-638638962351331027.jpg', 'Góc màn hình và viền máy'),
        ('IP16PM-512-DESERT', 5, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-sa-mac-4-638638962357240755.jpg', 'Cạnh bên và góc mặt lưng'),
        ('IP16PM-512-DESERT', 6, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329149/iphone-16-pro-max-titan-sa-mac-8-638638962382491273.jpg', 'Phụ kiện trong hộp'),
        ('IP16-128-BLUE', 1, 'https://cdn.tgdd.vn/Products/Images/42/329135/iphone-16-blue.png', 'Mặt trước và mặt lưng'),
        ('IP16-128-BLUE', 2, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329135/iphone-16-xanh-luu-ly-1-638639088268837180.jpg', 'Mặt trước'),
        ('IP16-128-BLUE', 3, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329135/iphone-16-xanh-luu-ly-2-638639088274865173.jpg', 'Mặt lưng'),
        ('IP16-128-BLUE', 4, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329135/iphone-16-xanh-luu-ly-3-638639088281993338.jpg', 'Góc màn hình và viền máy'),
        ('IP16-128-BLUE', 5, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329135/iphone-16-xanh-luu-ly-4-638639088289686755.jpg', 'Cạnh bên và góc mặt lưng'),
        ('IP16-128-BLUE', 6, 'https://cdnv2.tgdd.vn/mwg-static/tgdd/Products/Images/42/329135/iphone-16-xanh-luu-ly-8-638639088326414739.jpg', 'Phụ kiện trong hộp'),
        ('S24U-256-GRAY', 1, 'https://onewaymobile.vn/upload/1Samsung/S24%20Ultra/3.png', 'Tổng thể và bút S Pen'),
        ('S24U-256-GRAY', 2, 'https://cdn.tgdd.vn/Products/Images/42/307174/samsung-galaxy-s24-ultra-xam-2.jpg', 'Hai cạnh bên'),
        ('S24U-256-GRAY', 3, 'https://cdn.tgdd.vn/Products/Images/42/307174/samsung-galaxy-s24-ultra-xam-3.jpg', 'Cạnh trên và cạnh dưới'),
        ('S24U-256-GRAY', 4, 'https://cdn.tgdd.vn/Products/Images/42/307174/samsung-galaxy-s24-ultra-xam-4.jpg', 'Mặt trước'),
        ('S24U-256-GRAY', 5, 'https://cdn.tgdd.vn/Products/Images/42/307174/samsung-galaxy-s24-ultra-xam-5.jpg', 'Mặt lưng'),
        ('S24U-256-GRAY', 6, 'https://cdn.tgdd.vn/Products/Images/42/307174/samsung-galaxy-s24-ultra-xam-6.jpg', 'Cận cảnh camera sau'),
        ('XM14U-512-BLACK', 1, 'https://i02.appmifile.com/670_item_sg/22/10/2024/cae7f0d9444906610c98edb55cdaaeca.png', 'Mặt trước và mặt lưng'),
        ('XM14U-512-BLACK', 2, 'https://cdn.tgdd.vn/Products/Images/42/313889/xiaomi-14-ultra-black-1.jpg', 'Mặt trước và cụm camera Leica'),
        ('XM14U-512-BLACK', 3, 'https://cdn.tgdd.vn/Products/Images/42/313889/xiaomi-14-ultra-black-2.jpg', 'Góc nghiêng trái'),
        ('XM14U-512-BLACK', 4, 'https://cdn.tgdd.vn/Products/Images/42/313889/xiaomi-14-ultra-black-3.jpg', 'Góc nghiêng phải'),
        ('XM14U-512-BLACK', 5, 'https://cdn.tgdd.vn/Products/Images/42/313889/xiaomi-14-ultra-black-4.jpg', 'Cạnh trên'),
        ('XM14U-512-BLACK', 6, 'https://cdn.tgdd.vn/Products/Images/42/313889/xiaomi-14-ultra-black-5.jpg', 'Cạnh dưới và cổng USB-C'),
        ('CASE-SPIGEN-IP16PM', 1, 'https://shoplineimg.com/5c05d81b02dd95000178fef1/66dfb26d574ccbd3e7ba02e5/800x.jpg', 'Ốp trong và vòng MagSafe'),
        ('CASE-SPIGEN-IP16PM', 2, 'https://assets.gadgetandgear.com/upload/media/ultra-hybrid-magfit-case-for-iphone-16-pro-max-white.jpeg', 'Mặt trước và mặt lưng khi lắp ốp'),
        ('CASE-SPIGEN-IP16PM', 3, 'https://assets.gadgetandgear.com/upload/media/ultra-hybrid-magfit-case-for-iphone-16-pro-max-white-1.jpeg', 'Cận cảnh nút bấm và viền ốp'),
        ('CASE-SPIGEN-IP16PM', 4, 'https://assets.gadgetandgear.com/upload/media/ultra-hybrid-magfit-case_for-iphone-16-pro-max.jpeg', 'Góc nghiêng hai bên'),
        ('CASE-SPIGEN-IP16PM', 5, 'https://assets.gadgetandgear.com/upload/media/ultra-hybrid-magfit_iphone-16-pro-max.jpeg', 'Cấu tạo khung và mặt lưng'),
        ('CASE-SPIGEN-IP16PM', 6, 'https://assets.gadgetandgear.com/upload/media/spigen-ultra-hybrid-magfit-case-.jpeg', 'Viền bảo vệ nhìn từ mặt trước'),
        ('GLASS-MIPOW-IP16PM', 1, 'https://beta-api.bachlongmobile.com/media/.renditions/wysiwyg/mipow-kingbull-hd-premium-silk-for-iphone-16-pro-max-6-9-inch-2024-bj604-bk-1.jpg', 'Miếng dán và bao bì'),
        ('GLASS-MIPOW-IP16PM', 2, 'https://beta-api.bachlongmobile.com/media/.renditions/wysiwyg/mipow-kingbull-hd-premium-silk-for-iphone-16-pro-max-6-9-inch-2024-bj604-bk-2.jpg', 'Miếng dán khi sử dụng'),
        ('GLASS-MIPOW-IP16PM', 3, 'https://hangdang.vn/wp-content/uploads/2024/09/1-14.jpg', 'Cận cảnh viền kính'),
        ('GLASS-MIPOW-IP16PM', 4, 'https://hangdang.vn/wp-content/uploads/2024/09/2-18.jpg', 'Mặt trước sau khi dán'),
        ('GLASS-MIPOW-IP16PM', 5, 'https://hangdang.vn/wp-content/uploads/2024/09/4-17.jpg', 'Cận cảnh mép kính'),
        ('GLASS-MIPOW-IP16PM', 6, 'https://hangdang.vn/wp-content/uploads/2024/09/16-ProMax-16-Pro-HD-Premium-Silk.jpg', 'So sánh hình dáng miếng dán và màn hình'),
        ('CASE-SPIGEN-S24U', 1, 'https://www.spigen.com/cdn/shop/files/detail_web_sp682_tougharmor_blk_01.jpg?v=1702678499&width=600', 'Tổng thể ốp đen và bút S Pen'),
        ('CASE-SPIGEN-S24U', 2, 'https://www.spigen.com/cdn/shop/files/detail_web_sp682_tougharmor_blk_03.jpg?width=750', 'Cạnh bên'),
        ('CASE-SPIGEN-S24U', 3, 'https://www.spigen.com/cdn/shop/files/detail_web_sp682_tougharmor_blk_04.jpg?width=750', 'Lỗ cổng kết nối và khe bút'),
        ('CASE-SPIGEN-S24U', 4, 'https://www.spigen.com/cdn/shop/files/detail_web_sp682_tougharmor_blk_05.jpg?width=750', 'Cấu tạo nhiều lớp'),
        ('CASE-SPIGEN-S24U', 5, 'https://www.spigen.com/cdn/shop/files/detail_web_sp682_tougharmor_blk_06.jpg?width=750', 'Chân đế nhìn từ cạnh'),
        ('CASE-SPIGEN-S24U', 6, 'https://www.spigen.com/cdn/shop/files/detail_web_sp682_tougharmor_blk_07.jpg?width=750', 'Ốp khi dựng ngang'),
        ('CHG-ANKER-30W', 1, 'https://cdn.shopify.com/s/files/1/0695/6531/7291/files/A2147T21_TD02_V1.jpg?v=1746693239', 'Củ sạc và thiết bị khi sử dụng'),
        ('CHG-ANKER-30W', 2, 'https://cdn.shopify.com/s/files/1/0695/6531/7291/files/A2147T21_TD03_V1.jpg', 'Thân sạc nhỏ gọn'),
        ('CHG-ANKER-30W', 3, 'https://cdn.shopify.com/s/files/1/0695/6531/7291/files/A2147T21_TD04_V1.jpg', 'Sạc điện thoại qua USB-C'),
        ('CHG-ANKER-30W', 4, 'https://cdn.shopify.com/s/files/1/0695/6531/7291/files/A2147T21_TD05_V1.jpg', 'Minh họa tính năng theo dõi nhiệt'),
        ('CHG-ANKER-30W', 5, 'https://cdn.shopify.com/s/files/1/0695/6531/7291/files/A2147T21_TD06_V1.jpg', 'Các nhóm thiết bị tương thích'),
        ('CHG-ANKER-30W', 6, 'https://cdn.shopify.com/s/files/1/0695/6531/7291/files/A2147_T21.png', 'Góc cổng USB-C và chân cắm'),
        ('CHG-SS-45W', 1, 'https://images.samsung.com/kdp/goods/2022/02/10/1a88ec25-2bfb-4d2d-b2c2-cfec87245a95.png', 'Bộ củ sạc và cáp'),
        ('CHG-SS-45W', 2, 'https://images.samsung.com/is/image/samsung/p6pim/es/ep-t4510xbegeu/gallery/es-45w-power-adapter-ep-t4510-ep-t4510xbegeu-536642853?wid=720&hei=720&fmt=jpg', 'Góc nhìn chân cắm'),
        ('CHG-SS-45W', 3, 'https://images.samsung.com/is/image/samsung/p6pim/es/ep-t4510xbegeu/gallery/es-45w-power-adapter-ep-t4510-ep-t4510xbegeu-536642780?wid=720&hei=720&fmt=jpg', 'Cạnh củ sạc'),
        ('CHG-SS-45W', 4, 'https://images.samsung.com/is/image/samsung/p6pim/es/ep-t4510xbegeu/gallery/es-45w-power-adapter-ep-t4510-ep-t4510xbegeu-536642781?wid=720&hei=720&fmt=jpg', 'Mặt thân sạc'),
        ('CHG-SS-45W', 5, 'https://images.samsung.com/is/image/samsung/p6pim/es/ep-t4510xbegeu/gallery/es-45w-power-adapter-ep-t4510-ep-t4510xbegeu-536642804?wid=720&hei=720&fmt=jpg', 'Đóng gói sản phẩm'),
        ('EAR-AIRPODS-PRO2', 1, 'https://www.apple.com/newsroom/images/2023/09/apple-introduces-new-airpods-pro-2nd-generation/article/Apple-AirPods-Pro-2nd-generation-USB-C-connection-230912_inline.jpg.large.jpg', 'Hộp sạc USB-C'),
        ('EAR-AIRPODS-PRO2', 2, 'https://cdn.tgdd.vn/Products/Images/54/315014/tai-nghe-bluetooth-airpods-pro-2nd-gen-usb-c-charge-apple-1.jpg', 'Tai nghe nằm trong hộp'),
        ('EAR-AIRPODS-PRO2', 3, 'https://cdn.tgdd.vn/Products/Images/54/315014/tai-nghe-bluetooth-airpods-pro-2nd-gen-usb-c-charge-apple-2.jpg', 'Cặp tai nghe và đệm tai'),
        ('EAR-AIRPODS-PRO2', 4, 'https://cdn.tgdd.vn/Products/Images/54/315014/tai-nghe-bluetooth-airpods-pro-2nd-gen-usb-c-charge-apple-3.jpg', 'Mặt trước của hộp mở'),
        ('EAR-AIRPODS-PRO2', 5, 'https://cdn.tgdd.vn/Products/Images/54/315014/tai-nghe-bluetooth-airpods-pro-2nd-gen-usb-c-charge-apple-4.jpg', 'Cận cảnh cổng USB-C'),
        ('EAR-AIRPODS-PRO2', 6, 'https://cdn.tgdd.vn/Products/Images/54/315014/tai-nghe-bluetooth-airpods-pro-2nd-gen-usb-c-charge-apple-6.jpg', 'Hộp sạc và móc dây đeo'),
        ('EAR-BUDS3-PRO', 1, 'https://service.pcconnection.com/images/inhouse/8EA0D4A3-E4F2-4E9F-B5EA-76D01301D3CA.jpg?downsize=800%3A%2A&interpolation=lanczos-none', 'Cặp tai nghe màu bạc'),
        ('EAR-BUDS3-PRO', 2, 'https://cdn.tgdd.vn/Products/Images/54/327554/tai-nghe-bluetooth-true-wireless-samsung-galaxy-buds-3-pro-r630n-xam-1.jpg', 'Hộp mở nhìn từ trước'),
        ('EAR-BUDS3-PRO', 3, 'https://cdn.tgdd.vn/Products/Images/54/327554/tai-nghe-bluetooth-true-wireless-samsung-galaxy-buds-3-pro-r630n-xam-2.jpg', 'Hộp mở nhìn nghiêng'),
        ('EAR-BUDS3-PRO', 4, 'https://cdn.tgdd.vn/Products/Images/54/327554/tai-nghe-bluetooth-true-wireless-samsung-galaxy-buds-3-pro-r630n-xam-4.jpg', 'Tai nghe trong hộp sạc'),
        ('EAR-BUDS3-PRO', 5, 'https://cdn.tgdd.vn/Products/Images/54/327554/tai-nghe-bluetooth-true-wireless-samsung-galaxy-buds-3-pro-r630n-xam-5.jpg', 'Tai nghe bên ngoài hộp'),
        ('EAR-BUDS3-PRO', 6, 'https://cdn.tgdd.vn/Products/Images/54/327554/tai-nghe-bluetooth-true-wireless-samsung-galaxy-buds-3-pro-r630n-xam-6.jpg', 'Hộp sạc đóng nắp'),
        ('CHG-BASEUS-100W', 1, 'https://b2b.e-baseus.com/341893-large_default/baseus-gan5-pro-ladowarka-sieciowa-zasilacz-usb-a-usb-c-pd-qc4-0-100w-kabel-usb-c.jpg', 'Dòng GaN5 Pro 100 W'),
        ('CHG-BASEUS-100W', 2, 'https://b2b.e-baseus.com/341895-large_default/baseus-gan5-pro-ladowarka-sieciowa-zasilacz-usb-a-usb-c-pd-qc4-0-100w-kabel-usb-c.jpg', 'Cách bố trí khi sạc nhiều thiết bị'),
        ('CHG-BASEUS-100W', 3, 'https://b2b.e-baseus.com/341897-large_default/baseus-gan5-pro-ladowarka-sieciowa-zasilacz-usb-a-usb-c-pd-qc4-0-100w-kabel-usb-c.jpg', 'Thân sạc nhìn nghiêng'),
        ('CHG-BASEUS-100W', 4, 'https://b2b.e-baseus.com/341898-large_default/baseus-gan5-pro-ladowarka-sieciowa-zasilacz-usb-a-usb-c-pd-qc4-0-100w-kabel-usb-c.jpg', 'Cận cảnh cạnh sạc'),
        ('CHG-BASEUS-100W', 5, 'https://b2b.e-baseus.com/341899-large_default/baseus-gan5-pro-ladowarka-sieciowa-zasilacz-usb-a-usb-c-pd-qc4-0-100w-kabel-usb-c.jpg', 'Sạc máy tính và phụ kiện'),
        ('CHG-BASEUS-100W', 6, 'https://b2b.e-baseus.com/341900-large_default/baseus-gan5-pro-ladowarka-sieciowa-zasilacz-usb-a-usb-c-pd-qc4-0-100w-kabel-usb-c.jpg', 'Mặt cổng sạc tham khảo'),
        ('SKU-IPHONE-17--38', 1, 'https://www.apple.com/v/iphone-17/k/images/overview/product-viewer/viewer_display_endframe__c7nctsasv9m6_large.jpg', 'Mặt trước iPhone 17'),
        ('SKU-IPHONE-17--38', 2, 'https://www.apple.com/v/iphone-17/k/images/overview/product-viewer/colors_black__fzuhc3kqvmq2_large.jpg', 'Mặt lưng tham khảo màu Đen'),
        ('SKU-IPHONE-17--38', 3, 'https://www.apple.com/v/iphone-17/k/images/overview/product-viewer/ceramic_shield__eswekl42pz42_large.jpg', 'Cận cảnh kính Ceramic Shield'),
        ('SKU-IPHONE-17--38', 4, 'https://www.apple.com/v/iphone-17/k/images/overview/product-viewer/camera_control__hatvco31d8a6_large.jpg', 'Minh họa Điều Khiển Camera'),
        ('SKU-IPHONE-17--38', 5, 'https://www.apple.com/v/iphone-17/k/images/overview/product-viewer/viewer_action_button_endframe__ctnz850fcdqq_large.jpg', 'Cạnh máy và nút Tác Vụ'),
        ('SKU-IPHONE-17--38', 6, 'https://www.apple.com/v/iphone-17/k/images/overview/product-viewer/dynamic_island__ea23sqco06c2_large.jpg', 'Vùng Dynamic Island')
), galleries AS (
    SELECT sku, jsonb_agg(jsonb_build_object('url', url, 'label', label) ORDER BY position) AS images
    FROM images GROUP BY sku
)
UPDATE product_variants AS variant
SET gallery_images = galleries.images
FROM galleries
WHERE variant.sku = galleries.sku AND variant.gallery_images = '[]'::jsonb;

WITH details (slug, previous_description, description, specs, source_url) AS (
    VALUES
        ('iphone-16-pro-max-256gb',
         'iPhone 16 Pro Max hướng đến người cần màn hình lớn để xem ảnh, dựng video và làm việc. Màn hình Super Retina XDR 6,9 inch hỗ trợ ProMotion; chip A18 Pro xử lý các tác vụ nặng. Hệ thống camera sau có ống kính tele zoom quang học 5×, hữu ích khi chụp chủ thể ở xa. Chọn màu và dung lượng lưu trữ ở phần phiên bản.',
         $copy$iPhone 16 Pro Max phù hợp với người muốn màn hình lớn để xem phim, chỉnh ảnh hoặc đọc tài liệu, và cần hệ thống camera linh hoạt hơn iPhone 16 tiêu chuẩn. Hai tùy chọn tại cửa hàng dùng chung cấu hình, khác màu và dung lượng lưu trữ.

## Thiết kế titan và màn hình lớn
Khung titan kết hợp mặt trước Ceramic Shield và lưng kính nhám. Màn hình OLED 6,9 inch có ProMotion thích ứng đến 120 Hz, nên việc cuộn nội dung và chuyển giữa ứng dụng mượt hơn. Tính năng Luôn bật cho phép xem giờ và thông báo khi máy đang khóa.

## Camera đa tiêu cự và quay video
Camera chính 48 MP dùng cho ảnh sinh hoạt và chân dung. Camera siêu rộng 48 MP hữu ích khi chụp kiến trúc hoặc ảnh nhóm, còn tele quang học 5× kéo chủ thể ở xa lại gần. Nút Điều Khiển Camera cho phép mở máy ảnh và đổi thiết lập khi đang cầm máy.
Máy quay được video Dolby Vision 4K đến 120 fps bằng camera chính. Khi quay ProRes ở thiết lập cao, cần dùng thiết bị lưu trữ ngoài tương thích.

## Hiệu năng, lưu trữ và pin
Chip A18 Pro đáp ứng nhu cầu chơi game, xử lý ảnh nhiều lớp và dựng video trên điện thoại. Bản 256 GB phù hợp với người thường sao lưu ảnh lên đám mây. Bản 512 GB hữu ích nếu bạn quay video dung lượng lớn hoặc lưu nhiều dự án trực tiếp trên máy.
Apple công bố thời lượng xem video đến 33 giờ trong điều kiện thử nghiệm. Thời lượng thực tế thay đổi theo độ sáng, kết nối và ứng dụng.

## Kết nối và phụ kiện
Cổng USB-C hỗ trợ USB 3 khi dùng cáp tương thích. Máy hỗ trợ MagSafe và Qi2. Khi chọn ốp hoặc kính, kiểm tra tên mẫu iPhone 16 Pro Max và kích thước màn hình 6,9 inch.$copy$,
         $specs$[
  {"title": "Màn hình", "rows": [{"label": "Tấm nền", "value": "OLED Super Retina XDR 6,9 inch"}, {"label": "Độ phân giải", "value": "2868 × 1320 pixel, 460 ppi"}, {"label": "Tần số quét", "value": "ProMotion thích ứng đến 120 Hz"}, {"label": "Độ sáng ngoài trời", "value": "Tối đa 2.000 nit"}, {"label": "Tính năng", "value": "Luôn bật, HDR, True Tone, Dynamic Island"}]},
  {"title": "Hiệu năng", "rows": [{"label": "Vi xử lý", "value": "Apple A18 Pro"}, {"label": "CPU / GPU", "value": "CPU 6 lõi / GPU 6 lõi"}, {"label": "Xử lý AI", "value": "Neural Engine 16 lõi"}, {"label": "Hệ điều hành", "value": "iOS"}]},
  {"title": "Camera", "rows": [{"label": "Camera chính", "value": "48 MP Fusion"}, {"label": "Góc siêu rộng", "value": "48 MP"}, {"label": "Tele", "value": "12 MP, zoom quang 5×"}, {"label": "Camera trước", "value": "TrueDepth 12 MP"}, {"label": "Video", "value": "Dolby Vision 4K đến 120 fps với camera chính"}, {"label": "Quay chuyên nghiệp", "value": "Apple Log, ProRes với bộ nhớ ngoài tương thích"}]},
  {"title": "Pin và kết nối", "rows": [{"label": "Xem video", "value": "Đến 33 giờ theo thử nghiệm của Apple"}, {"label": "Sạc không dây", "value": "MagSafe đến 25 W, Qi2 đến 15 W"}, {"label": "Cổng", "value": "USB-C, USB 3 đến 10 Gb/s với cáp phù hợp"}, {"label": "Không dây", "value": "5G, Wi‑Fi 7, Bluetooth 5.3, NFC"}]},
  {"title": "Thiết kế", "rows": [{"label": "Kích thước", "value": "163 × 77,6 × 8,25 mm"}, {"label": "Khối lượng", "value": "227 g"}, {"label": "Vật liệu", "value": "Khung titan, mặt trước Ceramic Shield"}, {"label": "Kháng bụi và nước", "value": "IP68 theo điều kiện thử nghiệm"}, {"label": "Xác thực", "value": "Face ID"}]}
]$specs$,
         'https://support.apple.com/vi-vn/121032'),
        ('iphone-16-128gb',
         'iPhone 16 có màn hình Super Retina XDR 6,1 inch và chip A18. Camera Fusion 48 MP dùng cho ảnh góc rộng thường ngày, còn nút Điều Khiển Camera giúp mở nhanh camera. Phiên bản này có bộ nhớ 128 GB và màu Xanh Lưu Ly.',
         $copy$iPhone 16 là lựa chọn cho người ưu tiên điện thoại dễ cầm, camera linh hoạt và hiệu năng dùng hằng ngày. Phiên bản của cửa hàng có bộ nhớ 128 GB và màu Xanh Lưu Ly.

## Thiết kế gọn và màn hình OLED
Màn hình 6,1 inch phù hợp khi thao tác một tay. Khung nhôm giúp máy có khối lượng 170 g. Dynamic Island hiển thị các tác vụ như hẹn giờ hoặc phát nhạc, còn nút Tác vụ cho phép mở nhanh một tính năng thường dùng.

## Camera cho sinh hoạt và du lịch
Camera Fusion 48 MP xử lý ảnh góc rộng. Tùy chọn 2× dùng vùng trung tâm của cảm biến, phù hợp để chụp chi tiết ở khoảng cách vừa. Camera siêu rộng hỗ trợ ảnh nhóm và chụp macro; camera trước 12 MP dùng cho gọi video và ảnh selfie. Bạn có thể mở camera bằng nút Điều Khiển Camera.

## Hiệu năng và lưu trữ
Chip A18 xử lý tốt các ứng dụng phổ biến, game và chỉnh sửa ảnh. Dung lượng 128 GB phù hợp nếu bạn đồng bộ ảnh hoặc thường xuyên chuyển tệp lớn ra thiết bị khác. Nếu hay giữ nhiều video 4K hoặc game dung lượng lớn, nên cân nhắc bộ nhớ cao hơn.

## Sạc và phụ kiện
Máy sạc bằng USB-C, MagSafe hoặc Qi2 tùy bộ sạc. Apple công bố tối đa 22 giờ xem video trong điều kiện thử nghiệm. Khi mua ốp, chọn loại riêng cho iPhone 16 để khớp cụm camera và vị trí nút.$copy$,
         $specs$[
  {"title": "Màn hình", "rows": [{"label": "Tấm nền", "value": "OLED Super Retina XDR 6,1 inch"}, {"label": "Độ phân giải", "value": "2556 × 1179 pixel, 460 ppi"}, {"label": "Độ sáng ngoài trời", "value": "Tối đa 2.000 nit"}, {"label": "Tính năng", "value": "HDR, True Tone, Dynamic Island"}]},
  {"title": "Hiệu năng", "rows": [{"label": "Vi xử lý", "value": "Apple A18"}, {"label": "CPU / GPU", "value": "CPU 6 lõi / GPU 5 lõi"}, {"label": "Xử lý AI", "value": "Neural Engine 16 lõi"}, {"label": "Hệ điều hành", "value": "iOS"}]},
  {"title": "Camera", "rows": [{"label": "Camera chính", "value": "48 MP Fusion, hỗ trợ cách chụp 2×"}, {"label": "Góc siêu rộng", "value": "12 MP, hỗ trợ macro"}, {"label": "Camera trước", "value": "TrueDepth 12 MP"}, {"label": "Video", "value": "Dolby Vision 4K đến 60 fps"}]},
  {"title": "Pin và kết nối", "rows": [{"label": "Xem video", "value": "Đến 22 giờ theo thử nghiệm của Apple"}, {"label": "Sạc không dây", "value": "MagSafe đến 25 W, Qi2 đến 15 W"}, {"label": "Cổng", "value": "USB-C, USB 2 đến 480 Mb/s"}, {"label": "Không dây", "value": "5G, Wi‑Fi 7, Bluetooth 5.3, NFC"}]},
  {"title": "Thiết kế", "rows": [{"label": "Kích thước", "value": "147,6 × 71,6 × 7,8 mm"}, {"label": "Khối lượng", "value": "170 g"}, {"label": "Vật liệu", "value": "Khung nhôm, mặt trước Ceramic Shield"}, {"label": "Kháng bụi và nước", "value": "IP68 theo điều kiện thử nghiệm"}, {"label": "Xác thực", "value": "Face ID"}]}
]$specs$,
         'https://www.apple.com/vn/iphone-16/specs/'),
        ('samsung-galaxy-s24-ultra-256gb',
         'Galaxy S24 Ultra kết hợp màn hình Dynamic AMOLED 2X 6,8 inch, bút S Pen tích hợp và camera chính 200 MP. Đây là lựa chọn phù hợp nếu bạn thường ghi chú trực tiếp trên màn hình hoặc cần nhiều tiêu cự khi chụp. Phiên bản Xám Titan trong danh mục có 256 GB bộ nhớ và 12 GB RAM.',
         $copy$Galaxy S24 Ultra hướng tới người dùng cần màn hình phẳng rộng, bút ghi chú và nhiều tiêu cự camera. Bản Xám Titan tại cửa hàng có RAM 12 GB và bộ nhớ 256 GB.

## Màn hình QHD+ và S Pen
Màn hình Dynamic AMOLED 2X 6,8 inch với tần số quét thích ứng giúp chuyển đổi giữa đọc, xem video và chơi game linh hoạt. S Pen có khe cất ngay trong thân máy, tiện khi ghi chú nhanh, đánh dấu tài liệu hoặc phác thảo.

## Nhiều lựa chọn khi chụp ảnh
Camera chính 200 MP hỗ trợ ghi nhiều chi tiết trong điều kiện phù hợp. Ống kính siêu rộng dùng cho ảnh nhóm, còn hai ống tele quang 3× và 5× giúp chọn khung hình khi chụp chân dung hoặc chủ thể ở xa. Camera trước 12 MP phù hợp cho cuộc gọi video.

## Hiệu năng cho công việc và giải trí
Snapdragon 8 Gen 3 for Galaxy kết hợp với RAM 12 GB giúp xử lý đa nhiệm, game và chỉnh sửa ảnh. Nên kiểm tra dung lượng còn trống nếu lưu nhiều video độ phân giải cao trên bản 256 GB.

## Pin và hệ sinh thái
Pin dung lượng điển hình 5.000 mAh và sạc có dây đến 45 W với củ sạc, cáp phù hợp. Thiết kế góc vuông và khối lượng 232 g cho cảm giác cầm chắc nhưng có thể cần thao tác hai tay lâu hơn. Chọn ốp dành đúng cho S24 Ultra để chừa khe S Pen.$copy$,
         $specs$[
  {"title": "Màn hình", "rows": [{"label": "Tấm nền", "value": "Dynamic AMOLED 2X 6,8 inch"}, {"label": "Độ phân giải", "value": "3120 × 1440 pixel (QHD+)"}, {"label": "Tần số quét", "value": "Thích ứng đến 120 Hz"}, {"label": "Bảo vệ mặt trước", "value": "Corning Gorilla Armor"}]},
  {"title": "Hiệu năng", "rows": [{"label": "Vi xử lý", "value": "Snapdragon 8 Gen 3 for Galaxy"}, {"label": "Hệ điều hành", "value": "Android với One UI"}, {"label": "Tiện ích", "value": "S Pen tích hợp"}]},
  {"title": "Camera", "rows": [{"label": "Camera chính", "value": "200 MP"}, {"label": "Góc siêu rộng", "value": "12 MP"}, {"label": "Hai camera tele", "value": "10 MP quang 3× và 50 MP quang 5×"}, {"label": "Camera trước", "value": "12 MP"}, {"label": "Quay video", "value": "Đến 8K ở 30 fps"}]},
  {"title": "Pin và kết nối", "rows": [{"label": "Dung lượng pin", "value": "5.000 mAh điển hình"}, {"label": "Sạc có dây", "value": "Đến 45 W với phụ kiện phù hợp"}, {"label": "Kết nối", "value": "5G, Wi‑Fi 7, Bluetooth 5.3, NFC"}, {"label": "Cổng", "value": "USB-C"}]},
  {"title": "Thiết kế", "rows": [{"label": "Kích thước", "value": "162,3 × 79,0 × 8,6 mm"}, {"label": "Khối lượng", "value": "232 g"}, {"label": "Khung", "value": "Titan"}, {"label": "Kháng bụi và nước", "value": "IP68 theo điều kiện thử nghiệm"}]}
]$specs$,
         'https://www.samsung.com/uk/smartphones/galaxy-s24-ultra/specs/'),
        ('xiaomi-14-ultra-512gb',
         'Xiaomi 14 Ultra sử dụng hệ thống camera Leica, với cảm biến chính 1 inch và khẩu độ thay đổi để linh hoạt hơn khi chụp. Máy có màn hình AMOLED 6,73 inch và chip Snapdragon 8 Gen 3. Bản màu đen tại cửa hàng có 16 GB RAM và bộ nhớ 512 GB.',
         $copy$Xiaomi 14 Ultra tập trung vào trải nghiệm nhiếp ảnh với bốn camera sau Leica. Bản màu đen có RAM 16 GB và bộ nhớ 512 GB, phù hợp khi thường xuyên chụp ảnh độ phân giải cao hoặc giữ nhiều tệp trên máy.

## Hệ camera Leica
Camera chính 50 MP sử dụng cảm biến loại 1 inch và khẩu độ thay đổi. Camera siêu rộng 12 mm thuận tiện khi chụp không gian hẹp. Hai camera tele tương đương 75 mm và 120 mm hỗ trợ người dùng chuyển giữa chân dung, ảnh cận và chủ thể ở xa.

## Màn hình sắc nét và hiệu năng
Màn hình AMOLED 6,73 inch có độ phân giải 3200 × 1440 pixel và tần số quét thay đổi theo nội dung. Snapdragon 8 Gen 3 kết hợp bộ nhớ UFS 4.0 cho phép xử lý ảnh, xem video và chuyển đổi ứng dụng nhanh.

## Sạc có dây và không dây
Pin có dung lượng điển hình 5.000 mAh trên bản quốc tế. Máy hỗ trợ sạc có dây 90 W và sạc không dây 80 W với thiết bị sạc Xiaomi tương thích. Tốc độ thực tế phụ thuộc vào bộ sạc, chế độ hoạt động và nhiệt độ.

## Thiết kế và phụ kiện
Cụm camera tròn lớn là điểm dễ nhận ra ở mặt lưng. Khi mua ốp, kiểm tra khoảng hở quanh cụm camera và độ tương thích với các phụ kiện khác mà bạn sử dụng.$copy$,
         $specs$[
  {"title": "Màn hình", "rows": [{"label": "Tấm nền", "value": "LTPO AMOLED 6,73 inch"}, {"label": "Độ phân giải", "value": "3200 × 1440 pixel, 522 ppi"}, {"label": "Tần số quét", "value": "Từ 1 đến 120 Hz"}, {"label": "HDR", "value": "Dolby Vision và HDR10+"}]},
  {"title": "Hiệu năng", "rows": [{"label": "Vi xử lý", "value": "Snapdragon 8 Gen 3"}, {"label": "GPU", "value": "Qualcomm Adreno"}, {"label": "Chuẩn bộ nhớ", "value": "LPDDR5X và UFS 4.0"}, {"label": "Hệ điều hành", "value": "Xiaomi HyperOS"}]},
  {"title": "Camera", "rows": [{"label": "Camera chính", "value": "50 MP Sony LYT-900; khẩu độ f/1.63–f/4.0"}, {"label": "Góc siêu rộng", "value": "50 MP, tương đương 12 mm"}, {"label": "Tele", "value": "50 MP 75 mm và 50 MP 120 mm"}, {"label": "Camera trước", "value": "32 MP"}]},
  {"title": "Pin và kết nối", "rows": [{"label": "Dung lượng pin", "value": "5.000 mAh điển hình (bản quốc tế)"}, {"label": "Sạc có dây", "value": "90 W HyperCharge"}, {"label": "Sạc không dây", "value": "80 W HyperCharge với phụ kiện phù hợp"}, {"label": "Cổng", "value": "USB-C 3.2 Gen 2"}, {"label": "Không dây", "value": "5G, Wi‑Fi 7, Bluetooth, NFC"}]},
  {"title": "Thiết kế", "rows": [{"label": "Kích thước", "value": "161,4 × 75,3 × 9,2 mm"}, {"label": "Khối lượng", "value": "Khoảng 219,8 g"}, {"label": "Kháng bụi và nước", "value": "IP68 theo điều kiện thử nghiệm"}]}
]$specs$,
         'https://www.mi.com/be-fr/product/xiaomi-14-ultra/specs/'),
        ('iphone-17-751',
         'iPhone 17 có màn hình Super Retina XDR 6,3 inch với ProMotion, chip A19 và camera trước Center Stage. Ảnh từ Apple minh họa mặt trước của dòng iPhone 17. Kiểm tra thông tin màu với cửa hàng khi chọn phiên bản.',
         $copy$iPhone 17 kết hợp kích thước vừa tay với màn hình có tần số quét thích ứng và camera trước Center Stage. Các ảnh minh họa đến từ trang Apple và có thể thể hiện nhiều hoàn thiện màu của dòng máy. Hãy đối chiếu màu và dung lượng của SKU với cửa hàng.

## Màn hình và thân máy
Màn hình Super Retina XDR 6,3 inch hỗ trợ ProMotion đến 120 Hz và chế độ Luôn bật. Mặt trước Ceramic Shield 2 kết hợp khung nhôm. Apple công bố độ sáng ngoài trời tối đa 3.000 nit.

## Camera cho ảnh và video
Hệ thống camera sau gồm camera chính và góc siêu rộng 48 MP. Camera trước Center Stage 18 MP hỗ trợ thay đổi khung hình linh hoạt khi chụp ảnh nhóm hoặc gọi video. Nút Điều Khiển Camera cho phép mở nhanh camera khi cần.

## Hiệu năng và pin
Chip A19 xử lý các tác vụ hằng ngày, chỉnh ảnh và chơi game. iPhone 17 có phiên bản 256 GB hoặc 512 GB theo công bố của Apple. Hãng thử nghiệm thời lượng xem video đến 30 giờ; thời lượng thực tế thay đổi theo thói quen dùng.

## Kết nối
Máy sử dụng USB-C và hỗ trợ MagSafe. Wi‑Fi 7, Bluetooth 6 và khả năng kết nối 5G phụ thuộc vào thiết bị mạng và điều kiện sử dụng.$copy$,
         $specs$[
  {"title": "Màn hình", "rows": [{"label": "Tấm nền", "value": "OLED Super Retina XDR 6,3 inch"}, {"label": "Độ phân giải", "value": "2622 × 1206 pixel, 460 ppi"}, {"label": "Tần số quét", "value": "ProMotion thích ứng đến 120 Hz"}, {"label": "Độ sáng ngoài trời", "value": "Đến 3.000 nit"}]},
  {"title": "Hiệu năng", "rows": [{"label": "Vi xử lý", "value": "Apple A19"}, {"label": "CPU / GPU", "value": "CPU 6 lõi / GPU 5 lõi"}, {"label": "Xử lý AI", "value": "Neural Engine 16 lõi"}, {"label": "Hệ điều hành", "value": "iOS"}]},
  {"title": "Camera", "rows": [{"label": "Camera chính", "value": "48 MP Fusion"}, {"label": "Góc siêu rộng", "value": "48 MP"}, {"label": "Camera trước", "value": "Center Stage 18 MP"}, {"label": "Video", "value": "Dolby Vision 4K đến 60 fps"}]},
  {"title": "Pin và kết nối", "rows": [{"label": "Xem video", "value": "Đến 30 giờ theo thử nghiệm của Apple"}, {"label": "Cổng", "value": "USB-C"}, {"label": "Không dây", "value": "5G, Wi‑Fi 7, Bluetooth 6, NFC"}, {"label": "Sạc không dây", "value": "MagSafe và Qi2"}]},
  {"title": "Thiết kế", "rows": [{"label": "Kích thước", "value": "149,6 × 71,5 × 7,95 mm"}, {"label": "Khối lượng", "value": "177 g"}, {"label": "Vật liệu", "value": "Khung nhôm, mặt trước Ceramic Shield 2"}, {"label": "Kháng bụi và nước", "value": "IP68 theo điều kiện thử nghiệm"}, {"label": "Xác thực", "value": "Face ID"}]}
]$specs$,
         'https://www.apple.com/iphone-17/specs/'),
        ('op-lung-spigen-iphone-16-pro-max',
         'Ốp Ultra Hybrid MagFit có mặt lưng trong suốt để giữ vẻ ngoài của iPhone 16 Pro Max. Viền TPU và mặt lưng PC tạo kết cấu cứng ở mặt sau, mềm ở viền. Vòng nam châm hỗ trợ kết nối với các phụ kiện MagSafe tương thích.',
         $copy$## Ốp trong suốt cho iPhone 16 Pro Max
Ultra Hybrid MagFit có mặt lưng trong để vẫn nhìn thấy màu máy. Mặt sau cứng bằng PC kết hợp viền TPU mềm hơn, thuận tiện khi lắp hoặc tháo ốp.

## Dùng cùng phụ kiện MagSafe
Vòng nam châm tích hợp giúp căn vị trí khi dùng đế hoặc bộ sạc MagSafe tương thích. Kiểm tra đúng tên iPhone 16 Pro Max trước khi đặt vì các mẫu iPhone 16 khác có kích thước và vị trí camera khác nhau.$copy$,
         $specs$[
  {"title": "Thiết kế", "rows": [{"label": "Mặt lưng", "value": "Trong suốt, PC"}, {"label": "Viền", "value": "TPU"}, {"label": "Kiểu ốp", "value": "Ốp lưng bao quanh viền"}]},
  {"title": "Tương thích", "rows": [{"label": "Mẫu máy", "value": "iPhone 16 Pro Max"}, {"label": "Phụ kiện từ tính", "value": "MagFit, tương thích MagSafe"}]}
]$specs$,
         'https://www.spigen.com/products/iphone-16-series-case-ultra-hybrid-magfit'),
        ('kinh-cuong-luc-mipow-iphone-16-pro-max',
         'Kính cường lực MIPOW KINGBULL thiết kế theo màn hình iPhone 16 Pro Max. Mặt kính trong suốt giúp giữ khả năng quan sát nội dung và bảo vệ màn hình khỏi trầy xước trong quá trình sử dụng. Ảnh của dòng KINGBULL 6,9 inch dùng để minh họa hình thức sản phẩm.',
         $copy$## Bảo vệ bề mặt màn hình
Kính KINGBULL dùng để che bề mặt màn hình iPhone 16 Pro Max. Bề mặt trong giúp duy trì khả năng quan sát nội dung, đồng thời hạn chế trầy xước do chìa khóa hoặc vật cứng trong quá trình sử dụng.

## Kiểm tra trước khi dán
Chọn phiên bản 6,9 inch và thử độ hở với ốp đang dùng. Vệ sinh màn hình và lấy hết bụi trước khi căn kính sẽ giúp hạn chế bọt khí. Bộ ảnh lấy từ dòng KINGBULL cùng kích thước để minh họa.$copy$,
         $specs$[
  {"title": "Sản phẩm", "rows": [{"label": "Loại", "value": "Kính cường lực bảo vệ màn hình"}, {"label": "Hoàn thiện", "value": "Trong suốt"}, {"label": "Độ cứng công bố", "value": "9H theo thông tin danh mục"}]},
  {"title": "Tương thích", "rows": [{"label": "Mẫu máy", "value": "iPhone 16 Pro Max"}, {"label": "Kích thước màn hình", "value": "6,9 inch"}]}
]$specs$,
         'https://www.mipow.com/products/premium-3d-hd-silk-tempered-glass-for-iphone-16'),
        ('op-lung-spigen-samsung-s24-ultra',
         'Ốp Tough Armor màu đen dành cho Galaxy S24 Ultra. Thiết kế có kết cấu nhiều lớp và chân đế để đặt điện thoại khi xem video. Các vị trí camera, cổng kết nối và khe bút S Pen được bố trí riêng cho mẫu máy này.',
         $copy$## Bảo vệ thân máy khi mang theo
Tough Armor có kết cấu nhiều lớp, phù hợp cho người thường di chuyển và ưu tiên bảo vệ máy. Các mép nâng giúp hạn chế mặt kính hoặc cụm camera chạm trực tiếp vào bề mặt phẳng.

## Chân đế tích hợp
Mở chân đế để đặt máy khi xem video hoặc gọi điện rảnh tay. Mẫu trong danh mục dùng cho Galaxy S24 Ultra và có khoảng hở ở vị trí khe bút. Đối chiếu mẫu máy trước khi mua, nhất là khi bạn đang dùng S24 hoặc S24+.$copy$,
         $specs$[
  {"title": "Thiết kế", "rows": [{"label": "Vật liệu", "value": "PC và TPU"}, {"label": "Kết cấu", "value": "Nhiều lớp bảo vệ"}, {"label": "Tiện ích", "value": "Chân đế tích hợp"}]},
  {"title": "Tương thích", "rows": [{"label": "Mẫu máy", "value": "Galaxy S24 Ultra"}, {"label": "Vị trí đặc thù", "value": "Có khe dùng bút S Pen"}]}
]$specs$,
         'https://www.spigen.com/products/galaxy-s24-series-case-tough-armor'),
        ('cu-sac-nhanh-anker-nano-3-30w',
         'Anker 511 Nano 3 là củ sạc USB-C nhỏ gọn với công suất tối đa 30 W. Hỗ trợ USB Power Delivery và PPS tùy theo thiết bị. Thiết bị và cáp đi kèm phải hỗ trợ chuẩn sạc phù hợp để đạt tốc độ tối đa.',
         $copy$## Củ sạc USB-C dễ mang theo
Anker 511 Nano 3 dùng công nghệ GaN trong thân sạc nhỏ. Với một cổng USB-C, thiết bị phù hợp để mang theo và sạc từng điện thoại hoặc phụ kiện.

## Công suất và chuẩn sạc
Công suất tối đa 30 W phụ thuộc vào thiết bị và cáp. Bộ sạc hỗ trợ USB Power Delivery và PPS, vì vậy tốc độ đạt được tùy khả năng thương lượng nguồn của thiết bị. Khi chọn cáp, kiểm tra đúng đầu nối và công suất yêu cầu.$copy$,
         $specs$[
  {"title": "Nguồn điện", "rows": [{"label": "Công suất tối đa", "value": "30 W"}, {"label": "Cổng ra", "value": "1 USB-C"}, {"label": "Chuẩn sạc", "value": "USB Power Delivery và PPS"}, {"label": "Công nghệ", "value": "GaN"}]},
  {"title": "Phiên bản", "rows": [{"label": "Dòng sản phẩm", "value": "Anker 511 Nano 3 (A2147)"}, {"label": "Màu", "value": "Trắng"}]}
]$specs$,
         'https://www.anker.com/nz/products/a2147'),
        ('bo-sac-samsung-45w-kem-cap',
         'Bộ sạc Samsung màu đen có công suất tối đa 45 W và hỗ trợ Super Fast Charging 2.0 trên thiết bị tương thích. Bộ sản phẩm có kèm cáp USB-C sang USB-C 5 A theo cấu hình của phiên bản.',
         $copy$## Sạc 45 W cho thiết bị Galaxy tương thích
Bộ sạc Samsung EP-T4510 phù hợp với các thiết bị Galaxy hỗ trợ Super Fast Charging 2.0. Điện thoại và củ sạc tự chọn mức công suất phù hợp, vì vậy tốc độ sẽ khác nhau theo thiết bị và tình trạng pin.

## Cáp USB-C đi kèm
Bộ sản phẩm trong danh mục có cáp USB-C sang USB-C 5 A. Dùng cáp đúng chuẩn khi muốn đạt mức sạc tối đa. Cổng USB-C cũng có thể sạc thiết bị hỗ trợ USB PD ở công suất phù hợp.$copy$,
         $specs$[
  {"title": "Nguồn điện", "rows": [{"label": "Công suất tối đa", "value": "45 W"}, {"label": "Cổng", "value": "1 USB-C"}, {"label": "Chuẩn sạc", "value": "USB PD, Super Fast Charging 2.0"}]},
  {"title": "Phụ kiện", "rows": [{"label": "Cáp đi kèm", "value": "USB-C sang USB-C, 5 A"}, {"label": "Dòng sản phẩm", "value": "Samsung EP-T4510"}]}
]$specs$,
         'https://www.samsung.com/sec/mobile-accessories/45w-pd-charger-include-usb-c-cable/EP-T4510XBKGKR/'),
        ('cu-sac-nhanh-baseus-gan5-pro-100w',
         'Củ sạc Baseus GaN5 Pro được thiết kế để cấp nguồn cho nhiều thiết bị. Công suất sạc thực tế phụ thuộc vào cổng sử dụng, chuẩn sạc, cáp và số thiết bị kết nối đồng thời. Ảnh tham khảo của dòng GaN5 Pro 100 W. Kiểm tra mã phiên bản trên sản phẩm để xác nhận số cổng.',
         $copy$## Sạc cho điện thoại và thiết bị USB-C
Dòng Baseus GaN5 Pro 100 W hướng đến người dùng muốn dùng chung củ sạc cho điện thoại, máy tính bảng hoặc laptop hỗ trợ USB Power Delivery. Để sạc thiết bị yêu cầu công suất cao, hãy dùng cáp được nhà sản xuất thiết bị khuyến nghị.

## Xác nhận cấu hình cổng trước khi mua
Công suất chia giữa các cổng phụ thuộc vào phiên bản và số thiết bị đang kết nối. Ảnh mang tính tham khảo cho dòng GaN5 Pro 100 W. Kiểm tra mã sản phẩm và số cổng của hàng thực tế với cửa hàng nếu bạn cần sạc nhiều thiết bị cùng lúc.$copy$,
         $specs$[
  {"title": "Nguồn điện", "rows": [{"label": "Công suất dòng sản phẩm", "value": "Đến 100 W tùy cổng và thiết bị"}, {"label": "Công nghệ", "value": "GaN"}, {"label": "Cổng kết nối", "value": "USB-C / USB-A; kiểm tra theo mã phiên bản"}]},
  {"title": "Cách sử dụng", "rows": [{"label": "Chia công suất", "value": "Thay đổi theo số thiết bị đang sạc"}, {"label": "Điều kiện sạc nhanh", "value": "Thiết bị và cáp phải hỗ trợ mức công suất yêu cầu"}]}
]$specs$,
         'https://b2b.e-baseus.com/3974-baseus-gan5-pro-ladowarka-sieciowa-zasilacz-usb-a-usb-c-pd-qc4-0-100w-kabel-usb-c.html'),
        ('airpods-pro-2-usb-c',
         'AirPods Pro thế hệ 2 có chống ồn chủ động, chế độ Xuyên âm và đệm tai nhiều kích cỡ. Phiên bản này đi kèm hộp sạc MagSafe có cổng USB-C. Một số tính năng cần thiết bị Apple và phần mềm tương thích.',
         $copy$## Chống ồn và nghe âm thanh xung quanh
AirPods Pro 2 có chống ồn chủ động cho môi trường nhiều tiếng ồn. Chế độ Xuyên âm hữu ích khi cần nghe thông báo hoặc trò chuyện. Dùng đệm silicone đúng kích cỡ để đeo chắc và giữ khả năng chống ồn.

## Hộp sạc USB-C và thời lượng dùng
Hộp có cổng USB-C và hỗ trợ sạc không dây tương thích. Apple công bố tối đa 6 giờ nghe mỗi lần sạc và tối đa 30 giờ khi dùng kèm hộp trong điều kiện thử nghiệm. Một số tính năng nâng cao cần thiết bị và phần mềm Apple tương thích.$copy$,
         $specs$[
  {"title": "Âm thanh", "rows": [{"label": "Chip", "value": "Apple H2"}, {"label": "Kiểu đeo", "value": "In-ear với đệm silicone"}, {"label": "Chế độ", "value": "Chống ồn chủ động, Xuyên âm, Âm thanh thích ứng"}, {"label": "Kết nối", "value": "Bluetooth 5.3"}]},
  {"title": "Pin và hộp sạc", "rows": [{"label": "Tai nghe", "value": "Tối đa 6 giờ nghe theo thử nghiệm Apple"}, {"label": "Kèm hộp sạc", "value": "Tối đa 30 giờ nghe"}, {"label": "Sạc", "value": "USB-C, MagSafe, Qi và bộ sạc Apple Watch tương thích"}, {"label": "Kháng bụi, nước", "value": "IP54 cho tai nghe và hộp sạc"}]}
]$specs$,
         'https://support.apple.com/en-euro/111834'),
        ('samsung-galaxy-buds3-pro',
         'Galaxy Buds3 Pro màu bạc có thiết kế tai nghe in-ear và chống ồn chủ động thích ứng. Tai nghe dùng hộp sạc đi kèm và kết nối Bluetooth. Một số tính năng âm thanh cần điện thoại Galaxy tương thích.',
         $copy$## Thiết kế in-ear và loa hai đường tiếng
Galaxy Buds3 Pro có đệm tai để đeo kín tai. Hệ thống loa hai đường tiếng xử lý dải trầm và dải cao riêng, còn chống ồn thích ứng hỗ trợ khi nghe ở môi trường thay đổi.

## Điều khiển và dùng cùng Galaxy
Thao tác bóp và vuốt trên thân tai nghe giúp điều khiển phát nhạc và âm lượng. Âm thanh 24 bit/96 kHz cần thiết bị Galaxy tương thích và thiết lập phù hợp. Hộp sạc giúp nạp lại pin khi mang theo.$copy$,
         $specs$[
  {"title": "Âm thanh", "rows": [{"label": "Loa", "value": "Hai đường tiếng"}, {"label": "Chế độ", "value": "Chống ồn thích ứng và âm thanh môi trường"}, {"label": "Chất lượng hỗ trợ", "value": "24 bit/96 kHz trên thiết bị Galaxy tương thích"}, {"label": "Kết nối", "value": "Bluetooth 5.4"}]},
  {"title": "Thiết kế và hộp", "rows": [{"label": "Khối lượng mỗi tai", "value": "5,4 g"}, {"label": "Khối lượng hộp sạc", "value": "46,5 g"}, {"label": "Kích thước hộp", "value": "48,7 × 58,9 × 24,4 mm"}, {"label": "Kháng bụi, nước", "value": "IP57 đối với tai nghe"}]}
]$specs$,
         'https://www.samsung.com/vn/audio-sound/galaxy-buds/galaxy-buds3-pro-silver-sm-r630nzaaxxv/')
)
UPDATE products AS product
SET description = CASE WHEN product.description IS NULL OR product.description = details.previous_description
                       THEN details.description ELSE product.description END,
    spec_groups = CASE WHEN product.spec_groups = '[]'::jsonb
                       THEN CAST(details.specs AS jsonb) ELSE product.spec_groups END,
    specs_source_url = COALESCE(product.specs_source_url, details.source_url)
FROM details
WHERE product.slug = details.slug;
