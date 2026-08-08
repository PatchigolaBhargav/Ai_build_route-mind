# RouteMind eight-minute demo script

## 0:00–0:45 — Problem

Explain that routes are prepared before dispatch and do not adapt when a pickup is added or a delivery fails. Emphasize the Indian constraints: delivery windows, vehicle eligibility, COD cash-carry and shift limits.

## 0:45–1:30 — Architecture

Show `docs/architecture.md`. State that OR-Tools owns routing, OSRM supplies OSM travel times, and the dashboard provides approval and offline access. Explain that an embedded fallback keeps the demo reliable.

## 1:30–2:45 — Morning plan

Open the dashboard. Highlight:

- Three partner routes and stop sequences.
- Distance, on-time percentage and latency.
- Constraint self-check.
- Baseline comparison and measured improvement.

## 2:45–4:15 — New pickup

Select **New pickup** and run re-planning. Show the faded previous routes and new colored routes. Read the route-change explanation and confirm the 30-second guardrail.

## 4:15–5:15 — Supervisor control

Explain that partners are not silently re-sequenced. Approve the plan, show the approval state and point out that notifications are queued only after approval.

## 5:15–6:15 — Failed delivery

Reset, select **Failed delivery** and run the second scenario. Show how the remaining stops are resequenced and how the distance/time delta changes.

## 6:15–7:00 — Real data

Open FastAPI `/docs`. Demonstrate the Amazon import endpoint and explain the official three-file format. Mention that the included sample uses the same schema and the downloader discovers the public AWS bucket inputs.

## 7:00–7:35 — Reliability and cost

Show the passing benchmark and test outputs. Explain the OSRM fallback, SQLite/D1 history, API-key writes and offline service worker. State the approximate routine cost per route.

## 7:35–8:00 — Close

Summarize the impact: shorter routes, constraint-safe re-planning, human approval and a clear production integration path.
