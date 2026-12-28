import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LIFT_SPECS } from "./lift-specs.ts";
import {
  arrivalOf,
  departureOf,
  effectiveSpeedMps,
  isSegmentAllowedForLevel,
  planRoute,
  resort,
  segmentById,
} from "./network.ts";
import { searchCatalogItems } from "./domain-helpers.ts";
import { findMidpointMeetups, meetupCandidates } from "./meetup.ts";

describe("network.ts: real lift speeds, custom Start → Destination & skier level filtering", () => {
  it("uses verified lift speeds from LIFT_SPECS and falls back only when null", () => {
    // Valette TSD6 has verified speedMps = 6.0
    const valette = segmentById("w23079742");
    assert.ok(valette);
    assert.equal(LIFT_SPECS["w23079742"].speedMps, 6.0);
    assert.equal(effectiveSpeedMps(valette), 6.0);

    // Mercantour TCD8/10 has verified speedMps = 5.5
    const mercantour = segmentById("w23079472");
    assert.ok(mercantour);
    assert.equal(LIFT_SPECS["w23079472"].speedMps, 5.5);
    assert.equal(effectiveSpeedMps(mercantour), 5.5);

    // A lift with speedMps: null falls back to a positive default
    const nullSpeedLift = resort.segments.find(
      (s) => s.kind === "lift" && LIFT_SPECS[s.id]?.speedMps === null,
    );
    assert.ok(nullSpeedLift);
    assert.ok(effectiveSpeedMps(nullSpeedLift) > 0);
  });

  it("computes custom Start → Destination routes between restaurants and lifts", () => {
    const schuss = searchCatalogItems("Le Schuss", "food")[0];
    const marmotte = searchCatalogItems("La marmotte", "food")[0];
    assert.ok(schuss && marmotte);

    const from = departureOf(schuss);
    const to = arrivalOf(marmotte);
    const plan = planRoute(from.lon, from.lat, to.lon, to.lat);
    assert.equal(plan.ok, true);
    if (plan.ok) {
      assert.ok(plan.seconds > 0);
      assert.ok(plan.distanceM > 0);
      assert.ok(plan.line.length >= 2);
    }
  });

  it("enforces skier level filters (easy = novice/easy only, no_black = no advanced/freeride)", () => {
    const advancedSeg = resort.segments.find((s) => s.kind === "piste" && s.difficulty === "advanced");
    const intermediateSeg = resort.segments.find((s) => s.kind === "piste" && s.difficulty === "intermediate");
    const easySeg = resort.segments.find((s) => s.kind === "piste" && s.difficulty === "easy");
    const liftSeg = resort.segments.find((s) => s.kind === "lift");
    assert.ok(advancedSeg && intermediateSeg && easySeg && liftSeg);

    assert.equal(isSegmentAllowedForLevel(advancedSeg, "all"), true);
    assert.equal(isSegmentAllowedForLevel(advancedSeg, "no_black"), false);
    assert.equal(isSegmentAllowedForLevel(advancedSeg, "easy"), false);

    assert.equal(isSegmentAllowedForLevel(intermediateSeg, "no_black"), true);
    assert.equal(isSegmentAllowedForLevel(intermediateSeg, "easy"), false);

    assert.equal(isSegmentAllowedForLevel(easySeg, "easy"), true);
    assert.equal(isSegmentAllowedForLevel(liftSeg, "easy"), true);

    // Route in easy mode must NEVER contain intermediate, advanced, or freeride pistes
    const mene = searchCatalogItems("Méné", "lift")[0];
    const front = resort.pois.find((p) => p.kind === "station");
    assert.ok(mene && front);
    const from = departureOf(mene);
    const easyPlan = planRoute(from.lon, from.lat, front.lon, front.lat, { level: "easy" });
    if (easyPlan.ok) {
      for (const step of easyPlan.steps) {
        if (step.kind === "piste") {
          assert.ok(
            step.difficulty === "novice" || step.difficulty === "easy",
            `Disallowed piste difficulty in easy mode: ${step.name} (${step.difficulty})`,
          );
        }
      }
    } else {
      // Clear French error message when unreachable at easy level
      assert.ok(easyPlan.reason.length > 10);
    }
  });
});

describe("meetup.ts: midpoint meeting point algorithm", () => {
  it("builds curated candidates including restaurants and Front de Neige", () => {
    const candidates = meetupCandidates();
    assert.ok(candidates.length >= 6);
    assert.ok(candidates.some((c) => c.name === "Le Schuss"));
    assert.ok(candidates.some((c) => c.kind === "station"));
  });

  it("ranks midpoint meeting spots minimizing max(timeA, timeB) with |timeA - timeB| tie-breaker", () => {
    // User near Le Schuss (Pélevos sector), Friend near Méné base
    const schuss = resort.pois.find((p) => p.name === "Le Schuss");
    const mene = searchCatalogItems("Méné", "lift")[0];
    assert.ok(schuss && mene);
    const meneBase = arrivalOf(mene);

    const recs = findMidpointMeetups(
      { lon: schuss.lon, lat: schuss.lat },
      { lon: meneBase.lon, lat: meneBase.lat },
      "all",
      3,
    );
    assert.ok(recs.length >= 1, "Should find at least one meetup spot");
    assert.ok(recs.length <= 3);

    for (let i = 1; i < recs.length; i++) {
      const prev = recs[i - 1];
      const curr = recs[i];
      assert.ok(
        prev.maxSeconds < curr.maxSeconds ||
          (prev.maxSeconds === curr.maxSeconds && prev.diffSeconds <= curr.diffSeconds),
        "Recommendations must be sorted by maxSeconds then diffSeconds",
      );
    }

    // Respects skier level filter
    const easyRecs = findMidpointMeetups(
      { lon: schuss.lon, lat: schuss.lat },
      { lon: meneBase.lon, lat: meneBase.lat },
      "easy",
      3,
    );
    for (const r of easyRecs) {
      for (const s of [...r.userLeg.steps, ...r.friendLeg.steps]) {
        if (s.kind === "piste") {
          assert.ok(s.difficulty === "novice" || s.difficulty === "easy");
        }
      }
    }
  });
});
