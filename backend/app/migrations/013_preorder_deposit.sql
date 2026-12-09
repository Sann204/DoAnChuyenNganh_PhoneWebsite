ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0);

UPDATE orders
SET deposit_amount = ROUND(total_amount * 0.10)
WHERE is_preorder AND deposit_amount = 0;
