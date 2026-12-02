import hashlib
import json
import logging
import uuid
from collections import Counter
from decimal import Decimal, ROUND_DOWN
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Header, Query, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.schemas import CheckoutItems, OrderCreate, OrderStatusUpdate, PaymentConfirmation
from app.services.hybrid_engine import rec_engine
from app.services.inventory import record_stock_movement
from app.services.vietqr import configured_receiver, payment_details

router = APIRouter(tags=["Orders Management"])


logger = logging.getLogger(__name__)
ORDER_TRANSITIONS = {
    "PENDING": {"CONFIRMED", "CANCELLED"},
    "CONFIRMED": {"SHIPPING", "CANCELLED"},
    "SHIPPING": {"COMPLETED", "CANCELLED"},
}


class InsufficientStock(HTTPException):
    def __init__(self, variant):
        self.variant_id = variant["id"]
        self.available = variant["stock_quantity"]
        super().__init__(
            status_code=409,
            detail=f"Phiên bản {variant['sku']} chỉ còn {self.available} sản phẩm. Vui lòng cập nhật giỏ hàng.",
        )


def finish_attempt(db, attempt_id, outcome, http_status, *, order_id=None, conflict=None):
    db.execute(text("""
        UPDATE checkout_attempts SET outcome = :outcome, order_id = :oid,
            unavailable_variant_id = :vid, available_quantity = :available,
            http_status = :http_status, resolved_at = clock_timestamp()
        WHERE id = :attempt
    """), {"attempt": attempt_id, "outcome": outcome, "oid": order_id,
           "vid": conflict.variant_id if conflict else None,
           "available": conflict.available if conflict else None, "http_status": http_status})


def order_receipt(order):
    return {
        "order_id": order["id"],
        "order_code": order["order_code"],
        "total_amount": order["total_amount"],
        "subtotal": order["subtotal"],
        "discount_amount": order["discount_amount"],
        "promo_code": order["promo_code"],
        "status": order["status"],
        "payment_status": order["payment_status"],
    }


def item_quantities(items):
    quantities = Counter()
    expected_prices = {}
    for item in items:
        quantities[item.variant_id] += item.quantity
        if item.expected_unit_price is not None:
            if expected_prices.setdefault(item.variant_id, item.expected_unit_price) != item.expected_unit_price:
                raise HTTPException(status_code=422, detail="Phiên bản có nhiều mức giá khác nhau")
    if max(quantities.values()) > 20:
        raise HTTPException(status_code=422, detail="Mỗi phiên bản được đặt tối đa 20 sản phẩm")
    return quantities, expected_prices


def price_items(db, quantities, expected_prices, *, lock=False):
    variant_lock = "FOR UPDATE OF pv" if lock else ""
    subtotal = Decimal("0")
    verified = []
    for variant_id, quantity in sorted(quantities.items()):
        variant = db.execute(text(f"""
            SELECT pv.id, pv.product_id, pv.sku, pv.price, pv.stock_quantity
            FROM product_variants pv JOIN products p ON p.id = pv.product_id
            WHERE pv.id = :vid AND p.is_active
            {variant_lock}
        """), {"vid": variant_id}).mappings().first()
        if not variant:
            raise HTTPException(status_code=404, detail="Phiên bản này đã ngừng bán")
        if expected_prices.get(variant_id, variant["price"]) != variant["price"]:
            raise HTTPException(status_code=409, detail=f"Giá của {variant['sku']} đã thay đổi. Vui lòng cập nhật giỏ hàng.")
        if variant["stock_quantity"] < quantity:
            raise InsufficientStock(variant)
        subtotal += variant["price"] * quantity
        verified.append({"vid": variant["id"], "pid": variant["product_id"], "price": variant["price"], "qty": quantity, "stock": variant["stock_quantity"]})
    return subtotal, verified


def order_totals(db, subtotal, code):
    discount = Decimal("0")
    if code:
        promo = db.execute(text("""
            SELECT percent, min_subtotal, max_discount FROM promotions WHERE code = :code AND is_active
        """), {"code": code}).mappings().first()
        if not promo:
            raise HTTPException(status_code=422, detail="Mã giảm giá không hợp lệ hoặc đã hết hiệu lực")
        if subtotal < promo["min_subtotal"]:
            minimum = f"{int(promo['min_subtotal']):,}".replace(",", ".")
            raise HTTPException(status_code=422, detail=f"Mã {code} áp dụng cho đơn từ {minimum} ₫")
        discount = min(promo["max_discount"], (subtotal * promo["percent"] / 100).quantize(Decimal("1"), rounding=ROUND_DOWN))
    total = subtotal - discount
    if total > Decimal("9999999999.99"):
        raise HTTPException(status_code=422, detail="Tổng tiền vượt quá giới hạn cho một đơn")
    return {"subtotal": subtotal, "discount_amount": discount, "total_amount": total, "promo_code": code}


