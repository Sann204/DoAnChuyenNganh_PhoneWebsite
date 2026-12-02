INSERT INTO roles (id, role_name, permissions) VALUES
(1, 'ADMIN', '["product:crud", "order:manage", "user:manage", "ai:retrain", "ai:dashboard"]'::jsonb),
(2, 'USER', '["product:view", "order:create", "profile:manage"]'::jsonb);

INSERT INTO categories (id, parent_id, name, slug, category_group) VALUES
(1, NULL, 'Điện thoại thông minh', 'dien-thoai', 'PHONE'),
(2, NULL, 'Phụ kiện chính hãng', 'phu-kien', 'ACCESSORY'),
(3, 2, 'Ốp lưng & Bao da', 'op-lung-bao-da', 'ACCESSORY'),
(4, 2, 'Kính cường lực', 'kinh-cuong-luc', 'ACCESSORY'),
(5, 2, 'Củ sạc & Cáp sạc', 'cu-sac-cap-sac', 'ACCESSORY'),
(6, 2, 'Tai nghe không dây', 'tai-nghe-khong-day', 'ACCESSORY');

INSERT INTO brands (id, name, logo_url) VALUES
(1, 'Apple', 'https://cdn.example.com/brands/apple.png'),
(2, 'Samsung', 'https://cdn.example.com/brands/samsung.png'),
(3, 'Xiaomi', 'https://cdn.example.com/brands/xiaomi.png'),
(4, 'Anker', 'https://cdn.example.com/brands/anker.png'),
(5, 'Spigen', 'https://cdn.example.com/brands/spigen.png'),
(6, 'Baseus', 'https://cdn.example.com/brands/baseus.png');

INSERT INTO products (id, category_id, brand_id, name, slug, product_type, base_price, specs_json, tfidf_soup, avg_rating) VALUES
(1, 1, 1, 'iPhone 16 Pro Max 256GB', 'iphone-16-pro-max-256gb', 'PHONE', 34990000,
 '{"chip": "Apple A18 Pro", "ram_gb": 8, "screen": "6.9 inch OLED 120Hz", "battery_mah": 4685, "charging_watt": 30, "os": "iOS", "camera": "48MP ProRAW Zoom 5x"}'::jsonb,
 'phone apple iphone 16 pro max flagship cao cap ios chip a18 pro man hinh lon 6.9 inch oled 120hz camera 48mp zoom 5x quay phim 4k pin trau sac nhanh 30w magsafe type c', 4.9),

(2, 1, 1, 'iPhone 16 128GB', 'iphone-16-128gb', 'PHONE', 22990000,
 '{"chip": "Apple A18", "ram_gb": 8, "screen": "6.1 inch OLED 60Hz", "battery_mah": 3561, "charging_watt": 30, "os": "iOS", "camera": "48MP Fusion"}'::jsonb,
 'phone apple iphone 16 tieu chuan can cao cap ios chip a18 man hinh nho gon 6.1 inch oled camera 48mp sac nhanh 30w magsafe type c', 4.7),

(3, 1, 2, 'Samsung Galaxy S24 Ultra 5G 256GB', 'samsung-galaxy-s24-ultra-256gb', 'PHONE', 29990000,
 '{"chip": "Snapdragon 8 Gen 3", "ram_gb": 12, "screen": "6.8 inch Dynamic AMOLED 2X 120Hz", "battery_mah": 5000, "charging_watt": 45, "os": "Android", "camera": "200MP Zoom 100x S-Pen"}'::jsonb,
 'phone samsung galaxy s24 ultra flagship cao cap android chip snapdragon 8 gen 3 ram 12gb man hinh lon 6.8 inch amoled 120hz camera 200mp zoom 100x chup anh dep but spen pin 5000 sac nhanh 45w', 4.8),

(4, 1, 3, 'Xiaomi 14 Ultra 5G 512GB', 'xiaomi-14-ultra-512gb', 'PHONE', 27990000,
 '{"chip": "Snapdragon 8 Gen 3", "ram_gb": 16, "screen": "6.73 inch LTPO AMOLED 120Hz", "battery_mah": 5000, "charging_watt": 90, "os": "Android", "camera": "50MP Leica Summilux"}'::jsonb,
 'phone xiaomi 14 ultra flagship cao cap android chip snapdragon 8 gen 3 ram 16gb man hinh lon 6.73 inch amoled 120hz camera leica chup anh chuyen nghiep pin 5000 sac sieu nhanh 90w', 4.7),

