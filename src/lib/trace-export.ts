import { recapOf, type OutingDay, type OutingRecap } from "./outings.ts";
import type { RawFixRow, TraceDay } from "./trace-store.ts";

export type TraceExportFix = {
  seq: number;
  ts: number;
  lon: number;
  lat: number;
  accuracy: number | null;
  speed: number | null;
  altitude: number | null;
};

export type TraceExport = {
  format: "isola-trace";
  version: 1;
  day: string;
  prenom: string;
  exportedAt: string;
  source: "native-fix-log";
  fixes: TraceExportFix[];
  outing: OutingDay;
  recap: OutingRecap;
  gpx: string;
};

export function fixFromRow(r: RawFixRow): TraceExportFix {
  return {
    seq: r[0],
    ts: r[1],
    lon: r[2],
    lat: r[3],
    accuracy: r[4] ?? null,
    speed: r[5] ?? null,
    altitude: r[6] ?? null,
  };
}

function xml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function iso(ts: number): string {
  return new Date(ts).toISOString();
}

export function buildGpx(day: string, prenom: string, fixes: TraceExportFix[]): string {
  const name = xml(("Isola 2000 " + (prenom || "") + " " + day).replace(/\s+/g, " ").trim());
  const pts = fixes
    .map((f) => {
      const ele = f.altitude != null ? "<ele>" + f.altitude + "</ele>" : "";
      const ext: string[] = [];
      if (f.accuracy != null) ext.push("<isola:accuracy>" + f.accuracy + "</isola:accuracy>");
      if (f.speed != null) ext.push("<isola:speed>" + f.speed + "</isola:speed>");
      ext.push("<isola:seq>" + f.seq + "</isola:seq>");
      return (
        '<trkpt lat="' +
        f.lat.toFixed(6) +
        '" lon="' +
        f.lon.toFixed(6) +
        '">' +
        ele +
        "<time>" +
        iso(f.ts) +
        "</time><extensions>" +
        ext.join("") +
        "</extensions></trkpt>"
      );
    })
    .join("");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<gpx version="1.1" creator="Isola Piste" xmlns="http://www.topografix.com/GPX/1/1" xmlns:isola="https://isola.grok.me/gpx">' +
    "<metadata><name>" +
    name +
    "</name></metadata>" +
    "<trk><name>" +
    name +
    "</name><trkseg>" +
    pts +
    "</trkseg></trk></gpx>\n"
  );
}

export function slugPrenom(name: string): string {
  const s = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return s || "skieur";
}

export function traceFileName(prenom: string, day: string): string {
  return "isola-trace-" + slugPrenom(prenom) + "-" + day + ".json";
}

export function buildTraceExport(opts: {
  day: OutingDay;
  trace: TraceDay;
  prenom: string;
  now: number;
}): TraceExport {
  const fixes = opts.trace.fixes.map(fixFromRow);
  const prenom = opts.prenom.trim();
  return {
    format: "isola-trace",
    version: 1,
    day: opts.day.day,
    prenom,
    exportedAt: iso(opts.now),
    source: "native-fix-log",
    fixes,
    outing: opts.day,
    recap: recapOf(opts.day, opts.now),
    gpx: buildGpx(opts.day.day, prenom, fixes),
  };
}

export function traceExportJson(exp: TraceExport): string {
  return JSON.stringify(exp);
}
