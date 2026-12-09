from collections import defaultdict
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, get_optional_user, require_admin
from app.schemas import (
    ProductCommentCreate,
    ProductCommentUpdate,
    ReviewCreate,
    ReviewUpdate,
)

router = APIRouter(prefix="/api/v1", tags=["Product Reviews & Comments"])

REVIEW_SELECT_SQL = """
    SELECT rv.id, rv.product_id, rv.user_id::text AS user_id,
           rv.order_item_id, rv.variant_id,
           rv.rating, rv.comment, rv.created_at, rv.updated_at,
           (rv.updated_at > rv.created_at) AS is_edited,
           (rv.order_item_id IS NOT NULL) AS verified_purchase,
           u.full_name AS author_name,
           rl.role_name AS author_role,
           CASE
               WHEN pv.id IS NULL THEN NULL
               WHEN pv.storage_gb IS NOT NULL THEN pv.color || ' • ' || pv.storage_gb || 'GB'
               ELSE pv.color
           END AS variant_label
    FROM reviews rv
    JOIN users u ON u.id = rv.user_id
    JOIN roles rl ON rl.id = u.role_id
    LEFT JOIN order_items oi ON oi.id = rv.order_item_id
    LEFT JOIN product_variants pv ON pv.id = COALESCE(oi.variant_id, rv.variant_id)
"""


def _ensure_product(db: Session, product_id: int, *, allow_inactive: bool = False, lock: bool = False):
    active_filter = "" if allow_inactive else "AND is_active = TRUE"
    lock_clause = "FOR UPDATE" if lock else ""
    product = db.execute(
        text(f"SELECT id, name, is_active FROM products WHERE id = :pid {active_filter} {lock_clause}"),
        {"pid": product_id},
    ).mappings().first()
    if not product:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")
    return product


def _validate_variant_for_product(db: Session, product_id: int, variant_id: Optional[int]):
    if variant_id is None:
        return None
    found = db.execute(
        text("SELECT id FROM product_variants WHERE id = :vid AND product_id = :pid"),
        {"vid": variant_id, "pid": product_id},
    ).scalar_one_or_none()
    if found is None:
        raise HTTPException(status_code=422, detail="Phiên bản không thuộc sản phẩm này")
    return int(found)


def _find_available_completed_order_item(db: Session, user_id: str, product_id: int):
    return db.execute(text("""
        SELECT oi.id AS order_item_id, oi.variant_id
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.user_id = CAST(:uid AS uuid)
          AND o.status = 'COMPLETED'
          AND oi.product_id = :pid
          AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.order_item_id = oi.id)
        ORDER BY o.completed_at DESC NULLS LAST, o.created_at DESC, oi.id DESC
        LIMIT 1
    """), {"uid": user_id, "pid": product_id}).mappings().first()


def _has_completed_purchase(db: Session, user_id: str, product_id: int) -> bool:
    return bool(db.execute(text("""
        SELECT 1
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.user_id = CAST(:uid AS uuid)
          AND o.status = 'COMPLETED'
          AND oi.product_id = :pid
        LIMIT 1
    """), {"uid": user_id, "pid": product_id}).scalar_one_or_none())


def _recompute_product_rating(db: Session, product_id: int) -> dict:
    stats = db.execute(text("""
        UPDATE products
        SET review_count = sub.cnt,
            avg_rating = sub.avg_r
        FROM (
            SELECT COUNT(*)::int AS cnt,
                   COALESCE(ROUND(AVG(rating)::numeric, 1)::float, 0.0) AS avg_r
            FROM reviews
            WHERE product_id = :pid
        ) sub
        WHERE id = :pid
        RETURNING avg_rating, review_count
    """), {"pid": product_id}).mappings().one()
    return {
        "avg_rating": float(stats["avg_rating"]),
        "review_count": int(stats["review_count"]),
    }