@router.get("/api/v1/orders/payment-options")
def payment_options():
    return {"vietqr_available": configured_receiver() is not None}


@router.post("/api/v1/orders/quote")
def quote_order(payload: CheckoutItems, db: Session = Depends(get_db)):
    subtotal, _ = price_items(db, *item_quantities(payload.items))
    return order_totals(db, subtotal, payload.promo_code)


@router.post("/api/v1/orders", status_code=status.HTTP_201_CREATED)
def create_order(
    payload: OrderCreate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
    idempotency_key: uuid.UUID | None = Header(None),
):
    user_id = current_user["user_id"]
    checkout_id = idempotency_key or uuid.uuid4()
    fingerprint = hashlib.sha256(f"{user_id}:{checkout_id}".encode()).hexdigest()
    order_code = f"ORD-{fingerprint[:16].upper()}"
    shipping_address = payload.shipping_address.model_dump()

    attempt_id = db.execute(text("""
        INSERT INTO checkout_attempts (user_id, session_id, request_key, items)
        VALUES (:uid, :session, :key, CAST(:items AS jsonb)) RETURNING id
    """), {
        "uid": user_id, "session": payload.session_id, "key": checkout_id,
        "items": json.dumps([{"variant_id": item.variant_id, "quantity": item.quantity} for item in payload.items]),
    }).scalar_one()
    db.commit()

    try:
        quantities, expected_prices = item_quantities(payload.items)
        if idempotency_key:
            db.execute(
                text("SELECT pg_advisory_xact_lock(hashtext(:code))"),
                {"code": order_code},
            )
            existing = db.execute(text("""
                SELECT id, order_code, total_amount, subtotal, discount_amount, promo_code,
                       status, payment_status, shipping_address, payment_method
                FROM orders WHERE order_code = :code AND user_id = :uid
            """), {"code": order_code, "uid": user_id}).mappings().first()
            if existing:
                saved_items = db.execute(
                    text("SELECT variant_id, quantity, unit_price FROM order_items WHERE order_id = :oid"),
                    {"oid": existing["id"]},
                ).mappings().all()
                if ({item["variant_id"]: item["quantity"] for item in saved_items} != quantities
                        or any(expected_prices.get(item["variant_id"], item["unit_price"]) != item["unit_price"]
                               for item in saved_items)
                        or existing["shipping_address"] != shipping_address
                        or existing["payment_method"] != payload.payment_method
                        or existing["promo_code"] != payload.promo_code
                        or (payload.expected_total is not None and existing["total_amount"] != payload.expected_total)):
                    raise HTTPException(status_code=409, detail="Mã đặt hàng đã được dùng cho giỏ khác")
                finish_attempt(db, attempt_id, "REPLAYED", 201, order_id=existing["id"])
                db.commit()
                return order_receipt(existing)

        subtotal, verified_items = price_items(db, quantities, expected_prices, lock=True)
        totals = order_totals(db, subtotal, payload.promo_code)
        total = totals["total_amount"]
        if payload.expected_total is not None and total != payload.expected_total:
            raise HTTPException(status_code=409, detail="Tổng tiền đã thay đổi. Vui lòng kiểm tra lại giỏ hàng.")
        receiver = None
        if payload.payment_method == "VIETQR":
            receiver = configured_receiver()
            if not receiver:
                raise HTTPException(status_code=503, detail="Thanh toán VietQR chưa được cấu hình. Vui lòng chọn COD.")
            if not 0 < total < 500_000_000 or total != total.to_integral_value():
                raise HTTPException(status_code=422, detail="Số tiền không phù hợp để thanh toán bằng VietQR.")

        order = db.execute(text("""
            INSERT INTO orders (user_id, order_code, total_amount, subtotal, discount_amount,
                                promo_code, shipping_address, payment_method, qr_receiver)
            VALUES (:uid, :code, :total_amount, :subtotal, :discount_amount, :promo_code,
                    CAST(:addr AS jsonb), :pmethod, CAST(:receiver AS jsonb))
            RETURNING id, order_code, total_amount, subtotal, discount_amount, promo_code, status, payment_status
        """), {
            **totals, "uid": user_id, "code": order_code,
            "addr": json.dumps(shipping_address, ensure_ascii=False), "pmethod": payload.payment_method,
            "receiver": json.dumps(receiver, ensure_ascii=False) if receiver else None,
        }).mappings().one()
        db.execute(text("""
            UPDATE product_variants SET stock_quantity = stock_quantity - :qty WHERE id = :vid
        """), [{"qty": item["qty"], "vid": item["vid"]} for item in verified_items])
        db.execute(text("""
            INSERT INTO order_items (order_id, variant_id, product_id, unit_price, quantity)
            VALUES (:oid, :vid, :pid, :price, :qty)
        """), [{"oid": order["id"], **item} for item in verified_items])
        for item in verified_items:
            record_stock_movement(db, item["vid"], item["stock"], item["stock"] - item["qty"],
                                  "ORDER_PLACED", user_id, order["id"])
        finish_attempt(db, attempt_id, "ORDERED", 201, order_id=order["id"])
        db.commit()
        return order_receipt(order)
    except HTTPException as error:
        db.rollback()
        if isinstance(error, InsufficientStock):
            finish_attempt(db, attempt_id, "OUT_OF_STOCK", 409, conflict=error)
        else:
            finish_attempt(db, attempt_id, "REJECTED", error.status_code)
        db.commit()
        raise
    except Exception:
        db.rollback()
        logger.exception("Could not create order")
        try:
            finish_attempt(db, attempt_id, "ERROR", 500)
            db.commit()
        except Exception:
            db.rollback()
            logger.exception("Could not resolve checkout attempt %s", attempt_id)
        raise HTTPException(status_code=500, detail="Không thể đặt hàng lúc này. Vui lòng thử lại.")


