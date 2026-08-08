from __future__ import annotations

import httpx

from .database import PlanRepository


class NotificationService:
    def __init__(self, repository: PlanRepository, webhook_url: str | None = None):
        self.repository = repository
        self.webhook_url = webhook_url

    async def notify(self, plan_id: str, partner_ids: list[str], message: str) -> list[dict[str, str]]:
        results: list[dict[str, str]] = []
        for partner_id in partner_ids:
            status = "simulated"
            if self.webhook_url:
                async with httpx.AsyncClient(timeout=10) as client:
                    response = await client.post(
                        self.webhook_url,
                        json={"plan_id": plan_id, "partner_id": partner_id, "message": message},
                    )
                    response.raise_for_status()
                status = "sent"
            self.repository.save_notification(plan_id, partner_id, message, status)
            results.append({"partner_id": partner_id, "status": status})
        return results