def _serialize_reply(row, current_user_id: Optional[str]) -> dict:
    return {
        "id": row["id"],
        "product_id": row["product_id"],
        "user_id": row["user_id"],
        "author_name": row["author_name"],
        "author_role": row["author_role"],
        "content": row["content"],
        "verified_buyer": bool(row["verified_buyer"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "is_edited": bool(row["is_edited"]),
        "is_owner": current_user_id is not None and row["user_id"] == current_user_id,
    }


def _fetch_replies_map(
    db: Session,
    *,
    review_ids: Optional[list[int]] = None,
    parent_ids: Optional[list[int]] = None,
    current_user_id: Optional[str] = None,
) -> dict[int, list[dict]]:
    grouped: dict[int, list[dict]] = defaultdict(list)
    if review_ids:
        target_col, target_ids = "review_id", review_ids
    elif parent_ids:
        target_col, target_ids = "parent_id", parent_ids
    else:
        return grouped

    rows = db.execute(text(f"""
        SELECT c.id, c.product_id, c.{target_col} AS target_id, c.user_id::text AS user_id,
               u.full_name AS author_name, rl.role_name AS author_role,
               c.content, c.created_at, c.updated_at,
               (c.updated_at > c.created_at) AS is_edited,
               EXISTS (
                   SELECT 1 FROM order_items oi
                   JOIN orders o ON o.id = oi.order_id
                   WHERE o.user_id = c.user_id AND o.status = 'COMPLETED' AND oi.product_id = c.product_id
               ) AS verified_buyer
        FROM product_comments c
        JOIN users u ON u.id = c.user_id
        JOIN roles rl ON rl.id = u.role_id
        WHERE c.{target_col} = ANY(:ids)
        ORDER BY c.created_at ASC, c.id ASC
    """), {"ids": target_ids}).mappings().all()
    for row in rows:
        grouped[row["target_id"]].append(_serialize_reply(row, current_user_id))
    return grouped


def _load_single_comment(db: Session, comment_id: int, current_user_id: Optional[str]) -> dict:
    row = db.execute(text("""
        SELECT c.id, c.product_id, c.parent_id, c.review_id, c.user_id::text AS user_id,
               u.full_name AS author_name, rl.role_name AS author_role,
               c.content, c.created_at, c.updated_at,
               (c.updated_at > c.created_at) AS is_edited,
               EXISTS (
                   SELECT 1 FROM order_items oi
                   JOIN orders o ON o.id = oi.order_id
                   WHERE o.user_id = c.user_id AND o.status = 'COMPLETED' AND oi.product_id = c.product_id
               ) AS verified_buyer
        FROM product_comments c
        JOIN users u ON u.id = c.user_id
        JOIN roles rl ON rl.id = u.role_id
        WHERE c.id = :cid
    """), {"cid": comment_id}).mappings().one()
    result = {
        **_serialize_reply(row, current_user_id),
        "parent_id": row["parent_id"],
        "review_id": row["review_id"],
    }
    if row["parent_id"] is None and row["review_id"] is None:
        result["replies"] = []
    return result


def _serialize_review(row, replies: list[dict], current_user_id: Optional[str], *, include_admin_fields: bool = False) -> dict:
    item = {
        "id": row["id"],
        "product_id": row["product_id"],
        "user_id": row["user_id"],
        "author_name": row["author_name"],
        "author_role": row["author_role"],
        "rating": int(row["rating"]),
        "comment": row["comment"],
        "variant_id": row["variant_id"],
        "variant_label": row["variant_label"],
        "verified_purchase": bool(row["verified_purchase"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "is_edited": bool(row["is_edited"]),
        "is_owner": current_user_id is not None and row["user_id"] == current_user_id,
        "replies": replies,
    }
    if include_admin_fields:
        item["author_email"] = row["author_email"]
        item["product_name"] = row["product_name"]
        item["product_is_active"] = bool(row["product_is_active"])
    return item


def _load_single_review(db: Session, review_id: int, current_user_id: Optional[str]) -> dict:
    row = db.execute(
        text(f"{REVIEW_SELECT_SQL} WHERE rv.id = :rid"),
        {"rid": review_id},
    ).mappings().one()
    replies_map = _fetch_replies_map(db, review_ids=[review_id], current_user_id=current_user_id)
    return _serialize_review(row, replies_map.get(review_id, []), current_user_id)


@router.get("/products/{product_id}/reviews")
def list_product_reviews(
    product_id: int,
    rating: Optional[int] = Query(None, ge=1, le=5),
    verified_only: bool = False,
    sort_by: Literal["newest", "highest", "lowest"] = "newest",
    limit: int = Query(10, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: dict | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    _ensure_product(db, product_id)
    current_user_id = current_user["user_id"] if current_user else None

    summary = db.execute(text("""
        SELECT
            COUNT(*)::int AS review_count,
            COALESCE(ROUND(AVG(rating)::numeric, 1)::float, 0.0) AS avg_rating,
            COUNT(*) FILTER (WHERE order_item_id IS NOT NULL)::int AS verified_count,
            COUNT(*) FILTER (WHERE rating = 5)::int AS star_5,
            COUNT(*) FILTER (WHERE rating = 4)::int AS star_4,
            COUNT(*) FILTER (WHERE rating = 3)::int AS star_3,
            COUNT(*) FILTER (WHERE rating = 2)::int AS star_2,
            COUNT(*) FILTER (WHERE rating = 1)::int AS star_1
        FROM reviews
        WHERE product_id = :pid
    """), {"pid": product_id}).mappings().one()

    conditions = ["rv.product_id = :pid"]
    params: dict = {"pid": product_id, "limit": limit, "offset": offset}
    if rating is not None:
        conditions.append("rv.rating = :rating")
        params["rating"] = rating
    if verified_only:
        conditions.append("rv.order_item_id IS NOT NULL")

    order_sql = {
        "newest": "rv.created_at DESC, rv.id DESC",
        "highest": "rv.rating DESC, rv.created_at DESC, rv.id DESC",
        "lowest": "rv.rating ASC, rv.created_at DESC, rv.id DESC",
    }[sort_by]

    where_sql = " AND ".join(conditions)
    total = db.execute(
        text(f"SELECT COUNT(*)::int FROM reviews rv WHERE {where_sql}"),
        params,
    ).scalar_one()

    rows = db.execute(text(f"""
        {REVIEW_SELECT_SQL}
        WHERE {where_sql}
        ORDER BY {order_sql}
        LIMIT :limit OFFSET :offset
    """), params).mappings().all()

    review_ids = [row["id"] for row in rows]
    my_row = None
    if current_user_id:
        my_row = db.execute(
            text(f"{REVIEW_SELECT_SQL} WHERE rv.product_id = :pid AND rv.user_id = CAST(:uid AS uuid)"),
            {"pid": product_id, "uid": current_user_id},
        ).mappings().first()
        if my_row and my_row["id"] not in review_ids:
            review_ids.append(my_row["id"])

    replies_map = _fetch_replies_map(db, review_ids=review_ids, current_user_id=current_user_id)
    serialized_reviews = [
        _serialize_review(row, replies_map.get(row["id"], []), current_user_id)
        for row in rows
    ]
    my_review = (
        _serialize_review(my_row, replies_map.get(my_row["id"], []), current_user_id)
        if my_row else None
    )

    has_purchased = _has_completed_purchase(db, current_user_id, product_id) if current_user_id else False

    return {
        "product_id": product_id,
        "avg_rating": float(summary["avg_rating"]),
        "review_count": int(summary["review_count"]),
        "verified_count": int(summary["verified_count"]),
        "rating_breakdown": {
            "5": int(summary["star_5"]),
            "4": int(summary["star_4"]),
            "3": int(summary["star_3"]),
            "2": int(summary["star_2"]),
            "1": int(summary["star_1"]),
        },
        "my_review": my_review,
        "has_purchased": has_purchased,
        "can_review": bool(has_purchased and my_review is None),
        "total": int(total),
        "count": len(serialized_reviews),
        "reviews": serialized_reviews,
    }


@router.post("/products/{product_id}/reviews", status_code=status.HTTP_201_CREATED)
def create_product_review(
    product_id: int,
    payload: ReviewCreate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = current_user["user_id"]
    _ensure_product(db, product_id, lock=True)

    existing = db.execute(
        text("SELECT id FROM reviews WHERE product_id = :pid AND user_id = CAST(:uid AS uuid)"),
        {"pid": product_id, "uid": user_id},
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail="Bạn đã đánh giá sản phẩm này rồi. Bạn có thể chỉnh sửa đánh giá hiện có.",
        )

    purchase = _find_available_completed_order_item(db, user_id, product_id)
    if not purchase:
        raise HTTPException(
            status_code=403,
            detail="Bạn cần mua và hoàn tất đơn hàng cho sản phẩm này mới có thể đánh giá.",
        )

    variant_id = _validate_variant_for_product(db, product_id, payload.variant_id)
    order_item_id = purchase["order_item_id"]
    if variant_id is None:
        variant_id = purchase["variant_id"]

    try:
        new_id = db.execute(text("""
            INSERT INTO reviews (user_id, product_id, order_item_id, variant_id, rating, comment)
            VALUES (CAST(:uid AS uuid), :pid, :oi_id, :vid, :rating, :comment)
            RETURNING id
        """), {
            "uid": user_id,
            "pid": product_id,
            "oi_id": order_item_id,
            "vid": variant_id,
            "rating": payload.rating,
            "comment": payload.comment,
        }).scalar_one()
        stats = _recompute_product_rating(db, product_id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Bạn đã đánh giá sản phẩm này rồi. Bạn có thể chỉnh sửa đánh giá hiện có.",
        )

    return {
        "review": _load_single_review(db, new_id, user_id),
        **stats,
    }


@router.patch("/reviews/{review_id}")
def update_review(
    review_id: int,
    payload: ReviewUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = current_user["user_id"]
    review = db.execute(
        text("SELECT id, product_id, user_id::text AS user_id, order_item_id, variant_id FROM reviews WHERE id = :rid FOR UPDATE"),
        {"rid": review_id},
    ).mappings().first()
    if not review:
        raise HTTPException(status_code=404, detail="Không tìm thấy đánh giá")
    if review["user_id"] != user_id:
        raise HTTPException(status_code=403, detail="Bạn chỉ có thể chỉnh sửa đánh giá của chính mình")

    _ensure_product(db, review["product_id"], lock=True)

    next_variant_id = review["variant_id"]
    if "variant_id" in payload.model_fields_set:
        next_variant_id = _validate_variant_for_product(db, review["product_id"], payload.variant_id)

    order_item_id = review["order_item_id"]
    if order_item_id is None:
        purchase = _find_available_completed_order_item(db, user_id, review["product_id"])
        if not purchase:
            raise HTTPException(
                status_code=403,
                detail="Bạn cần mua và hoàn tất đơn hàng cho sản phẩm này mới có thể đánh giá.",
            )
        order_item_id = purchase["order_item_id"]
        if next_variant_id is None:
            next_variant_id = purchase["variant_id"]

    db.execute(text("""
        UPDATE reviews
        SET rating = :rating,
            comment = :comment,
            variant_id = :vid,
            order_item_id = :oi_id,
            updated_at = clock_timestamp()
        WHERE id = :rid
    """), {
        "rating": payload.rating,
        "comment": payload.comment,
        "vid": next_variant_id,
        "oi_id": order_item_id,
        "rid": review_id,
    })
    stats = _recompute_product_rating(db, review["product_id"])
    db.commit()

    return {
        "review": _load_single_review(db, review_id, user_id),
        **stats,
    }


@router.delete("/reviews/{review_id}")
def delete_review(
    review_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    review = db.execute(
        text("SELECT id, product_id, user_id::text AS user_id FROM reviews WHERE id = :rid FOR UPDATE"),
        {"rid": review_id},
    ).mappings().first()
    if not review:
        raise HTTPException(status_code=404, detail="Không tìm thấy đánh giá")
    if review["user_id"] != current_user["user_id"] and current_user.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Bạn không có quyền xóa đánh giá này")

    _ensure_product(db, review["product_id"], allow_inactive=True, lock=True)
    db.execute(text("DELETE FROM reviews WHERE id = :rid"), {"rid": review_id})
    stats = _recompute_product_rating(db, review["product_id"])
    db.commit()

    return {
        "deleted_review_id": review_id,
        "product_id": review["product_id"],
        **stats,
    }


@router.get("/products/{product_id}/comments")
def list_product_comments(
    product_id: int,
    limit: int = Query(15, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: dict | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    _ensure_product(db, product_id)
    current_user_id = current_user["user_id"] if current_user else None

    counts = db.execute(text("""
        SELECT
            COUNT(*) FILTER (WHERE parent_id IS NULL)::int AS total_top,
            COUNT(*)::int AS total_all
        FROM product_comments
        WHERE product_id = :pid AND review_id IS NULL
    """), {"pid": product_id}).mappings().one()

    rows = db.execute(text("""
        SELECT c.id, c.product_id, c.user_id::text AS user_id,
               u.full_name AS author_name, rl.role_name AS author_role,
               c.content, c.created_at, c.updated_at,
               (c.updated_at > c.created_at) AS is_edited,
               EXISTS (
                   SELECT 1 FROM order_items oi
                   JOIN orders o ON o.id = oi.order_id
                   WHERE o.user_id = c.user_id AND o.status = 'COMPLETED' AND oi.product_id = c.product_id
               ) AS verified_buyer
        FROM product_comments c
        JOIN users u ON u.id = c.user_id
        JOIN roles rl ON rl.id = u.role_id
        WHERE c.product_id = :pid AND c.review_id IS NULL AND c.parent_id IS NULL
        ORDER BY c.created_at DESC, c.id DESC
        LIMIT :limit OFFSET :offset
    """), {"pid": product_id, "limit": limit, "offset": offset}).mappings().all()

    parent_ids = [row["id"] for row in rows]
    replies_map = _fetch_replies_map(db, parent_ids=parent_ids, current_user_id=current_user_id)

    comments = [
        {
            **_serialize_reply(row, current_user_id),
            "replies": replies_map.get(row["id"], []),
        }
        for row in rows
    ]

    return {
        "product_id": product_id,
        "total": int(counts["total_top"]),
        "total_all": int(counts["total_all"]),
        "count": len(comments),
        "comments": comments,
    }


@router.post("/products/{product_id}/comments", status_code=status.HTTP_201_CREATED)
def create_product_comment(
    product_id: int,
    payload: ProductCommentCreate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = current_user["user_id"]
    is_admin = current_user.get("role") == "ADMIN"
    _ensure_product(db, product_id, allow_inactive=is_admin)

    if payload.parent_id is not None:
        parent = db.execute(text("""
            SELECT id, product_id, parent_id, review_id
            FROM product_comments
            WHERE id = :cid
        """), {"cid": payload.parent_id}).mappings().first()
        if not parent or parent["product_id"] != product_id:
            raise HTTPException(status_code=404, detail="Không tìm thấy bình luận cần trả lời")
        if parent["parent_id"] is not None or parent["review_id"] is not None:
            raise HTTPException(status_code=422, detail="Chỉ có thể trả lời bình luận gốc")

    if payload.review_id is not None:
        review = db.execute(
            text("SELECT id, product_id FROM reviews WHERE id = :rid"),
            {"rid": payload.review_id},
        ).mappings().first()
        if not review or review["product_id"] != product_id:
            raise HTTPException(status_code=404, detail="Không tìm thấy đánh giá cần phản hồi")

    new_id = db.execute(text("""
        INSERT INTO product_comments (product_id, user_id, parent_id, review_id, content)
        VALUES (:pid, CAST(:uid AS uuid), :parent_id, :review_id, :content)
        RETURNING id
    """), {
        "pid": product_id,
        "uid": user_id,
        "parent_id": payload.parent_id,
        "review_id": payload.review_id,
        "content": payload.content,
    }).scalar_one()
    db.commit()
    return {"comment": _load_single_comment(db, new_id, user_id)}


@router.patch("/comments/{comment_id}")
def update_comment(
    comment_id: int,
    payload: ProductCommentUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = current_user["user_id"]
    existing = db.execute(
        text("SELECT id, product_id, user_id::text AS user_id FROM product_comments WHERE id = :cid FOR UPDATE"),
        {"cid": comment_id},
    ).mappings().first()
    if not existing:
        raise HTTPException(status_code=404, detail="Không tìm thấy bình luận")
    if existing["user_id"] != user_id:
        raise HTTPException(status_code=403, detail="Bạn chỉ có thể chỉnh sửa bình luận của chính mình")

    db.execute(
        text("UPDATE product_comments SET content = :content, updated_at = clock_timestamp() WHERE id = :cid"),
        {"content": payload.content, "cid": comment_id},
    )
    db.commit()
    return {"comment": _load_single_comment(db, comment_id, user_id)}


@router.delete("/comments/{comment_id}")
def delete_comment(
    comment_id: int,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.execute(
        text("SELECT id, product_id, user_id::text AS user_id FROM product_comments WHERE id = :cid FOR UPDATE"),
        {"cid": comment_id},
    ).mappings().first()
    if not existing:
        raise HTTPException(status_code=404, detail="Không tìm thấy bình luận")
    if existing["user_id"] != current_user["user_id"] and current_user.get("role") != "ADMIN":
        raise HTTPException(status_code=403, detail="Bạn không có quyền xóa bình luận này")

    db.execute(text("DELETE FROM product_comments WHERE id = :cid"), {"cid": comment_id})
    db.commit()
    return {"deleted_comment_id": comment_id, "product_id": existing["product_id"]}


@router.get("/admin/reviews")
def admin_list_reviews_and_comments(
    filter_mode: Literal["all", "unanswered", "low_rating"] = "all",
    product_id: Optional[int] = Query(None, gt=0),
    limit: int = Query(50, ge=1, le=200),
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    admin_id = admin["user_id"]
    stats = db.execute(text("""
        SELECT
            (SELECT COUNT(*)::int FROM reviews) AS total_reviews,
            (SELECT COALESCE(ROUND(AVG(rating)::numeric, 1)::float, 0.0) FROM reviews) AS avg_rating,
            (SELECT COUNT(*)::int FROM reviews rv WHERE NOT EXISTS (
                SELECT 1 FROM product_comments rep
                JOIN users ru ON ru.id = rep.user_id
                JOIN roles rr ON rr.id = ru.role_id
                WHERE rep.review_id = rv.id AND rr.role_name = 'ADMIN'
            )) AS unanswered_reviews,
            (SELECT COUNT(*)::int FROM reviews WHERE rating <= 3) AS low_rating_reviews,
            (SELECT COUNT(*)::int FROM product_comments WHERE review_id IS NULL AND parent_id IS NULL) AS total_comments,
            (SELECT COUNT(*)::int FROM product_comments c
             JOIN users u ON u.id = c.user_id
             JOIN roles rl ON rl.id = u.role_id
             WHERE c.review_id IS NULL AND c.parent_id IS NULL AND rl.role_name <> 'ADMIN'
               AND NOT EXISTS (
                   SELECT 1 FROM product_comments rep
                   JOIN users ru ON ru.id = rep.user_id
                   JOIN roles rr ON rr.id = ru.role_id
                   WHERE rep.parent_id = c.id AND rr.role_name = 'ADMIN'
               )) AS unanswered_comments
    """)).mappings().one()

    review_conditions = ["1 = 1"]
    params: dict = {"limit": limit}
    if product_id is not None:
        review_conditions.append("rv.product_id = :pid")
        params["pid"] = product_id
    if filter_mode == "unanswered":
        review_conditions.append("""
            NOT EXISTS (
                SELECT 1 FROM product_comments rep
                JOIN users ru ON ru.id = rep.user_id
                JOIN roles rr ON rr.id = ru.role_id
                WHERE rep.review_id = rv.id AND rr.role_name = 'ADMIN'
            )
        """)
    elif filter_mode == "low_rating":
        review_conditions.append("rv.rating <= 3")

    review_rows = db.execute(text(f"""
        SELECT rv.id, rv.product_id, rv.user_id::text AS user_id,
               rv.order_item_id, rv.variant_id,
               rv.rating, rv.comment, rv.created_at, rv.updated_at,
               (rv.updated_at > rv.created_at) AS is_edited,
               (rv.order_item_id IS NOT NULL) AS verified_purchase,
               u.full_name AS author_name,
               u.email AS author_email,
               rl.role_name AS author_role,
               p.name AS product_name,
               p.is_active AS product_is_active,
               CASE
                   WHEN pv.id IS NULL THEN NULL
                   WHEN pv.storage_gb IS NOT NULL THEN pv.color || ' • ' || pv.storage_gb || 'GB'
                   ELSE pv.color
               END AS variant_label
        FROM reviews rv
        JOIN users u ON u.id = rv.user_id
        JOIN roles rl ON rl.id = u.role_id
        JOIN products p ON p.id = rv.product_id
        LEFT JOIN order_items oi ON oi.id = rv.order_item_id
        LEFT JOIN product_variants pv ON pv.id = COALESCE(oi.variant_id, rv.variant_id)
        WHERE {" AND ".join(review_conditions)}
        ORDER BY rv.created_at DESC, rv.id DESC
        LIMIT :limit
    """), params).mappings().all()

    review_replies = _fetch_replies_map(
        db,
        review_ids=[row["id"] for row in review_rows],
        current_user_id=admin_id,
    )
    reviews = [
        _serialize_review(row, review_replies.get(row["id"], []), admin_id, include_admin_fields=True)
        for row in review_rows
    ]

    comments = []
    if filter_mode != "low_rating":
        comment_conditions = ["c.review_id IS NULL", "c.parent_id IS NULL"]
        if product_id is not None:
            comment_conditions.append("c.product_id = :pid")
        if filter_mode == "unanswered":
            comment_conditions.append("""
                rl.role_name <> 'ADMIN' AND NOT EXISTS (
                    SELECT 1 FROM product_comments rep
                    JOIN users ru ON ru.id = rep.user_id
                    JOIN roles rr ON rr.id = ru.role_id
                    WHERE rep.parent_id = c.id AND rr.role_name = 'ADMIN'
                )
            """)
        comment_rows = db.execute(text(f"""
            SELECT c.id, c.product_id, c.user_id::text AS user_id,
                   u.full_name AS author_name, u.email AS author_email, rl.role_name AS author_role,
                   p.name AS product_name, p.is_active AS product_is_active,
                   c.content, c.created_at, c.updated_at,
                   (c.updated_at > c.created_at) AS is_edited,
                   EXISTS (
                       SELECT 1 FROM order_items oi
                       JOIN orders o ON o.id = oi.order_id
                       WHERE o.user_id = c.user_id AND o.status = 'COMPLETED' AND oi.product_id = c.product_id
                   ) AS verified_buyer
            FROM product_comments c
            JOIN users u ON u.id = c.user_id
            JOIN roles rl ON rl.id = u.role_id
            JOIN products p ON p.id = c.product_id
            WHERE {" AND ".join(comment_conditions)}
            ORDER BY c.created_at DESC, c.id DESC
            LIMIT :limit
        """), params).mappings().all()
        comment_replies = _fetch_replies_map(
            db,
            parent_ids=[row["id"] for row in comment_rows],
            current_user_id=admin_id,
        )
        comments = [
            {
                **_serialize_reply(row, admin_id),
                "author_email": row["author_email"],
                "product_name": row["product_name"],
                "product_is_active": bool(row["product_is_active"]),
                "replies": comment_replies.get(row["id"], []),
            }
            for row in comment_rows
        ]

    return {
        "summary": {
            "total_reviews": int(stats["total_reviews"]),
            "avg_rating": float(stats["avg_rating"]),
            "unanswered_reviews": int(stats["unanswered_reviews"]),
            "low_rating_reviews": int(stats["low_rating_reviews"]),
            "total_comments": int(stats["total_comments"]),
            "unanswered_comments": int(stats["unanswered_comments"]),
        },
        "reviews": reviews,
        "comments": comments,
    }
