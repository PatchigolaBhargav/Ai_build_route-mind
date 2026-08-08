from __future__ import annotations

import math
from datetime import datetime
from typing import Any

from .models import HubInput, OptimizeRequest, StopInput, VehicleInput


def _is_missing(value: Any) -> bool:
    return value is None or (isinstance(value, float) and math.isnan(value)) or str(value).lower() == "nan"


def _minutes_from_departure(value: Any, departure: datetime) -> int | None:
    if _is_missing(value):
        return None
    parsed = datetime.strptime(str(value), "%Y-%m-%d %H:%M:%S")
    return max(0, int((parsed - departure).total_seconds() // 60))


def import_amazon_route(
    route_data: dict[str, Any],
    package_data: dict[str, Any],
    travel_times: dict[str, Any],
    route_id: str,
) -> OptimizeRequest:
    if route_id not in route_data:
        raise ValueError(f"Route id {route_id} is not present in route_data.json")
    route = route_data[route_id]
    package_route = package_data.get(route_id, {})
    travel_route = travel_times.get(route_id, {})
    raw_stops = route.get("stops", {})
    if not raw_stops:
        raise ValueError("Selected Amazon route contains no stops")

    station_items = [(stop_id, stop) for stop_id, stop in raw_stops.items() if stop.get("type") == "Station"]
    if not station_items:
        station_items = [next(iter(raw_stops.items()))]
    station_id, station = station_items[0]
    departure = datetime.strptime(
        f"{route['date_YYYY_MM_DD']} {route['departure_time_utc']}", "%Y-%m-%d %H:%M:%S"
    )

    stops: list[StopInput] = []
    for stop_id, raw_stop in raw_stops.items():
        if stop_id == station_id or raw_stop.get("type") == "Station":
            continue
        packages = package_route.get(stop_id, {})
        service_seconds = sum(float(package.get("planned_service_time_seconds", 0) or 0) for package in packages.values())
        volume_cm3 = 0.0
        starts: list[int] = []
        ends: list[int] = []
        for package in packages.values():
            dimensions = package.get("dimensions", {})
            volume_cm3 += float(dimensions.get("depth_cm", 0) or 0) * float(dimensions.get("height_cm", 0) or 0) * float(dimensions.get("width_cm", 0) or 0)
            window = package.get("time_window", {})
            start = _minutes_from_departure(window.get("start_time_utc"), departure)
            end = _minutes_from_departure(window.get("end_time_utc"), departure)
            if start is not None:
                starts.append(start)
            if end is not None:
                ends.append(end)
        window_start = 480 + (max(starts) if starts else 0)
        window_end = 480 + (min(ends) if ends else 480)
        if window_end < window_start:
            window_start, window_end = 480, 960
        demand_kg = max(1, int(round(volume_cm3 / 5000))) if packages else 1
        stops.append(
            StopInput(
                id=stop_id,
                name=f"Amazon stop {stop_id}",
                lat=raw_stop["lat"],
                lng=raw_stop["lng"],
                demand_kg=demand_kg,
                cod_amount=0,
                service_minutes=max(1, int(math.ceil(service_seconds / 60))),
                window_start=min(1439, window_start),
                window_end=min(1440, max(window_start, window_end)),
                zone=raw_stop.get("zone_id") or "Unzoned",
            )
        )

    order = [station_id, *[stop.id for stop in stops]]
    has_complete_matrix = all(
        origin in travel_route and all(destination in travel_route[origin] for destination in order)
        for origin in order
    )
    matrix = [[float(travel_route[origin][destination]) for destination in order] for origin in order] if has_complete_matrix else []
    vehicle_capacity_kg = max(sum(stop.demand_kg for stop in stops), int(route.get("executor_capacity_cm3", 0) / 50000), 1)
    return OptimizeRequest(
        hub=HubInput(id=station_id, name=route.get("station_code", "Amazon station"), lat=station["lat"], lng=station["lng"]),
        stops=stops,
        vehicles=[
            VehicleInput(
                id=f"{route_id}-vehicle",
                label=f"Amazon route {route_id[-8:]}",
                type="van",
                capacity_kg=vehicle_capacity_kg,
                cod_limit=0,
                shift_start=480,
                shift_end=1080,
                color="#5167b8",
            )
        ],
        time_matrix_seconds=matrix if has_complete_matrix else None,
        matrix_provider="haversine" if not has_complete_matrix else "haversine",
        time_limit_seconds=10,
        scenario=f"amazon:{route_id}",
    )
