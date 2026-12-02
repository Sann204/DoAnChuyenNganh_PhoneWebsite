from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_admin
from app.services.hybrid_engine import rec_engine

router = APIRouter(prefix="/api/v1/admin/dashboard", tags=["Admin AI Dashboard"])


@router.get("/metrics")
def get_admin_dashboard_metrics(
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    funnel_rows = db.execute(text("""
        SELECT 
            event_type,
            COUNT(DISTINCT session_id) AS total_sessions,
            COUNT(*) AS total_events
        FROM user_behavior_logs
        GROUP BY event_type
        ORDER BY total_events DESC
    """)).mappings().all()

    hot_products = db.execute(text("""
        SELECT 
            p.id, p.name, p.product_type, p.base_price,
            SUM(l.base_weight) AS total_score,
            COUNT(l.id) AS interaction_count
        FROM user_behavior_logs l
        JOIN products p ON l.product_id = p.id
        WHERE l.created_at >= NOW() - INTERVAL '30 days'
        GROUP BY p.id, p.name, p.product_type, p.base_price
        ORDER BY total_score DESC
        LIMIT 8
    """)).mappings().all()

    context_distribution = db.execute(text("""
        SELECT 
            shopping_context,
            COUNT(*) AS user_count
        FROM user_recommendations
        GROUP BY shopping_context
    """)).mappings().all()

    summary = db.execute(text("""
        SELECT 
            (SELECT COUNT(*) FROM users WHERE role_id = 2) AS total_customers,
            (SELECT COUNT(*) FROM products WHERE is_active = TRUE) AS active_products,
            (SELECT COUNT(*) FROM orders) AS total_orders,
            (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE status = 'COMPLETED') AS total_revenue,
            (SELECT COUNT(*) FROM user_behavior_logs) AS total_behavior_logs
    """)).mappings().first()

    recent_logs = db.execute(text("""
        SELECT l.id, l.session_id, l.event_type, l.base_weight, l.created_at,
               u.full_name AS user_name, u.email AS user_email,
               p.name AS product_name, p.product_type
        FROM user_behavior_logs l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN products p ON l.product_id = p.id
        ORDER BY l.created_at DESC
        LIMIT 25
    """)).mappings().all()

    return {
        "summary": summary,
        "behavior_funnel": funnel_rows,
        "hot_products": hot_products,
        "ai_context_distribution": context_distribution,
        "recent_logs": recent_logs
    }


@router.get("/users")
def get_admin_users_list(
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db)
):
    users = db.execute(text("""
        SELECT u.id::text AS id, u.email, u.full_name, u.phone, u.is_active, u.created_at,
               r.role_name, r.permissions,
               p.name AS current_device_name,
               ur.shopping_context,
               ur.anchor_phone_id,
               p_anchor.name AS anchor_phone_name,
               COALESCE(ur.recommended_items, '[]'::jsonb) AS recommended_items,
               ur.updated_at AS ai_updated_at,
               (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS total_orders,
               (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.user_id = u.id AND o.status = 'COMPLETED') AS total_spent,
               (SELECT COUNT(*) FROM user_behavior_logs l WHERE l.user_id = u.id) AS total_events,
               COALESCE((
                   SELECT json_agg(json_build_object(
                       'product_id', uia.product_id,
                       'product_name', p_aff.name,
                       'product_type', p_aff.product_type,
                       'affinity_score', uia.affinity_score,
                       'interaction_count', uia.interaction_count,
                       'last_event_type', uia.last_event_type,
                       'last_interacted_at', uia.last_interacted_at
                   ) ORDER BY uia.affinity_score DESC)
                   FROM user_item_affinity uia
                   JOIN products p_aff ON uia.product_id = p_aff.id
                   WHERE uia.user_id = u.id
               ), '[]'::json) AS affinities
        FROM users u
        JOIN roles r ON u.role_id = r.id
        LEFT JOIN products p ON u.current_device_id = p.id
        LEFT JOIN user_recommendations ur ON u.id = ur.user_id
        LEFT JOIN products p_anchor ON ur.anchor_phone_id = p_anchor.id
        ORDER BY r.id ASC, u.created_at ASC
    """)).mappings().all()

    roles = db.execute(text("""
        SELECT id, role_name, permissions FROM roles ORDER BY id ASC
    """)).mappings().all()

    return {"users": users, "roles": roles}


@router.post("/users/{user_id}/refresh-ai")
def admin_refresh_user_ai(
    user_id: str,
    admin: dict = Depends(require_admin)
):
    try:
        rec_engine.sync_time_decay_affinity(target_user_id=user_id)
        res = rec_engine.recommend_for_user(user_id=user_id, top_k=8)
        return {"status": "refreshed", "data": res}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Không thể cập nhật AI cho user: {str(e)}")
