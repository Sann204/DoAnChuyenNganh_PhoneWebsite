CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DROP TABLE IF EXISTS user_recommendations CASCADE;
DROP TABLE IF EXISTS user_item_affinity CASCADE;
DROP TABLE IF EXISTS user_behavior_logs CASCADE;
DROP TABLE IF EXISTS reviews CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS cart_items CASCADE;
DROP TABLE IF EXISTS carts CASCADE;
DROP TABLE IF EXISTS user_addresses CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS device_compatibility CASCADE;
DROP TABLE IF EXISTS product_variants CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS brands CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS roles CASCADE;

-- 1. Bảng Vai trò (Roles)
CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    role_name VARCHAR(50) UNIQUE NOT NULL,
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- 2. Bảng Danh mục (Categories)
CREATE TABLE categories (
    id SERIAL PRIMARY KEY,
    parent_id INT REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) UNIQUE NOT NULL,
    category_group VARCHAR(20) NOT NULL CHECK (category_group IN ('PHONE', 'ACCESSORY'))
);

-- 3. Bảng Thương hiệu (Brands)
CREATE TABLE brands (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    logo_url TEXT
);

-- 4. Bảng Sản phẩm gốc (Products)
CREATE TABLE products (
    id SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    brand_id INT NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    product_type VARCHAR(20) NOT NULL CHECK (product_type IN ('PHONE', 'ACCESSORY')),
    base_price DECIMAL(12, 2) NOT NULL CHECK (base_price >= 0),
    specs_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    tfidf_soup TEXT NOT NULL,
    avg_rating FLOAT NOT NULL DEFAULT 0.0 CHECK (avg_rating >= 0 AND avg_rating <= 5.0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Bảng Biến thể sản phẩm (Product Variants - SKU)
CREATE TABLE product_variants (
    id SERIAL PRIMARY KEY,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku VARCHAR(100) UNIQUE NOT NULL,
    color VARCHAR(50) NOT NULL,
    ram_gb INT,
    storage_gb INT,
    price DECIMAL(12, 2) NOT NULL CHECK (price >= 0),
    stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    image_url TEXT NOT NULL
);

-- 6. Bảng Ma trận Tương thích Thiết bị - Phụ kiện (Device Compatibility)
CREATE TABLE device_compatibility (
    id SERIAL PRIMARY KEY,
    phone_product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    accessory_product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    compatibility_level VARCHAR(30) NOT NULL CHECK (
        compatibility_level IN ('EXACT_FIT', 'POWER_MATCH', 'ECOSYSTEM')
    ),
    CONSTRAINT uq_phone_accessory UNIQUE (phone_product_id, accessory_product_id),
    CONSTRAINT chk_different_products CHECK (phone_product_id <> accessory_product_id)
);

-- 7. Bảng Người dùng (Users)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id INT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) UNIQUE,
    current_device_id INT REFERENCES products(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Bảng Sổ địa chỉ (User Addresses)
CREATE TABLE user_addresses (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_name VARCHAR(100) NOT NULL,
    recipient_phone VARCHAR(20) NOT NULL,
    full_address TEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE
);

-- 9. Bảng Giỏ hàng (Carts & Cart Items)
CREATE TABLE carts (
    id SERIAL PRIMARY KEY,
    user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    session_id VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cart_items (
    id SERIAL PRIMARY KEY,
    cart_id INT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    variant_id INT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_cart_variant UNIQUE (cart_id, variant_id)
);

-- 10. Bảng Đơn hàng (Orders & Order Items)
CREATE TABLE orders (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    order_code VARCHAR(50) UNIQUE NOT NULL,
    total_amount DECIMAL(12, 2) NOT NULL CHECK (total_amount >= 0),
    shipping_address JSONB NOT NULL,
    payment_method VARCHAR(30) NOT NULL CHECK (payment_method IN ('COD', 'VNPAY', 'MOMO')),
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (
        status IN ('PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_items (
    id SERIAL PRIMARY KEY,
    order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    variant_id INT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    unit_price DECIMAL(12, 2) NOT NULL CHECK (unit_price >= 0),
    quantity INT NOT NULL CHECK (quantity > 0)
);

-- 11. Bảng Đánh giá sản phẩm (Reviews)
CREATE TABLE reviews (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    order_item_id INT UNIQUE REFERENCES order_items(id) ON DELETE SET NULL,
    rating SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Bảng Log Hành vi Thời gian thực (User Behavior Logs)
CREATE TABLE user_behavior_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    session_id VARCHAR(100) NOT NULL,
    product_id INT REFERENCES products(id) ON DELETE CASCADE,
    event_type VARCHAR(30) NOT NULL CHECK (
        event_type IN ('SEARCH', 'VIEW_DETAIL', 'DWELL_30S', 'COMPARE', 'WISHLIST', 'ADD_TO_CART', 'PURCHASE')
    ),
    base_weight FLOAT NOT NULL,
    event_metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Bảng Ma trận Điểm tương tác đã tính Time-Decay (User-Item Affinity)
CREATE TABLE user_item_affinity (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    affinity_score FLOAT NOT NULL DEFAULT 0.0,
    interaction_count INT NOT NULL DEFAULT 1,
    last_event_type VARCHAR(30) NOT NULL,
    last_interacted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, product_id)
);

-- 14. Bảng Lưu trữ Kết quả Gợi ý Cá nhân hóa (User Recommendations Cache)
CREATE TABLE user_recommendations (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    shopping_context VARCHAR(30) NOT NULL DEFAULT 'EXPLORING_PHONE',
    anchor_phone_id INT REFERENCES products(id) ON DELETE SET NULL,
    recommended_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes tối ưu hóa truy vấn
CREATE INDEX idx_products_specs_gin ON products USING GIN (specs_json);
CREATE INDEX idx_products_type_active ON products (product_type, is_active);
CREATE INDEX idx_compat_phone_id ON device_compatibility (phone_product_id, compatibility_level);
CREATE INDEX idx_behavior_user_time ON user_behavior_logs (user_id, created_at DESC);
CREATE INDEX idx_behavior_session ON user_behavior_logs (session_id) WHERE user_id IS NULL;

-- Trigger tự động cập nhật thiết bị đang dùng (current_device_id) khi đơn hàng hoàn tất
CREATE OR REPLACE FUNCTION fn_sync_user_current_device()
RETURNS TRIGGER AS $$
DECLARE
    v_phone_id INT;
BEGIN
    IF NEW.status = 'COMPLETED' AND OLD.status <> 'COMPLETED' THEN
        SELECT p.id INTO v_phone_id
        FROM order_items oi
        JOIN products p ON oi.product_id = p.id
        WHERE oi.order_id = NEW.id AND p.product_type = 'PHONE'
        ORDER BY oi.unit_price DESC
        LIMIT 1;

        IF v_phone_id IS NOT NULL THEN
            UPDATE users SET current_device_id = v_phone_id WHERE id = NEW.user_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_user_current_device
AFTER UPDATE OF status ON orders
FOR EACH ROW
EXECUTE FUNCTION fn_sync_user_current_device();
