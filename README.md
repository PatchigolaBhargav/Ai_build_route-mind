# RouteMind

RouteMind is a complete hackathon implementation of adaptive route control for Indian last-mile logistics. It combines a deployed supervisor dashboard with an OR-Tools optimization service, official Amazon-format ingestion, OSM-backed matrices, persistent approvals, offline route access and notification adapters.

## Product capabilities

- Multi-vehicle route planning for a Bengaluru delivery hub
- Naive round-robin baseline
- Constraint-aware insertion and local-search optimizer
- Delivery-window, vehicle-capacity, COD-carry, zone-timing, and shift guardrails
- Urgent-pickup and failed-delivery disruption scenarios
- Before/after route comparison and deterministic supervisor explanation
- Explicit supervisor approval before partner notification
- Plan self-check and estimated compute cost
- Responsive, offline-friendly single-page operations dashboard
- FastAPI and OR-Tools optimization service with strict solve limits
- Official Amazon `route_data`, `package_data` and `travel_times` importer
- OSRM/OpenStreetMap distance and duration matrices with offline fallback
- Neon Postgres approvals and operational history
- Workspace identity, API-key protected mutations and notification adapters
- Service-worker application shell and approved-route cache

## Architecture

```text
Stops + fleet + guardrails
           |
           v
  Naive baseline ----------> baseline metrics
           |
           v
Constraint-aware insertion
           |
           v
 Local route improvement
           |
           v
 Plan self-check ----------> route map + partner manifest
           ^
           |
 Disruption event ---------> diff + explanation + approval
```

The production-path optimizer is deterministic OR-Tools VRP with time, capacity and COD dimensions, vehicle eligibility, warm starts and a hard re-planning limit. The browser includes a local-search fallback so the deployed demonstration stays interactive if the separate service is unavailable. LLM output is intentionally not required for route generation or safety-critical metrics.

## Run locally

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by the development server.

For the full stack, use `docker compose up --build`. See `docs/integration-guide.md`.

## Deploy on Vercel

RouteMind deploys as one Vercel Services project: native Next.js serves the dashboard and approval API, while FastAPI and OR-Tools run as the `optimizer` service. Neon Postgres is shared by both services.

```bash
vercel link
vercel integration add neon
vercel env run -- npm run db:push
vercel --prod
```

`ROUTEMIND_API_KEY` must be configured as a sensitive Vercel environment variable. `NEXT_PUBLIC_SITE_URL` should contain the final production URL. See `vercel.json` for service routing.

## Validation

```bash
npm run build
npm run lint
npm test
backend/.venv/Scripts/pytest backend/tests
```

## Demo flow

1. Open the dashboard and present the approved morning plan.
2. Open **Baseline comparison** to show distance saved over naive routing.
3. Select **New pickup** or **Failed delivery**.
4. Click **Run re-plan**.
5. Review the changed routes, route delta, explanation, and guardrail validation.
6. Click **Approve & notify partners**.
7. Open **Guardrail audit** to show the final self-check.

## Optimization model

The current demo minimizes a weighted objective containing:

- Total route distance
- Late-delivery minutes
- Restricted-zone timing breaches
- Capacity overflow
- COD cash-carry overflow
- Partner shift overtime

Travel times are calculated from geographic distance, vehicle speed, and a traffic multiplier. Production deployments should replace this function with a road-network or commercial travel-time matrix and persist approved plans in the Transportation Management System.

## Production extension points

- Replace demo stops with the Amazon Last Mile Routing Research Challenge dataset importer.
- Replace haversine travel time with OpenStreetMap/OSRM or a commercial matrix provider.
- Replace the included OR-Tools service with a horizontally scaled worker pool for larger batches.
- Add PostGIS and regional replicas when geographic queries or multi-region writes are required.
- Connect GPS events, TMS manifests, fleet data, and partner notifications.
- Cache approved route manifests in the driver application.

## Project structure

```text
app/
  layout.tsx       Page metadata and shell
  page.tsx         Operations dashboard and user journey
  routing.ts       Data model, baseline, optimizer, re-planner, validation
  globals.css      Responsive product styling
tests/
  rendered-html.test.mjs
backend/
  app/             FastAPI, OR-Tools, importers, matrices and adapters
  tests/           Optimizer, importer and persistence tests
  scripts/         Benchmark and public-dataset downloader
docs/
  architecture.md
  business-pitch.md
  demo-script.md
  integration-guide.md
.openai/
  hosting.json     Legacy Sites deployment metadata
vercel.json        Next.js + FastAPI Vercel Services deployment
```
