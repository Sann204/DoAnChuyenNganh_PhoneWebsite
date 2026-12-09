import hashlib
import hmac
import json
import logging
import os
import re
import uuid
from collections import Counter
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Header, Query, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, get_optional_user, require_admin
from app.schemas import (ApproveReturn, CancellationReview, CheckoutItems, OrderCreate, OrderReturnRequest,
                         OrderStatusUpdate, PaymentConfirmation, ReceiveReturn, RecordRefund, RejectReturn, SepayTransfer)
from app.services.hybrid_engine import rec_engine
from app.services.inventory import record_stock_movement
from app.services.vietqr import configured_receiver, payment_details
from app.services.vouchers import issue_loyalty_vouchers, voucher_discount

router = APIRouter(tags=["Orders Management"])


logger = logging.getLogger(__name__)
VIETQR_ORDER_CODE = re.compile(r"(?<![A-Z0-9])ORD[- ]?([A-F0-9]{16})(?![A-Z0-9])", re.IGNORECASE)
ORDER_TRANSITIONS = {
    "PENDING": {"CONFIRMED", "CANCELLED"},
    "CONFIRMED": {"SHIPPING", "CANCELLED"},
    "SHIPPING": {"COMPLETED", "CANCELLED"},
}

RETURN_DETAILS = """
    (SELECT jsonb_build_object(
        'status', r.status, 'reason', r.reason, 'requested_at', r.requested_at, 'review_note', r.review_note,
        'reviewed_at', r.reviewed_at, 'received_at', r.received_at, 'restock', r.restock,
        'refunded_at', r.refunded_at, 'refund_amount', r.refund_amount, 'refund_reference', r.refund_reference
    ) FROM order_returns r WHERE r.order_id = o.id) AS return_request
"""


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


