import json
from pathlib import Path

from app.importers import import_amazon_route


SAMPLE = Path(__file__).resolve().parents[1] / "data" / "amazon_sample"


def load(name: str):
    return json.loads((SAMPLE / name).read_text(encoding="utf-8"))


def test_imports_official_amazon_json_shape() -> None:
    problem = import_amazon_route(
        load("route_data.json"),
        load("package_data.json"),
        load("travel_times.json"),
        "RouteID_RouteMindDemo",
    )

    assert problem.hub.id == "AA"
    assert len(problem.stops) == 5
    assert problem.time_matrix_seconds is not None
    assert len(problem.time_matrix_seconds) == 6
    assert problem.vehicles[0].capacity_kg >= sum(stop.demand_kg for stop in problem.stops)
    assert all(stop.service_minutes > 0 for stop in problem.stops)
