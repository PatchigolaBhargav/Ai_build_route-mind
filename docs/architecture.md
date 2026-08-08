# RouteMind technical architecture

## System boundary

RouteMind separates deterministic optimization from human-facing decision support. The Python service owns route feasibility, matrices, persistence and notifications. The Sites dashboard owns visualization, supervisor approval and offline route access.

```text
Amazon JSON / TMS manifest / event
                 |
                 v
        Validation + normalization
                 |
        +--------+---------+
        |                  |
        v                  v
 Amazon travel matrix   OSRM/OSM table
        |                  |
        +--------+---------+
                 v
      OR-Tools constrained VRP
      - delivery windows
      - capacity and COD
      - vehicle eligibility
      - driving shift limit
      - warm-started re-planning
                 |
                 v
       Self-check + route diff
                 |
      +----------+-----------+
      |                      |
      v                      v
 Hosted D1 approval log   SQLite operational log
      |                      |
      +----------+-----------+
                 v
   Supervisor approval -> notification adapter
                 |
                 v
        Driver offline route cache
```

## Components

### Dashboard

- React/Vinext UI hosted as a private Sites application.
- Canvas route visualization with before/after overlays.
- Workspace-authenticated approval endpoint.
- D1 approval history scoped to the authenticated user.
- Service worker that caches the application shell and latest approved route.
- Embedded optimizer fallback so the public demonstration remains usable if the Python service is unavailable.

### Optimization service

- FastAPI with typed Pydantic contracts and generated OpenAPI documentation.
- OR-Tools VRP model using time, capacity and COD dimensions.
- Per-stop vehicle eligibility for Indian zone restrictions.
- Strict solver limit below the 30-second re-planning guardrail.
- Previous-route warm starts for disruption scenarios.
- SQLite plan, event, approval and notification history.
- API-key protection for approval and notification writes.

### Data adapters

- Official Amazon challenge shapes: `route_data.json`, `package_data.json` and `travel_times.json`.
- OSRM Table API for OSM-backed road duration and distance matrices.
- Deterministic haversine matrix fallback for offline demonstrations.
- Optional notification webhook; otherwise notifications are recorded as simulated.

## Security

- Hosted site is private and uses forwarded OpenAI workspace identity.
- Approval authorization is enforced by the server route, not the browser.
- The optimization service protects mutation endpoints with `X-RouteMind-Key`.
- Secrets are configured through environment variables and excluded from source control.
- Imported files are parsed as JSON and validated before solving.

## Production integration path

1. Replace the notification webhook with the partner push provider.
2. Map TMS and fleet schemas to the existing optimization request.
3. Replace SQLite with managed PostgreSQL for multi-region operational history.
4. Run a dedicated OSRM cluster or managed matrix provider rather than the public demo endpoint.
5. Add GPS event streaming and freeze completed route legs during re-planning.
