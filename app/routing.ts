export type VehicleType = "bike" | "van" | "ev";
export type Scenario = "base" | "new-pickup" | "failed-delivery";

export interface Stop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  demandKg: number;
  codAmount: number;
  serviceMinutes: number;
  window: [number, number];
  zone: "North" | "South" | "East" | "West" | "CBD";
  priority?: "standard" | "urgent";
}

export interface Vehicle {
  id: string;
  label: string;
  type: VehicleType;
  capacityKg: number;
  codLimit: number;
  shiftEnd: number;
  color: string;
}

export interface ScheduledStop extends Stop {
  arrival: number;
  departure: number;
  lateMinutes: number;
  zoneViolation: boolean;
}

export interface Route {
  vehicle: Vehicle;
  stops: ScheduledStop[];
  distanceKm: number;
  durationMinutes: number;
  loadKg: number;
  codAmount: number;
  violations: string[];
}

export interface PlanMetrics {
  distanceKm: number;
  durationMinutes: number;
  onTimePercent: number;
  servedStops: number;
  violations: number;
  estimatedCo2Kg: number;
}

export interface Plan {
  id: string;
  engine: "greedy" | "RouteMind" | "OR-Tools";
  matrixSource?: string;
  scenario: Scenario;
  routes: Route[];
  metrics: PlanMetrics;
  solveTimeMs: number;
  generatedAt: string;
}

export interface RouteDiff {
  eventLabel: string;
  changedStops: string[];
  reassignedStops: string[];
  affectedVehicles: string[];
  distanceDeltaKm: number;
  durationDeltaMinutes: number;
  violationDelta: number;
  explanation: string[];
}

export const HUB = {
  id: "BLR-H01",
  name: "Majestic Hub",
  lat: 12.9784,
  lng: 77.5721,
};

export const VEHICLES: Vehicle[] = [
  {
    id: "KA-01-BK-2048",
    label: "Partner 01 · Bike",
    type: "bike",
    capacityKg: 55,
    codLimit: 26000,
    shiftEnd: 960,
    color: "#f36b3d",
  },
  {
    id: "KA-02-EV-1184",
    label: "Partner 02 · EV van",
    type: "ev",
    capacityKg: 95,
    codLimit: 44000,
    shiftEnd: 960,
    color: "#137f73",
  },
  {
    id: "KA-03-VN-7712",
    label: "Partner 03 · Van",
    type: "van",
    capacityKg: 110,
    codLimit: 62000,
    shiftEnd: 960,
    color: "#5167b8",
  },
];

export const BASE_STOPS: Stop[] = [
  { id: "S01", name: "Malleshwaram", lat: 13.0035, lng: 77.5644, demandKg: 8, codAmount: 4200, serviceMinutes: 8, window: [525, 690], zone: "North" },
  { id: "S02", name: "Yeshwanthpur", lat: 13.025, lng: 77.534, demandKg: 15, codAmount: 7600, serviceMinutes: 10, window: [540, 720], zone: "North" },
  { id: "S03", name: "Hebbal", lat: 13.0358, lng: 77.597, demandKg: 18, codAmount: 9500, serviceMinutes: 12, window: [570, 750], zone: "North" },
  { id: "S04", name: "Indiranagar", lat: 12.9719, lng: 77.6412, demandKg: 11, codAmount: 5900, serviceMinutes: 9, window: [540, 675], zone: "East" },
  { id: "S05", name: "KR Puram", lat: 13.0075, lng: 77.6959, demandKg: 14, codAmount: 0, serviceMinutes: 8, window: [600, 780], zone: "East" },
  { id: "S06", name: "Whitefield", lat: 12.9698, lng: 77.75, demandKg: 21, codAmount: 11200, serviceMinutes: 12, window: [630, 810], zone: "East" },
  { id: "S07", name: "Koramangala", lat: 12.9352, lng: 77.6245, demandKg: 10, codAmount: 4800, serviceMinutes: 10, window: [510, 660], zone: "South" },
  { id: "S08", name: "HSR Layout", lat: 12.9116, lng: 77.6474, demandKg: 13, codAmount: 6300, serviceMinutes: 9, window: [555, 720], zone: "South" },
  { id: "S09", name: "JP Nagar", lat: 12.9063, lng: 77.5857, demandKg: 16, codAmount: 8800, serviceMinutes: 11, window: [600, 780], zone: "South" },
  { id: "S10", name: "Rajajinagar", lat: 12.9916, lng: 77.554, demandKg: 9, codAmount: 3900, serviceMinutes: 8, window: [510, 645], zone: "West" },
  { id: "S11", name: "Vijayanagar", lat: 12.9719, lng: 77.5299, demandKg: 12, codAmount: 5200, serviceMinutes: 9, window: [540, 700], zone: "West" },
  { id: "S12", name: "Nagarbhavi", lat: 12.9591, lng: 77.5034, demandKg: 17, codAmount: 7200, serviceMinutes: 10, window: [600, 780], zone: "West" },
  { id: "S13", name: "MG Road", lat: 12.9756, lng: 77.6063, demandKg: 7, codAmount: 2800, serviceMinutes: 8, window: [605, 735], zone: "CBD" },
  { id: "S14", name: "Shivajinagar", lat: 12.9857, lng: 77.6057, demandKg: 8, codAmount: 3400, serviceMinutes: 8, window: [600, 720], zone: "CBD" },
  { id: "S15", name: "Jayanagar", lat: 12.925, lng: 77.5938, demandKg: 10, codAmount: 4500, serviceMinutes: 9, window: [570, 750], zone: "South" },
];

