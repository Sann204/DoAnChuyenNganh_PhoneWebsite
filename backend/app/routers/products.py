import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Query, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_admin
from app.schemas import ProductCreate, ProductUpdate
from app.services.hybrid_engine import fold_vietnamese, rec_engine
from app.services.inventory import record_stock_movement

router = APIRouter(tags=["Products Catalog"])

VI_ACCENT_FROM = "àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ"
VI_ACCENT_TO = "aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd"


@router.get("/api/v1/catalog/metadata")
def get_catalog_metadata(db: Session = Depends(get_db)):
    brands = db.execute(
        text("SELECT id, name, logo_url FROM brands ORDER BY id ASC")
    ).mappings().all()
    categories = db.execute(
        text("SELECT id, parent_id, name, slug, category_group FROM categories ORDER BY id ASC")
    ).mappings().all()
    return {"brands": brands, "categories": categories}


@router.get("/api/v1/catalog/featured")
def get_featured_products(db: Session = Depends(get_db)):
    items = db.execute(text("""
        SELECT p.id, p.name, p.featured_summary, v.image_url, v.price, v.stock_quantity,
               p.catalog_source_url IS NOT NULL AS reference_listing
        FROM products p
        JOIN LATERAL (
            SELECT image_url, price, stock_quantity
            FROM product_variants
            WHERE product_id = p.id
            ORDER BY (stock_quantity > 0) DESC, price, id LIMIT 1
        ) v ON TRUE
        WHERE p.is_active AND p.product_type = 'PHONE' AND p.featured_position IS NOT NULL
        ORDER BY p.featured_position, p.id LIMIT 6
    """)).mappings().all()
    return {"items": items}


