import { formatDuration, formatKm, formatKmh } from "./geo.ts";
import { formatDayDate, formatMeters, type OutingRecap, type RecapFeature } from "./outings.ts";
import { recapFileName, type RecapImage } from "./recap-share.ts";
import { diffLabel, liftLabel } from "./ski.ts";

const PISTE_COLOR: Record<string, string> = {
  novice: "#16a34a",
  easy: "#1d6fbf",
  intermediate: "#dc2626",
  advanced: "#0f172a",
  freeride: "#d97706",
  park: "#7c3aed",
};

const DISPLAY = '"Barlow Condensed", "Outfit", sans-serif';
const SANS = '"Outfit", system-ui, sans-serif';
const NAVY = "#0b1f3a";
const dur = (ms: number) => formatDuration(ms / 1000);
const MAX_ROWS = 12;

function box(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
  c.fill();
}

function text(
  c: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = "left",
  maxW?: number,
) {
  c.font = font;
  c.fillStyle = color;
  c.textAlign = align;
  let out = s;
  if (maxW && c.measureText(out).width > maxW) {
    while (out.length > 1 && c.measureText(out + "…").width > maxW) out = out.slice(0, -1);
    out = out.trimEnd() + "…";
  }
  c.fillText(out, x, y);
}

function rowsOf(items: RecapFeature[]) {
  return items.length > MAX_ROWS ? items.slice(0, MAX_ROWS - 1) : items;
}

function listHeight(items: RecapFeature[]) {
  if (!items.length) return 0;
  const rows = rowsOf(items).length + (items.length > MAX_ROWS ? 1 : 0);
  return 96 + rows * 64 + 24;
}

export function renderRecapImage(r: OutingRecap, hours: string): RecapImage | null {
  const W = 1080;
  const P = 56;
  const inner = W - P * 2;
  const top = 150;
  const heroH = 300;
  const tileH = 150;
  const gap = 24;
  const lists = [r.pistes, r.lifts].filter((l) => l.length);
  const H =
    top + heroH + gap + tileH * 2 + gap + lists.reduce((s, l) => s + gap + listHeight(l), 0) + 110;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) return null;

  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  text(c, "Ma sortie à Isola 2000", P, 82, "700 60px " + DISPLAY, NAVY);
  text(c, formatDayDate(r.day) + " · " + hours, P, 124, "500 30px " + SANS, "#64748b");

  let y = top;
  box(c, P, y, inner, heroH, 44, NAVY);
  text(c, "Distance skiée", P + 44, y + 76, "600 32px " + SANS, "#7dd3fc");
  text(c, formatKm(r.distanceM), P + 44, y + 230, "700 150px " + DISPLAY, "#ffffff");
  text(c, dur(r.totalMs), W - P - 44, y + 130, "700 72px " + DISPLAY, "#ffffff", "right");
  text(c, "temps total", W - P - 44, y + 168, "600 28px " + SANS, "#7dd3fc", "right");
  text(
    c,
    r.descents + " " + (r.descents > 1 ? "descentes" : "descente"),
    W - P - 44,
    y + 240,
    "700 48px " + DISPLAY,
    "#ff8a5c",
    "right",
  );
  y += heroH + gap;

  const tw = (inner - gap) / 2;
  const tiles: [string, string][] = [
    ["Dénivelé descendu", formatMeters(r.downM)],
    [r.liftRides === 1 ? "Remontée" : "Remontées", String(r.liftRides)],
    ["Vitesse max", formatKmh(r.maxMps) + " km/h"],
    ["Temps de ski", dur(r.movingMs)],
  ];
  tiles.forEach(([label, value], i) => {
    const x = P + (i % 2) * (tw + gap);
    const ty = y + Math.floor(i / 2) * (tileH + gap);
    box(c, x, ty, tw, tileH, 32, "#eef5fc");
    text(c, label, x + 32, ty + 50, "600 28px " + SANS, "#475569");
    text(c, value, x + 32, ty + 122, "700 64px " + DISPLAY, NAVY);
  });
  y += tileH * 2 + gap;

  const list = (title: string, items: RecapFeature[], kind: "piste" | "lift") => {
    if (!items.length) return;
    y += gap;
    const h = listHeight(items);
    box(c, P, y, inner, h, 32, "#f4f8fc");
    text(c, title, P + 32, y + 62, "700 34px " + SANS, NAVY);
    text(c, String(items.length), W - P - 32, y + 62, "600 30px " + SANS, "#64748b", "right");
    let ly = y + 96;
    const rows = rowsOf(items);
    for (const f of rows) {
      c.fillStyle =
        kind === "piste" ? (f.difficulty && PISTE_COLOR[f.difficulty]) || "#64748b" : NAVY;
      c.beginPath();
      c.arc(P + 46, ly + 30, 13, 0, Math.PI * 2);
      c.fill();
      const label = kind === "piste" ? f.name : liftLabel(f.aerialway) + " " + f.name;
      const sub = kind === "piste" ? diffLabel(f.difficulty) : "";
      text(c, label, P + 80, ly + 42, "600 32px " + SANS, "#0f172a", "left", inner - 400);
      if (sub) text(c, sub, W - P - 130, ly + 42, "500 26px " + SANS, "#64748b", "right");
      text(c, "×" + f.count, W - P - 32, ly + 42, "700 32px " + SANS, NAVY, "right");
      ly += 64;
    }
    if (items.length > rows.length) {
      text(
        c,
        "+ " + (items.length - rows.length) + " autres",
        P + 80,
        ly + 42,
        "500 28px " + SANS,
        "#64748b",
      );
    }
    y += h;
  };
  list("Pistes faites", r.pistes, "piste");
  list("Remontées prises", r.lifts, "lift");

  text(c, "Isola Piste", W / 2, H - 44, "700 34px " + DISPLAY, "#0ea5e9", "center");

  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  if (!base64) return null;
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { base64, file: new File([bytes], recapFileName(r, "png"), { type: "image/png" }) };
}
