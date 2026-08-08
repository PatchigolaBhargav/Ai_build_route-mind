from __future__ import annotations

import math
from dataclasses import dataclass

import httpx

from .models import HubInput, StopInput


@dataclass(frozen=True)
class MatrixResult:
    durations_seconds: list[list[float]]
    distances_meters: list[list[float]]
    source: str


def _haversine_km(a: HubInput | StopInput, b: HubInput | StopInput) -> float:
    earth_radius_km = 6371.0
    lat1, lat2 = math.radians(a.lat), math.radians(b.lat)
    dlat = math.radians(b.lat - a.lat)
    dlng = math.radians(b.lng - a.lng)
    value = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return earth_radius_km * 2 * math.asin(math.sqrt(value))


def build_haversine_matrix(
    points: list[HubInput | StopInput], speed_kph: float = 24.0, traffic_multiplier: float = 1.22
) -> MatrixResult:
    distances: list[list[float]] = []
    durations: list[list[float]] = []
    for origin in points:
        distance_row: list[float] = []
        duration_row: list[float] = []
        for destination in points:
            km = _haversine_km(origin, destination)
            distance_row.append(km * 1000)
            duration_row.append(0 if km == 0 else (km / speed_kph) * 3600 * traffic_multiplier)
        distances.append(distance_row)
        durations.append(duration_row)
    return MatrixResult(durations, distances, "haversine-fallback")


async def fetch_osrm_matrix(
    points: list[HubInput | StopInput], base_url: str, timeout_seconds: float = 15.0
) -> MatrixResult:
    if len(points) > 100:
        raise ValueError("The configured OSRM endpoint supports at most 100 coordinates per table request")
    coordinates = ";".join(f"{point.lng:.6f},{point.lat:.6f}" for point in points)
    url = f"{base_url.rstrip('/')}/table/v1/driving/{coordinates}"
    params = {"annotations": "duration,distance", "fallback_speed": "18"}
    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        response = await client.get(url, params=params)
        response.raise_for_status()
    payload = response.json()
    if payload.get("code") != "Ok" or not payload.get("durations") or not payload.get("distances"):
        raise ValueError(f"OSRM matrix request failed: {payload.get('message') or payload.get('code')}")
    return MatrixResult(payload["durations"], payload["distances"], "osrm-openstreetmap")
