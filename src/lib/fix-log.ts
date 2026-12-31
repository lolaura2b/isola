import { sanitizeGpsSpeed } from "./friend-status.ts";
import { haversine } from "./geo.ts";
import type { IsolaNativeApi } from "./native-bridge.ts";
import { matchHere, type Match } from "./network.ts";
import {
  cleanAndMatchBatch,
  emptyCleanState,
  flushClean,
  type CleanState,
} from "./outing-clean.ts";
import {
  dayKeyOf,
  todayOf,
  type AutoStartProbe,
  type OutingFix,
  type OutingJournal,
} from "./outings.ts";

/** Replays the GPS fixes the Android app keeps while the page is in the background. */

export type LoggedFix = {
  seq: number;
  ts: number;
  lon: number;
  lat: number;
  accuracy: number | null;
  speed: number | null;
  altitude: number | null;
};

export type FixLogSource = {
  read: (afterSeq: number) => string;
  ack: (upToSeq: number) => void;
};

export function fixLogSourceOf(native: IsolaNativeApi | null): FixLogSource | null {
  if (!native || typeof native.readFixLog !== "function") return null;
  return {
    read: (after) => String(native.readFixLog?.(after) ?? ""),
    ack: (upTo) => native.ackFixLog?.(upTo),
  };
}

const opt = (s: string | undefined) => {
  if (s == null || s === "") return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
};

export function parseFixLog(raw: string): { id: string; fixes: LoggedFix[] } | null {
  if (!raw) return null;
  const lines = raw.split("\n");
  const id = lines[0].trim();
  if (!id) return null;
  const fixes: LoggedFix[] = [];
  for (let i = 1; i < lines.length; i++) {
    const p = lines[i].split(",");
    if (p.length < 5) continue;
    const seq = opt(p[0]);
    const ts = opt(p[1]);
    const lon = opt(p[2]);
    const lat = opt(p[3]);
    if (seq == null || ts == null || lon == null || lat == null) continue;
    fixes.push({ seq, ts, lon, lat, accuracy: opt(p[4]), speed: opt(p[5]), altitude: opt(p[6]) });
  }
  return { id, fixes };
}

export type ReplayState = {
  probe: AutoStartProbe | null;
  prev: OutingFix | null;
  /** GPS cleaning & HMM state (in memory only). */
  clean?: CleanState;
};

function toOutingFix(f: LoggedFix, prev: OutingFix | null): OutingFix {
  const acc = f.accuracy ?? 15;
  let speed = sanitizeGpsSpeed(f.speed, acc);
  let climbMps = 0;
  let prevMatch: Match | null = null;
  if (prev) {
    const dtMs = Math.max(200, f.ts - prev.now);
    const distM = haversine(prev.lon, prev.lat, f.lon, f.lat);
    const moveThreshold = Math.max(8, acc * 0.6);
    if (acc <= 25 && speed === 0 && dtMs > 500 && distM > moveThreshold && distM < 200) {
      speed = sanitizeGpsSpeed(distM / (dtMs / 1000), acc);
    }
    if (f.altitude != null && prev.ele != null && dtMs > 1000 && dtMs <= 60_000) {
      climbMps = (f.altitude - prev.ele) / (dtMs / 1000);
    }
    if (dtMs <= 60_000) prevMatch = prev.match;
  }
  const match = matchHere(f.lon, f.lat, {
    speedMps: speed,
    climbMps,
    prevSegId: prevMatch?.segId ?? null,
  });
  return {
    now: f.ts,
    lon: f.lon,
    lat: f.lat,
    speedMps: speed,
    accuracy: acc,
    ele: f.altitude,
    match,
    reportedSpeedMps: f.speed,
  };
}

/** Counts every fix the native log holds beyond the journal's cursor, in order. */
export function replayFixLog(
  source: FixLogSource,
  journal: OutingJournal,
  state: ReplayState,
  now: number,
): { journal: OutingJournal; state: ReplayState; count: number } {
  let j = journal;
  let { probe, prev } = state;
  let count = 0;
  let clean: CleanState = state.clean ?? { ...emptyCleanState(), probe };
  let cleanSeen = false;
  let cursor = j.fixLog ?? null;
  let firstAttach = !cursor;
  const latestDay = Object.keys(j.days).sort().pop() ?? "";

  let pending: OutingFix[] = [];
  let pendingDay = "";

  const flushPending = () => {
    if (pending.length === 0) return;
    clean = clean.probe === probe || cleanSeen ? clean : { ...clean, probe };
    cleanSeen = true;
    const res = cleanAndMatchBatch(j, clean, pending);
    clean = res.state;
    j = res.journal;
    probe = clean.probe;
    pending = [];
    pendingDay = "";
  };

  for (let batch = 0; batch < 60; batch++) {
    let parsed: ReturnType<typeof parseFixLog>;
    try {
      parsed = parseFixLog(source.read(cursor?.seq ?? 0));
      if (parsed && cursor && parsed.id !== cursor.id) {
        parsed = parseFixLog(source.read(0));
        firstAttach = true;
      }
    } catch {
      break;
    }
    if (!parsed) break;
    if (!cursor || parsed.id !== cursor.id) cursor = { id: parsed.id, seq: 0 };
    const fixes = parsed.fixes.filter((f) => f.seq > cursor!.seq).sort((a, b) => a.seq - b.seq);
    if (fixes.length === 0) break;
    for (const f of fixes) {
      cursor = { id: cursor.id, seq: f.seq };
      if (f.ts > now + 60_000) continue;
      const day = dayKeyOf(f.ts);
      if (latestDay && day < latestDay) continue;
      if (pendingDay && day !== pendingDay) flushPending();
      const d = todayOf(j, f.ts);
      if (d) {
        if (d.status !== "running") {
          flushPending();
          prev = null;
          continue;
        }
        if (d.runningSince != null && f.ts < d.runningSince) continue;
        if (d.anchor && f.ts <= d.anchor.ts) continue;
        if (firstAttach && !d.anchor && f.ts < d.lastSeenAt) continue;
      } else if (j.suppressedDay === day) continue;
      const fix = toOutingFix(f, prev);
      prev = fix;
      pending.push(fix);
      pendingDay = day;
      count++;
    }
    j = { ...j, fixLog: cursor };
  }

  flushPending();

  const lastRaw = clean.filter?.lastT ?? 0;
  if (count > 0 && lastRaw && now - lastRaw > 8_000) {
    const res = flushClean(j, clean);
    j = res.journal;
    clean = res.state;
    probe = clean.probe;
  }
  return { journal: j, state: { probe, prev, clean }, count };
}
