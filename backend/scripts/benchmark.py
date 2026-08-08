from __future__ import annotations

import json
from pathlib import Path

from app.matrix import build_haversine_matrix
from app.models import OptimizeRequest
from app.optimizer import solve_route_problem


ROOT = Path(__file__).resolve().parents[1]


def naive_distance(problem: OptimizeRequest, distances: list[list[float]]) -> float:
    routes: list[list[int]] = [[] for _ in problem.vehicles]
    for index in range(1, len(problem.stops) + 1):
        routes[(index - 1) % len(problem.vehicles)].append(index)
    total = 0.0
    for route in routes:
        cursor = 0
        for node in route:
            total += distances[cursor][node]
            cursor = node
        total += distances[cursor][0]
    return total / 1000


def main() -> None:
    problem = OptimizeRequest.model_validate_json((ROOT / "data" / "demo_problem.json").read_text(encoding="utf-8"))
    matrix = build_haversine_matrix([problem.hub, *problem.stops])
    plan = solve_route_problem(problem, matrix)
    baseline = naive_distance(problem, matrix.distances_meters)
    result = {
        "dataset": "Bengaluru six-stop validation fixture",
        "baseline": "naive round-robin",
        "baseline_distance_km": round(baseline, 3),
        "ortools_distance_km": plan.metrics.distance_km,
        "distance_improvement_percent": round((baseline - plan.metrics.distance_km) / baseline * 100, 2),
        "served_stops": plan.metrics.served_stops,
        "violations": plan.metrics.violations,
        "solve_time_ms": plan.solve_time_ms,
        "matrix_source": plan.matrix_source,
    }
    output = ROOT.parent / "docs" / "benchmark-results.json"
    output.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
