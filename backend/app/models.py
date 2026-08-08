from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class HubInput(BaseModel):
    id: str
    name: str
    lat: float
    lng: float


class StopInput(BaseModel):
    id: str
    name: str
    lat: float
    lng: float
    demand_kg: int = Field(ge=0)
    cod_amount: int = Field(ge=0)
    service_minutes: int = Field(default=5, ge=0)
    window_start: int = Field(default=480, ge=0, le=1440)
    window_end: int = Field(default=960, ge=0, le=1440)
    zone: str = "Unzoned"
    priority: Literal["standard", "urgent"] = "standard"
    allowed_vehicle_types: list[str] | None = None

    @model_validator(mode="after")
    def validate_window(self) -> "StopInput":
        if self.window_end < self.window_start:
            raise ValueError("window_end must be greater than or equal to window_start")
        return self


class VehicleInput(BaseModel):
    id: str
    label: str
    type: str
    capacity_kg: int = Field(gt=0)
    cod_limit: int = Field(ge=0)
    shift_start: int = Field(default=480, ge=0, le=1440)
    shift_end: int = Field(default=960, ge=0, le=1440)
    color: str = "#5167b8"

    @model_validator(mode="after")
    def validate_shift(self) -> "VehicleInput":
        if self.shift_end <= self.shift_start:
            raise ValueError("shift_end must be after shift_start")
        return self


class OptimizeRequest(BaseModel):
    hub: HubInput
    stops: list[StopInput] = Field(min_length=1, max_length=250)
    vehicles: list[VehicleInput] = Field(min_length=1, max_length=50)
    time_matrix_seconds: list[list[float]] | None = None
    distance_matrix_meters: list[list[float]] | None = None
    matrix_provider: Literal["haversine", "osrm"] = "haversine"
    time_limit_seconds: int = Field(default=5, ge=1, le=29)
    allow_dropped_stops: bool = False
    previous_routes: list[list[str]] | None = None
    scenario: str = "base"


class DisruptionEvent(BaseModel):
    type: Literal["new_pickup", "failed_delivery"]
    stop: StopInput | None = None
    failed_stop_id: str | None = None

    @model_validator(mode="after")
    def validate_event(self) -> "DisruptionEvent":
        if self.type == "new_pickup" and not self.stop:
            raise ValueError("new_pickup requires stop")
        if self.type == "failed_delivery" and not self.failed_stop_id:
            raise ValueError("failed_delivery requires failed_stop_id")
        return self


class ReplanRequest(BaseModel):
    problem: OptimizeRequest
    event: DisruptionEvent
    current_routes: list[list[str]] | None = None


class ScheduledStopOutput(BaseModel):
    id: str
    name: str
    lat: float
    lng: float
    demand_kg: int
    cod_amount: int
    service_minutes: int
    window_start: int
    window_end: int
    zone: str
    priority: str
    arrival: int
    departure: int
    late_minutes: int
    zone_violation: bool = False


class RouteOutput(BaseModel):
    vehicle: VehicleInput
    stops: list[ScheduledStopOutput]
    distance_km: float
    duration_minutes: int
    load_kg: int
    cod_amount: int
    violations: list[str]


class PlanMetricsOutput(BaseModel):
    distance_km: float
    duration_minutes: int
    on_time_percent: float
    served_stops: int
    dropped_stops: int
    violations: int
    estimated_co2_kg: float


class OptimizeResponse(BaseModel):
    id: str
    engine: str
    matrix_source: str
    scenario: str
    routes: list[RouteOutput]
    metrics: PlanMetricsOutput
    solve_time_ms: int
    generated_at: str
    dropped_stop_ids: list[str]


class ApprovalRequest(BaseModel):
    supervisor_id: str


class NotificationRequest(BaseModel):
    plan_id: str
    partner_ids: list[str]
    message: str
