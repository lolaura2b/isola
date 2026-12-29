import { project } from "./geo.ts";
import type { Segment } from "./network.ts";

/**
 * Direction arrows for the "Carte GPS" vector map.
 *
 * Pistes are travelled downhill (top → bottom), lifts uphill (bottom → top).
 * The travel direction is read from each segment's own elevation profile, so a
 * segment whose coordinates happen to be stored backwards is still drawn with
 * arrows pointing the right way.
 */

export type ArrowPoint = { x: number; y: number; ele: number };

export type DirectionArrow = {
  segId: string;
  kind: "piste" | "lift";
  /** SVG world coordinates (y already flipped for the SVG viewBox). */
  x: number;
  y: number;
  /** Rotation in SVG degrees, 0 = pointing right, clockwise positive. */
  angle: number;
  /** Distance from the travel start, in metres. */
  along: number;
};

/** Below this zoom (relative to "fit all"), the whole domain is in view: no arrows. */
export const ARROW_MIN_ZOOM = 1.6;
/** Target spacing between arrows on the ground, in metres. */
export const ARROW_SPACING_M = 450;
/** Arrows on the same line are never closer than this on screen, in CSS px. */
export const ARROW_MIN_SCREEN_SPACING_PX = 120;
/** At most this many arrows on one piste or lift. */
export const ARROW_MAX_PER_SEGMENT = 3;
/** Segments shorter than this (m) get no arrow. */
const MIN_SEGMENT_M = 40;
const END_MARGIN_M = 30;

/** Endpoints closer than this (m of elevation) are treated as "same altitude". */
const ENDPOINT_ELE_EPS_M = 3;

type ElevSeg = Pick<Segment, "kind" | "dir" | "coords">;

/**
 * True when the segment is travelled from its last coordinate to its first.
 * - dir "reverse" (OSM oneway=-1) means travel is opposite to the stored order.
 * - Otherwise elevation decides: a piste goes from high to low, a lift from low to high.
 * - When both ends sit at (almost) the same altitude (loops, flat links), the
 *   cumulated climb vs descent along the line decides; if still tied, keep the stored order.
 */
export function isTravelReversed(seg: ElevSeg): boolean {
  if (seg.dir === "reverse") return true;
  const c = seg.coords;
  if (c.length < 2) return false;
  const delta = c[c.length - 1][2] - c[0][2];
  let storedGoesUp: boolean | null = null;
  if (Math.abs(delta) >= ENDPOINT_ELE_EPS_M) {
    storedGoesUp = delta > 0;
  } else {
    let climb = 0;
    let descent = 0;
    for (let i = 1; i < c.length; i++) {
      const d = c[i][2] - c[i - 1][2];
      if (d > 0) climb += d;
      else descent -= d;
    }
    if (Math.abs(climb - descent) >= ENDPOINT_ELE_EPS_M) storedGoesUp = climb > descent;
  }
  if (storedGoesUp === null) return false;
  // Lift: travel uphill. Piste: travel downhill.
  return seg.kind === "lift" ? !storedGoesUp : storedGoesUp;
}

/** Projected points of a segment, ordered in the direction of travel. */
export function travelPoints(seg: ElevSeg): ArrowPoint[] {
  const pts = seg.coords.map(([lon, lat, ele]) => {
    const p = project(lon, lat);
    return { x: p.x, y: p.y, ele };
  });
  return isTravelReversed(seg) ? pts.reverse() : pts;
}

