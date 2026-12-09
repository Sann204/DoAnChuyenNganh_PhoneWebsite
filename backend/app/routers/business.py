from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_admin
from app.schemas import OperatingExpenseInput
from app.services.revenue_workbook import build_revenue_workbook

router = APIRouter(prefix="/api/v1/admin", tags=["Business and Inventory"], dependencies=[Depends(require_admin)])
VIETNAM_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


COMPLETED_IN_PERIOD = """
    o.status = 'COMPLETED'
    AND COALESCE(o.completed_at, o.created_at) >= (CAST(:start AS timestamp) AT TIME ZONE 'Asia/Ho_Chi_Minh')
    AND COALESCE(o.completed_at, o.created_at) < ((CAST(:end AS date) + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
"""


def report_period(start: date | None, end: date | None):
    end = end or datetime.now(VIETNAM_TZ).date()
    start = start or date.fromordinal(max(1, end.toordinal() - 29))
    if start > end or (end - start).days > 365:
        raise HTTPException(status_code=422, detail="Chọn khoảng thời gian từ 1 đến 366 ngày")
    return start, end


def daily_business_totals(db: Session, params: dict):
    return db.execute(text(f"""
        WITH dates AS (
            SELECT CAST(day AS date) AS day
            FROM generate_series(CAST(:start AS date), CAST(:end AS date), interval '1 day') AS day
        ), placed AS (
            SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
                   COUNT(*) AS placed_orders
            FROM orders
            WHERE created_at >= (CAST(:start AS timestamp) AT TIME ZONE 'Asia/Ho_Chi_Minh')
              AND created_at < ((CAST(:end AS date) + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
            GROUP BY 1
        ), completed AS (
            SELECT (COALESCE(o.completed_at, o.created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
                   o.id, o.total_amount, o.discount_amount
            FROM orders o
            WHERE {COMPLETED_IN_PERIOD}
        ), sales_by_day AS (
            SELECT c.day, COUNT(*) AS completed_orders, SUM(c.total_amount) AS revenue,
                   SUM(c.discount_amount) AS discounts
            FROM completed c GROUP BY c.day
        ), units_by_day AS (
            SELECT c.day, SUM(i.quantity) AS units
            FROM completed c JOIN order_items i ON i.order_id = c.id GROUP BY c.day
        ), expenses_by_day AS (
            SELECT expense_date AS day, SUM(amount) AS expenses
            FROM operating_expenses WHERE expense_date BETWEEN :start AND :end GROUP BY expense_date
        )
        SELECT d.day, COALESCE(p.placed_orders, 0) AS placed_orders,
               COALESCE(s.completed_orders, 0) AS completed_orders,
               COALESCE(s.revenue, 0) AS revenue, COALESCE(s.discounts, 0) AS discounts,
               COALESCE(u.units, 0) AS units, COALESCE(e.expenses, 0) AS expenses
        FROM dates d
        LEFT JOIN placed p ON p.day = d.day
        LEFT JOIN sales_by_day s ON s.day = d.day
        LEFT JOIN units_by_day u ON u.day = d.day
        LEFT JOIN expenses_by_day e ON e.day = d.day
        ORDER BY d.day
    """), params).mappings().all()


@router.get("/business/summary")
def business_summary(
    start: date | None = None,
    end: date | None = None,
    db: Session = Depends(get_db),
):
    start, end = report_period(start, end)
    params = {"start": start, "end": end}
    days = daily_business_totals(db, params)
    categories = db.execute(text("""
        SELECT category, SUM(amount) AS total
        FROM operating_expenses WHERE expense_date BETWEEN :start AND :end
        GROUP BY category ORDER BY total DESC, category
    """), params).mappings().all()
    expenses = db.execute(text("""
        SELECT id, expense_date, category, title, amount
        FROM operating_expenses WHERE expense_date BETWEEN :start AND :end
        ORDER BY expense_date DESC, id DESC LIMIT 50
    """), params).mappings().all()
    sales = db.execute(text(f"""
        WITH sold AS (
            SELECT p.product_type, p.id AS product_id, p.name, b.name AS brand,
                   CASE WHEN p.product_type = 'ACCESSORY' THEN c.name
                        WHEN p.model_series IS NULL THEN 'Chưa phân dòng'
                        WHEN starts_with(lower(p.model_series), lower(b.name) || ' ') THEN p.model_series
                        ELSE b.name || ' ' || p.model_series END AS family,
                   i.quantity, o.id AS order_id
            FROM orders o JOIN order_items i ON i.order_id = o.id JOIN products p ON p.id = i.product_id
            JOIN brands b ON b.id = p.brand_id JOIN categories c ON c.id = p.category_id
            WHERE {COMPLETED_IN_PERIOD}
        ), totals AS (
            SELECT product_type, product_id, COALESCE(name, brand, family) AS name,
                   CASE WHEN GROUPING(product_id) = 0 THEN 'model'
                        WHEN GROUPING(brand) = 0 THEN 'brand' ELSE 'family' END AS dimension,
                   SUM(quantity) AS units, COUNT(DISTINCT order_id) AS order_count
            FROM sold GROUP BY GROUPING SETS (
                (product_type, product_id, name), (product_type, brand), (product_type, family)
            )
        ), ranked AS (
            SELECT totals.*, ROW_NUMBER() OVER (
                PARTITION BY product_type, dimension ORDER BY units DESC, order_count DESC, product_id, name
            ) AS rank FROM totals
        )
        SELECT * FROM ranked WHERE dimension <> 'model' OR rank <= 5
        ORDER BY product_type, dimension, rank
    """), params).mappings().all()
    best_sellers = [row for row in sales if row["dimension"] == "model"]
    sales_breakdown = [row for row in sales if row["dimension"] != "model"]
    summary = {field: sum(row[field] for row in days)
               for field in ("placed_orders", "completed_orders", "revenue", "discounts", "units", "expenses")}
    return {"start": start, "end": end, "summary": summary, "daily": days,
            "expense_categories": categories, "recent_expenses": expenses, "best_sellers": best_sellers,
            "sales_breakdown": sales_breakdown}


