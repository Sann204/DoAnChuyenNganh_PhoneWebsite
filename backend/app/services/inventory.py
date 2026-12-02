from sqlalchemy import text


def record_stock_movement(db, variant_id, previous, new, reason, actor_id=None, order_id=None):
    if previous == new:
        return
    db.execute(text("""
        INSERT INTO inventory_movements
            (variant_id, previous_quantity, new_quantity, reason, actor_id, order_id)
        VALUES (:vid, :previous, :new, :reason, :actor, :oid)
    """), {"vid": variant_id, "previous": previous, "new": new,
           "reason": reason, "actor": actor_id, "oid": order_id})