(5, 3, 5, 'Ốp lưng MagSafe Spigen Ultra Hybrid iPhone 16 Pro Max', 'op-lung-spigen-iphone-16-pro-max', 'ACCESSORY', 790000,
 '{"type": "case", "compatible_model": "iPhone 16 Pro Max", "magsafe": true, "material": "PC + TPU"}'::jsonb,
 'accessory op lung bao da spigen ultra hybrid trong suot chong soc magsafe danh rieng cho apple iphone 16 pro max 6.9 inch', 4.8),

(6, 4, 1, 'Kính cường lực Mipow Kingbull 3D iPhone 16 Pro Max', 'kinh-cuong-luc-mipow-iphone-16-pro-max', 'ACCESSORY', 390000,
 '{"type": "screen_protector", "compatible_model": "iPhone 16 Pro Max", "hardness": "9H"}'::jsonb,
 'accessory kinh cuong luc dan man hinh mipow kingbull 9h chong van tay danh rieng cho apple iphone 16 pro max 6.9 inch', 4.6),

(7, 3, 5, 'Ốp lưng Chống sốc Spigen Tough Armor Samsung S24 Ultra', 'op-lung-spigen-samsung-s24-ultra', 'ACCESSORY', 850000,
 '{"type": "case", "compatible_model": "Samsung Galaxy S24 Ultra", "material": "TPU Armor"}'::jsonb,
 'accessory op lung bao da chong soc spigen tough armor danh rieng cho samsung galaxy s24 ultra 6.8 inch', 4.9),

(8, 5, 4, 'Củ sạc nhanh Anker 511 Nano 3 GaN 30W USB-C PD', 'cu-sac-nhanh-anker-nano-3-30w', 'ACCESSORY', 450000,
 '{"type": "charger", "wattage": 30, "port": "USB-C PD PPS", "tech": "GaN"}'::jsonb,
 'accessory cu sac nhanh anker nano gan 30w usb type c pd sac nhanh tuong thich apple iphone 16 pro max iphone 16', 4.8),

(9, 5, 2, 'Bộ Adapter Sạc siêu nhanh Samsung 45W kèm cáp C-C 5A', 'bo-sac-samsung-45w-kem-cap', 'ACCESSORY', 990000,
 '{"type": "charger", "wattage": 45, "port": "USB-C Super Fast Charging 2.0"}'::jsonb,
 'accessory cu sac sieu nhanh samsung 45w kem cap type c 5a pps tuong thich samsung galaxy s24 ultra android', 4.8),

(10, 5, 6, 'Củ sạc nhanh đa cổng Baseus GaN5 Pro 100W 2C1U', 'cu-sac-nhanh-baseus-gan5-pro-100w', 'ACCESSORY', 890000,
 '{"type": "charger", "wattage": 100, "port": "2x USB-C + 1x USB-A"}'::jsonb,
 'accessory cu sac nhanh da cong baseus gan5 pro 100w 90w sac nhanh xiaomi 14 ultra samsung s24 ultra iphone 16 pro max laptop', 4.7),

(11, 6, 1, 'Tai nghe Bluetooth Apple AirPods Pro 2 cổng USB-C', 'airpods-pro-2-usb-c', 'ACCESSORY', 5790000,
 '{"type": "earbuds", "anc": true, "ecosystem": "Apple iOS", "port": "USB-C MagSafe"}'::jsonb,
 'accessory tai nghe khong day bluetooth apple airpods pro 2 chong on anc magsafe type c he sinh thai ios iphone 16 pro max', 4.9),

(12, 6, 2, 'Tai nghe Bluetooth Samsung Galaxy Buds3 Pro AI', 'samsung-galaxy-buds3-pro', 'ACCESSORY', 4990000,
 '{"type": "earbuds", "anc": true, "ecosystem": "Samsung Galaxy Android"}'::jsonb,
 'accessory tai nghe khong day bluetooth samsung galaxy buds3 pro chong on anc hi-res he sinh thai android samsung s24 ultra', 4.7);

