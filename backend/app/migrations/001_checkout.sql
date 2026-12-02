CREATE TABLE promotions (
    code VARCHAR(24) PRIMARY KEY,
    percent SMALLINT NOT NULL CHECK (percent BETWEEN 1 AND 100),
    min_subtotal NUMERIC(12, 2) NOT NULL CHECK (min_subtotal >= 0),
    max_discount NUMERIC(12, 2) NOT NULL CHECK (max_discount > 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO promotions (code, percent, min_subtotal, max_discount)
VALUES ('PHONE5', 5, 1000000, 300000);

ALTER TABLE products ADD COLUMN description TEXT;
ALTER TABLE orders
    ADD COLUMN subtotal NUMERIC(12, 2),
    ADD COLUMN discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    ADD COLUMN promo_code VARCHAR(24),
    ADD COLUMN payment_status VARCHAR(12) NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PAID')),
    ADD COLUMN paid_at TIMESTAMPTZ,
    ADD COLUMN payment_reference VARCHAR(100),
    ADD COLUMN qr_receiver JSONB;
ALTER TABLE orders DROP CONSTRAINT orders_payment_method_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_method_check
    CHECK (payment_method IN ('COD', 'VNPAY', 'MOMO', 'VIETQR'));
UPDATE orders SET subtotal = total_amount;
UPDATE orders SET payment_status = 'PAID' WHERE status = 'COMPLETED' AND payment_method = 'COD';
ALTER TABLE orders ALTER COLUMN subtotal SET NOT NULL;
CREATE UNIQUE INDEX orders_qr_reference_unique ON orders (payment_reference) WHERE payment_method = 'VIETQR';
