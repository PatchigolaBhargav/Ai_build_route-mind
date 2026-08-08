import {
  BASE_STOPS,
  HUB,
  Plan,
  Scenario,
  URGENT_PICKUP,
  VEHICLES,
} from "./routing";

type BackendPlan = {
  id: string;
  engine: string;
  matrix_source: string;
  scenario: string;
  routes: Array<{
    vehicle: {
      id: string;
      label: string;
      type: "bike" | "van" | "ev";
      capacity_kg: number;
      cod_limit: number;
      shift_start: number;
      shift_end: number;
      color: string;
    };
    stops: Array<{
      id: string;
      name: string;
      lat: number;
      lng: number;
      demand_kg: number;
      cod_amount: number;
      service_minutes: number;
      window_start: number;
      window_end: number;
      zone: "North" | "South" | "East" | "West" | "CBD";
      priority: "standard" | "urgent";
      arrival: number;
      departure: number;
      late_minutes: number;
      zone_violation: boolean;
    }>;
    distance_km: number;
    duration_minutes: number;
    load_kg: number;
    cod_amount: number;
    violations: string[];
  }>;
  metrics: {
    distance_km: number;
    duration_minutes: number;
    on_time_percent: number;
    served_stops: number;
    violations: number;
    estimated_co2_kg: number;
  };
  solve_time_ms: number;
  generated_at: string;
};

function stopPayload(stop: (typeof BASE_STOPS)[number]) {
  return {
    id: stop.id,
    name: stop.name,
    lat: stop.lat,
    lng: stop.lng,
    demand_kg: stop.demandKg,
    cod_amount: stop.codAmount,
    service_minutes: stop.serviceMinutes,
    window_start: stop.window[0],
    window_end: stop.window[1],
    zone: stop.zone,
    priority: stop.priority ?? "standard",
    allowed_vehicle_types: stop.zone === "CBD" ? ["bike", "ev"] : null,
  };
}

function problemPayload() {
  return {
    hub: HUB,
    stops: BASE_STOPS.map(stopPayload),
    vehicles: VEHICLES.map((vehicle) => ({
      id: vehicle.id,
      label: vehicle.label,
      type: vehicle.type,
      capacity_kg: vehicle.capacityKg,
      cod_limit: vehicle.codLimit,
      shift_start: 480,
      shift_end: vehicle.shiftEnd,
      color: vehicle.color,
    })),
    matrix_provider: "osrm",
    time_limit_seconds: 5,
    scenario: "base",
  };
}

function fromBackend(plan: BackendPlan): Plan {
  return {
    id: plan.id,
    engine: "OR-Tools",
    matrixSource: plan.matrix_source,
    scenario: plan.scenario as Scenario,
    solveTimeMs: plan.solve_time_ms,
    generatedAt: plan.generated_at,
    routes: plan.routes.map((route) => ({
      vehicle: {
        id: route.vehicle.id,
        label: route.vehicle.label,
        type: route.vehicle.type,
        capacityKg: route.vehicle.capacity_kg,
        codLimit: route.vehicle.cod_limit,
        shiftEnd: route.vehicle.shift_end,
        color: route.vehicle.color,
      },
      stops: route.stops.map((stop) => ({
        id: stop.id,
        name: stop.name,
        lat: stop.lat,
        lng: stop.lng,
        demandKg: stop.demand_kg,
        codAmount: stop.cod_amount,
        serviceMinutes: stop.service_minutes,
        window: [stop.window_start, stop.window_end],
        zone: stop.zone,
        priority: stop.priority,
        arrival: stop.arrival,
        departure: stop.departure,
        lateMinutes: stop.late_minutes,
        zoneViolation: stop.zone_violation,
      })),
      distanceKm: route.distance_km,
      durationMinutes: route.duration_minutes,
      loadKg: route.load_kg,
      codAmount: route.cod_amount,
      violations: route.violations,
    })),
    metrics: {
      distanceKm: plan.metrics.distance_km,
      durationMinutes: plan.metrics.duration_minutes,
      onTimePercent: plan.metrics.on_time_percent,
      servedStops: plan.metrics.served_stops,
      violations: plan.metrics.violations,
      estimatedCo2Kg: plan.metrics.estimated_co2_kg,
    },
  };
}

export async function requestBackendReplan(scenario: Exclude<Scenario, "base">, currentPlan: Plan): Promise<Plan> {
  const configuredApiUrl = process.env.NEXT_PUBLIC_ROUTEMIND_API_URL?.replace(/\/$/, "");
  const apiUrl = configuredApiUrl ?? (window.location.hostname === "localhost" ? "http://localhost:8000" : "");
  const event = scenario === "new-pickup"
    ? { type: "new_pickup", stop: stopPayload(URGENT_PICKUP) }
    : { type: "failed_delivery", failed_stop_id: "S06" };
  const response = await fetch(`${apiUrl}/api/replan`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      problem: problemPayload(),
      event,
      current_routes: currentPlan.routes.map((route) => route.stops.map((stop) => stop.id)),
    }),
  });
  if (!response.ok) throw new Error(`Optimizer service returned ${response.status}`);
  return fromBackend(await response.json());
}