function lineLength(pts: ArrowPoint[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return len;
}

/**
 * Arrows placed along the line, in travel direction.
 * - short segment: 1 arrow, mid-segment;
 * - long segment: 2-3 arrows, about ARROW_SPACING_M apart on the ground,
 *   and never closer than ARROW_MIN_SCREEN_SPACING_PX on screen.
 * scale = CSS px per metre.
 */
export function arrowsAlongSegment(
  seg: Pick<Segment, "id" | "kind" | "dir" | "coords">,
  scale: number,
): DirectionArrow[] {
  if (seg.kind !== "piste" && seg.kind !== "lift") return [];
  const pts = travelPoints(seg);
  if (pts.length < 2) return [];
  const total = lineLength(pts);
  if (total < MIN_SEGMENT_M) return [];
  const spacing = Math.max(ARROW_SPACING_M, ARROW_MIN_SCREEN_SPACING_PX / Math.max(scale, 1e-6));
  const margin = Math.min(END_MARGIN_M, total * 0.25);
  const usable = total - 2 * margin;
  const count = Math.max(1, Math.min(ARROW_MAX_PER_SEGMENT, Math.round(usable / spacing)));
  const targets: number[] = [];
  if (count === 1) {
    targets.push(total / 2);
  } else {
    // Evenly spread, centred, at least "spacing" apart.
    const step = Math.max(spacing, usable / count);
    const span = (count - 1) * step;
    const first = total / 2 - span / 2;
    for (let k = 0; k < count; k++) targets.push(first + k * step);
  }

  const out: DirectionArrow[] = [];
  let walked = 0;
  let t = 0;
  for (let i = 1; i < pts.length && t < targets.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    while (t < targets.length && targets[t] <= walked + len + 1e-6) {
      const f = Math.max(0, Math.min(1, (targets[t] - walked) / len));
      const x = a.x + (b.x - a.x) * f;
      const y = a.y + (b.y - a.y) * f;
      // SVG y is flipped, so the vertical component of the direction is negated.
      const angle = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
      out.push({ segId: seg.id, kind: seg.kind, x, y: -y, angle, along: targets[t] });
      t++;
    }
    walked += len;
  }
  return out;
}

export function buildDirectionArrows(
  segments: readonly Pick<Segment, "id" | "kind" | "dir" | "coords">[],
  scale: number,
  zoom: number,
): DirectionArrow[] {
  if (zoom < ARROW_MIN_ZOOM) return [];
  const out: DirectionArrow[] = [];
  for (const seg of segments) out.push(...arrowsAlongSegment(seg, scale));
  return out;
}

/* ------------------------------------------------------------------ */
/* Style config: change DIRECTION_ARROW_STYLE to swap the arrow look.   */
/* ------------------------------------------------------------------ */

export type DirectionArrowStyleName = "white-chevron" | "side-chevron" | "badge-arrow" | "line-triangle";

export type DirectionArrowStyle = {
  name: DirectionArrowStyleName;
  /** chevron = open ">"; badge = round pastille with a triangle; triangle = plain filled isosceles triangle. */
  shape: "chevron" | "badge" | "triangle";
  /** Lateral offset from the line centre, CSS px (0 = drawn on the line). */
  sideOffsetPx: number;
  /** Tip-to-back length of the glyph, CSS px. */
  sizePx: number;
  /** Full width of the glyph across the line, CSS px. */
  widthPx: number;
  strokePx: number;
  /** "white" = white glyph; "line" = glyph in the piste / lift colour. */
  color: "white" | "line";
};

export const DIRECTION_ARROW_STYLES: Record<DirectionArrowStyleName, DirectionArrowStyle> = {
  /** A: white chevrons drawn on the line. */
  "white-chevron": {
    name: "white-chevron",
    shape: "chevron",
    sideOffsetPx: 0,
    sizePx: 6.5,
    widthPx: 9,
    strokePx: 2.7,
    color: "white",
  },
  /** B: chevrons beside the line, in the line colour. */
  "side-chevron": {
    name: "side-chevron",
    shape: "chevron",
    sideOffsetPx: 7.5,
    sizePx: 6,
    widthPx: 8,
    strokePx: 2.2,
    color: "line",
  },
  /** C: round pastilles with a coloured triangle. */
  "badge-arrow": {
    name: "badge-arrow",
    shape: "badge",
    sideOffsetPx: 0,
    sizePx: 6.5,
    widthPx: 9,
    strokePx: 1.4,
    color: "line",
  },
  /** D: small plain filled triangle on the line (~1.8x line width long, ~1.6x wide), in the piste / lift colour, no outline. */
  "line-triangle": {
    name: "line-triangle",
    shape: "triangle",
    sideOffsetPx: 0,
    sizePx: 11,
    widthPx: 10,
    strokePx: 0,
    color: "line",
  },
};

/** Active style: small plain triangle in the line colour, sitting on the line. */
export const DIRECTION_ARROW_STYLE: DirectionArrowStyle = DIRECTION_ARROW_STYLES["line-triangle"];

/**
 * SVG path "d" for a set of arrows in the given style, in SVG world units.
 * px converts CSS px to world units (1 / scale). All arrows of one group share
 * one path, so the map adds only a handful of DOM nodes.
 */
export function arrowPathData(
  arrows: readonly DirectionArrow[],
  style: DirectionArrowStyle,
  px: (n: number) => number,
): string {
  const parts: string[] = [];
  const f = (n: number) => n.toFixed(1);
  for (const a of arrows) {
    const rad = (a.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // Local frame: u along travel, v to the right of travel (screen).
    const ox = a.x + -sin * px(style.sideOffsetPx);
    const oy = a.y + cos * px(style.sideOffsetPx);
    const at = (u: number, v: number) => f(ox + u * cos - v * sin) + "," + f(oy + u * sin + v * cos);
    if (style.shape === "triangle") {
      // Plain isosceles triangle: tip in front, flat base behind, centred on the arrow point.
      const tip = px(style.sizePx) * 0.5;
      const back = -px(style.sizePx) * 0.5;
      const half = px(style.widthPx) / 2;
      parts.push("M" + at(tip, 0) + "L" + at(back, -half) + "L" + at(back, half) + "Z");
    } else if (style.shape === "badge") {
      const r = px(style.sizePx);
      parts.push(
        "M" + f(ox - r) + "," + f(oy) + "a" + f(r) + "," + f(r) + " 0 1,0 " + f(2 * r) + ",0a" + f(r) + "," + f(r) + " 0 1,0 " + f(-2 * r) + ",0Z",
      );
    } else {
      const back = -px(style.sizePx) * 0.5;
      const tip = px(style.sizePx) * 0.5;
      const half = px(style.widthPx) / 2;
      parts.push("M" + at(back, -half) + "L" + at(tip, 0) + "L" + at(back, half));
    }
  }
  return parts.join("");
}

/** Filled triangle inside a badge, pointing along travel. */
export function badgeGlyphPathData(
  arrows: readonly DirectionArrow[],
  style: DirectionArrowStyle,
  px: (n: number) => number,
): string {
  const parts: string[] = [];
  const f = (n: number) => n.toFixed(1);
  const r = px(style.sizePx);
  for (const a of arrows) {
    const rad = (a.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const at = (u: number, v: number) => f(a.x + u * cos - v * sin) + "," + f(a.y + u * sin + v * cos);
    parts.push("M" + at(r * 0.55, 0) + "L" + at(-r * 0.4, -r * 0.5) + "L" + at(-r * 0.4, r * 0.5) + "Z");
  }
  return parts.join("");
}

/** Axis-aligned label box in SVG world coordinates (centre + full size). */
export type ArrowLabelBox = { cx: number; cy: number; w: number; h: number };

function pointAtDistance(pts: ArrowPoint[], dist: number): { x: number; y: number; angle: number } | null {
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    if (dist <= walked + len + 1e-6 || i === pts.length - 1) {
      const f = Math.max(0, Math.min(1, (dist - walked) / len));
      return {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        angle: (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI,
      };
    }
    walked += len;
  }
  return null;
}

function hitsBox(x: number, y: number, box: ArrowLabelBox, padX: number, padY: number): boolean {
  return Math.abs(x - box.cx) < box.w / 2 + padX && Math.abs(y - box.cy) < box.h / 2 + padY;
}

/**
 * Name labels (piste pills, lift badges) are drawn centred on the middle of their
 * segment, exactly where a single mid-segment arrow sits, and they are painted on
 * top of the arrows. Move any arrow hidden under a label along its own line to the
 * nearest free spot (keeping the travel direction), so it stays visible.
 * halfLenPx / halfWidthPx: half extents of the glyph. px converts CSS px to world units.
 */
export function nudgeArrowsOffLabels<T extends DirectionArrow>(
  arrows: readonly T[],
  segments: readonly Pick<Segment, "id" | "kind" | "dir" | "coords">[],
  labels: readonly ArrowLabelBox[],
  px: (n: number) => number,
  halfLenPx = 6.5,
  halfWidthPx = 6,
): T[] {
  if (labels.length === 0) return [...arrows];
  const byId = new Map(segments.map((s) => [s.id, s]));
  const padX = px(halfLenPx);
  const padY = px(halfWidthPx);
  const step = px(3);
  return arrows.map((arrow) => {
    if (!labels.some((b) => hitsBox(arrow.x, arrow.y, b, padX, padY))) return arrow;
    const seg = byId.get(arrow.segId);
    if (!seg) return arrow;
    const pts = travelPoints(seg);
    const total = lineLength(pts);
    const margin = Math.min(END_MARGIN_M, total * 0.2);
    for (let d = step; d < total; d += step) {
      for (const cand of [arrow.along + d, arrow.along - d]) {
        if (cand < margin || cand > total - margin) continue;
        const p = pointAtDistance(pts, cand);
        if (!p) continue;
        const sx = p.x;
        const sy = -p.y;
        if (labels.some((b) => hitsBox(sx, sy, b, padX, padY))) continue;
        return { ...arrow, x: sx, y: sy, angle: p.angle, along: cand };
      }
    }
    return arrow;
  });
}
