import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  arrivalOf,
  catalog,
  pois,
  resort,
  CLOSED_ROUTE_REASON,
  departureOf,
  planRoute,
  relatedSegmentIds,
  AVOIDED_ROUTE_REASON,
} from "./network.ts";
import { findMidpointMeetups } from "./meetup.ts";
import { buildResortStatus } from "./lumiplan-status.ts";
import { closedSegmentIdsOf } from "./resort-status-client.ts";

const html = readFileSync(new URL("./fixtures/lumiplan-isola-2000.html", import.meta.url), "utf8");
const status = buildResortStatus(html);
const closed = closedSegmentIdsOf(status.segments);

function item(name: string, kind: "lift" | "piste") {
  const found = catalog.find((c) => c.kind === kind && c.name === name);
  assert.ok(found, `missing catalog item ${kind} ${name}`);
  return found;
}

function usesClosed(steps: { segId: string }[]) {
  return steps.some((s) => closed.has(s.segId));
}

describe("routing with live closed lifts/pistes", () => {
  it("has closed segments from the official bulletin fixture", () => {
    assert.ok(closed.size >= 10);
    assert.ok(closed.has("w23079475"), "TSF Lombarde closed");
    assert.ok(closed.has("w23082026"), "TSF Méné closed");
  });

  it("reroutes around closed lifts/pistes by default", () => {
    const from = departureOf(item("Combe Grosse", "lift"));
    const to = arrivalOf(item("Jo Martin", "piste"));
    const base = planRoute(from.lon, from.lat, to.lon, to.lat);
    assert.equal(base.ok, true);
    if (base.ok) assert.ok(usesClosed(base.steps), "baseline route uses a closed segment");

    const open = planRoute(from.lon, from.lat, to.lon, to.lat, { closedSegmentIds: closed });
    assert.equal(open.ok, true);
    if (open.ok) {
      assert.equal(usesClosed(open.steps), false, "route avoiding closures must not use closed segments");
      if (open.alt) assert.equal(usesClosed(open.alt.steps), false, "alternative must avoid closures too");
    }
  });

  it("reports a clear closure message when no 100% open route exists, and includes closed when allowed", () => {
    const from = departureOf(item("Combe Grosse", "lift"));
    const to = arrivalOf(item("Chevrette", "piste"));
    const blocked = planRoute(from.lon, from.lat, to.lon, to.lat, { closedSegmentIds: closed });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.reason, CLOSED_ROUTE_REASON);
      assert.equal(blocked.blockedByClosures, true);
    }

    const allowed = planRoute(from.lon, from.lat, to.lon, to.lat, {
      closedSegmentIds: closed,
      avoidClosed: false,
    });
    assert.equal(allowed.ok, true);
    if (allowed.ok) assert.ok(usesClosed(allowed.steps), "including closed segments restores the route");
  });

  it("keeps scheduled lifts routable (only \"closed\" is excluded)", () => {
    const scheduled = Object.entries(status.segments)
      .filter(([, s]) => s.status === "scheduled")
      .map(([id]) => id);
    assert.ok(scheduled.includes("w23079738"));
    for (const id of scheduled) assert.ok(!closed.has(id));
  });

  it("never routes through closed segments for any lift-to-lift pair when avoiding closures", () => {
    const lifts = catalog.filter((c) => c.kind === "lift");
    let checked = 0;
    for (const a of lifts) {
      for (const b of lifts) {
        if (a === b) continue;
        const from = departureOf(a);
        const to = arrivalOf(b);
        const plan = planRoute(from.lon, from.lat, to.lon, to.lat, { closedSegmentIds: closed });
        checked++;
        if (plan.ok) {
          assert.equal(usesClosed(plan.steps), false, `${a.name} -> ${b.name}`);
        } else if (plan.blockedByClosures) {
          const relaxed = planRoute(from.lon, from.lat, to.lon, to.lat, {
            closedSegmentIds: closed,
            avoidClosed: false,
          });
          assert.equal(relaxed.ok, true);
        }
      }
    }
    assert.ok(checked > 100);
  });

  it("behaves exactly as before when no live status is provided", () => {
    const from = departureOf(item("Combe Grosse", "lift"));
    const to = arrivalOf(item("Chevrette", "piste"));
    const a = planRoute(from.lon, from.lat, to.lon, to.lat);
    const b = planRoute(from.lon, from.lat, to.lon, to.lat, { closedSegmentIds: new Set() });
    assert.deepEqual(a, b);
  });

  it("meetup suggestions avoid closed lifts/pistes", () => {
    const a = departureOf(item("Combe Grosse", "lift"));
    const b = departureOf(item("Méné", "lift"));
    const recs = findMidpointMeetups(
      { lon: a.lon, lat: a.lat },
      { lon: b.lon, lat: b.lat },
      "all",
      3,
      { closedSegmentIds: closed },
    );
    for (const r of recs) {
      assert.equal(usesClosed(r.userLeg.steps), false, r.name);
      assert.equal(usesClosed(r.friendLeg.steps), false, r.name);
    }
  });
});

