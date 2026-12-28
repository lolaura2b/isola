import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resort } from "./network.ts";
import {
  gpsToOfficialPixel,
  gpsToOfficialWorld,
  OFFICIAL_MAP_ANCHORS,
  OFFICIAL_MAP_HEIGHT,
  OFFICIAL_MAP_WIDTH,
} from "./official-map-warp.ts";

describe("official-map-warp (TPS GPS <-> official panoramic piste map)", () => {
  it("projects every calibration anchor within 3px of its verified pixel coordinate", () => {
    assert.ok(OFFICIAL_MAP_ANCHORS.length >= 18, "expected at least 18 calibration anchors");
    for (const anchor of OFFICIAL_MAP_ANCHORS) {
      const p = gpsToOfficialPixel(anchor.lon, anchor.lat);
      assert.equal(p.inBounds, true, `Anchor ${anchor.name} should be in bounds`);
      const err = Math.hypot(p.x - anchor.x, p.y - anchor.y);
      assert.ok(err < 3, `Anchor ${anchor.name} error was ${err.toFixed(2)}px (expected < 3px)`);
    }
  });

  it("projects midpoints of all 19 resort lifts & Front de Neige cleanly inside image bounds", () => {
    const lifts = resort.segments.filter((s) => s.kind === "lift");
    assert.ok(lifts.length >= 15, "expected resort lifts");
    for (const lift of lifts) {
      const first = lift.coords[0];
      const last = lift.coords[lift.coords.length - 1];
      const midLon = (first[0] + last[0]) / 2;
      const midLat = (first[1] + last[1]) / 2;
      const p = gpsToOfficialPixel(midLon, midLat);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `Lift ${lift.name} midpoint non-finite`);
      assert.equal(p.inBounds, true, `Lift ${lift.name} midpoint out of bounds`);
      assert.ok(p.x >= 0 && p.x <= OFFICIAL_MAP_WIDTH);
      assert.ok(p.y >= 0 && p.y <= OFFICIAL_MAP_HEIGHT);
    }

    // Front de Neige / Pélevos base
    const station = gpsToOfficialPixel(7.1596, 44.18472);
    assert.equal(station.inBounds, true);
    assert.ok(station.x > 800 && station.x < 1250);
    assert.ok(station.y > 550 && station.y < 1050);
  });

  it("handles points far outside the resort and non-finite inputs gracefully without NaN/Infinity", () => {
    const paris = gpsToOfficialPixel(2.3522, 48.8566);
    assert.equal(paris.inBounds, false);
    assert.ok(Number.isFinite(paris.x) && Number.isFinite(paris.y));
    assert.ok(paris.x >= 0 && paris.x <= OFFICIAL_MAP_WIDTH);
    assert.ok(paris.y >= 0 && paris.y <= OFFICIAL_MAP_HEIGHT);

    const corsica = gpsToOfficialPixel(9.0129, 42.0396);
    assert.equal(corsica.inBounds, false);
    assert.ok(Number.isFinite(corsica.x) && Number.isFinite(corsica.y));

    const invalid = gpsToOfficialPixel(Number.NaN, Number.POSITIVE_INFINITY);
    assert.equal(invalid.inBounds, false);
    assert.ok(Number.isFinite(invalid.x) && Number.isFinite(invalid.y));
  });

  it("maps gpsToOfficialWorld with inverted Y matching piste-map SVG coordinates", () => {
    const px = gpsToOfficialPixel(7.1596, 44.18472);
    const w = gpsToOfficialWorld(7.1596, 44.18472);
    assert.ok(Math.abs(w.x - px.x) < 1e-6);
    assert.ok(Math.abs(w.y - -px.y) < 1e-6);
    assert.equal(w.inBounds, true);
  });
});
