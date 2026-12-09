import json
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, BackgroundTasks, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.migrations import apply_migrations
from app.dependencies import get_current_user, get_optional_user, require_admin
from app.schemas import BehaviorEventCreate, SessionMergeRequest
from app.services.hybrid_engine import rec_engine, EVENT_WEIGHTS
from app.routers import products, compatibility, orders, admin_dashboard, auth, business, shopping_chat, vouchers, reviews


@asynccontextmanager
async def lifespan(app: FastAPI):
    apply_migrations()
    rec_engine.sync_time_decay_affinity()
    rec_engine.fit_models()
    yield


app = FastAPI(
    title="Phone & Accessory E-Commerce AI Recommendation API",
    version="2.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/api/v1/events/track", tags=["AI Behavior & Recommendations"])
def track_user_behavior(
    payload: BehaviorEventCreate,
    background_tasks: BackgroundTasks,
    current_user: dict | None = Depends(get_optional_user),
    db: Session = Depends(get_db)
):
    if payload.event_type not in EVENT_WEIGHTS or payload.event_type == "PURCHASE":
        raise HTTPException(status_code=400, detail="Loại sự kiện hành vi không hợp lệ")

    user_id = current_user["user_id"] if current_user else None
    if payload.product_id is not None:
        product = db.execute(
            text("SELECT id FROM products WHERE id = :pid AND is_active"),
            {"pid": payload.product_id},
        ).scalar_one_or_none()
        if product is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm")

    base_weight = EVENT_WEIGHTS[payload.event_type]
    insert_sql = text("""
        INSERT INTO user_behavior_logs 
            (user_id, session_id, product_id, event_type, base_weight, event_metadata, created_at)
        VALUES 
            (:uid, :sid, :pid, :etype, :weight, CAST(:meta AS jsonb), NOW())
    """)
    db.execute(insert_sql, {
        "uid": user_id,
        "sid": payload.session_id,
        "pid": payload.product_id,
        "etype": payload.event_type,
        "weight": base_weight,
        "meta": json.dumps(payload.event_metadata or {}, ensure_ascii=False)
    })
    db.commit()

    if user_id and payload.product_id:
        background_tasks.add_task(rec_engine.sync_time_decay_affinity, user_id)
        background_tasks.add_task(rec_engine.recommend_for_user, user_id, 50)

    return {"status": "recorded", "event_type": payload.event_type, "weight": base_weight}


@app.post("/api/v1/auth/merge-session", tags=["AI Behavior & Recommendations"])
def merge_guest_session_to_user(
    payload: SessionMergeRequest,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    user_id = current_user["user_id"]
    merge_sql = text("""
        UPDATE user_behavior_logs
        SET user_id = :uid
        WHERE session_id = :sid AND user_id IS NULL
    """)
    result = db.execute(merge_sql, {"uid": user_id, "sid": payload.session_id})
    db.commit()

    rec_engine.sync_time_decay_affinity(target_user_id=user_id)
    updated_recs = rec_engine.recommend_for_user(user_id=user_id)

    return {
        "merged_events_count": result.rowcount,
        "updated_recommendations": updated_recs
    }


@app.get("/api/v1/recommendations/me", tags=["AI Behavior & Recommendations"])
def get_my_recommendations(
    top_k: int = Query(10, ge=1, le=50),
    refresh: bool = False,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    user_id = current_user["user_id"]

    if not refresh:
        cached = db.execute(
            text("""
                SELECT r.shopping_context, r.anchor_phone_id, COALESCE((
                    SELECT jsonb_agg(item ORDER BY rank)
                    FROM jsonb_array_elements(r.recommended_items) WITH ORDINALITY AS rec(item, rank)
                    JOIN products p ON p.id = (item->>'product_id')::int AND p.is_active
                    WHERE EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.stock_quantity > 0)
                      AND (r.shopping_context <> 'CROSS_SELL_ACCESSORY' OR (
                          p.product_type = 'ACCESSORY' AND EXISTS (
                              SELECT 1 FROM device_compatibility c
                              WHERE c.phone_product_id = r.anchor_phone_id AND c.accessory_product_id = p.id
                          )
                      ))
                ), '[]'::jsonb)
                FROM user_recommendations r WHERE r.user_id = :uid
                  AND r.updated_at > NOW() - INTERVAL '5 minutes'
            """),
            {"uid": user_id}
        ).fetchone()
        if cached:
            return {
                "user_id": user_id,
                "shopping_context": cached[0],
                "anchor_phone_id": cached[1],
                "recommendations": cached[2][:top_k]
            }

    response = rec_engine.recommend_for_user(user_id=user_id, top_k=50)
    return {**response, "recommendations": response["recommendations"][:top_k]}


@app.get("/api/v1/search/suggestions", tags=["AI Behavior & Recommendations"])
def get_search_suggestions(
    q: str = Query("", max_length=100),
    session_id: str | None = Query(None, max_length=100),
    limit: int = Query(6, ge=1, le=12),
    current_user: dict | None = Depends(get_optional_user),
):
    user_id = current_user["user_id"] if current_user else None
    return rec_engine.suggest_search(
        query_text=q,
        user_id=user_id,
        session_id=session_id,
        limit=limit,
    )


@app.post("/api/v1/admin/ai/retrain", tags=["AI Behavior & Recommendations"])
def trigger_model_retrain(
    background_tasks: BackgroundTasks,
    admin_user: dict = Depends(require_admin)
):
    def _retrain_task():
        rec_engine.sync_time_decay_affinity()
        rec_engine.fit_models()

    background_tasks.add_task(_retrain_task)
    return {
        "status": "retraining_started",
        "triggered_by_admin": admin_user["user_id"]
    }


app.include_router(auth.router)
app.include_router(products.router)
app.include_router(compatibility.router)
app.include_router(orders.router)
app.include_router(admin_dashboard.router)

app.include_router(business.router)
app.include_router(vouchers.router)
app.include_router(shopping_chat.router)
app.include_router(reviews.router)
