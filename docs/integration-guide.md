# RouteMind integration guide

## Local services

```bash
docker compose up --build
```

Dashboard: `http://localhost:3000`

Optimization API: `http://localhost:8000`
OpenAPI documentation: `http://localhost:8000/docs`

Without Docker:

```bash
python -m venv .venv
.venv/Scripts/pip install -r backend/requirements.txt
.venv/Scripts/fastapi dev backend/app/main.py --port 8000
npm install
npm run dev
```

## Amazon dataset

The importer accepts the official `route_data.json`, `package_data.json` and `travel_times.json` structures. A small schema-compatible fixture is included under `backend/data/amazon_sample`.

Discover the public training objects:

```bash
python backend/scripts/download_amazon_dataset.py
```

Download the first matching input trio:

```bash
python backend/scripts/download_amazon_dataset.py --download --output backend/data/amazon_training
```

The original dataset is US-based. Indian COD and vehicle-zone policies remain explicit configuration layered on the imported stops.

## API authentication

Set `ROUTEMIND_API_KEY` and send it as `X-RouteMind-Key` to approval and notification endpoints. Read-only plan and optimization endpoints remain accessible to the local dashboard.

## Matrix providers

- `haversine`: deterministic offline travel estimate.
- `osrm`: OSM-backed road duration and distance matrix.

Set `matrix_provider` per optimization request. OSRM failures fall back to haversine and expose the fallback in `matrix_source`.

## Notifications

Without `ROUTEMIND_NOTIFICATION_WEBHOOK_URL`, partner messages are safely recorded as simulated. Configure a webhook URL to forward approved route messages to an external provider.
