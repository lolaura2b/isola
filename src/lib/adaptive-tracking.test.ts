import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AdaptiveTrackingPolicy, TRACKING_CONSTANTS } from "./adaptive-tracking.ts";
import { isTravelReversed } from "./direction-arrows.ts";
import { haversine, project, unproject } from "./geo.ts";
import { catalog, matchHere, segmentById } from "./network.ts";
import { emptyJournal, recordFix, startOrResume, todayOf, type AutoStartProbe, type OutingFix } from "./outings.ts";

const T0 = Date.parse("2026-12-30T09:30:00+01:00");

function bearingDeg(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dl = toRad(lon2 - lon1);
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

type SyntheticFix = {
  ts: number;
  lon: number;
  lat: number;
  ele: number;
  speedMps: number;
  bearingDeg: number;
  motionTrigger?: boolean;
};

/** Generates a 1 Hz synthetic track along a real Isola 2000 piste or lift. */
function buildFeature1Hz(
  kind: "piste" | "lift",
  name: string,
  startTs: number,
  speedMps: number,
  startEle: number,
  endEle: number,
  peakSpeedMps?: number,
): SyntheticFix[] {
  const item = catalog.find((c) => c.kind === kind && c.name === name);
  assert.ok(item, `Missing catalog feature ${kind}:${name}`);
  const seg = item.segIds.map((id) => segmentById(id)!).sort((a, b) => b.lengthM - a.lengthM)[0];
  const coords = isTravelReversed(seg) ? seg.coords.slice().reverse() : seg.coords;
  const pts = coords.map(([lon, lat]) => project(lon, lat));

  // Total length
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  const durationSec = Math.max(5, Math.round(totalLen / speedMps));
  const out: SyntheticFix[] = [];

  for (let s = 0; s <= durationSec; s++) {
    const frac = Math.min(1, s / durationSec);
    const targetD = frac * totalLen;
    let accD = 0;
    let x = pts[0].x;
    let y = pts[0].y;
    let nx = pts[pts.length - 1].x;
    let ny = pts[pts.length - 1].y;
    for (let i = 1; i < pts.length; i++) {
      const segLen = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (accD + segLen >= targetD || i === pts.length - 1) {
        const k = segLen > 0 ? Math.min(1, (targetD - accD) / segLen) : 0;
        x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k;
        y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k;
        nx = pts[i].x;
        ny = pts[i].y;
        break;
      }
      accD += segLen;
    }
    const ll = unproject(x, y);
    const nextLl = unproject(nx, ny);
    const ele = startEle + (endEle - startEle) * frac;
    // Realistic speed curve on descents (peaks in middle)
    let v = speedMps;
    if (peakSpeedMps != null && frac > 0.35 && frac < 0.65) {
      v = peakSpeedMps;
    }
    out.push({
      ts: startTs + s * 1000,
      lon: ll.lon,
      lat: ll.lat,
      ele,
      speedMps: v,
      bearingDeg: bearingDeg(ll.lon, ll.lat, nextLl.lon, nextLl.lat),
    });
  }
  return out;
}

function buildStop1Hz(lon: number, lat: number, ele: number, startTs: number, durationSec: number): SyntheticFix[] {
  const out: SyntheticFix[] = [];
  for (let s = 1; s <= durationSec; s++) {
    out.push({
      ts: startTs + s * 1000,
      lon,
      lat,
      ele,
      speedMps: 0,
      bearingDeg: 0,
    });
  }
  return out;
}

function feedIntoOuting(fixes: SyntheticFix[]) {
  let journal = startOrResume(emptyJournal(), fixes[0].ts);
  let probe: AutoStartProbe | null = null;
  let prevFix: OutingFix | null = null;

  for (const f of fixes) {
    let climbMps = 0;
    if (prevFix && prevFix.ele != null) {
      const dt = Math.max(1, (f.ts - prevFix.now) / 1000);
      climbMps = (f.ele - prevFix.ele) / dt;
    }
    const match = matchHere(f.lon, f.lat, {
      speedMps: f.speedMps,
      climbMps,
      prevSegId: prevFix?.match?.segId ?? null,
    });
    const ofix: OutingFix = {
      now: f.ts,
      lon: f.lon,
      lat: f.lat,
      speedMps: f.speedMps,
      accuracy: 6,
      ele: f.ele,
      match,
    };
    const res = recordFix(journal, ofix, probe);
    journal = res.journal;
    probe = res.probe;
    prevFix = ofix;
  }
  return todayOf(journal, fixes[fixes.length - 1].ts)!;
}

describe("AdaptiveTrackingPolicy state machine", () => {
  it("keeps 1 s GPS in foreground regardless of stationary time", () => {
    const p = new AdaptiveTrackingPolicy(0);
    p.onForegroundChanged(true, 0);
    for (let s = 1; s <= 300; s++) {
      const d = p.onFix({ elapsedMs: s * 1000, speedMps: 0, moved: false, altitudeM: 2000 });
      assert.equal(d.mode, "FAST");
      assert.equal(d.gpsIntervalMs, 1000);
    }
  });

  it("transitions FAST -> STATIONARY (45 s) -> SLEEPING (180 s) in background and wakes on motion", () => {
    const p = new AdaptiveTrackingPolicy(0);
    p.onForegroundChanged(false, 0);

    // At 44 s stationary: still FAST
    let d = p.onTick(44_000);
    assert.equal(d.mode, "FAST");
    assert.equal(d.gpsIntervalMs, 1000);
    assert.equal(d.syncIntervalMs, 5000);

    // At 45 s stationary: STATIONARY (10 s GPS, 15 s sync)
    d = p.onTick(45_000);
    assert.equal(d.mode, "STATIONARY");
    assert.equal(d.modeChanged, true);
    assert.equal(d.gpsIntervalMs, 10_000);
    assert.equal(d.syncIntervalMs, 15_000);
    assert.equal(d.shouldSyncImmediately, true);

    // At 180 s stationary: SLEEPING (GPS off, 15 s sync)
    d = p.onTick(180_000);
    assert.equal(d.mode, "SLEEPING");
    assert.equal(d.modeChanged, true);
    assert.equal(d.gpsIntervalMs, null);
    assert.equal(d.syncIntervalMs, 15_000);

    // Significant motion sensor triggers instant wake -> FAST
    d = p.onMotionSensorTriggered(210_000);
    assert.equal(d.mode, "FAST");
    assert.equal(d.gpsIntervalMs, 1000);
    assert.equal(d.syncIntervalMs, 5000);
    assert.equal(d.shouldSyncImmediately, true);
  });

  it("detects steady climb in a straight line (LIFT) after hysteresis and returns to FAST on descent", () => {
    const p = new AdaptiveTrackingPolicy(0);
    p.onForegroundChanged(false, 0);

    // Climb at 4.5 m/s, +1.0 m/s altitude, straight heading 120 deg
    let enteredLiftAt = -1;
    for (let s = 1; s <= 70; s++) {
      const d = p.onFix({
        elapsedMs: s * 1000,
        speedMps: 4.5,
        moved: true,
        altitudeM: 2000 + s * 1.0,
        bearingDeg: 120,
      });
      if (d.mode === "LIFT" && enteredLiftAt < 0) enteredLiftAt = s;
    }
    assert.ok(enteredLiftAt >= 35 && enteredLiftAt <= 45, `Expected LIFT after hysteresis (35-45s), got ${enteredLiftAt}s`);
    assert.equal(p.gpsIntervalMs(), 5000);
    assert.equal(p.baseSyncIntervalMs(), 10_000);

    // Start descending -> instant return to FAST
    let backToFast = false;
    for (let s = 71; s <= 80; s++) {
      const d = p.onFix({
        elapsedMs: s * 1000,
        speedMps: 9.0,
        moved: true,
        altitudeM: 2070 - (s - 70) * 2.5,
        bearingDeg: 280,
      });
      if (d.mode === "FAST") {
        backToFast = true;
        break;
      }
    }
    assert.equal(backToFast, true);
    assert.equal(p.gpsIntervalMs(), 1000);
  });

  it("forces <= 2 s sync and 1 s GPS during active SOS and applies exponential backoff capped at 30 s", () => {
    const p = new AdaptiveTrackingPolicy(0);
    p.onForegroundChanged(false, 0);
    p.onTick(180_000);
    assert.equal(p.mode, "SLEEPING");

    const d = p.onSosChanged(true, 185_000);
    assert.equal(d.mode, "FAST");
    assert.equal(d.gpsIntervalMs, 1000);
    assert.equal(d.syncIntervalMs, 2000);
    assert.equal(d.shouldSyncImmediately, true);

    p.onSyncResult(false);
    assert.equal(p.effectiveSyncIntervalMs(), 4000);
    p.onSyncResult(false);
    assert.equal(p.effectiveSyncIntervalMs(), 8000);
    p.onSyncResult(false);
    assert.equal(p.effectiveSyncIntervalMs(), 16000);
    p.onSyncResult(false);
    assert.equal(p.effectiveSyncIntervalMs(), 30000);
    p.onSyncResult(true);
    assert.equal(p.effectiveSyncIntervalMs(), 2000);

    p.onSosChanged(false, 200_000);
    assert.equal(p.baseSyncIntervalMs(), 5000);
  });
});

describe("Realistic 1 Hz ski-day replay accuracy gate", () => {
  it("matches baseline piste/lift counts identically, distance & vertical within 2%, top speed within 5%", () => {
    const track: SyntheticFix[] = [];
    const append = (fixes: SyntheticFix[]) => {
      for (const f of fixes) track.push(f);
    };
    const nextTs = () => (track.length === 0 ? T0 : track[track.length - 1].ts + 1000);
    const lastPt = () => track[track.length - 1];

    // 1. Gondola Mercantour (1542 m, 2000 -> 2350 m) at 5 m/s
    append(buildFeature1Hz("lift", "Mercantour", nextTs(), 5.0, 2000, 2350));
    // Short stop at top (25 s)
    append(buildStop1Hz(lastPt().lon, lastPt().lat, 2350, nextTs(), 25));
    // 2. Descent Coq (1845 m, 2350 -> 2000 m) at 11 m/s, peak 16.5 m/s
    append(buildFeature1Hz("piste", "Coq", nextTs(), 11.0, 2350, 2000, 16.5));
    // Short lift queue stop (75 s)
    append(buildStop1Hz(lastPt().lon, lastPt().lat, 2000, nextTs(), 75));
    // 3. Drag lift Plateau (platter, 351 m, 2000 -> 2090 m) at 3.2 m/s
    append(buildFeature1Hz("lift", "Plateau", nextTs(), 3.2, 2000, 2090));
    // 4. Short piste Jib Zone (161 m, 2090 -> 2050 m) at 8 m/s
    append(buildFeature1Hz("piste", "Jib Zone", nextTs(), 8.0, 2090, 2050));
    // 5. Short piste Front de Neige (204 m, 2050 -> 2010 m) at 8.5 m/s
    append(buildFeature1Hz("piste", "Front de Neige", nextTs(), 8.5, 2050, 2010));
    // 6. Long restaurant stop (6 min = 360 s) -> triggers STATIONARY and SLEEPING
    append(buildStop1Hz(lastPt().lon, lastPt().lat, 2010, nextTs(), 360));
    // 7. After restaurant, wake up and take Chairlift Valette (1920 m, 2010 -> 2470 m) at 4.8 m/s
    const afterLunch = buildFeature1Hz("lift", "Valette", nextTs(), 4.8, 2010, 2470);
    // Simulate significant-motion sensor firing 2 s after skier stands up & starts moving
    afterLunch[1].motionTrigger = true;
    append(afterLunch);
    // 8. Descent Avenue (2198 m, 2470 -> 2020 m) at 12 m/s, peak 17.5 m/s
    append(buildFeature1Hz("piste", "Avenue", nextTs(), 12.0, 2470, 2020, 17.5));
    // 9. Short piste Verps (318 m, 2020 -> 1960 m) at 9.5 m/s
    append(buildFeature1Hz("piste", "Verps", nextTs(), 9.5, 2020, 1960));

    // Baseline: 1 Hz every second
    const baseline = feedIntoOuting(track);

    // Adaptive sampler simulation (background mode)
    const policy = new AdaptiveTrackingPolicy(0);
    policy.onForegroundChanged(false, 0);
    const sampled: SyntheticFix[] = [];
    let nextAllowedGpsTs = track[0].ts;
    let nextSafetyFixTs = Infinity;
    let lastAccepted: SyntheticFix | null = null;
    let bgSyncCount = 0;
    let nextSyncTs = track[0].ts;

    for (const f of track) {
      const elapsed = f.ts - track[0].ts;

      if (f.motionTrigger) {
        const d = policy.onMotionSensorTriggered(elapsed);
        if (d.gpsIntervalMs != null) {
          nextAllowedGpsTs = f.ts;
          nextSafetyFixTs = Infinity;
        }
        if (d.shouldSyncImmediately) {
          bgSyncCount++;
          nextSyncTs = f.ts + d.syncIntervalMs;
        }
      }

      const gpsInt = policy.gpsIntervalMs();
      const shouldSample =
        gpsInt != null ? f.ts >= nextAllowedGpsTs : f.ts >= nextSafetyFixTs;

      if (shouldSample) {
        const moved =
          lastAccepted == null
            ? f.speedMps >= 1.0
            : haversine(lastAccepted.lon, lastAccepted.lat, f.lon, f.lat) > 8.0;
        if (moved || lastAccepted == null) lastAccepted = f;
        sampled.push(f);
        const d = policy.onFix({
          elapsedMs: elapsed,
          speedMps: f.speedMps,
          moved,
          altitudeM: f.ele,
          bearingDeg: f.bearingDeg,
        });
        if (d.gpsIntervalMs != null) {
          nextAllowedGpsTs = f.ts + d.gpsIntervalMs;
          nextSafetyFixTs = Infinity;
        } else {
          nextAllowedGpsTs = Infinity;
          nextSafetyFixTs = f.ts + TRACKING_CONSTANTS.SLEEP_SAFETY_FIX_MS;
        }
        if (d.shouldSyncImmediately) {
          bgSyncCount++;
          nextSyncTs = f.ts + d.syncIntervalMs;
        }
      } else {
        const d = policy.onTick(elapsed);
        if (d.modeChanged) {
          if (d.gpsIntervalMs == null) {
            nextAllowedGpsTs = Infinity;
            nextSafetyFixTs = f.ts + TRACKING_CONSTANTS.SLEEP_SAFETY_FIX_MS;
          } else {
            nextAllowedGpsTs = Math.min(nextAllowedGpsTs, f.ts + d.gpsIntervalMs);
          }
          if (d.shouldSyncImmediately) {
            bgSyncCount++;
            nextSyncTs = f.ts + d.syncIntervalMs;
          }
        }
      }

      if (f.ts >= nextSyncTs) {
        bgSyncCount++;
        nextSyncTs = f.ts + policy.effectiveSyncIntervalMs();
      }
    }

    const adaptive = feedIntoOuting(sampled);

    const basePistes = baseline.visits.filter((v) => v.kind === "piste").map((v) => v.name);
    const adapPistes = adaptive.visits.filter((v) => v.kind === "piste").map((v) => v.name);
    const baseLifts = baseline.visits.filter((v) => v.kind === "lift").map((v) => v.name);
    const adapLifts = adaptive.visits.filter((v) => v.kind === "lift").map((v) => v.name);

    const distErrPct = (Math.abs(adaptive.distanceM - baseline.distanceM) / Math.max(1, baseline.distanceM)) * 100;
    const downErrPct = (Math.abs(adaptive.downM - baseline.downM) / Math.max(1, baseline.downM)) * 100;
    const upErrPct = (Math.abs(adaptive.upM - baseline.upM) / Math.max(1, baseline.upM)) * 100;
    const speedErrPct = (Math.abs(adaptive.maxMps - baseline.maxMps) / Math.max(0.1, baseline.maxMps)) * 100;

    // Baseline sync count at old ~1.2 s moving / 5 s idle
    const oldSyncApprox = Math.round(track.length / 1.8);

    console.log("REPLAY SUMMARY:", {
      trackSeconds: track.length,
      baselineFixes: track.length,
      adaptiveFixes: sampled.length,
      gpsFixReductionPct: Number(((1 - sampled.length / track.length) * 100).toFixed(1)),
      oldSyncApprox,
      adaptiveBgSyncs: bgSyncCount,
      baselinePistes: basePistes,
      adaptivePistes: adapPistes,
      baselineLifts: baseLifts,
      adaptiveLifts: adapLifts,
      baselineDistM: Math.round(baseline.distanceM),
      adaptiveDistM: Math.round(adaptive.distanceM),
      distErrPct: Number(distErrPct.toFixed(2)),
      baselineDownM: Math.round(baseline.downM),
      adaptiveDownM: Math.round(adaptive.downM),
      downErrPct: Number(downErrPct.toFixed(2)),
      baselineUpM: Math.round(baseline.upM),
      adaptiveUpM: Math.round(adaptive.upM),
      upErrPct: Number(upErrPct.toFixed(2)),
      baselineMaxKmh: Number((baseline.maxMps * 3.6).toFixed(1)),
      adaptiveMaxKmh: Number((adaptive.maxMps * 3.6).toFixed(1)),
      speedErrPct: Number(speedErrPct.toFixed(2)),
    });

    assert.deepEqual(adapPistes, basePistes, "Piste list must be identical");
    assert.deepEqual(adapLifts, baseLifts, "Lift list must be identical");
    assert.ok(distErrPct <= 2.0, `Distance error ${distErrPct.toFixed(2)}% exceeds 2%`);
    assert.ok(downErrPct <= 2.0, `Vertical drop error ${downErrPct.toFixed(2)}% exceeds 2%`);
    assert.ok(upErrPct <= 2.0, `Vertical climb error ${upErrPct.toFixed(2)}% exceeds 2%`);
    assert.ok(speedErrPct <= 5.0, `Top speed error ${speedErrPct.toFixed(2)}% exceeds 5%`);
  });
});
