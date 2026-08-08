# RouteMind business pitch

## Problem

Delivery routes are usually planned before dispatch. Once partners are on the road, a failed delivery, urgent pickup or traffic disruption creates manual work and cascading delays. Supervisors lack a fast, explainable way to revise the plan without breaking capacity, cash-carry, timing or driver-shift rules.

## Solution

RouteMind combines a deterministic route optimizer with an approval-first operations dashboard. It produces feasible daily routes, re-plans within a strict time budget, explains the operational impact and changes partner routes only after supervisor approval.

## Value

- Lower route distance and fuel cost versus naive planning.
- Fewer late deliveries and constraint violations.
- Faster recovery from operational exceptions.
- Reduced manual planning effort at each hub.
- Auditable route changes and supervisor decisions.
- Usable route manifests in low-connectivity areas.

## Differentiation

The numerical plan comes from OR-Tools, not an LLM. AI can be added for exception summaries, but every metric and route remains grounded in deterministic solver output. The system also supports the official Amazon challenge data shapes and OSM-backed travel matrices.

## Unit economics

Routine route planning uses local optimization and does not require paid model calls. The demonstration estimates approximately ₹0.03 of compute per route, excluding infrastructure and commercial mapping costs. Expensive reasoning is reserved for exceptional cases.

## Roadmap

1. Pilot with one hub and historical manifests.
2. Shadow production dispatch and compare KPIs for two weeks.
3. Integrate TMS, GPS and partner notifications.
4. Expand to multi-hub balancing and learned travel-time corrections.
5. Introduce approval policies based on risk and disruption size.
