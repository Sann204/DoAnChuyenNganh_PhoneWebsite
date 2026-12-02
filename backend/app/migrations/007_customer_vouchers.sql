CREATE TABLE loyalty_voucher_tiers (
    spending_threshold NUMERIC(14, 2) PRIMARY KEY CHECK (spending_threshold > 0),
    percent SMALLINT NOT NULL CHECK (percent BETWEEN 1 AND 100),
    min_subtotal NUMERIC(12, 2) NOT NULL CHECK (min_subtotal >= 0),
    max_discount NUMERIC(12, 2) NOT NULL CHECK (max_discount > 0)
);

INSERT INTO loyalty_voucher_tiers (spending_threshold, percent, min_subtotal, max_discount)
VALUES (5000000, 3, 1000000, 150000),
       (15000000, 5, 2000000, 300000),
       (30000000, 8, 3000000, 600000);

CREATE TABLE customer_vouchers (
    code VARCHAR(24) PRIMARY KEY DEFAULT ('PS-' || upper(encode(gen_random_bytes(9), 'hex'))),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    spending_threshold NUMERIC(14, 2) REFERENCES loyalty_voucher_tiers(spending_threshold),
    issuer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    percent SMALLINT NOT NULL CHECK (percent BETWEEN 1 AND 100),
    min_subtotal NUMERIC(12, 2) NOT NULL CHECK (min_subtotal >= 0),
    max_discount NUMERIC(12, 2) NOT NULL CHECK (max_discount > 0),
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    redeemed_at TIMESTAMPTZ,
    redeemed_order_id INTEGER UNIQUE REFERENCES orders(id) ON DELETE SET NULL,
    UNIQUE (user_id, spending_threshold),
    CHECK (expires_at > issued_at),
    CHECK (redeemed_order_id IS NULL OR redeemed_at IS NOT NULL)
);

CREATE INDEX customer_vouchers_available ON customer_vouchers (user_id, expires_at)
WHERE redeemed_at IS NULL;
CREATE INDEX orders_customer_spending ON orders (user_id) INCLUDE (total_amount) WHERE status = 'COMPLETED';

INSERT INTO customer_vouchers (user_id, spending_threshold, percent, min_subtotal, max_discount, expires_at)
SELECT spending.user_id, t.spending_threshold, t.percent, t.min_subtotal, t.max_discount, NOW() + interval '90 days'
FROM (
    SELECT o.user_id, SUM(o.total_amount) AS total
    FROM orders o JOIN users u ON u.id = o.user_id JOIN roles r ON r.id = u.role_id
    WHERE o.status = 'COMPLETED' AND r.role_name = 'USER' AND u.is_active
    GROUP BY o.user_id
) spending
JOIN loyalty_voucher_tiers t ON t.spending_threshold <= spending.total
ON CONFLICT (user_id, spending_threshold) DO NOTHING;

UPDATE promotions SET is_active = FALSE;
