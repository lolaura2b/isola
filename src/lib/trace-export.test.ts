import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayKeyOf, newDay, recapOf, type OutingDay } from "./outings.ts";
import type { LoggedFix } from "./fix-log.ts";
import {
  appendRawFixes,
  daysToDrop,
  memoryBackend,
  preserveNativeFixes,
  readRemainingFixes,
  TRACE_KEEP_OUTINGS,
} from "./trace-store.ts";
import { buildTraceExport, slugPrenom, traceFileName } from "./trace-export.ts";
import { traceChoiceAvailable, traceShareMode } from "./trace-share.ts";

const T0 = Date.parse("2026-12-30T09:00:00+01:00");

function fix(seq: number, ts: number, lon = 7.15, lat = 44.18): LoggedFix {
  return { seq, ts, lon, lat, accuracy: 6, speed: 4.2, altitude: 2100 };
}

function logOf(fixes: LoggedFix[], id = "log-1") {
  return {
    read(after: number) {
      const rest = fixes.filter((f) => f.seq > after).slice(0, 1000);
      const lines = [id];
      for (const f of rest) {
        lines.push([f.seq, f.ts, f.lon, f.lat, f.accuracy ?? "", f.speed ?? "", f.altitude ?? ""].join(","));
      }
      return lines.join("\n");
    },
  };
}

describe("raw trace store", () => {
  it("reads every remaining fix across batches", () => {
    const fixes = Array.from({ length: 1205 }, (_, i) => fix(i + 1, T0 + i * 2000));
    const got = readRemainingFixes(logOf(fixes));
    assert.equal(got.length, 1205);
    assert.equal(got[0].seq, 1);
    assert.equal(got[1204].seq, 1205);
    assert.equal(got[3].speed, 4.2);
  });

  it("stores fixes by outing day and ignores duplicates", async () => {
    const backend = memoryBackend();
    const day = dayKeyOf(T0);
    const a = [fix(1, T0), fix(2, T0 + 2000)];
    await appendRawFixes(backend, a, T0);
    await appendRawFixes(backend, [fix(2, T0 + 2000), fix(3, T0 + 4000)], T0 + 5000);
    const rec = await backend.get(day);
    assert.ok(rec);
    assert.equal(rec.fixes.length, 3);
    assert.deepEqual(rec.fixes[0].slice(0, 4), [1, T0, 7.15, 44.18]);
  });

  it("keeps at most the last outings", async () => {
    const backend = memoryBackend();
    for (let i = 0; i < 12; i++) {
      const ts = T0 + i * 86_400_000;
      await appendRawFixes(backend, [fix(i + 1, ts)], ts);
    }
    const days = (await backend.list()).map((d) => d.day).sort();
    assert.equal(days.length, TRACE_KEEP_OUTINGS);
    assert.equal(days[0], dayKeyOf(T0 + 2 * 86_400_000));
  });

  it("drops days older than 14 days", () => {
    const now = T0 + 20 * 86_400_000;
    const old = dayKeyOf(T0);
    const recent = dayKeyOf(now);
    assert.deepEqual(daysToDrop([old, recent], now), [old]);
  });

  it("copies the native log without acknowledging it", async () => {
    const backend = memoryBackend();
    let acked = false;
    const source = {
      ...logOf([fix(4, T0), fix(5, T0 + 3000)]),
      ack() {
        acked = true;
      },
    };
    const n = await preserveNativeFixes(source, T0, backend);
    assert.equal(n, 2);
    assert.equal(acked, false);
  });
});

describe("trace export", () => {
  it("builds a replayable json with raw fixes, outing and gpx", () => {
    const day: OutingDay = { ...newDay(T0), endedAt: T0 + 3_600_000, distanceM: 1200 };
    const trace = {
      day: day.day,
      updatedAt: T0,
      fixes: [
        [1, T0, 7.151234, 44.186789, 5.5, 3.1, 2050.4] as [
          number,
          number,
          number,
          number,
          number,
          number,
          number,
        ],
      ],
    };
    const exp = buildTraceExport({ day, trace, prenom: "Choup", now: T0 + 4_000_000 });
    assert.equal(exp.format, "isola-trace");
    assert.equal(exp.fixes.length, 1);
    assert.equal(exp.fixes[0].accuracy, 5.5);
    assert.equal(exp.fixes[0].speed, 3.1);
    assert.equal(exp.outing.day, day.day);
    assert.equal(exp.recap.distanceM, recapOf(day, T0 + 4_000_000).distanceM);
    assert.match(exp.gpx, /<gpx version="1.1"/);
    assert.match(exp.gpx, /lat="44.186789"/);
    assert.match(exp.gpx, /<isola:accuracy>5.5<\/isola:accuracy>/);
    assert.match(exp.gpx, /<isola:speed>3.1<\/isola:speed>/);
    assert.equal(traceFileName("Choup", day.day), "isola-trace-choup-" + day.day + ".json");
    assert.equal(slugPrenom("Léa"), "lea");
    const round = JSON.parse(JSON.stringify(exp));
    assert.equal(round.fixes[0].ts, T0);
  });
});

describe("trace share availability", () => {
  it("hides the choice on Android without file sharing", () => {
    assert.equal(traceShareMode({ shareImage: () => true }, null), "none");
    assert.equal(traceChoiceAvailable(true, "none"), false);
  });

  it("offers the choice when the bridge can share a file and fixes exist", () => {
    assert.equal(traceShareMode({ shareFile: () => true }, null), "native-file");
    assert.equal(traceChoiceAvailable(true, "native-file"), true);
    assert.equal(traceChoiceAvailable(false, "native-file"), false);
  });

  it("allows a browser download", () => {
    assert.equal(traceShareMode(null, {}), "download");
    assert.equal(traceChoiceAvailable(true, "download"), true);
  });
});
