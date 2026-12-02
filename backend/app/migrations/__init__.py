from pathlib import Path

from sqlalchemy import text

from app.database import engine


def apply_migrations():
    with engine.begin() as connection:
        connection.execute(text("SELECT pg_advisory_xact_lock(1580074302)"))
        connection.execute(text("""
            CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)
        """))
        applied = set(connection.execute(text("SELECT name FROM schema_migrations")).scalars())
        for migration in sorted(Path(__file__).parent.glob("*.sql")):
            if migration.name not in applied:
                connection.exec_driver_sql(
                    migration.read_text(encoding="utf-8"), execution_options={"no_parameters": True}
                )
                connection.execute(
                    text("INSERT INTO schema_migrations (name) VALUES (:name)"),
                    {"name": migration.name},
                )
