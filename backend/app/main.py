from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager

import httpx
from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import PlanRepository
from .importers import import_amazon_route
from .matrix import MatrixResult, build_haversine_matrix, fetch_osrm_matrix
from .models import (
    ApprovalRequest,
    NotificationRequest,
    OptimizeRequest,
    OptimizeResponse,
    ReplanRequest,
)
from .notifications import NotificationService
from .optimizer import solve_route_problem

settings = get_settings()
repository = PlanRepository(settings.database_url or settings.database_path)
notifications = NotificationService(repository, settings.notification_webhook_url)


@asynccontextmanager
async def lifespan(_: FastAPI):
    repository.initialize()
    yield


app = FastAPI(
    title="RouteMind Optimization API",
    version="1.0.0",
    description="OR-Tools route planning, Amazon-format ingestion, OSM matrices, re-planning and supervisor workflows.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_api_key(x_routemind_key: str | None = Header(default=None)) -> None:
    if not x_routemind_key or x_routemind_key != settings.api_key:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid RouteMind API key")


async def resolve_matrix(problem: OptimizeRequest) -> MatrixResult:
    points = [problem.hub, *problem.stops]
    if problem.time_matrix_seconds:
        distances = problem.distance_matrix_meters
        if not distances:
            fallback = build_haversine_matrix(points)
            distances = fallback.distances_meters
        return MatrixResult(problem.time_matrix_seconds, distances, "provided-amazon-matrix")
    if problem.matrix_provider == "osrm":
        try:
            return await fetch_osrm_matrix(points, settings.osrm_base_url)
        except (ValueError, OSError, httpx.HTTPError) as error:
            fallback = build_haversine_matrix(points)
            return MatrixResult(fallback.durations_seconds, fallback.distances_meters, f"haversine-fallback:{type(error).__name__}")
    return build_haversine_matrix(points)


async def optimize_and_store(problem: OptimizeRequest) -> OptimizeResponse:
    matrix = await resolve_matrix(problem)
    try:
        plan = await asyncio.to_thread(solve_route_problem, problem, matrix)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    repository.save_plan(plan)
    return plan


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "routemind-optimizer", "version": app.version}


@app.post("/api/optimize", response_model=OptimizeResponse)
async def optimize(problem: OptimizeRequest) -> OptimizeResponse:
    return await optimize_and_store(problem)


@app.post("/api/replan", response_model=OptimizeResponse)
async def replan(request: ReplanRequest) -> OptimizeResponse:
    problem = request.problem.model_copy(deep=True)
    if request.event.type == "new_pickup" and request.event.stop:
        problem.stops.append(request.event.stop)
        problem.scenario = "new-pickup"
    elif request.event.type == "failed_delivery" and request.event.failed_stop_id:
        problem.stops = [stop for stop in problem.stops if stop.id != request.event.failed_stop_id]
        problem.scenario = "failed-delivery"
    problem.previous_routes = request.current_routes
    problem.time_matrix_seconds = None
    problem.distance_matrix_meters = None
    plan = await optimize_and_store(problem)
    repository.save_event(plan.id, request.event.type, request.event.model_dump(mode="json"))
    return plan


@app.post("/api/datasets/amazon/import", response_model=OptimizeRequest)
async def import_amazon_dataset(
    route_id: str = Query(...),
    route_data: UploadFile = File(...),
    package_data: UploadFile = File(...),
    travel_times: UploadFile = File(...),
) -> OptimizeRequest:
    try:
        route_json = json.loads(await route_data.read())
        package_json = json.loads(await package_data.read())
        travel_json = json.loads(await travel_times.read())
        return import_amazon_route(route_json, package_json, travel_json, route_id)
    except (json.JSONDecodeError, UnicodeDecodeError, ValueError, KeyError) as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.get("/api/plans")
def list_plans(limit: int = Query(default=20, ge=1, le=100)) -> dict[str, object]:
    return {"plans": repository.list_plans(limit)}


@app.get("/api/plans/{plan_id}")
def get_plan(plan_id: str) -> dict[str, object]:
    plan = repository.get_plan(plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    return plan


@app.post("/api/plans/{plan_id}/approve", dependencies=[Depends(require_api_key)])
def approve_plan(plan_id: str, approval: ApprovalRequest) -> dict[str, str]:
    result = repository.approve_plan(plan_id, approval.supervisor_id)
    if not result:
        raise HTTPException(status_code=404, detail="Plan not found")
    return result


@app.post("/api/notifications", dependencies=[Depends(require_api_key)])
async def notify_partners(request: NotificationRequest) -> dict[str, object]:
    if not repository.get_plan(request.plan_id):
        raise HTTPException(status_code=404, detail="Plan not found")
    results = await notifications.notify(request.plan_id, request.partner_ids, request.message)
    return {"plan_id": request.plan_id, "notifications": results}