describe("routing with user-avoided steps (Éviter)", () => {
  const idsOf = (name: string, kind: "lift" | "piste") => {
    const it = item(name, kind);
    return new Set(it.segIds.flatMap((id) => relatedSegmentIds(id)));
  };
  const usesAny = (steps: { segId: string }[], ids: ReadonlySet<string>) =>
    steps.some((s) => ids.has(s.segId));

  it("relatedSegmentIds groups every segment of the same piste/lift", () => {
    const vallon = item("Vallon", "piste");
    const related = relatedSegmentIds(vallon.segIds[0]);
    for (const id of vallon.segIds) assert.ok(related.includes(id));
    assert.ok(related.length >= 2);
  });

  it("forces an alternative route that skips the avoided piste", () => {
    const from = departureOf(item("Mercantour", "lift"));
    const to = arrivalOf(item("Boulevarde", "piste"));
    const base = planRoute(from.lon, from.lat, to.lon, to.lat);
    assert.equal(base.ok, true);
    const coq = idsOf("Coq", "piste");
    assert.ok(base.ok && usesAny(base.steps, coq), "baseline uses Coq");

    const alt = planRoute(from.lon, from.lat, to.lon, to.lat, { avoidedSegmentIds: coq });
    assert.equal(alt.ok, true);
    if (alt.ok) {
      assert.equal(usesAny(alt.steps, coq), false, "avoided piste must not be used");
      if (alt.alt) assert.equal(usesAny(alt.alt.steps, coq), false, "variant must avoid it too");
    }
  });

  it("forces an alternative route that skips the avoided lift", () => {
    const from = departureOf(item("Belvédère", "lift"));
    const to = arrivalOf(item("Géant", "piste"));
    const base = planRoute(from.lon, from.lat, to.lon, to.lat);
    assert.equal(base.ok, true);
    const pelevos = idsOf("Pélevos", "lift");
    assert.ok(base.ok && usesAny(base.steps, pelevos), "baseline uses Pelevos");

    const alt = planRoute(from.lon, from.lat, to.lon, to.lat, { avoidedSegmentIds: pelevos });
    assert.equal(alt.ok, true);
    if (alt.ok) assert.equal(usesAny(alt.steps, pelevos), false);
  });

  it("reports a clear message when no route remains without the avoided steps", () => {
    const from = departureOf(item("Belvédère", "lift"));
    const to = arrivalOf(item("Grande Combe", "lift"));
    const base = planRoute(from.lon, from.lat, to.lon, to.lat);
    assert.equal(base.ok, true);
    if (!base.ok) return;
    const all = new Set(
      base.steps.filter((s) => s.kind !== "link").flatMap((s) => relatedSegmentIds(s.segId)),
    );
    const blocked = planRoute(from.lon, from.lat, to.lon, to.lat, { avoidedSegmentIds: all });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.reason, AVOIDED_ROUTE_REASON);
      assert.equal(blocked.blockedByAvoided, true);
      assert.notEqual(blocked.blockedByClosures, true);
    }
  });

  it("keeps closed-segment avoidance and level filters working alongside exclusions", () => {
    const from = departureOf(item("Combe Grosse", "lift"));
    const to = arrivalOf(item("Jo Martin", "piste"));
    const open = planRoute(from.lon, from.lat, to.lon, to.lat, {
      closedSegmentIds: closed,
      avoidedSegmentIds: new Set(),
    });
    assert.equal(open.ok, true);
    if (open.ok) assert.equal(usesClosed(open.steps), false);

    const blockedClosed = planRoute(
      departureOf(item("Combe Grosse", "lift")).lon,
      departureOf(item("Combe Grosse", "lift")).lat,
      arrivalOf(item("Chevrette", "piste")).lon,
      arrivalOf(item("Chevrette", "piste")).lat,
      { closedSegmentIds: closed, avoidedSegmentIds: new Set(["nonexistent"]) },
    );
    assert.equal(blockedClosed.ok, false);
    if (!blockedClosed.ok) assert.equal(blockedClosed.blockedByClosures, true);

    const easy = planRoute(from.lon, from.lat, to.lon, to.lat, {
      level: "easy",
      avoidedSegmentIds: new Set(),
    });
    if (easy.ok) {
      for (const s of easy.steps) {
        if (s.kind === "piste") assert.ok(s.difficulty === "novice" || s.difficulty === "easy");
      }
    }
  });

  it("behaves exactly as before when the avoided set is empty", () => {
    const from = departureOf(item("Combe Grosse", "lift"));
    const to = arrivalOf(item("Chevrette", "piste"));
    const a = planRoute(from.lon, from.lat, to.lon, to.lat);
    const b = planRoute(from.lon, from.lat, to.lon, to.lat, { avoidedSegmentIds: new Set() });
    assert.deepEqual(a, b);
  });
});

