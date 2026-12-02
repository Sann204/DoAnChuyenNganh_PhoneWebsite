ALTER TABLE products
    ADD COLUMN catalog_source_url TEXT,
    ADD COLUMN featured_position SMALLINT CHECK (featured_position BETWEEN 1 AND 20),
    ADD COLUMN featured_summary TEXT;

CREATE INDEX idx_products_featured ON products (featured_position, id)
WHERE is_active AND product_type = 'PHONE' AND featured_position IS NOT NULL;
