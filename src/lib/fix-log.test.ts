import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTravelReversed } from "./direction-arrows.ts";
import {
  fixLogSourceOf,
  parseFixLog,
  replayFixLog,
  type FixLogSource,
  type ReplayState,
} from "./fix-log.ts";
import { project, unproject } from "./geo.ts";
import { catalog, segmentById } from "./network.ts";
import {
  LEGACY_OUTING_STORAGE_KEY,
  OUTINGS_STORAGE_KEY,
  emptyJournal,
  loadJournal,
  migrateLegacyOuting,
  pauseOuting,
  recapOf,
  rollover,
  saveJournal,
  startOrResume,
  todayOf,
  type OutingJournal,
} from "./outings.ts";

const T0 = Date.parse("2026-12-29T09:00:00+01:00");

type Raw = { ts: number; lon: number; lat: number; speed: number; alt: number };

function seg(name: string) {
  const item = catalog.find((c) => c.name === name);
  assert.ok(item, name);
  return segmentById(item.segIds[0])!;
}

/** A descent sampled every 1 to 5 s, with a little GPS noise. */
function descent(name: string, start: number, speed: number, gaps = [1, 2, 3, 5]): Raw[] {
  const s = seg(name);
  const coords = isTravelReversed(s) ? s.coords.slice().reverse() : s.coords;
  const pts = coords.map(([lon, lat, ele]) => ({ ...project(lon, lat), ele }));
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = cum[cum.length - 1];
  const out: Raw[] = [];
  let k = 0;
  for (let t = 0; t * speed <= total; t += gaps[k++ % gaps.length]) {
    const at = t * speed;
    let i = 1;
    while (i < pts.length - 1 && cum[i] < at) i++;
    const a = pts[i - 1];
    const b = pts[i];
    const f = (at - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    const ll = unproject(
      a.x + (b.x - a.x) * f + Math.sin(k * 1.3) * 4,
      a.y + (b.y - a.y) * f + Math.cos(k * 0.7) * 4,
    );
    out.push({
      ts: start + t * 1000,
      lon: ll.lon,
      lat: ll.lat,
      speed,
      alt: a.ele + (b.ele - a.ele) * f,
    });
  }
  return out;
}

function fakeLog(raws: Raw[], id = "log-1") {
  let rows = raws.map((r, i) => ({ seq: i + 1, r }));
  const source: FixLogSource = {
    read: (after) =>
      [
        id,
        ...rows
          .filter((x) => x.seq > after)
          .slice(0, 1000)
          .map(({ seq, r }) => [seq, r.ts, r.lon, r.lat, 8, r.speed, r.alt].join(",")),
      ].join("\n"),
    ack: (upTo) => {
      rows = rows.filter((x) => x.seq > upTo);
    },
  };
  return source;
}

const fresh = (): ReplayState => ({ probe: null, prev: null });

function replay(source: FixLogSource, j: OutingJournal, now: number, state = fresh()) {
  return replayFixLog(source, j, state, now);
}

describe("locked-screen outing", () => {
  it("counts Louveteau and Grizli replayed after a locked stretch with a 3-minute gap", () => {
    const louv = descent("Louveteau", T0, 4);
    const gapped = louv.filter((f) => f.ts < T0 + 40_000 || f.ts > T0 + 220_000);
    const last = gapped[gapped.length - 1].ts;
    const griz = descent("Grizli", last + 20 * 60_000, 9);
    const all = [...gapped, ...griz];
    const end = all[all.length - 1].ts + 1000;
    const { journal } = replay(fakeLog(all), emptyJournal(), end);
    const d = todayOf(journal, end)!;
    assert.ok(d, "the outing starts from replayed fixes");
    const names = recapOf(d, end).pistes.map((p) => p.name);
    assert.ok(names.includes("Louveteau"), names.join());
    assert.ok(names.includes("Grizli"), names.join());
    const expected =
      seg("Louveteau").top - seg("Louveteau").base + (seg("Grizli").top - seg("Grizli").base);
    assert.ok(d.downM > expected * 0.8 && d.downM < expected * 1.25, d.downM + " vs " + expected);
    const length = seg("Louveteau").lengthM + seg("Grizli").lengthM;
    assert.ok(
      d.distanceM > length * 0.8 && d.distanceM < length * 1.4,
      d.distanceM + " vs " + length,
    );
    assert.equal(d.visits.filter((v) => v.name === "Louveteau").length, 1);
    assert.ok(d.maxMps <= 9);
  });

  it("handles sparse fixes 5 s apart at 40 km/h", () => {
    const fixes = descent("Grizli", T0, 11, [5]);
    const end = fixes[fixes.length - 1].ts + 1000;
    const d = todayOf(replay(fakeLog(fixes), startOrResume(emptyJournal(), T0), end).journal, end)!;
    assert.deepEqual(
      d.visits.map((v) => v.name),
      ["Grizli"],
    );
    assert.ok(d.downM > 100, String(d.downM));
  });

  it("rebuilds a gap that spans two features along the domain", () => {
    const louv = descent("Louveteau", T0, 6);
    const cut = louv[Math.floor(louv.length * 0.8)];
    const before = louv.filter((f) => f.ts <= cut.ts);
    // Reappears further down the valley, on Chapelle.
    const chap = descent("Chapelle", cut.ts + 4 * 60_000, 6);
    const after = chap.slice(Math.floor(chap.length / 2));
    const shift = cut.ts + 4 * 60_000 - after[0].ts;
    const all = [...before, ...after.map((f) => ({ ...f, ts: f.ts + shift }))];
    const end = all[all.length - 1].ts + 1000;
    const d = todayOf(replay(fakeLog(all), startOrResume(emptyJournal(), T0), end).journal, end)!;
    const plain = todayOf(
      replay(fakeLog(before), startOrResume(emptyJournal(), T0), end).journal,
      end,
    )!;
    const tail = todayOf(
      replay(fakeLog(all.slice(before.length)), startOrResume(emptyJournal(), T0), end).journal,
      end,
    )!;
    assert.ok(d.distanceM > plain.distanceM + tail.distanceM + 100, String(d.distanceM));
  });

  it("never counts the same fixes twice, even after a reload", () => {
    const fixes = descent("Louveteau", T0, 5, [1]);
    const end = fixes[fixes.length - 1].ts + 1000;
    const source = fakeLog(fixes);
    const once = replay(source, emptyJournal(), end).journal;
    const m = new Map<string, string>();
    const store = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    saveJournal(store, once);
    const again = replay(source, loadJournal(store, end), end);
    assert.equal(again.count, 0);
    assert.equal(todayOf(again.journal, end)!.distanceM, todayOf(once, end)!.distanceM);
  });

  it("reads long logs in several batches", () => {
    const fixes = descent("Louveteau", T0, 1.3, [1]);
    assert.ok(fixes.length > 1000);
    const end = fixes[fixes.length - 1].ts + 1000;
    const res = replay(fakeLog(fixes), startOrResume(emptyJournal(), T0), end);
    assert.equal(res.count, fixes.length);
    assert.equal(res.journal.fixLog?.seq, fixes.length);
  });

  it("keeps a pause in force for replayed fixes", () => {
    let j = pauseOuting(startOrResume(emptyJournal(), T0), T0 + 1000);
    const fixes = descent("Grizli", T0 + 5000, 8);
    const end = fixes[fixes.length - 1].ts + 1000;
    const source = fakeLog(fixes);
    j = replay(source, j, end).journal;
    assert.equal(todayOf(j, end)!.distanceM, 0);
    j = startOrResume(j, end);
    assert.equal(todayOf(replay(source, j, end + 1000).journal, end)!.distanceM, 0);
  });

  it("files yesterday's locked-screen fixes before the day is archived", () => {
    const j = startOrResume(emptyJournal(), T0);
    const fixes = descent("Grizli", T0 + 1000, 8);
    const tomorrow = T0 + 86_400_000;
    const r = rollover(replay(fakeLog(fixes), j, tomorrow).journal, tomorrow);
    const y = r.days["2026-12-29"];
    assert.equal(y.status, "finished");
    assert.ok(y.visits.some((v) => v.name === "Grizli"));
  });

  it("is ignored on older Android versions and in browsers", () => {
    assert.equal(fixLogSourceOf(null), null);
    assert.equal(fixLogSourceOf({ getPlatform: () => "android" }), null);
    assert.ok(fixLogSourceOf({ readFixLog: () => "x" }));
    assert.equal(parseFixLog(""), null);
    const broken: FixLogSource = {
      read: () => {
        throw new Error("nope");
      },
      ack: () => {},
    };
    const j = emptyJournal();
    assert.equal(replay(broken, j, T0).journal, j);
  });
});

describe("legacy fragments", () => {
  const g = seg("Grizli");
  const l = seg("Louveteau");
  const piece = (s: typeof g, i: number, distanceM: number) => ({
    segId: s.id,
    kind: "piste",
    name: s.name,
    difficulty: s.difficulty,
    startedAt: T0 + i * 5000,
    endedAt: T0 + i * 5000 + 4000,
    distanceM,
  });
  const legacy = {
    active: true,
    startedAt: T0,
    visits: [piece(g, 0, 60), piece(l, 1, 5), piece(g, 2, 60), piece(l, 3, 5), piece(g, 4, 60)],
  };

  it("regroups split pieces of one run", () => {
    const d = migrateLegacyOuting(legacy, T0 + 60_000)!;
    assert.deepEqual(
      d.visits.map((v) => [v.name, v.distanceM]),
      [["Grizli", 180]],
    );
  });

  it("restores runs an earlier migration dropped, once", () => {
    const migrated = { ...migrateLegacyOuting(legacy, T0 + 60_000)!, visits: [] };
    const m = new Map<string, string>([
      [LEGACY_OUTING_STORAGE_KEY, JSON.stringify(legacy)],
      [
        OUTINGS_STORAGE_KEY,
        JSON.stringify({ version: 1, days: { [migrated.day]: migrated }, suppressedDay: null }),
      ],
    ]);
    const store = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    const j = loadJournal(store, T0 + 60_000);
    assert.deepEqual(
      todayOf(j, T0)!.visits.map((v) => v.name),
      ["Grizli"],
    );
    assert.equal(todayOf(loadJournal(store, T0 + 60_000), T0)!.visits.length, 1);
  });
});
