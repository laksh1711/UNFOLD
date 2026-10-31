from __future__ import annotations

import logging
from pathlib import Path

from app.database import get_pool


logger = logging.getLogger(__name__)
MIGRATIONS_DIR = Path(__file__).parent / "migrations"


def migrate() -> None:
    pool = get_pool()
    if pool is None:
        raise RuntimeError("DATABASE_URL is required to run database migrations.")

    with pool.connection() as connection:
        with connection.transaction():
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version TEXT PRIMARY KEY,
                    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )
                """
            )
            connection.execute("SELECT pg_advisory_xact_lock(hashtext('unfold_schema_migrations'))")
            applied = {
                row[0]
                for row in connection.execute("SELECT version FROM schema_migrations").fetchall()
            }

            for migration_path in sorted(MIGRATIONS_DIR.glob("[0-9]*.sql")):
                version = migration_path.stem
                if version in applied:
                    continue
                statements = [
                    statement.strip()
                    for statement in migration_path.read_text(encoding="utf-8").split(";")
                    if statement.strip()
                ]
                for statement in statements:
                    connection.execute(statement)
                connection.execute(
                    "INSERT INTO schema_migrations (version) VALUES (%s)",
                    (version,),
                )
                logger.info("Applied database migration %s", version)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    migrate()