INSERT INTO product_variants (id, product_id, sku, color, ram_gb, storage_gb, price, stock_quantity, image_url) VALUES
(1, 1, 'IP16PM-256-TITAN', 'Titan Tự Nhiên', 8, 256, 34990000, 50, 'https://cdn.example.com/products/ip16pm-titan.jpg'),
(2, 1, 'IP16PM-512-DESERT', 'Titan Sa Mạc', 8, 512, 40990000, 30, 'https://cdn.example.com/products/ip16pm-desert.jpg'),
(3, 2, 'IP16-128-BLUE', 'Xanh Lưu Ly', 8, 128, 22990000, 45, 'https://cdn.example.com/products/ip16-blue.jpg'),
(4, 3, 'S24U-256-GRAY', 'Xám Titan', 12, 256, 29990000, 40, 'https://cdn.example.com/products/s24u-gray.jpg'),
(5, 4, 'XM14U-512-BLACK', 'Đen Leica', 16, 512, 27990000, 25, 'https://cdn.example.com/products/xm14u-black.jpg'),
(6, 5, 'CASE-SPIGEN-IP16PM', 'Trong suốt MagSafe', NULL, NULL, 790000, 100, 'https://cdn.example.com/products/case-ip16pm.jpg'),
(7, 6, 'GLASS-MIPOW-IP16PM', 'Trong suốt 3D', NULL, NULL, 390000, 150, 'https://cdn.example.com/products/glass-ip16pm.jpg'),
(8, 7, 'CASE-SPIGEN-S24U', 'Đen Nhám', NULL, NULL, 850000, 80, 'https://cdn.example.com/products/case-s24u.jpg'),
(9, 8, 'CHG-ANKER-30W', 'Trắng', NULL, NULL, 450000, 120, 'https://cdn.example.com/products/anker-30w.jpg'),
(10, 9, 'CHG-SS-45W', 'Đen', NULL, NULL, 990000, 90, 'https://cdn.example.com/products/ss-45w.jpg'),
(11, 10, 'CHG-BASEUS-100W', 'Đen GaN', NULL, NULL, 890000, 70, 'https://cdn.example.com/products/baseus-100w.jpg'),
(12, 11, 'EAR-AIRPODS-PRO2', 'Trắng', NULL, NULL, 5790000, 60, 'https://cdn.example.com/products/airpods-pro2.jpg'),
(13, 12, 'EAR-BUDS3-PRO', 'Bạc ánh kim', NULL, NULL, 4990000, 55, 'https://cdn.example.com/products/buds3-pro.jpg');

INSERT INTO device_compatibility (phone_product_id, accessory_product_id, compatibility_level) VALUES
(1, 5, 'EXACT_FIT'),
(1, 6, 'EXACT_FIT'),
(1, 8, 'POWER_MATCH'),
(1, 10, 'POWER_MATCH'),
(1, 11, 'ECOSYSTEM'),
(2, 8, 'POWER_MATCH'),
(2, 11, 'ECOSYSTEM'),
(3, 7, 'EXACT_FIT'),
(3, 9, 'POWER_MATCH'),
(3, 10, 'POWER_MATCH'),
(3, 12, 'ECOSYSTEM'),
(4, 10, 'POWER_MATCH');

INSERT INTO users (id, role_id, email, password_hash, full_name, phone, current_device_id) VALUES
('00000000-0000-0000-0000-000000000001', 1, 'admin@phonestore.vn', '$2b$12$DummyHashForAdminAccount123456789', 'Quản Trị Viên Hệ Thống', '0901000001', NULL),
('11111111-1111-1111-1111-111111111111', 2, 'khachhang_iphone@gmail.com', '$2b$12$DummyHashForUser1Account123456789', 'Nguyễn Minh Quân', '0912111111', NULL),
('22222222-2222-2222-2222-222222222222', 2, 'khachhang_android@gmail.com', '$2b$12$DummyHashForUser2Account123456789', 'Trần Thu Hà', '0912222222', NULL),
('33333333-3333-3333-3333-333333333333', 2, 'reviewer_congnghe@gmail.com', '$2b$12$DummyHashForUser3Account123456789', 'Lê Hoàng Nam', '0912333333', 1);

