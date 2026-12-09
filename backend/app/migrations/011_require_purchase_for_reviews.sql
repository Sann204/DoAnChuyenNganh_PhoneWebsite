DELETE FROM reviews
WHERE order_item_id IS NULL;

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
