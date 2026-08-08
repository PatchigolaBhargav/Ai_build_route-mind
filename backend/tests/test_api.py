import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app


DATA = Path(__file__).resolve().parents[1] / "data"


def test_full_api_journey() -> None:
    problem = json.loads((DATA / "demo_problem.json").read_text(encoding="utf-8"))
    with TestClient(app) as client:
        assert client.get("/health").json()["status"] == "ok"
        optimized = client.post("/api/optimize", json=problem)
        assert optimized.status_code == 200
        plan = optimized.json()
        assert plan["metrics"]["violations"] == 0

        replan = client.post(
            "/api/replan",
            json={
                "problem": problem,
                "event": {
                    "type": "new_pickup",
                    "stop": {
                        "id": "P99",
                        "name": "Urgent pickup",
                        "lat": 12.9611,
                        "lng": 77.6387,
                        "demand_kg": 4,
                        "cod_amount": 0,
                        "service_minutes": 5,
                        "window_start": 600,
                        "window_end": 780,
                        "zone": "East"
                    }
                },
                "current_routes": [[stop["id"] for stop in route["stops"]] for route in plan["routes"]]
            },
        )
        assert replan.status_code == 200
        assert replan.json()["metrics"]["served_stops"] == len(problem["stops"]) + 1

        approval = client.post(
            f"/api/plans/{plan['id']}/approve",
            json={"supervisor_id": "integration-test"},
            headers={"X-RouteMind-Key": "routemind-dev-key"},
        )
        assert approval.status_code == 200
        assert approval.json()["status"] == "approved"

        notification = client.post(
            "/api/notifications",
            json={"plan_id": plan["id"], "partner_ids": ["partner-1"], "message": "Approved route"},
            headers={"X-RouteMind-Key": "routemind-dev-key"},
        )
        assert notification.status_code == 200
        assert notification.json()["notifications"][0]["status"] == "simulated"
