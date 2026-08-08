from __future__ import annotations

import math
import time
import uuid
from datetime import UTC, datetime

from ortools.constraint_solver import pywrapcp, routing_enums_pb2

from .matrix import MatrixResult
from .models import (
    OptimizeRequest,
    OptimizeResponse,
    PlanMetricsOutput,
    RouteOutput,
    ScheduledStopOutput,
)


def solve_route_problem(problem: OptimizeRequest, matrix: MatrixResult) -> OptimizeResponse:
    started = time.perf_counter()
    nodes = [problem.hub, *problem.stops]
    size = len(nodes)
    if len(matrix.durations_seconds) != size or any(len(row) != size for row in matrix.durations_seconds):
        raise ValueError("Time matrix dimensions must match hub plus stops")
    if len(matrix.distances_meters) != size or any(len(row) != size for row in matrix.distances_meters):
        raise ValueError("Distance matrix dimensions must match hub plus stops")

    manager = pywrapcp.RoutingIndexManager(size, len(problem.vehicles), 0)
    routing = pywrapcp.RoutingModel(manager)

    travel_minutes = [[int(math.ceil(value / 60)) for value in row] for row in matrix.durations_seconds]
    distances_meters = [[int(round(value)) for value in row] for row in matrix.distances_meters]
    service_minutes = [0, *[stop.service_minutes for stop in problem.stops]]
    demand_kg = [0, *[stop.demand_kg for stop in problem.stops]]
    cod_amount = [0, *[stop.cod_amount for stop in problem.stops]]
    base_start = min(vehicle.shift_start for vehicle in problem.vehicles)

    def distance_callback(from_index: int, to_index: int) -> int:
        return distances_meters[manager.IndexToNode(from_index)][manager.IndexToNode(to_index)]

    distance_callback_index = routing.RegisterTransitCallback(distance_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(distance_callback_index)

    def time_callback(from_index: int, to_index: int) -> int:
        from_node = manager.IndexToNode(from_index)
        to_node = manager.IndexToNode(to_index)
        return travel_minutes[from_node][to_node] + service_minutes[from_node]

    time_callback_index = routing.RegisterTransitCallback(time_callback)
    route_limits = [vehicle.shift_end - base_start for vehicle in problem.vehicles]
    routing.AddDimensionWithVehicleCapacity(time_callback_index, 240, route_limits, True, "Time")
    time_dimension = routing.GetDimensionOrDie("Time")

    for node_index, stop in enumerate(problem.stops, start=1):
        index = manager.NodeToIndex(node_index)
        start = max(0, stop.window_start - base_start)
        end = max(start, stop.window_end - base_start)
        time_dimension.CumulVar(index).SetRange(start, end)
        if stop.allowed_vehicle_types:
            allowed = [i for i, vehicle in enumerate(problem.vehicles) if vehicle.type in stop.allowed_vehicle_types]
            if not allowed:
                raise ValueError(f"Stop {stop.id} has no compatible vehicle")
            for vehicle_index in range(len(problem.vehicles)):
                if vehicle_index not in allowed:
                    routing.solver().Add(routing.VehicleVar(index) != vehicle_index)

    for vehicle_index, vehicle in enumerate(problem.vehicles):
        start_index = routing.Start(vehicle_index)
        end_index = routing.End(vehicle_index)
        start_offset = vehicle.shift_start - base_start
        time_dimension.CumulVar(start_index).SetRange(start_offset, start_offset)
        time_dimension.CumulVar(end_index).SetMax(vehicle.shift_end - base_start)
        routing.AddVariableMinimizedByFinalizer(time_dimension.CumulVar(end_index))

    def demand_callback(index: int) -> int:
        return demand_kg[manager.IndexToNode(index)]

    demand_callback_index = routing.RegisterUnaryTransitCallback(demand_callback)
    routing.AddDimensionWithVehicleCapacity(
        demand_callback_index, 0, [vehicle.capacity_kg for vehicle in problem.vehicles], True, "Capacity"
    )

    def cod_callback(index: int) -> int:
        return cod_amount[manager.IndexToNode(index)]

    cod_callback_index = routing.RegisterUnaryTransitCallback(cod_callback)
    routing.AddDimensionWithVehicleCapacity(
        cod_callback_index, 0, [vehicle.cod_limit for vehicle in problem.vehicles], True, "COD"
    )

    if problem.allow_dropped_stops:
        for node_index in range(1, size):
            routing.AddDisjunction([manager.NodeToIndex(node_index)], 1_000_000)

    search = pywrapcp.DefaultRoutingSearchParameters()
    search.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
    search.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    search.time_limit.FromSeconds(problem.time_limit_seconds)
    search.log_search = False

    assignment = None
    if problem.previous_routes:
        stop_to_node = {stop.id: index for index, stop in enumerate(problem.stops, start=1)}
        initial_routes = [[stop_to_node[stop_id] for stop_id in route if stop_id in stop_to_node] for route in problem.previous_routes]
        if len(initial_routes) == len(problem.vehicles):
            initial_assignment = routing.ReadAssignmentFromRoutes(initial_routes, True)
            if initial_assignment:
                assignment = routing.SolveFromAssignmentWithParameters(initial_assignment, search)
    if assignment is None:
        assignment = routing.SolveWithParameters(search)
    if assignment is None:
        raise ValueError("No feasible route plan was found within the configured constraints and time limit")

    routes: list[RouteOutput] = []
    visited_nodes: set[int] = set()
    total_distance_m = 0
    total_duration = 0
    total_co2 = 0.0

    for vehicle_index, vehicle in enumerate(problem.vehicles):
        index = routing.Start(vehicle_index)
        route_stops: list[ScheduledStopOutput] = []
        route_distance_m = 0
        load = 0
        cod = 0
        start_time_value = assignment.Value(time_dimension.CumulVar(index))
        while not routing.IsEnd(index):
            from_node = manager.IndexToNode(index)
            next_index = assignment.Value(routing.NextVar(index))
            to_node = manager.IndexToNode(next_index)
            route_distance_m += distances_meters[from_node][to_node]
            index = next_index
            node = manager.IndexToNode(index)
            if node == 0:
                continue
            visited_nodes.add(node)
            stop = problem.stops[node - 1]
            arrival = base_start + assignment.Value(time_dimension.CumulVar(index))
            load += stop.demand_kg
            cod += stop.cod_amount
            route_stops.append(
                ScheduledStopOutput(
                    **stop.model_dump(),
                    arrival=arrival,
                    departure=arrival + stop.service_minutes,
                    late_minutes=max(0, arrival - stop.window_end),
                    zone_violation=False,
                )
            )
        end_time_value = assignment.Value(time_dimension.CumulVar(index))
        duration = max(0, end_time_value - start_time_value)
        factor = 0.055 if vehicle.type == "bike" else 0.018 if vehicle.type == "ev" else 0.19
        total_distance_m += route_distance_m
        total_duration += duration
        total_co2 += (route_distance_m / 1000) * factor
        routes.append(
            RouteOutput(
                vehicle=vehicle,
                stops=route_stops,
                distance_km=round(route_distance_m / 1000, 3),
                duration_minutes=duration,
                load_kg=load,
                cod_amount=cod,
                violations=[],
            )
        )

    dropped_stop_ids = [problem.stops[node - 1].id for node in range(1, size) if node not in visited_nodes]
    served = len(problem.stops) - len(dropped_stop_ids)
    solve_time_ms = max(1, int(round((time.perf_counter() - started) * 1000)))
    return OptimizeResponse(
        id=f"ortools-{uuid.uuid4().hex[:12]}",
        engine="OR-Tools",
        matrix_source=matrix.source,
        scenario=problem.scenario,
        routes=routes,
        metrics=PlanMetricsOutput(
            distance_km=round(total_distance_m / 1000, 3),
            duration_minutes=total_duration,
            on_time_percent=100.0 if served else 0.0,
            served_stops=served,
            dropped_stops=len(dropped_stop_ids),
            violations=len(dropped_stop_ids),
            estimated_co2_kg=round(total_co2, 3),
        ),
        solve_time_ms=solve_time_ms,
        generated_at=datetime.now(UTC).isoformat(),
        dropped_stop_ids=dropped_stop_ids,
    )
