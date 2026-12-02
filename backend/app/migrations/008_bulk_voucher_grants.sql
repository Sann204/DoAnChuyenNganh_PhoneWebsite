CREATE TABLE voucher_grant_batches (
    id UUID PRIMARY KEY,
    issuer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    terms JSONB NOT NULL,
    recipient_count INTEGER NOT NULL DEFAULT 0 CHECK (recipient_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE customer_vouchers
    ADD COLUMN batch_id UUID REFERENCES voucher_grant_batches(id);

CREATE UNIQUE INDEX customer_vouchers_batch_recipient
ON customer_vouchers (batch_id, user_id) WHERE batch_id IS NOT NULL;
