from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.schemas import VoucherGrant, VoucherTerms

router = APIRouter(prefix="/api/v1", tags=["Customer Vouchers"])


@router.get("/vouchers/me")
def my_vouchers(
    customer: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    params = {"uid": customer["user_id"]}
    vouchers = db.execute(text("""
        SELECT code, percent, min_subtotal, max_discount, expires_at, spending_threshold
        FROM customer_vouchers
        WHERE user_id = :uid AND redeemed_at IS NULL AND expires_at > NOW()
        ORDER BY expires_at, code
    """), params).mappings().all()
    progress = db.execute(text("""
        WITH spending AS (
            SELECT COALESCE(SUM(total_amount), 0) AS total
            FROM orders WHERE user_id = :uid AND status = 'COMPLETED'
        )
        SELECT total AS completed_spending, (
            SELECT MIN(spending_threshold) FROM loyalty_voucher_tiers WHERE spending_threshold > total
        ) AS next_threshold
        FROM spending
    """), params).mappings().one()
    return {"vouchers": vouchers, **progress}


@router.get("/admin/vouchers", dependencies=[Depends(require_admin)])
def admin_voucher_history(user_id: UUID, db: Session = Depends(get_db)):
    rows = db.execute(text("""
        SELECT v.code, v.percent, v.min_subtotal, v.max_discount, v.issued_at, v.expires_at,
               v.spending_threshold, v.batch_id, v.redeemed_at, o.order_code,
               CASE WHEN v.redeemed_at IS NOT NULL THEN 'REDEEMED'
                    WHEN v.expires_at <= NOW() THEN 'EXPIRED' ELSE 'AVAILABLE' END AS status
        FROM customer_vouchers v LEFT JOIN orders o ON o.id = v.redeemed_order_id
        WHERE v.user_id = :uid
        ORDER BY v.issued_at DESC, v.code LIMIT 100
    """), {"uid": str(user_id)}).mappings().all()
    return {"vouchers": rows}


@router.get("/admin/vouchers/active", dependencies=[Depends(require_admin)])
def active_vouchers(offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
                    db: Session = Depends(get_db)):
    row = db.execute(text("""
        WITH active AS (
            SELECT code, user_id, percent, min_subtotal, max_discount, expires_at
            FROM customer_vouchers WHERE issued_at <= NOW() AND expires_at > NOW() AND redeemed_at IS NULL
        ), page AS (
            SELECT v.code, v.percent, v.min_subtotal, v.max_discount, v.expires_at, u.full_name, u.email
            FROM (SELECT * FROM active ORDER BY expires_at, code LIMIT :limit OFFSET :offset) v
            JOIN users u ON u.id = v.user_id
        )
        SELECT (SELECT COUNT(*) FROM active) AS total,
               COALESCE(json_agg(page ORDER BY expires_at, code), '[]'::json) AS vouchers FROM page
    """), {"limit": limit, "offset": offset}).mappings().one()
    return {**row, "has_more": offset + limit < row["total"]}


@router.post("/admin/vouchers", status_code=201)
def grant_voucher(
    payload: VoucherGrant,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    voucher = db.execute(text("""
        INSERT INTO customer_vouchers (user_id, issuer_id, percent, min_subtotal, max_discount, expires_at)
        SELECT u.id, :issuer, :percent, :min_subtotal, :max_discount, NOW() + make_interval(days => :valid_days)
        FROM users u JOIN roles r ON r.id = u.role_id
        WHERE u.id = :user_id AND u.is_active AND r.role_name = 'USER'
        RETURNING code, percent, min_subtotal, max_discount, expires_at
    """), {**payload.model_dump(), "user_id": str(payload.user_id), "issuer": admin["user_id"]}).mappings().first()
    if voucher is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản khách đang hoạt động.")
    db.commit()
    return voucher


@router.post("/admin/vouchers/bulk", status_code=201)
def grant_all_vouchers(
    payload: VoucherTerms,
    idempotency_key: UUID = Header(...),
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    params = {**payload.model_dump(), "batch": str(idempotency_key), "issuer": admin["user_id"],
              "terms": payload.model_dump_json()}
    inserted = db.execute(text("""
        INSERT INTO voucher_grant_batches (id, issuer_id, terms)
        VALUES (:batch, :issuer, CAST(:terms AS jsonb))
        ON CONFLICT (id) DO NOTHING RETURNING id
    """), params).scalar_one_or_none()
    if inserted is None:
        count = db.execute(text("""
            SELECT recipient_count FROM voucher_grant_batches
            WHERE id = :batch AND issuer_id = :issuer AND terms = CAST(:terms AS jsonb)
        """), params).scalar_one_or_none()
        if count is None:
            raise HTTPException(status_code=409, detail="Mã yêu cầu đã được dùng cho một lần cấp khác.")
        return {"batch_id": idempotency_key, "recipient_count": count}

    count = db.execute(text("""
        WITH granted AS (
            INSERT INTO customer_vouchers
                (user_id, issuer_id, batch_id, percent, min_subtotal, max_discount, expires_at)
            SELECT u.id, :issuer, :batch, :percent, :min_subtotal, :max_discount,
                   NOW() + make_interval(days => :valid_days)
            FROM users u JOIN roles r ON r.id = u.role_id
            WHERE u.is_active AND r.role_name = 'USER'
            RETURNING code
        )
        UPDATE voucher_grant_batches SET recipient_count = (SELECT COUNT(*) FROM granted)
        WHERE id = :batch
        RETURNING recipient_count
    """), params).scalar_one()
    if count == 0:
        raise HTTPException(status_code=409, detail="Chưa có khách hàng đang hoạt động để cấp mã.")
    db.commit()
    return {"batch_id": idempotency_key, "recipient_count": count}
