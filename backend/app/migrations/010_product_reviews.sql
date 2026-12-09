ALTER TABLE products
    ADD COLUMN IF NOT EXISTS review_count INT NOT NULL DEFAULT 0 CHECK (review_count >= 0);

ALTER TABLE reviews
    ADD COLUMN IF NOT EXISTS variant_id INT REFERENCES product_variants(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS uq_reviews_user_product
    ON reviews (user_id, product_id);

CREATE INDEX IF NOT EXISTS idx_reviews_product_created
    ON reviews (product_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS product_comments (
    id BIGSERIAL PRIMARY KEY,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id BIGINT REFERENCES product_comments(id) ON DELETE CASCADE,
    review_id INT REFERENCES reviews(id) ON DELETE CASCADE,
    content TEXT NOT NULL CHECK (char_length(btrim(content)) BETWEEN 2 AND 1500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (NOT (parent_id IS NOT NULL AND review_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_product_comments_product_top
    ON product_comments (product_id, created_at DESC, id DESC)
    WHERE parent_id IS NULL AND review_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_product_comments_parent
    ON product_comments (parent_id, created_at ASC, id ASC)
    WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_product_comments_review
    ON product_comments (review_id, created_at ASC, id ASC)
    WHERE review_id IS NOT NULL;

DO $$
DECLARE
    v_review_1 INT;
    v_comment_1 BIGINT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM reviews) THEN
        INSERT INTO reviews (user_id, product_id, variant_id, rating, comment, created_at, updated_at)
        SELECT u.id, p.id, pv.id, s.rating, s.comment, NOW() - s.age, NOW() - s.age
        FROM (VALUES
            ('33333333-3333-3333-3333-333333333333'::uuid, 1, 1, 5,
             'Máy cầm đầm tay, khung titan hoàn thiện sắc sảo. Màn hình 6.9 inch sáng rõ ngoài trời, quay 4K 120fps mượt và pin dùng trọn một ngày làm việc thoải mái.',
             INTERVAL '4 days'),
            ('22222222-2222-2222-2222-222222222222'::uuid, 1, 2, 4,
             'Camera tele 5x chụp chân dung và vật thể ở xa rất nét. Máy hơi nặng khi cầm lâu một tay, nhưng tổng thể màn hình và hiệu năng hoàn toàn xứng đáng.',
             INTERVAL '2 days'),
            ('22222222-2222-2222-2222-222222222222'::uuid, 3, 4, 5,
             'Màn hình phẳng chống chói dùng ngoài nắng cực kỳ tốt. Bút S Pen tiện ghi chú nhanh khi họp, camera zoom xa giữ chi tiết rõ nét.',
             INTERVAL '3 days'),
            ('33333333-3333-3333-3333-333333333333'::uuid, 3, 4, 5,
             'Hiệu năng Snapdragon 8 Gen 3 rất ổn định, chạy đa nhiệm mát máy. Dùng kèm củ sạc 45W sạc đầy pin rất nhanh.',
             INTERVAL '1 day'),
            ('33333333-3333-3333-3333-333333333333'::uuid, 5, 6, 5,
             'Ốp trong suốt khoe trọn màu Titan, vòng nam châm MagSafe hít rất chắc. Các nút bấm nảy tốt, viền nhô cao bảo vệ cụm camera an toàn.',
             INTERVAL '3 days'),
            ('33333333-3333-3333-3333-333333333333'::uuid, 8, 9, 5,
             'Củ sạc nhỏ gọn, bỏ túi mang đi công tác rất tiện. Sạc cho iPhone 16 Pro Max mát máy và ổn định.',
             INTERVAL '3 days'),
            ('33333333-3333-3333-3333-333333333333'::uuid, 11, 12, 5,
             'Chống ồn chủ động ANC rất êm khi đi máy bay hoặc ngồi quán cà phê. Hộp sạc USB-C dùng chung cáp với điện thoại cực kỳ tiện.',
             INTERVAL '2 days')
        ) AS s(uid, pid, vid, rating, comment, age)
        JOIN users u ON u.id = s.uid
        JOIN products p ON p.id = s.pid
        LEFT JOIN product_variants pv ON pv.id = s.vid AND pv.product_id = p.id
        ON CONFLICT (user_id, product_id) DO NOTHING;

        SELECT id INTO v_review_1
        FROM reviews
        WHERE user_id = '33333333-3333-3333-3333-333333333333'::uuid AND product_id = 1
        LIMIT 1;

        IF v_review_1 IS NOT NULL AND EXISTS (
            SELECT 1 FROM users WHERE id = '00000000-0000-0000-0000-000000000001'::uuid
        ) AND NOT EXISTS (SELECT 1 FROM product_comments WHERE review_id = v_review_1) THEN
            INSERT INTO product_comments (product_id, user_id, review_id, content, created_at, updated_at)
            VALUES (
                1,
                '00000000-0000-0000-0000-000000000001'::uuid,
                v_review_1,
                'Cảm ơn anh Nam đã tin tưởng lựa chọn PhoneStore! Chúc anh có trải nghiệm tuyệt vời cùng iPhone 16 Pro Max.',
                NOW() - INTERVAL '3 days',
                NOW() - INTERVAL '3 days'
            );
        END IF;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM product_comments WHERE review_id IS NULL) THEN
        IF EXISTS (SELECT 1 FROM users WHERE id = '22222222-2222-2222-2222-222222222222'::uuid)
           AND EXISTS (SELECT 1 FROM products WHERE id = 1) THEN
            INSERT INTO product_comments (product_id, user_id, content, created_at, updated_at)
            VALUES (
                1,
                '22222222-2222-2222-2222-222222222222'::uuid,
                'Shop cho mình hỏi bản iPhone 16 Pro Max 256GB có hỗ trợ thanh toán VietQR và xuất hóa đơn đầy đủ không ạ?',
                NOW() - INTERVAL '18 hours',
                NOW() - INTERVAL '18 hours'
            )
            RETURNING id INTO v_comment_1;

            IF v_comment_1 IS NOT NULL AND EXISTS (
                SELECT 1 FROM users WHERE id = '00000000-0000-0000-0000-000000000001'::uuid
            ) THEN
                INSERT INTO product_comments (product_id, user_id, parent_id, content, created_at, updated_at)
                VALUES (
                    1,
                    '00000000-0000-0000-0000-000000000001'::uuid,
                    v_comment_1,
                    'Chào bạn Hà, PhoneStore hỗ trợ thanh toán COD và VietQR nhanh chóng, đơn hàng có đầy đủ thông tin chi tiết để bạn theo dõi ngay trong mục Đơn hàng ạ.',
                    NOW() - INTERVAL '12 hours',
                    NOW() - INTERVAL '12 hours'
                );
            END IF;
        END IF;
    END IF;
END $$;

UPDATE products p
SET review_count = stats.cnt,
    avg_rating = stats.avg_r
FROM (
    SELECT p2.id,
           COUNT(r.id)::int AS cnt,
           COALESCE(ROUND(AVG(r.rating)::numeric, 1)::float, 0.0) AS avg_r
    FROM products p2
    LEFT JOIN reviews r ON r.product_id = p2.id
    GROUP BY p2.id
) stats
WHERE p.id = stats.id;