INSERT INTO user_behavior_logs (user_id, session_id, product_id, event_type, base_weight, event_metadata, created_at) VALUES
('11111111-1111-1111-1111-111111111111', 'sess_u1_01', 2, 'VIEW_DETAIL', 1.5, '{"source": "category_page"}'::jsonb, NOW() - INTERVAL '3 days'),
('11111111-1111-1111-1111-111111111111', 'sess_u1_01', 1, 'VIEW_DETAIL', 1.5, '{"source": "search"}'::jsonb, NOW() - INTERVAL '2 days'),
('11111111-1111-1111-1111-111111111111', 'sess_u1_01', 1, 'DWELL_30S', 2.5, '{"dwell_seconds": 95}'::jsonb, NOW() - INTERVAL '2 days' + INTERVAL '2 minutes'),
('11111111-1111-1111-1111-111111111111', 'sess_u1_01', 1, 'COMPARE', 3.0, '{"compared_with_id": 2}'::jsonb, NOW() - INTERVAL '1 day'),
('11111111-1111-1111-1111-111111111111', 'sess_u1_02', 1, 'ADD_TO_CART', 4.0, '{"variant_id": 1}'::jsonb, NOW() - INTERVAL '15 minutes'),
('22222222-2222-2222-2222-222222222222', 'sess_u2_01', 3, 'VIEW_DETAIL', 1.5, '{"source": "home_banner"}'::jsonb, NOW() - INTERVAL '1 day'),
('22222222-2222-2222-2222-222222222222', 'sess_u2_01', 3, 'DWELL_30S', 2.5, '{"dwell_seconds": 120}'::jsonb, NOW() - INTERVAL '1 day' + INTERVAL '3 minutes'),
('22222222-2222-2222-2222-222222222222', 'sess_u2_01', 3, 'WISHLIST', 3.0, '{}'::jsonb, NOW() - INTERVAL '12 hours'),
('33333333-3333-3333-3333-333333333333', 'sess_u3_01', 1, 'PURCHASE', 5.0, '{"order_id": 1001}'::jsonb, NOW() - INTERVAL '5 days'),
('33333333-3333-3333-3333-333333333333', 'sess_u3_01', 5, 'PURCHASE', 5.0, '{"order_id": 1001}'::jsonb, NOW() - INTERVAL '5 days'),
('33333333-3333-3333-3333-333333333333', 'sess_u3_01', 8, 'PURCHASE', 5.0, '{"order_id": 1001}'::jsonb, NOW() - INTERVAL '5 days'),
('33333333-3333-3333-3333-333333333333', 'sess_u3_01', 11, 'ADD_TO_CART', 4.0, '{}'::jsonb, NOW() - INTERVAL '4 days'),
('33333333-3333-3333-3333-333333333333', 'sess_u3_02', 3, 'VIEW_DETAIL', 1.5, '{}'::jsonb, NOW() - INTERVAL '2 days'),
('33333333-3333-3333-3333-333333333333', 'sess_u3_02', 4, 'COMPARE', 3.0, '{"compared_with_id": 3}'::jsonb, NOW() - INTERVAL '2 days'),
('33333333-3333-3333-3333-333333333333', 'sess_u3_02', 9, 'WISHLIST', 3.0, '{}'::jsonb, NOW() - INTERVAL '1 day'),
(NULL, 'guest_session_xyz_999', 4, 'VIEW_DETAIL', 1.5, '{"page": "xiaomi-14-ultra"}'::jsonb, NOW() - INTERVAL '10 minutes'),
(NULL, 'guest_session_xyz_999', 4, 'DWELL_30S', 2.5, '{"dwell_seconds": 75}'::jsonb, NOW() - INTERVAL '9 minutes'),
(NULL, 'guest_session_xyz_999', 10, 'VIEW_DETAIL', 1.5, '{"page": "baseus-100w"}'::jsonb, NOW() - INTERVAL '5 minutes');

SELECT setval('roles_id_seq', (SELECT MAX(id) FROM roles));
SELECT setval('categories_id_seq', (SELECT MAX(id) FROM categories));
SELECT setval('brands_id_seq', (SELECT MAX(id) FROM brands));
SELECT setval('products_id_seq', (SELECT MAX(id) FROM products));
SELECT setval('product_variants_id_seq', (SELECT MAX(id) FROM product_variants));