describe("routing: closed destination, unknown-status preference, and step vertical", () => {
  it("blocks routing to a closed destination when avoidClosed is on, and allows it when off", () => {
    const from = departureOf(item("Mercantour", "lift"));
    const louMesclun = item("Lou Mesclun", "piste");
    const to = arrivalOf(louMesclun);
    const blocked = planRoute(from.lon, from.lat, to.lon, to.lat, {
      closedSegmentIds: closed,
      avoidClosed: true,
      destinationSegmentIds: louMesclun.segIds,
      destinationLabel: louMesclun.name,
      destinationKind: "piste",
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.blockedByClosures, true);
      assert.match(blocked.reason, /Lou Mesclun/);
      assert.match(blocked.reason, /fermée/);
    }

    const allowed = planRoute(from.lon, from.lat, to.lon, to.lat, {
      closedSegmentIds: closed,
      avoidClosed: false,
      destinationSegmentIds: louMesclun.segIds,
      destinationLabel: louMesclun.name,
      destinationKind: "piste",
    });
    assert.equal(allowed.ok, true);
  });

  it("penalizes unknown-status segments while still routing when all segments are unknown", () => {
    const from = departureOf(item("Belvédère", "lift"));
    const to = arrivalOf(item("Géant", "piste"));
    const allUnknown = new Set(resort.segments.map((s) => s.id));
    const nightPlan = planRoute(from.lon, from.lat, to.lon, to.lat, {
      unknownSegmentIds: allUnknown,
    });
    assert.equal(nightPlan.ok, true, "routing must still work when all statuses are unknown (night)");
  });

  it("computes realistic step verticalM < step.lengthM even on partial piste segments", () => {
    const from = departureOf(item("Mercantour", "lift"));
    const solarium = pois.find((p) => p.name === "Solarium")!;
    const plan = planRoute(from.lon, from.lat, solarium.lon, solarium.lat, {
      closedSegmentIds: closed,
    });
    assert.equal(plan.ok, true);
    if (plan.ok) {
      for (const step of plan.steps) {
        assert.ok(
          step.verticalM < step.lengthM,
          `Step ${step.name} has impossible vertical ${step.verticalM} m >= length ${step.lengthM} m`,
        );
      }
    }
  });
});
