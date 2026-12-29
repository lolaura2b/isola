import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OFFICIAL_MAP_TRACES } from "../data/official-map-traces.ts";
import { project, unproject } from "./geo.ts";
import { planRoute, resort, type Segment } from "./network.ts";
import {
  officialTrace,
  pointOnTrace,
  routeOnOfficialMap,
  segmentPointOnOfficialMap,
  segmentProgress,
  snapToOfficialMap,
  snapToOfficialWorld,
  traceFraction,
} from "./official-map-snap.ts";
import {
  gpsToOfficialPixel,
  OFFICIAL_MAP_HEIGHT,
  OFFICIAL_MAP_WIDTH,
} from "./official-map-warp.ts";

function find(kind: "piste" | "lift", name: string): Segment {
  const seg = resort.segments.find((s) => s.kind === kind && s.name === name);
  assert.ok(seg, `missing ${kind} ${name}`);
  return seg;
}

/** GPS position at a fraction of the segment's length. */
function along(seg: Segment, fraction: number) {
  const pts = seg.coords.map(([lon, lat]) => project(lon, lat));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  const target = fraction * cum[cum.length - 1];
  for (let i = 1; i < pts.length; i++) {
    if (cum[i] >= target) {
      const t = (target - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
      return unproject(
        pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
        pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t,
      );
    }
  }
  const last = pts[pts.length - 1];
  return unproject(last.x, last.y);
}

const louveteau = find("piste", "Louveteau");
const mercantour = find("lift", "Mercantour");

describe("official-map-snap", () => {
  it("computes progress from the top of a piste and the bottom of a lift", () => {
    for (const seg of [louveteau, mercantour]) {
      const start = seg.coords[0];
      const end = seg.coords[seg.coords.length - 1];
      assert.ok(segmentProgress(seg, start[0], start[1]).fraction < 0.01);
      assert.ok(segmentProgress(seg, end[0], end[1]).fraction > 0.99);
      const mid = along(seg, 0.4);
      const p = segmentProgress(seg, mid.lon, mid.lat);
      assert.ok(Math.abs(p.fraction - 0.4) < 0.01);
      assert.ok(p.distanceM < 0.5);
    }
    assert.ok(louveteau.coords[0][2] > louveteau.coords[louveteau.coords.length - 1][2]);
    assert.ok(mercantour.coords[0][2] < mercantour.coords[mercantour.coords.length - 1][2]);
  });

  it("honours a reversed segment direction", () => {
    const reversed: Segment = { ...louveteau, id: "test-reversed", dir: "reverse" };
    const start = reversed.coords[0];
    assert.ok(segmentProgress(reversed, start[0], start[1]).fraction > 0.99);
  });

  it("interpolates by arc length on a drawn line", () => {
    const trace = [
      [0, 0],
      [100, 0],
      [100, 300],
    ] as const;
    assert.deepEqual(pointOnTrace(trace, 0), { x: 0, y: 0 });
    assert.deepEqual(pointOnTrace(trace, 0.25), { x: 100, y: 0 });
    assert.deepEqual(pointOnTrace(trace, 0.5), { x: 100, y: 100 });
    assert.deepEqual(pointOnTrace(trace, 1), { x: 100, y: 300 });
    assert.deepEqual(pointOnTrace(trace, 2), { x: 100, y: 300 });
  });

  it("places a skier on the drawn Louveteau line", () => {
    const fix = along(louveteau, 0.3);
    const snap = snapToOfficialMap(fix.lon, fix.lat, { speed: 5 });
    assert.equal(snap.segId, louveteau.id);
    const expected = pointOnTrace(officialTrace(louveteau.id)!, traceFraction(louveteau.id, 0.3));
    assert.ok(Math.hypot(snap.x - expected.x, snap.y - expected.y) < 3);
    const world = snapToOfficialWorld(fix.lon, fix.lat, { speed: 5 });
    assert.equal(world.y, -snap.y);
  });

  it("places a rider on the drawn lift line", () => {
    const fix = along(mercantour, 0.5);
    const snap = snapToOfficialMap(fix.lon, fix.lat, { speed: 4, currentSegId: mercantour.id });
    assert.equal(snap.segId, mercantour.id);
  });

  it("falls back to the warped position away from any piste", () => {
    const lon = 7.2;
    const lat = 44.23;
    const snap = snapToOfficialMap(lon, lat);
    const warped = gpsToOfficialPixel(lon, lat);
    assert.equal(snap.segId, null);
    assert.equal(snap.x, warped.x);
    assert.equal(snap.y, warped.y);
  });

  it("falls back when the segment has no drawn line", () => {
    const fix = along(louveteau, 0.3);
    const snap = snapToOfficialMap(fix.lon, fix.lat, { speed: 5 }, {});
    assert.equal(snap.segId, null);
    assert.equal(snap.x, gpsToOfficialPixel(fix.lon, fix.lat).x);
  });

  it("falls back at a restaurant", () => {
    const poi = resort.pois.find((p) => p.kind === "restaurant")!;
    assert.equal(snapToOfficialMap(poi.lon, poi.lat, { speed: 0 }).segId, null);
  });

  it("keeps the previous segment near a junction", () => {
    const chapelle = find("piste", "Chapelle");
    const end = louveteau.coords[louveteau.coords.length - 1];
    const snap = snapToOfficialMap(end[0], end[1], {
      speed: 5,
      prevSegId: chapelle.id,
      currentSegId: chapelle.id,
    });
    assert.equal(snap.segId, chapelle.id);
    const other = snapToOfficialMap(end[0], end[1], {
      speed: 5,
      prevSegId: louveteau.id,
      currentSegId: louveteau.id,
    });
    assert.equal(other.segId, louveteau.id);
  });

  it("has valid drawn lines for every lift", () => {
    const ids = new Set(resort.segments.map((s) => s.id));
    for (const [id, trace] of Object.entries(OFFICIAL_MAP_TRACES)) {
      assert.ok(ids.has(id), id);
      assert.ok(trace.length >= 2, id);
      for (const [x, y] of trace) {
        assert.ok(x >= 0 && x <= OFFICIAL_MAP_WIDTH && y >= 0 && y <= OFFICIAL_MAP_HEIGHT, id);
      }
    }
    for (const lift of resort.segments.filter((s) => s.kind === "lift")) {
      assert.ok(officialTrace(lift.id), lift.name);
    }
  });

  it("aligns progress with the crossings drawn on the plan", () => {
    const petitParc = find("piste", "Petit Parc");
    const start = petitParc.coords[0];
    const onLouveteau = segmentPointOnOfficialMap([louveteau.id], start[0], start[1]);
    const drawn = officialTrace(petitParc.id)![0];
    assert.ok(Math.hypot(onLouveteau.x - drawn[0], onLouveteau.y - drawn[1]) < 25);
    assert.equal(traceFraction(louveteau.id, 0), 0);
    assert.equal(traceFraction(louveteau.id, 1), 1);
    assert.equal(traceFraction("unknown", 0.4), 0.4);
  });

  it("draws routes and segment endpoints on the drawn lines", () => {
    const start = louveteau.coords[0];
    const trace = officialTrace(louveteau.id)!;
    const ep = segmentPointOnOfficialMap([louveteau.id], start[0], start[1]);
    assert.ok(Math.hypot(ep.x - trace[0][0], ep.y - trace[0][1]) < 1);

    const from = along(louveteau, 0.1);
    const to = along(louveteau, 0.5);
    const plan = planRoute(from.lon, from.lat, to.lon, to.lat);
    assert.ok(plan.ok);
    const pts = routeOnOfficialMap(
      plan.line,
      plan.steps.map((s) => s.segId),
    );
    assert.ok(pts.length >= 2);
    const a = pointOnTrace(trace, traceFraction(louveteau.id, 0.1));
    const b = pointOnTrace(trace, traceFraction(louveteau.id, 0.5));
    assert.ok(Math.hypot(pts[0].x - a.x, pts[0].y - a.y) < 5);
    assert.ok(Math.hypot(pts[pts.length - 1].x - b.x, pts[pts.length - 1].y - b.y) < 5);
  });
});
