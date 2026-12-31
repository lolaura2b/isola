import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { buildDayReplay } from "./day-replay.ts";
import { sanitizeGpsSpeed } from "./friend-status.ts";
import { haversine } from "./geo.ts";
import { matchHere, type Match } from "./network.ts";
import { cleanAndMatchBatch, emptyCleanState } from "./outing-clean.ts";
import { emptyJournal, recapOf, type OutingDay, type OutingFix } from "./outings.ts";

/** Windows of the traces recorded by three phones skiing together on 31/12/2026. */
type Row = [number, number, number, number | null, number | null, number | null];
const fx = JSON.parse(
  readFileSync(new URL("./fixtures/real-traces-2026-12-31.json", import.meta.url), "utf8"),
) as {
  georgioClairiere: { outing: OutingDay };
  junction1141: Record<"choup" | "georgio" | "mumz", OutingDay>;
  mumzLunch: Row[];
  mumzSpeedSpike: Row[];
};

function replayRows(rows: Row[]): OutingDay {
  let prev: OutingFix | null = null;
  const fixes: OutingFix[] = [];
  for (const [ts, lon, lat, accuracy, sp, altitude] of rows) {
    const acc = accuracy ?? 15;
    let speed = sanitizeGpsSpeed(sp, acc);
    let climbMps = 0;
    let prevMatch: Match | null = null;
    if (prev) {
      const dtMs = Math.max(200, ts - prev.now);
      const distM = haversine(prev.lon, prev.lat, lon, lat);
      const moveThreshold = Math.max(8, acc * 0.6);
      if (acc <= 25 && speed === 0 && dtMs > 500 && distM > moveThreshold && distM < 200) {
        speed = sanitizeGpsSpeed(distM / (dtMs / 1000), acc);
      }
      if (altitude != null && prev.ele != null && dtMs > 1000 && dtMs <= 60_000) {
        climbMps = (altitude - prev.ele) / (dtMs / 1000);
      }
      if (dtMs <= 60_000) prevMatch = prev.match;
    }
    const match = matchHere(lon, lat, {
      speedMps: speed,
      climbMps,
      prevSegId: prevMatch?.segId ?? null,
    });
    prev = {
      now: ts,
      lon,
      lat,
      speedMps: speed,
      accuracy: acc,
      ele: altitude,
      match,
      reportedSpeedMps: sp,
    };
    fixes.push(prev);
  }
  const day = Object.values(
    cleanAndMatchBatch(emptyJournal(), emptyCleanState(), fixes).journal.days,
  )[0];
  assert.ok(day);
  return day;
}

const clock = (t: number) =>
  new Date(t).toLocaleTimeString("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  });

describe("traces réelles du 31/12", () => {
  it("mumz : pas de télésiège Belvédère reconstruit pendant la pause déjeuner", () => {
    const day = replayRows(fx.mumzLunch);
    assert.equal(day.visits.filter((v) => v.kind === "lift").length, 0);
    assert.ok(!day.visits.some((v) => v.name === "Belvédère"));
  });

  it("mumz : le saut GPS de 11:09 ne devient pas une vitesse de pointe de 58 km/h", () => {
    const day = replayRows(fx.mumzSpeedSpike);
    assert.ok(day.maxMps * 3.6 < 40, "max " + (day.maxMps * 3.6).toFixed(1));
  });

  it("Georgio : la Clairière continue sur le tronçon relié jusqu'à Vallon", () => {
    const tl = buildDayReplay(fx.georgioClairiere.outing);
    assert.ok(tl);
    const i = tl.visits.findIndex(
      (v) => v.visit.segId === "w767398363" && clock(v.visit.startedAt) === "12:21",
    );
    assert.ok(i >= 0);
    const end = tl.visits[i].trace[tl.visits[i].trace.length - 1];
    // End of the long Clairière, right on Vallon.
    assert.ok(Math.hypot(end[0] - 1750, end[1] - 930) < 15, JSON.stringify(end));
    const next = tl.visits[i + 1];
    const gap = Math.hypot(end[0] - next.trace[0][0], end[1] - next.trace[0][1]);
    assert.ok(gap < 100, "gap " + gap.toFixed(0));
  });

  it("Vallon → Clairière vers 11:41 : la liaison suit la trace", () => {
    for (const [who, day] of Object.entries(fx.junction1141)) {
      const tl = buildDayReplay(day);
      assert.ok(tl, who);
      const g = tl.steps.find(
        (s) => s.kind === "glide" && clock(s.startedAt) >= "11:40" && clock(s.startedAt) <= "11:41",
      );
      assert.ok(g && g.kind === "glide", who);
      assert.ok(g.path && g.path.length >= 3, who + " path");
    }
  });

  it("les récaps gardent leurs compteurs", () => {
    const r = recapOf(fx.georgioClairiere.outing, fx.georgioClairiere.outing.lastSeenAt);
    assert.equal(r.liftRides, 8);
  });
});