@router.get("/business/export")
def export_business_revenue(
    start: date | None = None,
    end: date | None = None,
    db: Session = Depends(get_db),
):
    start, end = report_period(start, end)
    daily = daily_business_totals(db, {"start": start, "end": end})
    filename = f"bao-cao-doanh-thu_{start}_{end}.xlsx"
    return Response(
        build_revenue_workbook(start, end, daily),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"},
    )


@router.post("/business/expenses", status_code=201)
def add_expense(
    payload: OperatingExpenseInput,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.execute(text("""
        INSERT INTO operating_expenses (expense_date, category, title, amount, recorded_by)
        VALUES (:expense_date, :category, :title, :amount, :uid)
        RETURNING id, expense_date, title, category, amount
    """), {**payload.model_dump(), "uid": admin["user_id"]}).mappings().one()
    db.commit()
    return row


@router.patch("/business/expenses/{expense_id}")
def update_expense(
    expense_id: int,
    payload: OperatingExpenseInput,
    db: Session = Depends(get_db),
):
    row = db.execute(text("""
        UPDATE operating_expenses SET expense_date = :expense_date, category = :category,
            title = :title, amount = :amount
        WHERE id = :id
        RETURNING id, expense_date, title, category, amount
    """), {**payload.model_dump(), "id": expense_id}).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Không tìm thấy khoản chi")
    db.commit()
    return row


@router.get("/inventory/history")
def inventory_history(
    limit: int = Query(30, ge=1, le=100),
    variant_id: int | None = Query(None, gt=0),
    db: Session = Depends(get_db),
):
    params = {"limit": limit, "variant_id": variant_id}
    movements = db.execute(text("""
        SELECT m.id, m.created_at, m.reason, m.previous_quantity, m.new_quantity,
               p.name AS product_name, v.sku, o.order_code, u.full_name AS actor
        FROM inventory_movements m
        JOIN product_variants v ON v.id = m.variant_id JOIN products p ON p.id = v.product_id
        LEFT JOIN orders o ON o.id = m.order_id LEFT JOIN users u ON u.id = m.actor_id
        WHERE CAST(:variant_id AS integer) IS NULL OR m.variant_id = :variant_id
        ORDER BY m.created_at DESC, m.id DESC LIMIT :limit
    """), params).mappings().all()
    attempts = db.execute(text("""
        SELECT a.id, a.submitted_at, a.resolved_at, a.outcome, a.http_status, a.session_id,
               u.full_name AS customer, a.available_quantity, v.sku AS unavailable_sku, o.order_code,
               (SELECT jsonb_agg(jsonb_build_object(
                   'sku', COALESCE(pv.sku, detail.item->>'variant_id'),
                   'quantity', (detail.item->>'quantity')::integer
               ) ORDER BY detail.rank)
                FROM jsonb_array_elements(a.items) WITH ORDINALITY AS detail(item, rank)
                LEFT JOIN product_variants pv ON pv.id = (detail.item->>'variant_id')::integer
               ) AS items
        FROM checkout_attempts a
        LEFT JOIN users u ON u.id = a.user_id LEFT JOIN orders o ON o.id = a.order_id
        LEFT JOIN product_variants v ON v.id = a.unavailable_variant_id
        WHERE CAST(:variant_id AS integer) IS NULL OR a.items @> jsonb_build_array(
            jsonb_build_object('variant_id', CAST(:variant_id AS integer))
        )
        ORDER BY a.submitted_at DESC, a.id DESC LIMIT :limit
    """), params).mappings().all()
    return {"movements": movements, "attempts": attempts}