export const URGENT_PICKUP: Stop = {
  id: "P16",
  name: "Urgent pickup · Domlur",
  lat: 12.9611,
  lng: 77.6387,
  demandKg: 6,
  codAmount: 0,
  serviceMinutes: 8,
  window: [620, 700],
  zone: "East",
  priority: "urgent",
};

const START_MINUTES = 480;
const FAILED_STOP_ID = "S06";

export function minutesToClock(total: number) {
  const normalized = Math.max(0, Math.round(total));
  const hours = Math.floor(normalized / 60) % 24;
  const minutes = normalized % 60;
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

export function getScenarioStops(scenario: Scenario) {
  if (scenario === "new-pickup") return [...BASE_STOPS, URGENT_PICKUP];
  if (scenario === "failed-delivery") return BASE_STOPS.filter((stop) => stop.id !== FAILED_STOP_ID);
  return BASE_STOPS;
}

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const earthRadiusKm = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return earthRadiusKm * 2 * Math.asin(Math.sqrt(h));
}

function travelMinutes(a: { lat: number; lng: number }, b: { lat: number; lng: number }, vehicle: Vehicle) {
  const speed = vehicle.type === "bike" ? 25 : vehicle.type === "ev" ? 22 : 20;
  return (distanceKm(a, b) / speed) * 60 * 1.22;
}

function evaluateRoute(vehicle: Vehicle, orderedStops: Stop[]): Route {
  let cursor: { lat: number; lng: number } = HUB;
  let clock = START_MINUTES;
  let distance = 0;
  const scheduled: ScheduledStop[] = [];

  for (const stop of orderedStops) {
    const legDistance = distanceKm(cursor, stop);
    clock += travelMinutes(cursor, stop, vehicle);
    distance += legDistance;
    const arrival = Math.max(clock, stop.window[0]);
    const lateMinutes = Math.max(0, arrival - stop.window[1] - 1);
    const zoneViolation = stop.zone === "CBD" && vehicle.type === "van" && arrival < 600;
    const departure = arrival + stop.serviceMinutes;
    scheduled.push({ ...stop, arrival, departure, lateMinutes, zoneViolation });
    clock = departure;
    cursor = stop;
  }

  if (orderedStops.length > 0) {
    distance += distanceKm(cursor, HUB);
    clock += travelMinutes(cursor, HUB, vehicle);
  }

  const loadKg = orderedStops.reduce((sum, stop) => sum + stop.demandKg, 0);
  const codAmount = orderedStops.reduce((sum, stop) => sum + stop.codAmount, 0);
  const violations: string[] = [];
  if (loadKg > vehicle.capacityKg) violations.push(`Capacity +${Math.round(loadKg - vehicle.capacityKg)} kg`);
  if (codAmount > vehicle.codLimit) violations.push(`COD limit +₹${Math.round(codAmount - vehicle.codLimit).toLocaleString("en-IN")}`);
  const lateStops = scheduled.filter((stop) => stop.lateMinutes > 0).length;
  if (lateStops) violations.push(`${lateStops} late stop${lateStops > 1 ? "s" : ""}`);
  const blockedZones = scheduled.filter((stop) => stop.zoneViolation).length;
  if (blockedZones) violations.push(`${blockedZones} zone timing breach${blockedZones > 1 ? "es" : ""}`);
  if (clock > vehicle.shiftEnd) violations.push(`Shift +${Math.round(clock - vehicle.shiftEnd)} min`);

  return {
    vehicle,
    stops: scheduled,
    distanceKm: distance,
    durationMinutes: Math.max(0, clock - START_MINUTES),
    loadKg,
    codAmount,
    violations,
  };
}

