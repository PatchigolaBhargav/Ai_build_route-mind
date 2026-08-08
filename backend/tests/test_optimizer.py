import json
from pathlib import Path

from app.matrix import build_haversine_matrix
from app.models import OptimizeRequest
from app.optimizer import solve_route_problem


DATA = Path(__file__).resolve().parents[1] / "data"


def load_problem() -> OptimizeRequest:
    return OptimizeRequest.model_validate_json((DATA / "demo_problem.json").read_text(encoding="utf-8"))


def test_ortools_returns_feasible_plan() -> None:
    problem = load_problem()
    matrix = build_haversine_matrix([problem.hub, *problem.stops])
    plan = solve_route_problem(problem, matrix)

    assert plan.engine == "OR-Tools"
    assert plan.metrics.served_stops == len(problem.stops)
    assert plan.metrics.dropped_stops == 0
    assert plan.metrics.violations == 0
    assert plan.solve_time_ms < 30_000
    assert {stop.id for route in plan.routes for stop in route.stops} == {stop.id for stop in problem.stops}
    assert all(route.load_kg <= route.vehicle.capacity_kg for route in plan.routes)
    assert all(route.cod_amount <= route.vehicle.cod_limit for route in plan.routes)


def test_warm_started_replan_accepts_new_pickup() -> None:
    problem = load_problem()
    matrix = build_haversine_matrix([problem.hub, *problem.stops])
    first = solve_route_problem(problem, matrix)
    problem.previous_routes = [[stop.id for stop in route.stops] for route in first.routes]
    problem.scenario = "replan"
    second = solve_route_problem(problem, matrix)

    assert second.metrics.served_stops == len(problem.stops)
    assert second.metrics.violations == 0
