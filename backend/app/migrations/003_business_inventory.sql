ALTER TABLE product_variants
    ADD COLUMN gallery_images JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE products
    ADD COLUMN spec_groups JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN specs_source_url TEXT;

ALTER TABLE orders ADD COLUMN completed_at TIMESTAMPTZ;
UPDATE orders SET completed_at = paid_at
WHERE status = 'COMPLETED' AND payment_method = 'COD' AND paid_at IS NOT NULL;
CREATE INDEX idx_orders_completed_at ON orders ((COALESCE(completed_at, created_at)))
    WHERE status = 'COMPLETED';

CREATE TABLE operating_expenses (
    id BIGSERIAL PRIMARY KEY,
    expense_date DATE NOT NULL,
    category VARCHAR(30) NOT NULL CHECK (category IN (
        'COGS', 'PAYROLL', 'RENT', 'SHIPPING', 'MARKETING', 'UTILITIES', 'PLATFORM', 'OTHER'
    )),
    title VARCHAR(160) NOT NULL,
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_operating_expenses_date ON operating_expenses (expense_date, id);

CREATE TABLE checkout_attempts (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id VARCHAR(100) NOT NULL,
    request_key UUID NOT NULL,
    items JSONB NOT NULL,
    outcome VARCHAR(20) NOT NULL DEFAULT 'RECEIVED'
        CHECK (outcome IN ('RECEIVED', 'ORDERED', 'REPLAYED', 'OUT_OF_STOCK', 'REJECTED', 'ERROR')),
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    unavailable_variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
    available_quantity INTEGER CHECK (available_quantity >= 0),
    http_status SMALLINT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);
CREATE INDEX idx_checkout_attempts_time ON checkout_attempts (submitted_at DESC, id DESC);
CREATE INDEX idx_checkout_attempts_session ON checkout_attempts (session_id, submitted_at DESC);

CREATE TABLE inventory_movements (
    id BIGSERIAL PRIMARY KEY,
    variant_id INTEGER NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    reason VARCHAR(20) NOT NULL CHECK (reason IN ('ORDER_PLACED', 'ORDER_CANCELLED', 'ADMIN_ADJUSTMENT')),
    previous_quantity INTEGER NOT NULL CHECK (previous_quantity >= 0),
    new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
    CHECK (previous_quantity <> new_quantity),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_inventory_movements_time ON inventory_movements (created_at DESC, id DESC);
CREATE INDEX idx_inventory_movements_variant ON inventory_movements (variant_id, created_at DESC);
