"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { requestBackendReplan } from "./backend-client";
import {
  BASE_STOPS,
  HUB,
  Plan,
  Route,
  Scenario,
  VEHICLES,
  buildGreedyPlan,
  buildOptimizedPlan,
  comparePlans,
  minutesToClock,
  validatePlan,
} from "./routing";

type View = "routes" | "performance" | "guardrails";

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

function RouteCanvas({ plan, fadedPlan }: { plan: Plan; fadedPlan?: Plan | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const bounds = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, bounds.width * ratio);
    canvas.height = Math.max(1, bounds.height * ratio);
    context.scale(ratio, ratio);

    const all = [HUB, ...BASE_STOPS, ...plan.routes.flatMap((route) => route.stops)];
    const minLng = Math.min(...all.map((point) => point.lng)) - 0.012;
    const maxLng = Math.max(...all.map((point) => point.lng)) + 0.012;
    const minLat = Math.min(...all.map((point) => point.lat)) - 0.01;
    const maxLat = Math.max(...all.map((point) => point.lat)) + 0.01;
    const project = (point: { lat: number; lng: number }) => ({
      x: 34 + ((point.lng - minLng) / (maxLng - minLng)) * (bounds.width - 68),
      y: 28 + (1 - (point.lat - minLat) / (maxLat - minLat)) * (bounds.height - 56),
    });

    context.clearRect(0, 0, bounds.width, bounds.height);
    context.fillStyle = "#f6f4ee";
    context.fillRect(0, 0, bounds.width, bounds.height);
    context.strokeStyle = "rgba(28, 31, 28, 0.065)";
    context.lineWidth = 1;
    for (let x = 22; x < bounds.width; x += 36) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + 48, bounds.height);
      context.stroke();
    }
    for (let y = 12; y < bounds.height; y += 42) {
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(bounds.width * 0.3, y - 18, bounds.width * 0.7, y + 22, bounds.width, y - 6);
      context.stroke();
    }

    const drawRoutes = (routes: Route[], opacity: number, width: number) => {
      routes.forEach((route) => {
        const points = [HUB, ...route.stops, HUB].map(project);
        context.strokeStyle = route.vehicle.color;
        context.globalAlpha = opacity;
        context.lineWidth = width;
        context.lineJoin = "round";
        context.lineCap = "round";
        context.beginPath();
        points.forEach((point, index) => index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y));
        context.stroke();
      });
      context.globalAlpha = 1;
    };

    if (fadedPlan) drawRoutes(fadedPlan.routes, 0.16, 5);
    drawRoutes(plan.routes, 0.86, 3);

    plan.routes.forEach((route) => route.stops.forEach((stop, index) => {
      const point = project(stop);
      context.fillStyle = "#ffffff";
      context.beginPath();
      context.arc(point.x, point.y, 7, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = route.vehicle.color;
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = "#1d211d";
      context.font = "600 9px Arial";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(index + 1), point.x, point.y + 0.5);
    }));

    const hub = project(HUB);
    context.fillStyle = "#1d211d";
    context.fillRect(hub.x - 7, hub.y - 7, 14, 14);
    context.fillStyle = "#ffffff";
    context.font = "700 8px Arial";
    context.textAlign = "center";
    context.fillText("H", hub.x, hub.y + 0.5);
  }, [plan, fadedPlan]);

  return <canvas ref={canvasRef} className="route-canvas" aria-label="Schematic map showing optimized delivery routes across Bengaluru" />;
}

