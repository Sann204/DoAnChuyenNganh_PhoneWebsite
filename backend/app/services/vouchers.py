from decimal import Decimal, ROUND_DOWN

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def issue_loyalty_vouchers(db: Session, user_id: str):
    # Serialize spending checks for concurrent completions by the same customer.
    customer = db.execute(text("""
        SELECT u.id
        FROM users u JOIN roles r ON r.id = u.role_id
        WHERE u.id = :uid AND u.is_active AND r.role_name = 'USER'
        FOR NO KEY UPDATE OF u
    """), {"uid": user_id}).scalar_one_or_none()
    if customer is None:
        return
    db.execute(text("""
        INSERT INTO customer_vouchers (user_id, spending_threshold, percent, min_subtotal, max_discount, expires_at)
        SELECT :uid, t.spending_threshold, t.percent, t.min_subtotal, t.max_discount, NOW() + interval '90 days'
        FROM loyalty_voucher_tiers t
        WHERE t.spending_threshold <= (
            SELECT COALESCE(SUM(total_amount), 0) FROM orders
            WHERE user_id = :uid AND status = 'COMPLETED'
        )
        ON CONFLICT (user_id, spending_threshold) DO NOTHING
    """), {"uid": user_id})


def voucher_discount(db: Session, subtotal: Decimal, code: str | None, user_id: str | None, *, lock=False):
    if not code:
        return Decimal("0")
    if user_id is None:
        raise HTTPException(status_code=401, detail="Đăng nhập để dùng mã giảm giá của bạn.")
    row = db.execute(text("""
        SELECT percent, min_subtotal, max_discount, expires_at, redeemed_at
        FROM customer_vouchers WHERE code = :code AND user_id = :uid
    """ + (" FOR UPDATE" if lock else "")), {"code": code, "uid": user_id}).mappings().first()
    if row is None or row["redeemed_at"] is not None:
        raise HTTPException(status_code=422, detail="Mã giảm giá không khả dụng hoặc đã được sử dụng.")
    if db.execute(text("SELECT clock_timestamp() >= :expires_at"), {"expires_at": row["expires_at"]}).scalar_one():
        raise HTTPException(status_code=422, detail="Mã giảm giá đã hết hạn.")
    if subtotal < row["min_subtotal"]:
        minimum = f"{int(row['min_subtotal']):,}".replace(",", ".")
        raise HTTPException(status_code=422, detail=f"Mã giảm giá áp dụng cho đơn từ {minimum} ₫.")
    return min(row["max_discount"], (subtotal * row["percent"] / 100).quantize(Decimal("1"), rounding=ROUND_DOWN))
