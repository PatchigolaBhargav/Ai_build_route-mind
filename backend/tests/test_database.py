from pathlib import Path

from app.database import PlanRepository
from app.matrix import build_haversine_matrix
from app.models import OptimizeRequest
from app.optimizer import solve_route_problem


DATA = Path(__file__).resolve().parents[1] / "data"


def test_plan_approval_and_notification_history(tmp_path: Path) -> None:
    repository = PlanRepository(tmp_path / "test.db")
    repository.initialize()
    problem = OptimizeRequest.model_validate_json((DATA / "demo_problem.json").read_text(encoding="utf-8"))
    plan = solve_route_problem(problem, build_haversine_matrix([problem.hub, *problem.stops]))
    repository.save_plan(plan)

    approval = repository.approve_plan(plan.id, "supervisor-1")
    repository.save_notification(plan.id, "partner-1", "Route approved", "simulated")

    assert approval is not None
    assert repository.get_plan(plan.id)["status"] == "approved"
    assert repository.list_plans()[0]["approved_by"] == "supervisor-1"
