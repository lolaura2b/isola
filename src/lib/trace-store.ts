import { dayKeyOf } from "./outings.ts";
import { parseFixLog, type FixLogSource, type LoggedFix } from "./fix-log.ts";

/**
 * Raw GPS fixes kept on the device for each outing day, copied from the Android
 * fix log just before that log is acknowledged (and therefore deleted).
 * Separate from the outing journal: nothing here changes stored outings.
 */

export const TRACE_DB_NAME = "isola-piste-traces-v1";
export const TRACE_STORE = "days";
export const TRACE_KEEP_DAYS = 14;
export const TRACE_KEEP_OUTINGS = 10;

/** [seq, ts, lon, lat, accuracy, speed, altitude] */
export type RawFixRow = [
  number,
  number,
  number,
  number,
  number | null,
  number | null,
  number | null,
];

export type TraceDay = {
  day: string;
  updatedAt: number;
  fixes: RawFixRow[];
};

export type TraceBackend = {
  get(day: string): Promise<TraceDay | null>;
  put(rec: TraceDay): Promise<void>;
  list(): Promise<TraceDay[]>;
  remove(day: string): Promise<void>;
};

export function rowOf(f: LoggedFix): RawFixRow {
  return [f.seq, f.ts, f.lon, f.lat, f.accuracy, f.speed, f.altitude];
}

function rowKey(r: RawFixRow): string {
  return r[0] + ":" + r[1] + ":" + r[2] + ":" + r[3];
}

export function mergeRows(existing: RawFixRow[], incoming: RawFixRow[]): RawFixRow[] {
  const seen = new Set(existing.map(rowKey));
  const out = existing.slice();
  for (const r of incoming) {
    const k = rowKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  out.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return out;
}

/** Reads every fix still held by the native log, without acknowledging it. */
export function readRemainingFixes(source: Pick<FixLogSource, "read">): LoggedFix[] {
  const all: LoggedFix[] = [];
  let after = 0;
  let id: string | null = null;
  for (let batch = 0; batch < 80; batch++) {
    let parsed: ReturnType<typeof parseFixLog>;
    try {
      parsed = parseFixLog(source.read(after));
    } catch {
      break;
    }
    if (!parsed) break;
    if (id && parsed.id !== id) break;
    id = parsed.id;
    const fixes = parsed.fixes.filter((f) => f.seq > after).sort((a, b) => a.seq - b.seq);
    if (fixes.length === 0) break;
    all.push(...fixes);
    after = fixes[fixes.length - 1].seq;
    if (fixes.length < 1000) break;
  }
  return all;
}

export function groupFixesByDay(fixes: LoggedFix[]): Map<string, RawFixRow[]> {
  const map = new Map<string, RawFixRow[]>();
  for (const f of fixes) {
    if (!Number.isFinite(f.ts) || !Number.isFinite(f.lon) || !Number.isFinite(f.lat)) continue;
    const day = dayKeyOf(f.ts);
    const list = map.get(day) ?? [];
    list.push(rowOf(f));
    map.set(day, list);
  }
  return map;
}

export function daysToDrop(days: string[], now: number): string[] {
  const sorted = [...days].sort();
  const cutoff = dayKeyOf(now - TRACE_KEEP_DAYS * 86_400_000);
  const drop = new Set(sorted.filter((d) => d < cutoff));
  const kept = sorted.filter((d) => !drop.has(d));
  const extra = kept.length - TRACE_KEEP_OUTINGS;
  if (extra > 0) for (const d of kept.slice(0, extra)) drop.add(d);
  return [...drop];
}

export async function appendRawFixes(
  backend: TraceBackend,
  fixes: LoggedFix[],
  now: number,
): Promise<number> {
  if (fixes.length === 0) return 0;
  const grouped = groupFixesByDay(fixes);
  let added = 0;
  for (const [day, rows] of grouped) {
    const prev = await backend.get(day);
    const merged = mergeRows(prev?.fixes ?? [], rows);
    added += merged.length - (prev?.fixes.length ?? 0);
    await backend.put({ day, updatedAt: now, fixes: merged });
  }
  const all = await backend.list();
  for (const day of daysToDrop(
    all.map((d) => d.day),
    now,
  )) {
    await backend.remove(day);
  }
  return added;
}

export function memoryBackend(seed: TraceDay[] = []): TraceBackend & { data: Map<string, TraceDay> } {
  const data = new Map(seed.map((d) => [d.day, d]));
  return {
    data,
    async get(day) {
      return data.get(day) ?? null;
    },
    async put(rec) {
      data.set(rec.day, rec);
    },
    async list() {
      return [...data.values()];
    },
    async remove(day) {
      data.delete(day);
    },
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("no idb"));
      return;
    }
    const req = indexedDB.open(TRACE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TRACE_STORE)) db.createObjectStore(TRACE_STORE, { keyPath: "day" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("idb"));
  });
}

function reqAsPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("idb"));
  });
}

export async function indexedBackend(): Promise<TraceBackend> {
  const db = await openDb();
  const tx = (mode: IDBTransactionMode) => db.transaction(TRACE_STORE, mode).objectStore(TRACE_STORE);
  return {
    async get(day) {
      const v = await reqAsPromise(tx("readonly").get(day));
      return (v as TraceDay | undefined) ?? null;
    },
    async put(rec) {
      await reqAsPromise(tx("readwrite").put(rec));
    },
    async list() {
      const v = await reqAsPromise(tx("readonly").getAll());
      return (v as TraceDay[]) ?? [];
    },
    async remove(day) {
      await reqAsPromise(tx("readwrite").delete(day));
    },
  };
}

let backendPromise: Promise<TraceBackend> | null = null;

export function deviceBackend(): Promise<TraceBackend> {
  if (!backendPromise) backendPromise = indexedBackend();
  return backendPromise;
}

/** Copies fixes still in the native log into the on-device store. Does not acknowledge. */
export async function preserveNativeFixes(
  source: Pick<FixLogSource, "read">,
  now = Date.now(),
  backend?: TraceBackend,
): Promise<number> {
  const fixes = readRemainingFixes(source);
  if (fixes.length === 0) return 0;
  const store = backend ?? (await deviceBackend());
  return appendRawFixes(store, fixes, now);
}

export async function loadTraceDay(day: string, backend?: TraceBackend): Promise<TraceDay | null> {
  try {
    const store = backend ?? (await deviceBackend());
    const rec = await store.get(day);
    if (!rec || !Array.isArray(rec.fixes) || rec.fixes.length === 0) return null;
    return rec;
  } catch {
    return null;
  }
}