def calculate_deposit(full_total: Decimal, is_preorder: bool) -> Decimal:
    if not is_preorder:
        return Decimal("0")
    return (full_total * Decimal("0.10")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def order_receipt(order):
    is_preorder = bool(order["is_preorder"])
    total_amount = order["total_amount"]
    deposit_amount = order["deposit_amount"] if is_preorder else Decimal("0")
    payable_amount = deposit_amount if is_preorder else total_amount
    return {
        "order_id": order["id"],
        "order_code": order["order_code"],
        "total_amount": total_amount,
        "deposit_amount": deposit_amount,
        "payable_amount": payable_amount,
        "remaining_amount": total_amount - payable_amount,
        "subtotal": order["subtotal"],
        "discount_amount": order["discount_amount"],
        "promo_code": order["promo_code"],
        "status": order["status"],
        "payment_status": order["payment_status"],
        "is_preorder": is_preorder,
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


def price_items(db, quantities, expected_prices, *, lock=False, allow_preorder=False):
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
        is_preorder_item = False
        deduct_stock = True
        if variant["stock_quantity"] < quantity:
            if allow_preorder and variant["stock_quantity"] == 0:
                is_preorder_item = True
                deduct_stock = False
            else:
                raise InsufficientStock(variant)
        subtotal += variant["price"] * quantity
        verified.append({
            "vid": variant["id"],
            "pid": variant["product_id"],
            "price": variant["price"],
            "qty": quantity,
            "stock": variant["stock_quantity"],
            "deduct_stock": deduct_stock,
            "is_preorder": is_preorder_item,
        })
    return subtotal, verified


def order_totals(db, subtotal, code, user_id, *, lock=False, is_preorder=False):
    discount = voucher_discount(db, subtotal, code, user_id, lock=lock)
    total = subtotal - discount
    if total > Decimal("9999999999.99"):
        raise HTTPException(status_code=422, detail="Tổng tiền vượt quá giới hạn cho một đơn")
    deposit = calculate_deposit(total, is_preorder)
    payable = deposit if is_preorder else total
    return {
        "subtotal": subtotal,
        "discount_amount": discount,
        "total_amount": total,
        "deposit_amount": deposit,
        "payable_amount": payable,
        "remaining_amount": total - payable,
        "promo_code": code,
    }


@router.get("/api/v1/orders/payment-options")
def payment_options():
    return {"vietqr_available": configured_receiver() is not None}


@router.post("/api/v1/orders/quote")
def quote_order(
    payload: CheckoutItems,
    customer: dict | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    subtotal, _ = price_items(db, *item_quantities(payload.items), allow_preorder=payload.is_preorder)
    return order_totals(
        db,
        subtotal,
        payload.promo_code,
        customer["user_id"] if customer else None,
        is_preorder=payload.is_preorder,
    )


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
    shipping_address = payload.shipping_address.model_dump(exclude_none=True)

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
                SELECT id, order_code, total_amount, deposit_amount, subtotal, discount_amount, promo_code,
                       status, payment_status, shipping_address, payment_method, is_preorder
                FROM orders WHERE order_code = :code AND user_id = :uid
            """), {"code": order_code, "uid": user_id}).mappings().first()
            if existing:
                saved_items = db.execute(
                    text("SELECT variant_id, quantity, unit_price FROM order_items WHERE order_id = :oid"),
                    {"oid": existing["id"]},
                ).mappings().all()
                existing_due = existing["deposit_amount"] if existing["is_preorder"] else existing["total_amount"]
                if ({item["variant_id"]: item["quantity"] for item in saved_items} != quantities
                        or any(expected_prices.get(item["variant_id"], item["unit_price"]) != item["unit_price"]
                               for item in saved_items)
                        or existing["shipping_address"] != shipping_address
                        or existing["payment_method"] != payload.payment_method
                        or existing["promo_code"] != payload.promo_code
                        or (existing["is_preorder"] and not payload.is_preorder)
                        or (payload.expected_total is not None and existing_due != payload.expected_total)):
                    raise HTTPException(status_code=409, detail="Mã đặt hàng đã được dùng cho giỏ khác")
                finish_attempt(db, attempt_id, "REPLAYED", 201, order_id=existing["id"])
                db.commit()
                return order_receipt(existing)

        subtotal, verified_items = price_items(
            db, quantities, expected_prices, lock=True, allow_preorder=payload.is_preorder
        )
        order_is_preorder = any(item["is_preorder"] for item in verified_items)
        totals = order_totals(
            db, subtotal, payload.promo_code, user_id, lock=True, is_preorder=order_is_preorder
        )
        payable = totals["payable_amount"]
        if payload.expected_total is not None and payable != payload.expected_total:
            raise HTTPException(status_code=409, detail="Tổng tiền đã thay đổi. Vui lòng kiểm tra lại giỏ hàng.")
        receiver = None
        if payload.payment_method == "VIETQR":
            receiver = configured_receiver()
            if not receiver:
                raise HTTPException(status_code=503, detail="Thanh toán VietQR chưa được cấu hình. Vui lòng chọn COD.")
            if not 0 < payable < 500_000_000 or payable != payable.to_integral_value():
                raise HTTPException(status_code=422, detail="Số tiền không phù hợp để thanh toán bằng VietQR.")

        order = db.execute(text("""
            INSERT INTO orders (user_id, order_code, total_amount, deposit_amount, subtotal, discount_amount,
                                promo_code, shipping_address, payment_method, qr_receiver, is_preorder)
            VALUES (:uid, :code, :total_amount, :deposit_amount, :subtotal, :discount_amount, :promo_code,
                    CAST(:addr AS jsonb), :pmethod, CAST(:receiver AS jsonb), :is_preorder)
            RETURNING id, order_code, total_amount, deposit_amount, subtotal, discount_amount, promo_code, status, payment_status, is_preorder
        """), {
            "total_amount": totals["total_amount"],
            "deposit_amount": totals["deposit_amount"],
            "subtotal": totals["subtotal"],
            "discount_amount": totals["discount_amount"],
            "promo_code": totals["promo_code"],
            "uid": user_id, "code": order_code,
            "addr": json.dumps(shipping_address, ensure_ascii=False), "pmethod": payload.payment_method,
            "receiver": json.dumps(receiver, ensure_ascii=False) if receiver else None,
            "is_preorder": order_is_preorder,
        }).mappings().one()
        if payload.promo_code:
            db.execute(text("""
                UPDATE customer_vouchers SET redeemed_at = clock_timestamp(), redeemed_order_id = :oid
                WHERE code = :code AND user_id = :uid
            """), {"oid": order["id"], "code": payload.promo_code, "uid": user_id})
        stock_items = [item for item in verified_items if item["deduct_stock"]]
        if stock_items:
            db.execute(text("""
                UPDATE product_variants SET stock_quantity = stock_quantity - :qty WHERE id = :vid
            """), [{"qty": item["qty"], "vid": item["vid"]} for item in stock_items])
        db.execute(text("""
            INSERT INTO order_items (order_id, variant_id, product_id, unit_price, quantity, is_preorder)
            VALUES (:oid, :vid, :pid, :price, :qty, :is_preorder)
        """), [{
            "oid": order["id"],
            "vid": item["vid"],
            "pid": item["pid"],
            "price": item["price"],
            "qty": item["qty"],
            "is_preorder": item["is_preorder"],
        } for item in verified_items])
        for item in stock_items:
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
    orders = db.execute(text(f"""
        SELECT o.id, o.order_code, o.total_amount, o.deposit_amount, o.subtotal, o.discount_amount, o.promo_code, o.payment_method,
               o.payment_status, o.paid_at, o.status, o.is_preorder, o.shipping_address, o.created_at,
               o.cancellation_id, o.cancellation_status, o.cancellation_requested_at, o.cancellation_reviewed_at,
               {RETURN_DETAILS},
               json_agg(json_build_object(
                   'order_item_id', oi.id,
                   'product_id', oi.product_id,
                   'product_name', p.name,
                   'product_type', p.product_type,
                   'sku', pv.sku,
                   'color', pv.color,
                   'ram_gb', pv.ram_gb,
                   'storage_gb', pv.storage_gb,
                   'unit_price', oi.unit_price,
                   'quantity', oi.quantity,
                   'is_preorder', oi.is_preorder,
                   'reviewed', EXISTS (
                       SELECT 1 FROM reviews rv
                       WHERE rv.user_id = o.user_id AND rv.product_id = oi.product_id
                   )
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
    vietqr_paid: bool = False,
    preorder_only: bool = False,
    cancellation_pending: bool = False,
    returns_open: bool = False,
    limit: int = Query(100, ge=1, le=500),
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    rows = db.execute(text(f"""
        SELECT o.id, o.order_code, o.user_id::text, u.full_name, u.email, u.phone,
               o.total_amount, o.deposit_amount, o.subtotal, o.discount_amount, o.promo_code, o.payment_method,
               o.payment_status, o.paid_at, o.payment_reference, o.status, o.is_preorder, o.shipping_address, o.created_at,
               o.cancellation_id, o.cancellation_status, o.cancellation_requested_at, o.cancellation_reviewed_at,
               {RETURN_DETAILS},
               COALESCE(json_agg(json_build_object(
                   'product_id', oi.product_id,
                   'product_name', p.name,
                   'product_type', p.product_type,
                   'sku', pv.sku,
                   'color', pv.color,
                   'ram_gb', pv.ram_gb,
                   'storage_gb', pv.storage_gb,
                   'unit_price', oi.unit_price,
                   'quantity', oi.quantity,
                   'is_preorder', oi.is_preorder
               )), '[]'::json) AS items
        FROM orders o
        JOIN users u ON o.user_id = u.id
        LEFT JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN products p ON oi.product_id = p.id
        LEFT JOIN product_variants pv ON oi.variant_id = pv.id
        WHERE (CAST(:st AS text) IS NULL OR o.status = :st)
          AND (NOT :vietqr_paid OR (o.payment_method = 'VIETQR' AND o.payment_status = 'PAID'))
          AND (NOT :preorder_only OR o.is_preorder)
          AND (NOT :cancellation_pending OR o.cancellation_status = 'REQUESTED')
          AND (NOT :returns_open OR EXISTS (SELECT 1 FROM order_returns r WHERE r.order_id = o.id
                                             AND r.status IN ('REQUESTED', 'APPROVED', 'RECEIVED')))
        GROUP BY o.id, u.full_name, u.email, u.phone
        ORDER BY o.created_at DESC
        LIMIT :limit
    """), {"st": status_filter or None, "vietqr_paid": vietqr_paid, "preorder_only": preorder_only,
           "cancellation_pending": cancellation_pending, "returns_open": returns_open, "limit": limit}).mappings().all()

    return {"count": len(rows), "orders": rows}


def lock_order(db, order_id, customer_id=None):
    order = db.execute(
        text("""
            SELECT id, user_id::text, order_code, status, payment_method, payment_status, cancellation_id, cancellation_status,
                   is_preorder, deposit_amount, total_amount
            FROM orders WHERE id = :oid FOR UPDATE
        """),
        {"oid": order_id},
    ).mappings().first()
    if not order or (customer_id and order["user_id"] != customer_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng")

    return order


def restore_order_stock(db, order_id, actor_id, reason):
    items = db.execute(text("""
        SELECT variant_id, SUM(quantity) AS quantity
        FROM order_items WHERE order_id = :oid AND NOT is_preorder GROUP BY variant_id ORDER BY variant_id
    """), {"oid": order_id}).mappings()
    for item in items:
        new_stock = db.execute(text("""
            UPDATE product_variants SET stock_quantity = stock_quantity + :qty WHERE id = :vid
            RETURNING stock_quantity
        """), {"qty": item["quantity"], "vid": item["variant_id"]}).scalar_one()
        record_stock_movement(db, item["variant_id"], new_stock - item["quantity"], new_stock,
                              reason, actor_id, order_id)


def change_order_status(db, order, new_status, actor_id):
    order_id = order["id"]
    old_status = order["status"]
    if old_status == new_status:
        return order
    if new_status not in ORDER_TRANSITIONS.get(old_status, set()):
        raise HTTPException(status_code=409, detail="Không thể chuyển đơn sang trạng thái này")

    if order["payment_method"] == "VIETQR":
        if new_status in {"CONFIRMED", "SHIPPING", "COMPLETED"} and order["payment_status"] != "PAID":
            raise HTTPException(status_code=409, detail="Vui lòng đối soát chuyển khoản trước khi xử lý đơn")
        if new_status == "CANCELLED" and order["payment_status"] == "PAID":
            raise HTTPException(status_code=409, detail="Đơn đã thanh toán. Liên hệ cửa hàng để xử lý hoàn tiền.")

    if new_status == "CANCELLED":
        restore_order_stock(db, order_id, actor_id, "ORDER_CANCELLED")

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
        issue_loyalty_vouchers(db, order["user_id"])
        db.execute(text("""
            UPDATE reviews r
            SET order_item_id = picked.order_item_id,
                variant_id = COALESCE(r.variant_id, picked.variant_id)
            FROM (
                SELECT DISTINCT ON (oi.product_id)
                       oi.product_id, oi.id AS order_item_id, oi.variant_id
                FROM order_items oi
                WHERE oi.order_id = :oid
                  AND NOT EXISTS (SELECT 1 FROM reviews r2 WHERE r2.order_item_id = oi.id)
                ORDER BY oi.product_id, oi.id DESC
            ) picked
            WHERE r.user_id = CAST(:uid AS uuid)
              AND r.product_id = picked.product_id
              AND r.order_item_id IS NULL
        """), {"oid": order_id, "uid": order["user_id"]})


@router.post("/api/v1/orders/{order_id}/cancel")
def request_order_cancellation(
    order_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = lock_order(db, order_id, customer_id=current_user["user_id"])
    if order["cancellation_status"] != "REQUESTED":
        if order["status"] != "PENDING":
            raise HTTPException(status_code=409, detail="Chỉ có thể yêu cầu hủy đơn đang chờ xác nhận.")
        if order["payment_method"] == "VIETQR" and order["payment_status"] == "PAID":
            raise HTTPException(status_code=409, detail="Đơn đã thanh toán. Vui lòng liên hệ cửa hàng để xử lý hoàn tiền.")
        request_id = db.execute(text("""
            UPDATE orders SET cancellation_id = gen_random_uuid(), cancellation_status = 'REQUESTED',
                   cancellation_requested_at = NOW(), cancellation_reviewed_at = NULL, cancellation_reviewer = NULL
            WHERE id = :oid RETURNING cancellation_id
        """), {"oid": order_id}).scalar_one()
    else:
        request_id = order["cancellation_id"]
    db.commit()
    return {"order_id": order_id, "new_status": order["status"], "cancellation_id": request_id,
            "cancellation_status": "REQUESTED"}


@router.patch("/api/v1/admin/orders/{order_id}/cancellation")
def review_cancellation(order_id: int, payload: CancellationReview, admin: dict = Depends(require_admin),
                        db: Session = Depends(get_db)):
    order = lock_order(db, order_id)
    if order["cancellation_id"] != payload.request_id:
        raise HTTPException(status_code=409, detail="Yêu cầu hủy đã thay đổi. Vui lòng tải lại đơn hàng.")
    if order["cancellation_status"] != payload.decision:
        if order["cancellation_status"] != "REQUESTED":
            raise HTTPException(status_code=409, detail="Yêu cầu hủy đã được xử lý.")
        if payload.decision == "APPROVED":
            change_order_status(db, order, "CANCELLED", admin["user_id"])
        db.execute(text("""
            UPDATE orders SET cancellation_status = :decision, cancellation_reviewed_at = NOW(),
                   cancellation_reviewer = :admin WHERE id = :oid
        """), {"decision": payload.decision, "admin": admin["user_id"], "oid": order_id})
    db.commit()
    return {"order_id": order_id, "cancellation_status": payload.decision,
            "new_status": "CANCELLED" if payload.decision == "APPROVED" else order["status"]}


@router.post("/api/v1/orders/{order_id}/return")
def request_return(order_id: int, payload: OrderReturnRequest, customer: dict = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    order = lock_order(db, order_id, customer_id=customer["user_id"])
    existing = db.execute(text("SELECT status, reason FROM order_returns WHERE order_id = :oid"),
                          {"oid": order_id}).mappings().first()
    if existing:
        if existing["reason"] != payload.reason:
            raise HTTPException(status_code=409, detail="Đơn hàng đã có yêu cầu trả hàng. Vui lòng xem tiến độ.")
        return {"status": existing["status"]}
    if order["status"] != "COMPLETED" or order["payment_status"] != "PAID":
        raise HTTPException(status_code=409, detail="Chỉ có thể yêu cầu trả hàng cho đơn đã hoàn tất và thanh toán.")
    db.execute(text("INSERT INTO order_returns (order_id, reason) VALUES (:oid, :reason)"),
               {"oid": order_id, "reason": payload.reason})
    db.commit()
    return {"status": "REQUESTED"}


@router.patch("/api/v1/admin/orders/{order_id}/return")
def process_return(order_id: int, payload: ApproveReturn | RejectReturn | ReceiveReturn | RecordRefund,
                   admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    order = lock_order(db, order_id)
    current = db.execute(text("SELECT * FROM order_returns WHERE order_id = :oid"),
                         {"oid": order_id}).mappings().first()
    if not current:
        raise HTTPException(status_code=404, detail="Chưa có yêu cầu trả hàng cho đơn này.")
    params = {"oid": order_id, "admin": admin["user_id"], "status": payload.status}
    if isinstance(payload, RecordRefund):
        deposit_only = order["is_preorder"] and order["payment_method"] == "VIETQR" and not payload.balance_collected
        params.update(amount=order["deposit_amount"] if deposit_only else order["total_amount"],
                      reference=payload.reference)
    if current["status"] == payload.status:
        if ((isinstance(payload, RecordRefund) and
             (current["refund_reference"] != payload.reference or current["refund_amount"] != params["amount"])) or
            (isinstance(payload, ReceiveReturn) and current["restock"] != payload.restock) or
            (isinstance(payload, RejectReturn) and current["review_note"] != payload.note)):
            raise HTTPException(status_code=409, detail="Bước này đã được ghi nhận với thông tin khác.")
        return {"status": current["status"]}
    previous = {"APPROVED": "REQUESTED", "REJECTED": "REQUESTED", "RECEIVED": "APPROVED", "REFUNDED": "RECEIVED"}
    if current["status"] != previous[payload.status] or order["status"] != "COMPLETED":
        raise HTTPException(status_code=409, detail="Tiến độ trả hàng đã thay đổi. Vui lòng kiểm tra lại đơn.")
    if isinstance(payload, (ApproveReturn, RejectReturn)):
        db.execute(text("""
            UPDATE order_returns SET status = :status, reviewed_at = NOW(), reviewed_by = :admin, review_note = :note
            WHERE order_id = :oid
        """), {**params, "note": payload.note if isinstance(payload, RejectReturn) else None})
    elif isinstance(payload, ReceiveReturn):
        if payload.restock:
            restore_order_stock(db, order_id, admin["user_id"], "ORDER_RETURNED")
        db.execute(text("""
            UPDATE order_returns SET status = :status, received_at = NOW(), received_by = :admin, restock = :restock
            WHERE order_id = :oid
        """), {**params, "restock": payload.restock})
    else:
        try:
            db.execute(text("""
                UPDATE order_returns SET status = :status, refunded_at = NOW(), refunded_by = :admin,
                       refund_amount = :amount, refund_reference = :reference WHERE order_id = :oid
            """), params)
        except IntegrityError as error:
            db.rollback()
            if getattr(getattr(error.orig, "diag", None), "constraint_name", None) != "order_returns_refund_reference_key":
                raise
            raise HTTPException(status_code=409, detail="Mã giao dịch hoặc số phiếu này đã ghi cho đơn khác.")
        # Serialize device selection with another return or a newly completed order for this customer.
        db.execute(text("SELECT id FROM users WHERE id = :uid FOR UPDATE"), {"uid": order["user_id"]})
        db.execute(text("UPDATE orders SET status = 'RETURNED', payment_status = 'REFUNDED' WHERE id = :oid"), params)
        db.execute(text("""
            UPDATE users SET current_device_id = (
                SELECT oi.product_id FROM orders o JOIN order_items oi ON oi.order_id = o.id
                JOIN products p ON p.id = oi.product_id
                WHERE o.user_id = :uid AND o.status = 'COMPLETED' AND p.product_type = 'PHONE'
                ORDER BY COALESCE(o.completed_at, o.created_at) DESC, o.id DESC, oi.unit_price DESC, oi.id LIMIT 1
            ) WHERE id = :uid AND current_device_id IN (SELECT product_id FROM order_items WHERE order_id = :oid)
        """), {"uid": order["user_id"], "oid": order_id})
    db.commit()
    return {"status": payload.status}


@router.patch("/api/v1/admin/orders/{order_id}/status")
def admin_update_order_status(
    order_id: int,
    payload: OrderStatusUpdate,
    background_tasks: BackgroundTasks,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = lock_order(db, order_id)
    if order["cancellation_status"] == "REQUESTED":
        raise HTTPException(status_code=409, detail="Vui lòng xét duyệt yêu cầu hủy trước khi xử lý đơn.")
    change_order_status(db, order, payload.status, admin["user_id"])
    db.commit()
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
    status_only: bool = False,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.execute(text("""
        SELECT order_code, total_amount, deposit_amount, is_preorder, payment_status, paid_at, status, qr_receiver FROM orders
        WHERE id = :oid AND user_id = :uid AND payment_method = 'VIETQR'
    """), {"oid": order_id, "uid": current_user["user_id"]}).mappings().first()
    if not order or not order["qr_receiver"] or (order["status"] in {"CANCELLED", "RETURNED"} and not status_only):
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin thanh toán của đơn")
    due_amount = order["deposit_amount"] if order["is_preorder"] else order["total_amount"]
    payment_status = {
        "payment_status": order["payment_status"],
        "order_status": order["status"],
        "paid_at": order["paid_at"],
        "is_preorder": bool(order["is_preorder"]),
        "total_amount": order["total_amount"],
        "deposit_amount": order["deposit_amount"],
    }
    if status_only or order["payment_status"] == "PAID":
        return payment_status
    return {
        **payment_status,
        **payment_details(order["qr_receiver"], order["order_code"], due_amount),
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
    if order["status"] in {"CANCELLED", "RETURNED"} or (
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


@router.post("/api/v1/payments/sepay/webhook")
def reconcile_sepay_transfer(
    payload: SepayTransfer,
    authorization: str = Header(""),
    db: Session = Depends(get_db),
):
    api_key = os.getenv("SEPAY_WEBHOOK_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=404, detail="Chưa cấu hình đối soát tự động")
    scheme, _, supplied_key = authorization.partition(" ")
    if scheme.lower() != "apikey" or not hmac.compare_digest(supplied_key.encode(), api_key.encode()):
        raise HTTPException(status_code=401, detail="Webhook chưa được xác thực")

    references = {f"ORD-{suffix.upper()}" for suffix in
                  VIETQR_ORDER_CODE.findall(f"{payload.code or ''} {payload.content}")}
    if payload.transferType != "in" or payload.gateway.upper() != "BIDV" or len(references) != 1:
        return {"success": True}

    # An UPDATE locks the same order row used by manual reconciliation and cancellation.
    try:
        db.execute(text("""
            UPDATE orders SET payment_status = 'PAID', paid_at = NOW(),
                payment_reference = :bank_reference, sepay_transaction_id = :event_id
            WHERE order_code = :code AND payment_method = 'VIETQR'
              AND payment_status = 'UNPAID' AND status <> 'CANCELLED'
              AND qr_receiver ->> 'bank_bin' = '970418'
              AND qr_receiver ->> 'account_number' = :destination
              AND (CASE WHEN is_preorder THEN deposit_amount ELSE total_amount END) = :amount
        """), {
            "code": references.pop(), "destination": payload.subAccount or payload.accountNumber,
            "amount": payload.transferAmount, "bank_reference": payload.referenceCode, "event_id": payload.id,
        })
        db.commit()
    except IntegrityError as failure:
        db.rollback()
        constraint = getattr(getattr(failure.orig, "diag", None), "constraint_name", None)
        if constraint not in {"orders_qr_reference_unique", "orders_sepay_transaction_unique"}:
            raise
    return {"success": True}