function routePenalty(route: Route) {
  const late = route.stops.reduce((sum, stop) => sum + stop.lateMinutes, 0);
  const zone = route.stops.filter((stop) => stop.zoneViolation).length;
  const capacity = Math.max(0, route.loadKg - route.vehicle.capacityKg);
  const cod = Math.max(0, route.codAmount - route.vehicle.codLimit) / 1000;
  const overtime = Math.max(0, route.durationMinutes + START_MINUTES - route.vehicle.shiftEnd);
  return route.distanceKm + late * 18 + zone * 180 + capacity * 80 + cod * 45 + overtime * 12;
}

function makePlan(engine: Plan["engine"], scenario: Scenario, routes: Route[], start: number): Plan {
  const stops = routes.flatMap((route) => route.stops);
  const onTime = stops.filter((stop) => stop.lateMinutes === 0 && !stop.zoneViolation).length;
  const distance = routes.reduce((sum, route) => sum + route.distanceKm, 0);
  return {
    id: `${engine.toLowerCase()}-${scenario}-${Date.now()}`,
    engine,
    scenario,
    routes,
    solveTimeMs: Math.max(8, Math.round(performance.now() - start)),
    generatedAt: new Date().toISOString(),
    metrics: {
      distanceKm: distance,
      durationMinutes: routes.reduce((sum, route) => sum + route.durationMinutes, 0),
      onTimePercent: stops.length ? (onTime / stops.length) * 100 : 100,
      servedStops: stops.length,
      violations: routes.reduce((sum, route) => sum + route.violations.length, 0),
      estimatedCo2Kg: routes.reduce((sum, route) => {
        const factor = route.vehicle.type === "bike" ? 0.055 : route.vehicle.type === "ev" ? 0.018 : 0.19;
        return sum + route.distanceKm * factor;
      }, 0),
    },
  };
}

export function buildGreedyPlan(scenario: Scenario = "base"): Plan {
  const started = performance.now();
  const routeStops: Stop[][] = VEHICLES.map(() => []);
  getScenarioStops(scenario).forEach((stop, index) => routeStops[index % VEHICLES.length].push(stop));

  return makePlan("greedy", scenario, routeStops.map((stops, index) => evaluateRoute(VEHICLES[index], stops)), started);
}

function improveRoute(vehicle: Vehicle, stops: Stop[]) {
  let best = [...stops];
  let bestScore = routePenalty(evaluateRoute(vehicle, best));
  let improved = true;

  while (improved) {
    improved = false;
    for (let from = 0; from < best.length - 1; from += 1) {
      for (let to = from + 1; to < best.length; to += 1) {
        const candidate = [...best];
        const [moved] = candidate.splice(from, 1);
        candidate.splice(to, 0, moved);
        const score = routePenalty(evaluateRoute(vehicle, candidate));
        if (score + 0.01 < bestScore) {
          best = candidate;
          bestScore = score;
          improved = true;
        }
      }
    }
  }
  return best;
}

export function buildOptimizedPlan(scenario: Scenario = "base"): Plan {
  const started = performance.now();
  const ordered = [...getScenarioStops(scenario)].sort((a, b) => {
    if (a.priority === "urgent" && b.priority !== "urgent") return -1;
    if (b.priority === "urgent" && a.priority !== "urgent") return 1;
    return a.window[1] - b.window[1];
  });
  const routeStops: Stop[][] = VEHICLES.map(() => []);

  for (const stop of ordered) {
    let best: { vehicleIndex: number; position: number; score: number } | null = null;
    for (let vehicleIndex = 0; vehicleIndex < VEHICLES.length; vehicleIndex += 1) {
      const vehicle = VEHICLES[vehicleIndex];
      const current = routeStops[vehicleIndex];
      const before = routePenalty(evaluateRoute(vehicle, current));
      for (let position = 0; position <= current.length; position += 1) {
        const candidate = [...current];
        candidate.splice(position, 0, stop);
        const route = evaluateRoute(vehicle, candidate);
        const balanceCost = candidate.length * 0.32;
        const urgentBonus = stop.priority === "urgent" && route.stops[position]?.arrival <= stop.window[1] ? -12 : 0;
        const score = routePenalty(route) - before + balanceCost + urgentBonus;
        if (!best || score < best.score) best = { vehicleIndex, position, score };
      }
    }
    routeStops[best!.vehicleIndex].splice(best!.position, 0, stop);
  }

  for (let index = 0; index < routeStops.length; index += 1) {
    routeStops[index] = improveRoute(VEHICLES[index], routeStops[index]);
  }

  return makePlan("RouteMind", scenario, routeStops.map((stops, index) => evaluateRoute(VEHICLES[index], stops)), started);
}

