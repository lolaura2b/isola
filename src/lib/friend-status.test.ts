import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { haversine } from "./geo.ts";
import { resort } from "./network.ts";
import {
  distanceBetween,
  formatAltitude,
  formatFreshness,
  formatFriendDistance,
  formatFriendSpeed,
  isValidOutingSample,
  locateSkierOnDomain,
  sanitizeGpsSpeed,
} from "./friend-status.ts";

/** Point located halfway along a segment's length. */
function midpointOf(kind: string, name: string): { lon: number; lat: number } {
  const seg = resort.segments.find((s) => s.kind === kind && s.name === name);
  assert.ok(seg, `segment ${kind} ${name} introuvable`);
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < seg.coords.length; i++) {
    const l = haversine(
      seg.coords[i - 1][0],
      seg.coords[i - 1][1],
      seg.coords[i][0],
      seg.coords[i][1],
    );
    lens.push(l);
    total += l;
  }
  let acc = 0;
  for (let i = 1; i < seg.coords.length; i++) {
    if (acc + lens[i - 1] >= total / 2) {
      const t = lens[i - 1] > 0 ? (total / 2 - acc) / lens[i - 1] : 0;
      const a = seg.coords[i - 1];
      const b = seg.coords[i];
      return { lon: a[0] + t * (b[0] - a[0]), lat: a[1] + t * (b[1] - a[1]) };
    }
    acc += lens[i - 1];
  }
  return { lon: seg.coords[0][0], lat: seg.coords[0][1] };
}

describe("locateSkierOnDomain", () => {
  it("places a friend standing on a piste and reports its difficulty", () => {
    const p = midpointOf("piste", "Merlier");
    const loc = locateSkierOnDomain({ ...p, speed: 6 });
    assert.ok(loc);
    assert.equal(loc.kind, "piste");
    assert.equal(loc.name, "Merlier");
    assert.equal(loc.difficulty, "intermediate");
    assert.equal(loc.label, "Sur la piste rouge Merlier");
    assert.equal(loc.shortLabel, "Piste rouge · Merlier");
    assert.ok(loc.distanceM != null && loc.distanceM < 5);
    assert.equal(loc.target?.kind, "piste");
    assert.equal(loc.target?.name, "Merlier");
    assert.ok(loc.ele != null && loc.ele > 1800 && loc.ele < 2800);
    assert.equal(loc.eleSource, "domain");
  });

  it("recognises green and blue pistes", () => {
    const green = locateSkierOnDomain({ ...midpointOf("piste", "Louveteau"), speed: 4 });
    assert.equal(green?.kind, "piste");
    assert.equal(green?.label, "Sur la piste verte Louveteau");
    const blue = locateSkierOnDomain({ ...midpointOf("piste", "Chapelle"), speed: 4 });
    assert.equal(blue?.kind, "piste");
    assert.equal(blue?.difficulty, "easy");
  });

  it("places a friend riding a lift and reports the lift type", () => {
    const p = midpointOf("lift", "Méné");
    const loc = locateSkierOnDomain({ ...p, speed: 2.5 });
    assert.ok(loc);
    assert.equal(loc.kind, "lift");
    assert.equal(loc.name, "Méné");
    assert.equal(loc.liftType, "Télésiège");
    assert.equal(loc.label, "Sur le télésiège Méné");
    assert.equal(loc.shortLabel, "Télésiège · Méné");
    assert.equal(loc.target?.kind, "lift");

    const gondola = locateSkierOnDomain({ ...midpointOf("lift", "Mercantour"), speed: 5 });
    assert.equal(gondola?.kind, "lift");
    assert.equal(gondola?.label, "Sur la télécabine Mercantour");
  });

  it("places a stationary friend at the Chalet Belvédère", () => {
    const poi = resort.pois.find((q) => q.name === "Chalet Belvédère");
    assert.ok(poi);
    const loc = locateSkierOnDomain({ lat: poi.lat, lon: poi.lon, speed: 0 });
    assert.ok(loc);
    assert.equal(loc.kind, "poi");
    assert.equal(loc.name, "Chalet Belvédère");
    assert.equal(loc.poiKind, "restaurant");
    assert.equal(loc.label, "Au Chalet Belvédère");
    assert.equal(loc.shortLabel, "Resto · Chalet Belvédère");
    assert.equal(loc.ele, 2047);
    assert.equal(loc.target?.kind, "poi");
  });

  it("places a stationary friend at other Front de Neige restaurants and bars", () => {
    for (const name of ["Les Gavouats", "La Guinguette", "Le Crocodile Pub", "Dos Hermanos"]) {
      const poi = resort.pois.find((q) => q.name === name);
      assert.ok(poi, name);
      const loc = locateSkierOnDomain({ lat: poi.lat, lon: poi.lon, speed: 0.1 });
      assert.equal(loc?.kind, "poi", name);
      assert.equal(loc?.name, name);
    }
  });

  it("returns a clean fallback far away from the domain", () => {
    const paris = locateSkierOnDomain({ lat: 48.8566, lon: 2.3522 });
    assert.equal(paris?.kind, "off-piste");
    assert.equal(paris?.label, "Hors domaine");
    assert.equal(paris?.target, null);
    assert.equal(paris?.ele, null);

    const nice = locateSkierOnDomain({ lat: 43.7009, lon: 7.2683 });
    assert.equal(nice?.label, "Hors domaine");
  });

  it("returns null when the friend has no position", () => {
    assert.equal(locateSkierOnDomain({ lat: null, lon: null }), null);
  });

  it("prefers the GPS altitude when the fix carries one", () => {
    const poi = resort.pois.find((q) => q.name === "Chalet Belvédère")!;
    const loc = locateSkierOnDomain({ lat: poi.lat, lon: poi.lon, ele: 2051.4 });
    assert.equal(loc?.ele, 2051);
    assert.equal(loc?.eleSource, "gps");
  });
});

