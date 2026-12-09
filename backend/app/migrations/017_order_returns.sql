ALTER TABLE orders DROP CONSTRAINT orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
    CHECK (status IN ('PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED', 'RETURNED'));
ALTER TABLE orders DROP CONSTRAINT orders_payment_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_status_check
    CHECK (payment_status IN ('UNPAID', 'PAID', 'REFUNDED'));

CREATE TABLE order_returns (
    order_id INTEGER PRIMARY KEY REFERENCES orders(id),
    status TEXT NOT NULL DEFAULT 'REQUESTED'
        CHECK (status IN ('REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'REFUNDED')),
    reason VARCHAR(500) NOT NULL,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    review_note VARCHAR(500),
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID REFERENCES users(id),
    received_at TIMESTAMPTZ,
    received_by UUID REFERENCES users(id),
    restock BOOLEAN,
    refunded_at TIMESTAMPTZ,
    refunded_by UUID REFERENCES users(id),
    refund_amount NUMERIC(12,2) CHECK (refund_amount >= 0),
    refund_reference VARCHAR(100) UNIQUE,
    CHECK (status <> 'REFUNDED' OR (received_at IS NOT NULL AND refunded_at IS NOT NULL
                                    AND refund_amount IS NOT NULL AND refund_reference IS NOT NULL))
);
CREATE INDEX order_returns_status ON order_returns (status, requested_at);

ALTER TABLE inventory_movements DROP CONSTRAINT inventory_movements_reason_check;
ALTER TABLE inventory_movements ADD CONSTRAINT inventory_movements_reason_check
    CHECK (reason IN ('ORDER_PLACED', 'ORDER_CANCELLED', 'ADMIN_ADJUSTMENT', 'ORDER_RETURNED'));