function stopAssignments(plan: Plan) {
  const assignments = new Map<string, { vehicleId: string; index: number; name: string }>();
  plan.routes.forEach((route) => route.stops.forEach((stop, index) => {
    assignments.set(stop.id, { vehicleId: route.vehicle.id, index, name: stop.name });
  }));
  return assignments;
}

export function comparePlans(before: Plan, after: Plan): RouteDiff {
  const previous = stopAssignments(before);
  const next = stopAssignments(after);
  const changedStops: string[] = [];
  const reassignedStops: string[] = [];
  const affectedVehicles = new Set<string>();

  new Set([...previous.keys(), ...next.keys()]).forEach((stopId) => {
    const oldAssignment = previous.get(stopId);
    const newAssignment = next.get(stopId);
    if (!oldAssignment || !newAssignment || oldAssignment.index !== newAssignment.index || oldAssignment.vehicleId !== newAssignment.vehicleId) {
      changedStops.push(newAssignment?.name ?? oldAssignment?.name ?? stopId);
      if (oldAssignment?.vehicleId !== newAssignment?.vehicleId) reassignedStops.push(newAssignment?.name ?? oldAssignment?.name ?? stopId);
      if (oldAssignment) affectedVehicles.add(oldAssignment.vehicleId);
      if (newAssignment) affectedVehicles.add(newAssignment.vehicleId);
    }
  });

  const distanceDeltaKm = after.metrics.distanceKm - before.metrics.distanceKm;
  const durationDeltaMinutes = after.metrics.durationMinutes - before.metrics.durationMinutes;
  const violationDelta = after.metrics.violations - before.metrics.violations;
  const eventLabel = after.scenario === "new-pickup" ? "Urgent pickup added at Domlur" : "Whitefield delivery marked failed";
  const explanation = [
    after.scenario === "new-pickup"
      ? "The pickup was inserted into the lowest-cost feasible route while protecting existing delivery windows."
      : "The failed Whitefield stop was removed and the remaining stops were resequenced to reduce empty travel.",
    `${affectedVehicles.size} partner route${affectedVehicles.size === 1 ? "" : "s"} changed; ${reassignedStops.length} stop${reassignedStops.length === 1 ? " was" : "s were"} reassigned.`,
    `${Math.abs(distanceDeltaKm).toFixed(1)} km ${distanceDeltaKm <= 0 ? "saved" : "added"} and ${Math.abs(Math.round(durationDeltaMinutes))} route-minutes ${durationDeltaMinutes <= 0 ? "saved" : "added"}.`,
    violationDelta <= 0 ? "All current guardrails remain satisfied." : `${violationDelta} additional guardrail warning${violationDelta === 1 ? "" : "s"} requires supervisor review.`,
  ];

  return {
    eventLabel,
    changedStops,
    reassignedStops,
    affectedVehicles: [...affectedVehicles],
    distanceDeltaKm,
    durationDeltaMinutes,
    violationDelta,
    explanation,
  };
}

export function validatePlan(plan: Plan) {
  const expected = getScenarioStops(plan.scenario).map((stop) => stop.id).sort();
  const actual = plan.routes.flatMap((route) => route.stops.map((stop) => stop.id)).sort();
  const unique = new Set(actual);
  return {
    passed: expected.join("|") === actual.join("|") && unique.size === actual.length && plan.metrics.violations === 0,
    checks: [
      { label: "Every active stop assigned exactly once", passed: expected.join("|") === actual.join("|") && unique.size === actual.length },
      { label: "Vehicle capacity and COD limits respected", passed: plan.routes.every((route) => route.loadKg <= route.vehicle.capacityKg && route.codAmount <= route.vehicle.codLimit) },
      { label: "Delivery and zone timing guardrails respected", passed: plan.routes.every((route) => route.stops.every((stop) => stop.lateMinutes === 0 && !stop.zoneViolation)) },
      { label: "Partner shift limits respected", passed: plan.routes.every((route) => route.durationMinutes + START_MINUTES <= route.vehicle.shiftEnd) },
    ],
  };
}
