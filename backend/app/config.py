from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    database_path: Path
    database_url: str | None
    api_key: str
    matrix_provider: str
    osrm_base_url: str
    notification_webhook_url: str | None
    cors_origins: tuple[str, ...]


def get_settings() -> Settings:
    root = Path(__file__).resolve().parents[1]
    origins = tuple(
        origin.strip()
        for origin in os.getenv("ROUTEMIND_CORS_ORIGINS", "http://localhost:3000").split(",")
        if origin.strip()
    )
    return Settings(
        database_path=Path(os.getenv("ROUTEMIND_DATABASE_PATH", root / "data" / "routemind.db")),
        database_url=os.getenv("ROUTEMIND_DATABASE_URL") or os.getenv("DATABASE_URL") or None,
        api_key=os.getenv("ROUTEMIND_API_KEY", "routemind-dev-key"),
        matrix_provider=os.getenv("ROUTEMIND_MATRIX_PROVIDER", "haversine"),
        osrm_base_url=os.getenv("ROUTEMIND_OSRM_BASE_URL", "https://router.project-osrm.org"),
        notification_webhook_url=os.getenv("ROUTEMIND_NOTIFICATION_WEBHOOK_URL") or None,
        cors_origins=origins,
    )