describe("friend stat formatters", () => {
  it("formats altitude, speed, distance and freshness without inventing values", () => {
    assert.equal(formatAltitude(2285), "2 285 m");
    assert.equal(formatAltitude(null), "—");

    assert.equal(formatFriendSpeed(28 / 3.6), "28 km/h");
    assert.equal(formatFriendSpeed(0), "À l'arrêt");
    assert.equal(formatFriendSpeed(0.2), "À l'arrêt");
    assert.equal(formatFriendSpeed(null), "—");

    assert.equal(formatFriendDistance(420), "420 m");
    assert.equal(formatFriendDistance(1410), "1,4 km");
    assert.equal(formatFriendDistance(null), "—");

    const now = Date.parse("2026-12-28T12:00:00Z");
    assert.equal(formatFreshness("2026-12-28T11:59:55Z", now), "à l'instant");
    assert.equal(formatFreshness("2026-12-28T11:59:42Z", now), "il y a 18 s");
    assert.equal(formatFreshness("2026-12-28T11:57:00Z", now), "il y a 3 min");
    assert.equal(formatFreshness(null, now), "—");
  });

  it("guards against indoor GPS speed drift (poor accuracy > 30m or stale fix > 20s)", () => {
    const now = Date.parse("2026-12-28T14:00:00Z");
    // 22 km/h reported indoors with 45m network/GPS accuracy -> À l'arrêt
    assert.equal(
      formatFriendSpeed(22 / 3.6, { accuracy: 45, lastFixAt: "2026-12-28T13:59:58Z", nowMs: now }),
      "À l'arrêt",
    );
    // 22 km/h with good outdoor accuracy (10m) and fresh fix (2s ago) -> 22 km/h
    assert.equal(
      formatFriendSpeed(22 / 3.6, { accuracy: 10, lastFixAt: "2026-12-28T13:59:58Z", nowMs: now }),
      "22 km/h",
    );
    // Stale fix older than 20s without fresh movement -> À l'arrêt
    assert.equal(
      formatFriendSpeed(22 / 3.6, { accuracy: 10, lastFixAt: "2026-12-28T13:59:30Z", nowMs: now }),
      "À l'arrêt",
    );
    // sanitizeGpsSpeed zeroes noisy indoor fixes (> 25m), slow jitter (< 0.8 m/s), and impossible GPS spikes (> 130 km/h)
    assert.equal(sanitizeGpsSpeed(6.1, 35), 0);
    assert.equal(sanitizeGpsSpeed(0.5, 8), 0);
    assert.equal(sanitizeGpsSpeed(6.1, 12), 6.1);
    // 455 km/h GPS spike -> rejected!
    assert.equal(sanitizeGpsSpeed(455 / 3.6, 8), 0);
    assert.equal(formatFriendSpeed(455 / 3.6, { accuracy: 8 }), "—");
  });

  it("rejects impossible 455 km/h GPS spikes, poor accuracy (> 25m), and sub-1s dt in outing samples", () => {
    // 455 km/h direct speed spike
    assert.equal(
      isValidOutingSample({ dtMs: 3000, distM: 20, speedMps: 455 / 3.6, accuracy: 8 }),
      false,
    );
    // 455 km/h implied teleport jump (380m in 3s = 126.7 m/s = 456 km/h)
    assert.equal(
      isValidOutingSample({ dtMs: 3000, distM: 380, speedMps: 5, accuracy: 8 }),
      false,
    );
    // Poor accuracy (> 25m)
    assert.equal(
      isValidOutingSample({ dtMs: 3000, distM: 25, speedMps: 8, accuracy: 32 }),
      false,
    );
    // dt < 1s
    assert.equal(
      isValidOutingSample({ dtMs: 500, distM: 10, speedMps: 8, accuracy: 8 }),
      false,
    );
    // Normal outdoor ski sample (45 km/h = 12.5 m/s, 37.5m in 3s, 8m accuracy) -> valid
    assert.equal(
      isValidOutingSample({ dtMs: 3000, distM: 37.5, speedMps: 12.5, accuracy: 8 }),
      true,
    );
  });

  it("computes the distance from the user only when both positions exist", () => {
    const a = { lon: 7.155, lat: 44.186 };
    assert.equal(distanceBetween(a, { lon: null, lat: null }), null);
    assert.equal(distanceBetween(null, a), null);
    const d = distanceBetween(a, { lon: 7.155, lat: 44.187 });
    assert.ok(d != null && d > 100 && d < 125);
  });
});