@router.get("/api/v1/orders/me")
def get_my_orders(
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    orders = db.execute(text("""
        SELECT o.id, o.order_code, o.total_amount, o.subtotal, o.discount_amount, o.promo_code, o.payment_method,
               o.payment_status, o.status, o.shipping_address, o.created_at,
               json_agg(json_build_object(
                   'product_id', oi.product_id,
                   'product_name', p.name,
                   'product_type', p.product_type,
                   'sku', pv.sku,
                   'color', pv.color,
                   'storage_gb', pv.storage_gb,
                   'unit_price', oi.unit_price,
                   'quantity', oi.quantity
               )) AS items
        FROM orders o
        JOIN order_items oi ON o.id = oi.order_id
        JOIN products p ON oi.product_id = p.id
        JOIN product_variants pv ON oi.variant_id = pv.id
        WHERE o.user_id = :uid
        GROUP BY o.id
        ORDER BY o.created_at DESC
    """), {"uid": current_user["user_id"]}).mappings().all()

    return {"user_id": current_user["user_id"], "orders": orders}


@router.get("/api/v1/admin/orders")
def admin_list_orders(
    status_filter: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    where_clause = "WHERE o.status = :st" if status_filter else ""
    params = {"st": status_filter, "limit": limit} if status_filter else {"limit": limit}

    rows = db.execute(text(f"""
        SELECT o.id, o.order_code, o.user_id::text, u.full_name, u.email, u.phone,
               o.total_amount, o.subtotal, o.discount_amount, o.promo_code, o.payment_method,
               o.payment_status, o.payment_reference, o.status, o.shipping_address, o.created_at,
               COALESCE(json_agg(json_build_object(
                   'product_id', oi.product_id,
                   'product_name', p.name,
                   'product_type', p.product_type,
                   'sku', pv.sku,
                   'color', pv.color,
                   'storage_gb', pv.storage_gb,
                   'unit_price', oi.unit_price,
                   'quantity', oi.quantity
               )), '[]'::json) AS items
        FROM orders o
        JOIN users u ON o.user_id = u.id
        LEFT JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN products p ON oi.product_id = p.id
        LEFT JOIN product_variants pv ON oi.variant_id = pv.id
        {where_clause}
        GROUP BY o.id, u.full_name, u.email, u.phone
        ORDER BY o.created_at DESC
        LIMIT :limit
    """), params).mappings().all()

    return {"count": len(rows), "orders": rows}


def change_order_status(db, order_id, new_status, customer_id=None, actor_id=None):
    order = db.execute(
        text("""
            SELECT id, user_id::text, order_code, status, payment_method, payment_status
            FROM orders WHERE id = :oid FOR UPDATE
        """),
        {"oid": order_id},
    ).mappings().first()
    if not order or (customer_id and order["user_id"] != customer_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")

    old_status = order["status"]
    if old_status == new_status:
        return order
    if new_status not in ORDER_TRANSITIONS.get(old_status, set()) or (customer_id and old_status != "PENDING"):
        raise HTTPException(status_code=409, detail="Không thể chuyển đơn sang trạng thái này")

    if order["payment_method"] == "VIETQR":
        if new_status in {"CONFIRMED", "SHIPPING", "COMPLETED"} and order["payment_status"] != "PAID":
            raise HTTPException(status_code=409, detail="Vui lòng đối soát chuyển khoản trước khi xử lý đơn")
        if new_status == "CANCELLED" and order["payment_status"] == "PAID":
            raise HTTPException(status_code=409, detail="Đơn đã thanh toán. Liên hệ cửa hàng để xử lý hoàn tiền.")

    if new_status == "CANCELLED":
        items = db.execute(text("""
            SELECT variant_id, SUM(quantity) AS quantity
            FROM order_items WHERE order_id = :oid GROUP BY variant_id ORDER BY variant_id
        """), {"oid": order_id}).mappings()
        for item in items:
            new_stock = db.execute(text("""
                UPDATE product_variants SET stock_quantity = stock_quantity + :qty WHERE id = :vid
                RETURNING stock_quantity
            """), {"qty": item["quantity"], "vid": item["variant_id"]}).scalar_one()
            record_stock_movement(db, item["variant_id"], new_stock - item["quantity"], new_stock,
                                  "ORDER_CANCELLED", actor_id or customer_id, order_id)

    db.execute(text("UPDATE orders SET status = :st WHERE id = :oid"), {"st": new_status, "oid": order_id})

    if new_status == "COMPLETED":
        db.execute(text("UPDATE orders SET completed_at = NOW() WHERE id = :oid"), {"oid": order_id})
        if order["payment_method"] == "COD":
            db.execute(text("UPDATE orders SET payment_status = 'PAID', paid_at = NOW() WHERE id = :oid"), {"oid": order_id})
        db.execute(text("""
            INSERT INTO user_behavior_logs
                (user_id, session_id, product_id, event_type, base_weight, event_metadata)
            SELECT DISTINCT CAST(:uid AS uuid), CAST(:sid AS varchar), oi.product_id,
                   'PURCHASE', 5.0, CAST(:meta AS jsonb)
            FROM order_items oi WHERE oi.order_id = :oid AND NOT EXISTS (
                SELECT 1 FROM user_behavior_logs l
                WHERE l.user_id = :uid AND l.product_id = oi.product_id
                  AND l.event_type = 'PURCHASE' AND l.event_metadata ->> 'order_id' = :order_text
            )
        """), {
            "uid": order["user_id"], "sid": f"order_{order_id}", "oid": order_id,
            "meta": json.dumps({"order_id": order_id, "order_code": order["order_code"]}),
            "order_text": str(order_id),
        })

    db.commit()
    return order


@router.post("/api/v1/orders/{order_id}/cancel")
def cancel_my_order(
    order_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    change_order_status(db, order_id, "CANCELLED", customer_id=current_user["user_id"])
    return {"order_id": order_id, "new_status": "CANCELLED"}


@router.patch("/api/v1/admin/orders/{order_id}/status")
def admin_update_order_status(
    order_id: int,
    payload: OrderStatusUpdate,
    background_tasks: BackgroundTasks,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = change_order_status(db, order_id, payload.status, actor_id=admin["user_id"])
    if payload.status == "COMPLETED" and order["status"] != payload.status:
        background_tasks.add_task(rec_engine.sync_time_decay_affinity, order["user_id"])
        background_tasks.add_task(rec_engine.recommend_for_user, order["user_id"], 50)

    return {
        "order_id": order_id,
        "old_status": order["status"],
        "new_status": payload.status,
        "updated_by_admin": admin["user_id"],
    }


@router.get("/api/v1/orders/{order_id}/payment")
def get_order_payment(
    order_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.execute(text("""
        SELECT order_code, total_amount, payment_status, qr_receiver FROM orders
        WHERE id = :oid AND user_id = :uid AND payment_method = 'VIETQR' AND status <> 'CANCELLED'
    """), {"oid": order_id, "uid": current_user["user_id"]}).mappings().first()
    if not order or not order["qr_receiver"]:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin thanh toán của đơn")
    if order["payment_status"] == "PAID":
        return {"payment_status": "PAID"}
    return {
        "payment_status": "UNPAID",
        **payment_details(order["qr_receiver"], order["order_code"], order["total_amount"]),
    }


@router.patch("/api/v1/admin/orders/{order_id}/payment")
def confirm_order_payment(
    order_id: int,
    payload: PaymentConfirmation,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = db.execute(text("""
        SELECT id, payment_status, payment_reference, status FROM orders
        WHERE id = :oid AND payment_method = 'VIETQR' FOR UPDATE
    """), {"oid": order_id}).mappings().first()
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn VietQR")
    if order["status"] == "CANCELLED" or (
        order["payment_status"] == "PAID" and order["payment_reference"] != payload.reference
    ):
        raise HTTPException(status_code=409, detail="Không thể xác nhận giao dịch cho đơn này")
    if order["payment_status"] == "UNPAID":
        try:
            db.execute(text("""
                UPDATE orders SET payment_status = 'PAID', paid_at = NOW(), payment_reference = :reference
                WHERE id = :oid
            """), {"oid": order_id, "reference": payload.reference})
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(status_code=409, detail="Mã giao dịch đã được dùng để đối soát một đơn khác")
    return {"order_id": order_id, "payment_status": "PAID"}