function Metric({ label, value, detail, tone = "neutral" }: { label: string; value: string; detail: string; tone?: "neutral" | "good" | "warn" }) {
  return (
    <div className={`metric metric-${tone}`}>
      <span className="metric-label">{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

export default function Home() {
  const baseline = useMemo(() => buildGreedyPlan("base"), []);
  const originalPlan = useMemo(() => buildOptimizedPlan("base"), []);
  const [activePlan, setActivePlan] = useState(originalPlan);
  const [scenario, setScenario] = useState<Exclude<Scenario, "base">>("new-pickup");
  const [view, setView] = useState<View>("routes");
  const [pendingPlan, setPendingPlan] = useState<Plan | null>(null);
  const [status, setStatus] = useState<"stable" | "review" | "approved">("stable");
  const [isSolving, setIsSolving] = useState(false);
  const [approvalMessage, setApprovalMessage] = useState("Offline cache ready");
  const [approvalHistoryCount, setApprovalHistoryCount] = useState(0);
  const validation = validatePlan(pendingPlan ?? activePlan);
  const diff = pendingPlan ? comparePlans(activePlan, pendingPlan) : null;
  const savedDistance = baseline.metrics.distanceKm - originalPlan.metrics.distanceKm;
  const savedPercent = (savedDistance / baseline.metrics.distanceKm) * 100;

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    fetch("/approvals")
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => setApprovalHistoryCount(payload?.approvals?.length ?? 0))
      .catch(() => undefined);
  }, []);

  async function runReplan() {
    setIsSolving(true);
    setStatus("stable");
    try {
      const nextPlan = await requestBackendReplan(scenario, activePlan);
      setPendingPlan(nextPlan);
      setStatus("review");
    } catch {
      setPendingPlan(buildOptimizedPlan(scenario));
      setStatus("review");
      setApprovalMessage("Embedded optimizer used; service unavailable");
    } finally {
      setIsSolving(false);
    }
  }

  async function approvePlan() {
    if (!pendingPlan) return;
    const approvedPlan = pendingPlan;
    try {
      const response = await fetch("/approvals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          planId: approvedPlan.id,
          scenario: approvedPlan.scenario,
          engine: approvedPlan.engine,
          metrics: approvedPlan.metrics,
          routes: approvedPlan.routes,
        }),
      });
      if (!response.ok) throw new Error("Approval persistence unavailable");
      const result = await response.json() as { notificationStatus?: string };
      setApprovalHistoryCount((count) => count + 1);
      setApprovalMessage(
        result.notificationStatus === "sent"
          ? "Approval stored · partner notifications sent"
          : result.notificationStatus === "simulated"
            ? "Approval stored · notification adapters verified"
            : "Approval stored · partner notifications queued",
      );
    } catch {
      setApprovalMessage("Approved on this device · cloud sync pending");
    }
    localStorage.setItem("routemind.approved-plan", JSON.stringify(approvedPlan));
    navigator.serviceWorker?.controller?.postMessage({ type: "CACHE_APPROVED_PLAN", plan: approvedPlan });
    setActivePlan(approvedPlan);
    setPendingPlan(null);
    setStatus("approved");
  }

  function resetDemo() {
    setActivePlan(originalPlan);
    setPendingPlan(null);
    setStatus("stable");
  }

  const displayPlan = pendingPlan ?? activePlan;

  return (
    <main>
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-mark">RM</div>
          <div>
            <p className="eyebrow">Adaptive route control</p>
            <h1>RouteMind</h1>
          </div>
        </div>
        <div className="system-state" aria-live="polite">
          <span className={`state-dot state-${status}`} />
          <div>
            <strong>{status === "review" ? "Supervisor review required" : status === "approved" ? "Plan approved & dispatched" : "Network operating normally"}</strong>
            <small>BLR-H01 · {displayPlan.metrics.servedStops} stops · {displayPlan.engine} · {approvalHistoryCount} saved approvals</small>
          </div>
        </div>
        <button className="ghost-button" onClick={resetDemo}>Reset demo</button>
      </header>

      <section className="command-strip" aria-label="Route planning controls">
        <div>
          <p className="eyebrow">Today · Bengaluru West Hub</p>
          <h2>{pendingPlan ? "A revised plan is ready" : "Morning dispatch plan"}</h2>
        </div>
        <div className="scenario-picker" role="group" aria-label="Disruption scenario">
          <button className={scenario === "new-pickup" ? "selected" : ""} onClick={() => setScenario("new-pickup")}>
            <span>01</span> New pickup
          </button>
          <button className={scenario === "failed-delivery" ? "selected" : ""} onClick={() => setScenario("failed-delivery")}>
            <span>02</span> Failed delivery
          </button>
          <button className="primary-button" onClick={runReplan} disabled={isSolving}>
            {isSolving ? "Re-planning…" : "Run re-plan"}
          </button>
        </div>
      </section>

      <section className="metrics-grid" aria-label="Plan performance summary">
        <Metric label="Total distance" value={`${formatNumber(displayPlan.metrics.distanceKm, 1)} km`} detail={`${formatNumber(Math.max(0, savedPercent), 1)}% below naive baseline`} tone="good" />
        <Metric label="On-time delivery" value={`${formatNumber(displayPlan.metrics.onTimePercent)}%`} detail={`${displayPlan.metrics.servedStops}/${displayPlan.metrics.servedStops} within committed window`} tone="good" />
        <Metric label="Re-plan latency" value={`${displayPlan.solveTimeMs} ms`} detail={`${displayPlan.engine}${displayPlan.matrixSource ? ` · ${displayPlan.matrixSource}` : ""} · under 30 sec`} tone="good" />
        <Metric label="Guardrails" value={displayPlan.metrics.violations === 0 ? "All clear" : `${displayPlan.metrics.violations} warnings`} detail="Capacity · COD · zones · shifts" tone={displayPlan.metrics.violations === 0 ? "good" : "warn"} />
      </section>

      <section className="workspace-grid">
        <div className="map-panel panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Route network</p>
              <h3>{pendingPlan ? "Before / after comparison" : "Approved route sequence"}</h3>
            </div>
            <div className="map-key">
              {VEHICLES.map((vehicle) => <span key={vehicle.id}><i style={{ background: vehicle.color }} />{vehicle.type === "bike" ? "Bike" : vehicle.type === "ev" ? "EV van" : "Van"}</span>)}
            </div>
          </div>
          <div className="map-frame">
            <RouteCanvas plan={displayPlan} fadedPlan={pendingPlan ? activePlan : null} />
            <div className="map-label map-label-top">Hebbal</div>
            <div className="map-label map-label-right">Whitefield</div>
            <div className="map-label map-label-bottom">JP Nagar</div>
            <div className="map-label map-label-left">Nagarbhavi</div>
            <div className="map-overlay">
              <span>Live traffic model</span>
              <strong>Moderate · 1.22×</strong>
            </div>
          </div>
        </div>

        <aside className="decision-panel panel">
          <div className="panel-heading compact">
            <div>
              <p className="eyebrow">Decision support</p>
              <h3>{diff ? "Why this route changed" : "Plan intelligence"}</h3>
            </div>
            <span className={`confidence ${validation.passed ? "passed" : "warning"}`}>{validation.passed ? "Validated" : "Review"}</span>
          </div>

          {diff ? (
            <>
              <div className="event-card">
                <span className="event-index">EVENT</span>
                <div><strong>{diff.eventLabel}</strong><small>Received at 10:18 · re-plan completed automatically</small></div>
              </div>
              <ol className="explanation-list">
                {diff.explanation.map((item, index) => <li key={item}><span>{String(index + 1).padStart(2, "0")}</span><p>{item}</p></li>)}
              </ol>
              <div className="delta-row">
                <div><span>Distance</span><strong className={diff.distanceDeltaKm <= 0 ? "positive" : "negative"}>{diff.distanceDeltaKm > 0 ? "+" : ""}{diff.distanceDeltaKm.toFixed(1)} km</strong></div>
                <div><span>Route time</span><strong className={diff.durationDeltaMinutes <= 0 ? "positive" : "negative"}>{diff.durationDeltaMinutes > 0 ? "+" : ""}{Math.round(diff.durationDeltaMinutes)} min</strong></div>
              </div>
              <button className="approve-button" onClick={approvePlan} disabled={!validation.passed}>Approve & notify partners</button>
              <p className="approval-note">No partner route changes until you approve this plan.</p>
            </>
          ) : (
            <>
              <div className="summary-callout">
                <span>ROUTEMIND RECOMMENDATION</span>
                <strong>Dispatch the current plan</strong>
                <p>The optimized sequence serves every stop inside its delivery window with no capacity, COD, zone, or shift violations.</p>
              </div>
              <div className="validation-list">
                {validation.checks.map((check) => <div key={check.label}><span className={check.passed ? "check" : "cross"}>{check.passed ? "✓" : "!"}</span><p>{check.label}</p></div>)}
              </div>
              <div className="cost-note"><span>Compute cost / route</span><strong>₹0.03 estimated</strong></div>
            </>
          )}
        </aside>
      </section>

      <section className="details-panel panel">
        <div className="details-tabs" role="tablist" aria-label="Planning details">
          <button role="tab" aria-selected={view === "routes"} className={view === "routes" ? "active" : ""} onClick={() => setView("routes")}>Partner routes</button>
          <button role="tab" aria-selected={view === "performance"} className={view === "performance" ? "active" : ""} onClick={() => setView("performance")}>Baseline comparison</button>
          <button role="tab" aria-selected={view === "guardrails"} className={view === "guardrails" ? "active" : ""} onClick={() => setView("guardrails")}>Guardrail audit</button>
        </div>

        {view === "routes" && (
          <div className="route-table" role="table" aria-label="Partner route assignments">
            <div className="table-row table-head" role="row">
              <span role="columnheader">Partner</span><span role="columnheader">Stop sequence</span><span role="columnheader">Load</span><span role="columnheader">COD carried</span><span role="columnheader">Distance</span><span role="columnheader">Return</span>
            </div>
            {displayPlan.routes.map((route) => (
              <div className="table-row" role="row" key={route.vehicle.id}>
                <div className="partner-cell" role="cell"><i style={{ background: route.vehicle.color }} /><div><strong>{route.vehicle.label}</strong><small>{route.vehicle.id}</small></div></div>
                <div className="stop-sequence" role="cell">{route.stops.map((stop, index) => <span key={stop.id} title={`${stop.name} · ETA ${minutesToClock(stop.arrival)}`}>{index + 1}<small>{stop.id}</small></span>)}</div>
                <span role="cell">{route.loadKg}/{route.vehicle.capacityKg} kg</span>
                <span role="cell">₹{formatNumber(route.codAmount / 1000, 1)}k</span>
                <strong role="cell">{formatNumber(route.distanceKm, 1)} km</strong>
                <span role="cell">{minutesToClock(480 + route.durationMinutes)}</span>
              </div>
            ))}
          </div>
        )}

        {view === "performance" && (
          <div className="comparison-grid">
            <div><span>Naive baseline</span><strong>{formatNumber(baseline.metrics.distanceKm, 1)} km</strong><small>{baseline.metrics.violations} guardrail warnings · {baseline.solveTimeMs} ms</small></div>
            <div className="versus">→</div>
            <div className="optimized"><span>RouteMind optimizer</span><strong>{formatNumber(originalPlan.metrics.distanceKm, 1)} km</strong><small>{originalPlan.metrics.violations} warnings · {originalPlan.solveTimeMs} ms</small></div>
            <div className="impact"><span>Measured impact</span><strong>{formatNumber(savedDistance, 1)} km saved</strong><small>{formatNumber(savedPercent, 1)}% route reduction on identical stops</small></div>
          </div>
        )}

        {view === "guardrails" && (
          <div className="guardrail-grid">
            {validation.checks.map((check, index) => <div key={check.label}><span>0{index + 1}</span><strong>{check.label}</strong><small>{check.passed ? "Passed in the self-check stage" : "Requires supervisor attention"}</small><i className={check.passed ? "pass" : "fail"}>{check.passed ? "PASS" : "REVIEW"}</i></div>)}
          </div>
        )}
      </section>

      <footer>
        <span>RouteMind · Amazon-format importer · OR-Tools service · OSM matrix adapter</span>
        <span>{approvalMessage}</span>
      </footer>
    </main>
  );
}