@router.get("/api/v1/products")
def list_products(
    product_type: Optional[str] = Query(None, pattern="^(PHONE|ACCESSORY)$"),
    brand_id: Optional[int] = None,
    category_id: Optional[int] = None,
    min_price: Optional[float] = Query(None, ge=0),
    max_price: Optional[float] = Query(None, ge=0),
    compatible_with_phone_id: Optional[int] = None,
    keyword: Optional[str] = None,
    sort_by: Optional[str] = Query("popular"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    conditions = ["p.is_active = TRUE"]
    params = {"limit": limit, "offset": offset}

    if product_type:
        conditions.append("p.product_type = :ptype")
        params["ptype"] = product_type
    if brand_id:
        conditions.append("p.brand_id = :bid")
        params["bid"] = brand_id
    if category_id:
        conditions.append("(p.category_id = :cid OR c.parent_id = :cid)")
        params["cid"] = category_id
    price_checks = []
    if min_price is not None:
        price_checks.append("pv.price >= :min_p")
        params["min_p"] = min_price
    if max_price is not None:
        price_checks.append("pv.price <= :max_p")
        params["max_p"] = max_price
    variant_where = "pv.product_id = p.id"
    if price_checks:
        price_range = " AND ".join(price_checks)
        variant_where += f" AND {price_range}"
        conditions.append(f"""(
            EXISTS (SELECT 1 FROM product_variants pv WHERE {variant_where})
            OR (NOT EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id)
                AND {price_range.replace("pv.price", "p.base_price")})
        )""")
    if keyword:
        kw_clean = keyword.strip()
        kw_folded = fold_vietnamese(kw_clean)
        conditions.append(f"""(p.name ILIKE :kw OR p.tfidf_soup ILIKE :kw OR b.name ILIKE :kw
            OR c.name ILIKE :kw OR COALESCE(p.model_series, '') ILIKE :kw
            OR translate(lower(concat_ws(' ', p.name, b.name, c.name, p.model_series)), '{VI_ACCENT_FROM}', '{VI_ACCENT_TO}') LIKE :kw_fold
            OR EXISTS (
                SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND
                (pv.sku ILIKE :kw OR concat_ws(' ', p.name,
                    CASE WHEN pv.storage_gb >= 1024 AND pv.storage_gb % 1024 = 0 THEN pv.storage_gb / 1024 || 'TB'
                         WHEN pv.storage_gb IS NOT NULL THEN pv.storage_gb || 'GB' END,
                    pv.color) ILIKE :kw)
            ))""")
        params["kw"] = f"%{kw_clean}%"
        params["kw_fold"] = f"%{kw_folded}%"
    if compatible_with_phone_id:
        conditions.append("""
            EXISTS (
                SELECT 1 FROM device_compatibility dc
                WHERE dc.phone_product_id = :phone_id AND dc.accessory_product_id = p.id
            )
        """)
        params["phone_id"] = compatible_with_phone_id

    order_sql = "p.featured_position ASC NULLS LAST, p.id ASC"
    if sort_by == "price_asc":
        order_sql = "list_price ASC, p.id ASC"
    elif sort_by == "price_desc":
        order_sql = "list_price DESC, p.id ASC"
    elif sort_by == "rating":
        order_sql = "p.avg_rating DESC, p.review_count DESC, p.id ASC"
    elif sort_by == "newest":
        order_sql = "p.created_at DESC, p.id DESC"

    where_sql = " AND ".join(conditions)
    query = text(f"""
        SELECT p.id, p.name, p.slug, p.product_type, p.base_price, p.specs_json, p.avg_rating, p.review_count,
               p.brand_id, p.category_id, p.is_active, p.catalog_source_url,
               b.name AS brand_name, c.name AS category_name, c.slug AS category_slug,
               COALESCE((SELECT pv.price FROM product_variants pv WHERE {variant_where}
                         ORDER BY (pv.stock_quantity > 0) DESC, pv.price, pv.id LIMIT 1), p.base_price) AS list_price,
               COALESCE((
                   SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE {variant_where}
               ), 0) AS total_stock,
               COALESCE((
                   SELECT json_agg(json_build_object(
                       'id', pv.id,
                       'sku', pv.sku,
                       'color', pv.color,
                       'ram_gb', pv.ram_gb,
                       'storage_gb', pv.storage_gb,
                       'price', pv.price,
                       'stock_quantity', pv.stock_quantity,
                       'image_url', pv.image_url
                   ) ORDER BY pv.price ASC, pv.id ASC)
                   FROM product_variants pv WHERE {variant_where}
               ), '[]'::json) AS variants
        FROM products p
        JOIN brands b ON p.brand_id = b.id
        JOIN categories c ON p.category_id = c.id
        WHERE {where_sql}
        ORDER BY {order_sql}
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(query, params).mappings().all()
    total = db.execute(text(f"""
        SELECT COUNT(*) FROM products p
        JOIN brands b ON b.id = p.brand_id
        JOIN categories c ON c.id = p.category_id
        WHERE {where_sql}
    """), params).scalar_one()
    return {"count": len(rows), "total": total, "items": rows}


@router.get("/api/v1/admin/products")
def admin_list_all_products(
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    query = text("""
        SELECT p.id, p.name, p.slug, p.product_type, p.base_price, p.specs_json, p.avg_rating, p.review_count,
               p.brand_id, p.category_id, p.is_active, p.description, p.tfidf_soup, p.created_at, p.model_series,
               b.name AS brand_name, c.name AS category_name,
               COALESCE((
                   SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE pv.product_id = p.id
               ), 0) AS total_stock,
               COALESCE((
                   SELECT json_agg(json_build_object(
                       'id', pv.id,
                       'sku', pv.sku,
                       'color', pv.color,
                       'ram_gb', pv.ram_gb,
                       'storage_gb', pv.storage_gb,
                       'price', pv.price,
                       'stock_quantity', pv.stock_quantity,
                       'image_url', pv.image_url,
                       'gallery_images', pv.gallery_images
                   ) ORDER BY pv.id ASC)
                   FROM product_variants pv WHERE pv.product_id = p.id
               ), '[]'::json) AS variants
        FROM products p
        JOIN brands b ON p.brand_id = b.id
        JOIN categories c ON p.category_id = c.id
        ORDER BY p.id ASC
    """)
    rows = db.execute(query).mappings().all()
    return {"count": len(rows), "items": rows}


@router.get("/api/v1/products/{product_id}")
def get_product_detail(product_id: int, db: Session = Depends(get_db)):
    product = db.execute(text("""
        SELECT p.*, b.name AS brand_name, c.name AS category_name
        FROM products p
        JOIN brands b ON p.brand_id = b.id
        JOIN categories c ON p.category_id = c.id
        WHERE p.id = :pid AND p.is_active = TRUE
    """), {"pid": product_id}).mappings().first()

    if not product:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")

    variants = db.execute(text("""
        SELECT id, sku, color, ram_gb, storage_gb, price, stock_quantity, image_url, gallery_images
        FROM product_variants
        WHERE product_id = :pid
        ORDER BY price ASC, id ASC
    """), {"pid": product_id}).mappings().all()

    compatible_items = []
    if product["product_type"] == "PHONE":
        compatible_items = db.execute(text("""
            SELECT p.id, p.name, p.slug, p.base_price, p.avg_rating, p.specs_json,
                   b.name AS brand_name, dc.compatibility_level,
                   available.id AS default_variant_id, available.price AS available_price, available.image_url
            FROM device_compatibility dc
            JOIN products p ON dc.accessory_product_id = p.id
            JOIN brands b ON p.brand_id = b.id
            JOIN LATERAL (
                SELECT pv.id, pv.price, pv.image_url FROM product_variants pv
                WHERE pv.product_id = p.id AND pv.stock_quantity > 0
                ORDER BY pv.price, pv.id LIMIT 1
            ) available ON TRUE
            WHERE dc.phone_product_id = :pid AND p.is_active = TRUE
            ORDER BY CASE dc.compatibility_level
                WHEN 'EXACT_FIT' THEN 1
                WHEN 'POWER_MATCH' THEN 2
                ELSE 3
            END
        """), {"pid": product_id}).mappings().all()
    else:
        compatible_items = db.execute(text("""
            SELECT p.id, p.name, p.slug, p.base_price, p.avg_rating, p.specs_json,
                   b.name AS brand_name, dc.compatibility_level,
                   available.id AS default_variant_id, available.price AS available_price, available.image_url
            FROM device_compatibility dc
            JOIN products p ON dc.phone_product_id = p.id
            JOIN brands b ON p.brand_id = b.id
            JOIN LATERAL (
                SELECT pv.id, pv.price, pv.image_url FROM product_variants pv
                WHERE pv.product_id = p.id AND pv.stock_quantity > 0
                ORDER BY pv.price, pv.id LIMIT 1
            ) available ON TRUE
            WHERE dc.accessory_product_id = :pid AND p.is_active = TRUE
            ORDER BY p.base_price DESC
        """), {"pid": product_id}).mappings().all()

    return {
        "product": product,
        "variants": variants,
        "total_stock": sum(variant["stock_quantity"] for variant in variants),
        "compatible_accessories": compatible_items
    }


@router.post("/api/v1/admin/products", status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    background_tasks: BackgroundTasks,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    meta = db.execute(text("""
        SELECT 
            (SELECT name FROM brands WHERE id = :bid) AS brand_name,
            (SELECT name FROM categories WHERE id = :cid) AS category_name
    """), {"bid": payload.brand_id, "cid": payload.category_id}).mappings().first()

    if not meta or not meta["brand_name"] or not meta["category_name"]:
        raise HTTPException(status_code=400, detail="brand_id hoặc category_id không tồn tại")

    tfidf_soup = payload.generate_tfidf_soup(meta["brand_name"], meta["category_name"])

    try:
        res = db.execute(text("""
            INSERT INTO products 
                (category_id, brand_id, name, slug, product_type, base_price, specs_json, description, tfidf_soup, model_series, avg_rating, review_count, is_active)
            VALUES 
                (:cid, :bid, :name, :slug, :ptype, :price, CAST(:specs AS jsonb), :description, :soup, :series, 0.0, 0, TRUE)
            RETURNING id
        """), {
            "cid": payload.category_id,
            "bid": payload.brand_id,
            "name": payload.name,
            "slug": payload.slug,
            "ptype": payload.product_type,
            "price": payload.base_price,
            "specs": json.dumps(payload.specs_json, ensure_ascii=False),
            "soup": tfidf_soup,
            "series": (payload.model_series or None) if payload.product_type == "PHONE" else None,
            "description": payload.description,
        })
        new_product_id = res.scalar_one()

        for v in payload.variants:
            db.execute(text("""
                INSERT INTO product_variants
                    (product_id, sku, color, ram_gb, storage_gb, price, stock_quantity, image_url, gallery_images)
                VALUES
                    (:pid, :sku, :color, :ram, :storage, :price, :stock, :img, CAST(:gallery AS jsonb))
            """), {
                "pid": new_product_id,
                "sku": v.sku,
                "color": v.color,
                "ram": v.ram_gb,
                "storage": v.storage_gb,
                "price": v.price,
                "stock": v.stock_quantity,
                "img": v.gallery_images[0].url if v.gallery_images else v.image_url,
                "gallery": json.dumps([image.model_dump() for image in v.gallery_images], ensure_ascii=False)
            })

        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Lỗi tạo sản phẩm: {str(e)}")

    background_tasks.add_task(rec_engine.fit_models)
    return {
        "message": "Tạo sản phẩm và cập nhật vector AI thành công",
        "product_id": new_product_id,
        "generated_tfidf_soup": tfidf_soup,
        "created_by_admin": admin["user_id"]
    }


@router.put("/api/v1/admin/products/{product_id}")
def update_product(
    product_id: int,
    payload: ProductUpdate,
    background_tasks: BackgroundTasks,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    existing = db.execute(
        text("SELECT * FROM products WHERE id = :pid FOR NO KEY UPDATE"), {"pid": product_id}
    ).mappings().first()
    if not existing:
        raise HTTPException(status_code=404, detail="Sản phẩm không tồn tại")

    new_name = payload.name if payload.name is not None else existing["name"]
    new_price = payload.base_price if payload.base_price is not None else float(existing["base_price"])
    new_specs = payload.specs_json if payload.specs_json is not None else existing["specs_json"]
    new_active = payload.is_active if payload.is_active is not None else existing["is_active"]

    if payload.tfidf_soup is not None:
        new_soup = payload.tfidf_soup.lower()
    else:
        specs_str = " ".join([f"{k} {v}" for k, v in new_specs.items()])
        new_soup = f"{existing['product_type']} {new_name} {specs_str}".lower()

    db.execute(text("""
        UPDATE products
        SET name = :name,
            base_price = :price,
            specs_json = CAST(:specs AS jsonb),
            tfidf_soup = :soup,
            description = :description,
            model_series = :series,
            is_active = :active
        WHERE id = :pid
    """), {
        "name": new_name,
        "price": new_price,
        "specs": json.dumps(new_specs, ensure_ascii=False),
        "soup": new_soup,
        "series": (payload.model_series or None) if "model_series" in payload.model_fields_set and existing["product_type"] == "PHONE" else existing["model_series"],
        "description": payload.description if "description" in payload.model_fields_set else existing["description"],
        "active": new_active,
        "pid": product_id
    })

    if any(value is not None for value in (payload.stock_quantity, payload.variant_price, payload.image_url, payload.gallery_images)):
        variant = db.execute(text("""
            SELECT id, stock_quantity FROM product_variants
            WHERE product_id = :pid AND (CAST(:vid AS integer) IS NULL OR id = :vid)
            ORDER BY id LIMIT 1 FOR UPDATE
        """), {"pid": product_id, "vid": payload.variant_id}).mappings().first()
        if not variant:
            raise HTTPException(status_code=404, detail="Phiên bản không thuộc sản phẩm này")

        old_stock = variant["stock_quantity"]
        if payload.stock_quantity is not None and payload.expected_stock_quantity not in (None, old_stock):
            raise HTTPException(status_code=409, detail=f"Tồn kho vừa thay đổi còn {old_stock} sản phẩm. Hãy tải lại trước khi chỉnh.")
        gallery_json = None
        cover = payload.image_url
        if payload.gallery_images is not None:
            gallery_json = json.dumps([image.model_dump() for image in payload.gallery_images], ensure_ascii=False)
            cover = payload.gallery_images[0].url if payload.gallery_images else ""
        db.execute(text("""
            UPDATE product_variants
            SET stock_quantity = COALESCE(:stock, stock_quantity),
                price = COALESCE(:variant_price, price),
                image_url = COALESCE(:image_url, image_url),
                gallery_images = COALESCE(CAST(:gallery AS jsonb), gallery_images)
            WHERE id = :vid
        """), {"stock": payload.stock_quantity, "variant_price": payload.variant_price,
               "image_url": cover, "gallery": gallery_json, "vid": variant["id"]})
        if payload.stock_quantity is not None:
            record_stock_movement(db, variant["id"], old_stock, payload.stock_quantity,
                                  "ADMIN_ADJUSTMENT", admin["user_id"])

    db.commit()

    background_tasks.add_task(rec_engine.fit_models)
    return {"message": "Cập nhật sản phẩm thành công", "product_id": product_id}


@router.delete("/api/v1/admin/products/{product_id}")
def soft_delete_product(
    product_id: int,
    background_tasks: BackgroundTasks,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    result = db.execute(
        text("UPDATE products SET is_active = FALSE WHERE id = :pid"),
        {"pid": product_id}
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")

    background_tasks.add_task(rec_engine.fit_models)
    return {"message": "Đã ẩn sản phẩm khỏi danh mục kinh doanh và gỡ khỏi bộ gợi ý AI"}
