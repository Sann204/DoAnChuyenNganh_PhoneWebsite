ALTER TABLE orders ADD COLUMN sepay_transaction_id BIGINT;
CREATE UNIQUE INDEX orders_sepay_transaction_unique ON orders (sepay_transaction_id)
    WHERE sepay_transaction_id IS NOT NULL;
