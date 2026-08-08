from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Iterator

try:
    import psycopg
    from psycopg.rows import dict_row
except ModuleNotFoundError:  # Local SQLite-only development can run without psycopg.
    psycopg = None
    dict_row = None

from .models import OptimizeResponse


class PlanRepository:
    def __init__(self, target: Path | str):
        target_value = str(target)
        self.database_url = target_value if target_value.startswith(("postgres://", "postgresql://")) else None
        self.path = None if self.database_url else Path(target_value)

    @contextmanager
    def _connect(self) -> Iterator[Any]:
        if self.database_url:
            if psycopg is None or dict_row is None:
                raise RuntimeError("PostgreSQL persistence requires psycopg")
            with psycopg.connect(self.database_url, row_factory=dict_row) as connection:
                yield connection
            return

        assert self.path is not None
        self.path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(self.path)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = WAL")
        try:
            yield connection
            connection.commit()
        finally:
            connection.close()

    def initialize(self) -> None:
        with self._connect() as connection:
            generated_id = "BIGSERIAL PRIMARY KEY" if self.database_url else "INTEGER PRIMARY KEY AUTOINCREMENT"
            statements = [
                """CREATE TABLE IF NOT EXISTS plans (
                    id TEXT PRIMARY KEY,
                    scenario TEXT NOT NULL,
                    engine TEXT NOT NULL,
                    matrix_source TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'proposed',
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    approved_at TEXT,
                    approved_by TEXT
                )""",
                f"""CREATE TABLE IF NOT EXISTS disruption_events (
                    id {generated_id},
                    plan_id TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(plan_id) REFERENCES plans(id)
                )""",
                f"""CREATE TABLE IF NOT EXISTS notifications (
                    id {generated_id},
                    plan_id TEXT NOT NULL,
                    partner_id TEXT NOT NULL,
                    message TEXT NOT NULL,
                    status TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(plan_id) REFERENCES plans(id)
                )""",
                "CREATE INDEX IF NOT EXISTS idx_plans_created_at ON plans(created_at DESC)",
                "CREATE INDEX IF NOT EXISTS idx_events_plan_id ON disruption_events(plan_id)",
                "CREATE INDEX IF NOT EXISTS idx_notifications_plan_id ON notifications(plan_id)",
            ]
            for statement in statements:
                connection.execute(statement)
            if not self.database_url:
                connection.execute("PRAGMA optimize")

    def save_plan(self, plan: OptimizeResponse) -> None:
        with self._connect() as connection:
            if self.database_url:
                connection.execute(
                    """INSERT INTO plans
                    (id, scenario, engine, matrix_source, status, payload_json, created_at)
                    VALUES (%s, %s, %s, %s, 'proposed', %s, %s)
                    ON CONFLICT (id) DO UPDATE SET
                        scenario = EXCLUDED.scenario,
                        engine = EXCLUDED.engine,
                        matrix_source = EXCLUDED.matrix_source,
                        status = 'proposed',
                        payload_json = EXCLUDED.payload_json,
                        created_at = EXCLUDED.created_at,
                        approved_at = NULL,
                        approved_by = NULL""",
                    (plan.id, plan.scenario, plan.engine, plan.matrix_source, plan.model_dump_json(), plan.generated_at),
                )
                return
            connection.execute(
                """INSERT OR REPLACE INTO plans
                (id, scenario, engine, matrix_source, status, payload_json, created_at)
                VALUES (?, ?, ?, ?, 'proposed', ?, ?)""",
                (plan.id, plan.scenario, plan.engine, plan.matrix_source, plan.model_dump_json(), plan.generated_at),
            )

    def get_plan(self, plan_id: str) -> dict[str, Any] | None:
        with self._connect() as connection:
            placeholder = "%s" if self.database_url else "?"
            row = connection.execute(f"SELECT * FROM plans WHERE id = {placeholder}", (plan_id,)).fetchone()
        if not row:
            return None
        payload = json.loads(row["payload_json"])
        payload.update({"status": row["status"], "approved_at": row["approved_at"], "approved_by": row["approved_by"]})
        return payload

    def list_plans(self, limit: int = 20) -> list[dict[str, Any]]:
        with self._connect() as connection:
            placeholder = "%s" if self.database_url else "?"
            rows = connection.execute(
                f"SELECT id, scenario, engine, matrix_source, status, created_at, approved_at, approved_by FROM plans ORDER BY created_at DESC LIMIT {placeholder}",
                (limit,),
            ).fetchall()
        return [dict(row) for row in rows]

    def approve_plan(self, plan_id: str, supervisor_id: str) -> dict[str, str] | None:
        approved_at = datetime.now(UTC).isoformat()
        with self._connect() as connection:
            placeholder = "%s" if self.database_url else "?"
            cursor = connection.execute(
                f"UPDATE plans SET status = 'approved', approved_at = {placeholder}, approved_by = {placeholder} WHERE id = {placeholder}",
                (approved_at, supervisor_id, plan_id),
            )
        if cursor.rowcount == 0:
            return None
        return {"plan_id": plan_id, "status": "approved", "approved_at": approved_at, "approved_by": supervisor_id}

    def save_event(self, plan_id: str, event_type: str, payload: dict[str, Any]) -> None:
        with self._connect() as connection:
            placeholders = ", ".join(["%s" if self.database_url else "?"] * 4)
            connection.execute(
                f"INSERT INTO disruption_events (plan_id, event_type, payload_json, created_at) VALUES ({placeholders})",
                (plan_id, event_type, json.dumps(payload), datetime.now(UTC).isoformat()),
            )

    def save_notification(self, plan_id: str, partner_id: str, message: str, status: str) -> None:
        with self._connect() as connection:
            placeholders = ", ".join(["%s" if self.database_url else "?"] * 5)
            connection.execute(
                f"INSERT INTO notifications (plan_id, partner_id, message, status, created_at) VALUES ({placeholders})",
                (plan_id, partner_id, message, status, datetime.now(UTC).isoformat()),
            )
