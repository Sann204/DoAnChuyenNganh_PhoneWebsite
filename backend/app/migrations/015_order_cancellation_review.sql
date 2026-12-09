ALTER TABLE orders
    ADD COLUMN cancellation_id UUID,
    ADD COLUMN cancellation_status TEXT CHECK (cancellation_status IN ('REQUESTED', 'APPROVED', 'REJECTED')),
    ADD COLUMN cancellation_requested_at TIMESTAMPTZ,
    ADD COLUMN cancellation_reviewed_at TIMESTAMPTZ,
    ADD COLUMN cancellation_reviewer UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX orders_pending_cancellation ON orders (cancellation_requested_at, id)
WHERE cancellation_status = 'REQUESTED';
