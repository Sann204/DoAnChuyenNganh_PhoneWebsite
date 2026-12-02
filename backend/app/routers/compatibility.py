from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_admin
from app.schemas import CompatibilityCreate
from app.services.hybrid_engine import rec_engine

router = APIRouter(tags=["Device Compatibility Matrix"])


@router.get("/api/v1/compatibility/phone/{phone_product_id}")
def get_compatible_accessories(phone_product_id: int, db: Session = Depends(get_db)):
    rows = db.execute(text("""
        SELECT dc.id AS compatibility_id,
               dc.compatibility_level,
               p.id AS accessory_id,
               p.name AS accessory_name,
               p.base_price,
               p.specs_json,
               p.avg_rating
        FROM device_compatibility dc
        JOIN products p ON dc.accessory_product_id = p.id
        WHERE dc.phone_product_id = :phone_id AND p.is_active = TRUE
        ORDER BY CASE dc.compatibility_level
            WHEN 'EXACT_FIT' THEN 1
            WHEN 'POWER_MATCH' THEN 2
            ELSE 3
        END
    """), {"phone_id": phone_product_id}).mappings().all()

    return {"phone_product_id": phone_product_id, "compatible_accessories": rows}


@router.get("/api/v1/admin/compatibility")
def admin_list_all_compatibility(
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    rows = db.execute(text("""
        SELECT dc.id AS compatibility_id,
               dc.phone_product_id,
               p_phone.name AS phone_name,
               dc.accessory_product_id,
               p_acc.name AS accessory_name,
               p_acc.base_price AS accessory_price,
               dc.compatibility_level
        FROM device_compatibility dc
        JOIN products p_phone ON dc.phone_product_id = p_phone.id
        JOIN products p_acc ON dc.accessory_product_id = p_acc.id
        ORDER BY dc.phone_product_id ASC,
            CASE dc.compatibility_level
                WHEN 'EXACT_FIT' THEN 1
                WHEN 'POWER_MATCH' THEN 2
                ELSE 3
            END
    """)).mappings().all()
    return {"count": len(rows), "items": rows}


@router.post("/api/v1/admin/compatibility", status_code=status.HTTP_201_CREATED)
def upsert_device_compatibility(
    payload: CompatibilityCreate,
    background_tasks: BackgroundTasks,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    check_rows = db.execute(text("""
        SELECT id, product_type, name FROM products WHERE id IN (:pid, :aid)
    """), {"pid": payload.phone_product_id, "aid": payload.accessory_product_id}).mappings().all()

    type_map = {r["id"]: r for r in check_rows}
    if payload.phone_product_id not in type_map or type_map[payload.phone_product_id]["product_type"] != "PHONE":
        raise HTTPException(status_code=400, detail="phone_product_id phải là sản phẩm loại PHONE")
    if payload.accessory_product_id not in type_map or type_map[payload.accessory_product_id]["product_type"] != "ACCESSORY":
        raise HTTPException(status_code=400, detail="accessory_product_id phải là sản phẩm loại ACCESSORY")

    res = db.execute(text("""
        INSERT INTO device_compatibility (phone_product_id, accessory_product_id, compatibility_level)
        VALUES (:pid, :aid, :level)
        ON CONFLICT (phone_product_id, accessory_product_id) DO UPDATE SET
            compatibility_level = EXCLUDED.compatibility_level
        RETURNING id
    """), {
        "pid": payload.phone_product_id,
        "aid": payload.accessory_product_id,
        "level": payload.compatibility_level
    })
    compat_id = res.scalar_one()
    db.commit()

    background_tasks.add_task(rec_engine.fit_models)
    return {
        "compatibility_id": compat_id,
        "phone": type_map[payload.phone_product_id]["name"],
        "accessory": type_map[payload.accessory_product_id]["name"],
        "compatibility_level": payload.compatibility_level
    }


@router.delete("/api/v1/admin/compatibility/{compatibility_id}")
def delete_device_compatibility(
    compatibility_id: int,
    background_tasks: BackgroundTasks,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    res = db.execute(
        text("DELETE FROM device_compatibility WHERE id = :cid"),
        {"cid": compatibility_id}
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Không tìm thấy liên kết tương thích")

    background_tasks.add_task(rec_engine.fit_models)
    return {"message": "Đã xóa liên kết tương thích thành công"}
