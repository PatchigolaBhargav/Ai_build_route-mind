import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  return readFile(new URL("../.next/server/app/index.html", import.meta.url), "utf8");
}

test("server-renders the RouteMind operations dashboard", async () => {
  const html = await render();
  assert.match(html, /<title>RouteMind · Adaptive Route Control<\/title>/i);
  assert.match(html, /RouteMind/);
  assert.match(html, /Morning dispatch plan/);
  assert.match(html, /Run re-plan/);
  assert.match(html, /Partner routes/);
  assert.match(html, /All clear/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Your site is taking shape/i);
});

test("includes accessible operational controls", async () => {
  const html = await render();
  assert.match(html, /aria-label="Route planning controls"/);
  assert.match(html, /aria-label="Disruption scenario"/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /aria-label="Partner route assignments"/);
});
