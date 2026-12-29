/**
 * Piste and lift names drawn along their trace on the "Carte GPS" vector map
 * (SVG <textPath>), instead of horizontal pill labels.
 *
 * Input points are in projected metres (y = north). Output path data is in SVG
 * world coordinates (y flipped), oriented so the text always reads upright.
 */

export type XY = { x: number; y: number };

export type LineLabelPath = {
  /** SVG path data (SVG coordinates, y flipped). */
  d: string;
  /** Distance of the label centre from the path start, in metres. */
  centerM: number;
  /** Length of the path, in metres. */
  lengthM: number;
  /** Sample points of the label span, SVG coordinates, for collision checks. */
  samples: XY[];
};

export type LabelCandidate = LineLabelPath & {
  /** Lower is better (straighter, closer to the middle). */
  score: number;
  /** Total turning along the span, radians. */
  bend: number;
};

function dist(a: XY, b: XY) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function cumulative(pts: readonly XY[]): number[] {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + dist(pts[i - 1], pts[i]));
  return c;
}

function pointAt(pts: readonly XY[], cum: readonly number[], d: number): XY {
  const total = cum[cum.length - 1];
  const t = Math.max(0, Math.min(total, d));
  let lo = 1;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  const a = pts[lo - 1];
  const b = pts[lo];
  const segLen = cum[lo] - cum[lo - 1];
  const f = segLen > 0 ? (t - cum[lo - 1]) / segLen : 0;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

function pathData(pts: readonly XY[]): string {
  return pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${(-p.y).toFixed(1)}`)
    .join(" ");
}

type SmoothLine = { pts: XY[]; cum: number[]; total: number; d: string; rd: string };

const smoothCache = new WeakMap<readonly XY[], Map<number, SmoothLine | null>>();

/** Resample the trace and average out small kinks so letters flow along it. */
function smoothLine(raw: readonly XY[], stepM: number): SmoothLine | null {
  if (raw.length < 2) return null;
  const rawCum = cumulative(raw);
  const rawTotal = rawCum[rawCum.length - 1];
  if (rawTotal < 1) return null;
  const n = Math.max(2, Math.ceil(rawTotal / stepM));
  let pts: XY[] = [];
  for (let i = 0; i <= n; i++) pts.push(pointAt(raw, rawCum, (rawTotal * i) / n));
  for (let pass = 0; pass < 3; pass++) {
    const next = pts.slice();
    for (let i = 1; i < pts.length - 1; i++) {
      next[i] = {
        x: (pts[i - 1].x + pts[i].x * 2 + pts[i + 1].x) / 4,
        y: (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4,
      };
    }
    pts = next;
  }
  const cum = cumulative(pts);
  return {
    pts,
    cum,
    total: cum[cum.length - 1],
    d: pathData(pts),
    rd: pathData(pts.slice().reverse()),
  };
}

function cachedSmooth(raw: readonly XY[], scale: number): SmoothLine | null {
  // Quantise the zoom so the smoothed trace is reused while panning and pinching.
  const bucket = Math.round(Math.log2(Math.max(scale, 1e-3)) * 2);
  let byBucket = smoothCache.get(raw);
  if (!byBucket) {
    byBucket = new Map();
    smoothCache.set(raw, byBucket);
  }
  const hit = byBucket.get(bucket);
  if (hit !== undefined) return hit;
  const line = smoothLine(raw, 7 / 2 ** (bucket / 2));
  byBucket.set(bucket, line);
  return line;
}

/** Extend a too-short trace in a straight line at both ends so the whole name fits. */
function extendLine(line: SmoothLine, needed: number): SmoothLine {
  const extra = (needed - line.total) / 2;
  const pts = line.pts;
  const reach = Math.min(line.total, needed * 0.5);
  const a = pts[0];
  const a2 = pointAt(pts, line.cum, reach);
  const b = pts[pts.length - 1];
  const b2 = pointAt(pts, line.cum, line.total - reach);
  const out = (end: XY, inner: XY): XY => {
    const len = dist(end, inner) || 1;
    return {
      x: end.x + ((end.x - inner.x) / len) * extra,
      y: end.y + ((end.y - inner.y) / len) * extra,
    };
  };
  const ext = [out(a, a2), ...pts, out(b, b2)];
  const cum = cumulative(ext);
  return {
    pts: ext,
    cum,
    total: cum[cum.length - 1],
    d: pathData(ext),
    rd: pathData(ext.slice().reverse()),
  };
}

/** Cost added to a spot that touches a direction triangle. */
const ARROW_PENALTY = 0.8;

/** Sharpest bend a name may follow before it becomes hard to read (radians). */
export const MAX_LABEL_BEND = 1.9;

/**
 * Candidate placements for a piste name along one trace, best first.
 * scale = CSS px per metre. With force, a trace shorter than the text is extended
 * and bent stretches are kept.
 */
export function lineLabelCandidates(
  raw: readonly XY[],
  textLengthM: number,
  scale: number,
  force = false,
): LabelCandidate[] {
  let line = cachedSmooth(raw, scale);
  if (!line) return [];
  const pad = 4 / scale;
  if (line.total < textLengthM + pad * 2) {
    if (!force) return [];
    line = extendLine(line, textLengthM + pad * 2 + 1);
  }
  const { pts, cum, total } = line;
  const half = textLengthM / 2;
  const lo = half + pad;
  const hi = Math.max(lo, total - half - pad);
  const steps = Math.max(0, Math.min(40, Math.ceil(((hi - lo) * scale) / 8)));
  const sampleCount = Math.max(3, Math.ceil((textLengthM * scale) / 5));
  const out: LabelCandidate[] = [];
  for (let k = 0; k <= steps; k++) {
    const c = steps === 0 ? (lo + hi) / 2 : lo + ((hi - lo) * k) / steps;
    const span: XY[] = [];
    for (let i = 0; i <= sampleCount; i++)
      span.push(pointAt(pts, cum, c - half + (textLengthM * i) / sampleCount));
    // Turning measured on a coarse chain so tiny wiggles don't count.
    const coarse = Math.max(2, Math.round((textLengthM * scale) / 12));
    let bend = 0;
    let maxTurn = 0;
    let prev: number | null = null;
    let last = span[0];
    for (let i = 1; i <= coarse; i++) {
      const p = span[Math.round((sampleCount * i) / coarse)];
      const ang = Math.atan2(p.y - last.y, p.x - last.x);
      if (prev !== null) {
        let diff = ang - prev;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        bend += Math.abs(diff);
        maxTurn = Math.max(maxTurn, Math.abs(diff));
      }
      prev = ang;
      last = p;
    }
    if (!force && (bend > MAX_LABEL_BEND || maxTurn > 0.9)) continue;
    const first = span[0];
    const end = span[span.length - 1];
    const dx = end.x - first.x;
    const dy = end.y - first.y; // north positive
    // Keep the text upright: left to right, and bottom to top when nearly vertical.
    const nearVertical = Math.abs(dx) <= Math.abs(dy) * 0.3;
    const flip = nearVertical ? dy < 0 : dx < 0;
    out.push({
      d: flip ? line.rd : line.d,
      centerM: flip ? total - c : c,
      lengthM: total,
      samples: span.map((p) => ({ x: p.x, y: -p.y })),
      bend,
      score: bend + maxTurn * 0.5 + (Math.abs(c - total / 2) / total) * 0.5,
    });
  }
  out.sort((a, b) => a.score - b.score);
  return out;
}

/** Screen-space obstacle: an axis-aligned box given by its centre and full size. */
export type LabelBox = { x: number; y: number; w: number; h: number };

function circleHitsBox(p: XY, r: number, b: LabelBox): boolean {
  const dx = Math.max(Math.abs(p.x - b.x) - b.w / 2, 0);
  const dy = Math.max(Math.abs(p.y - b.y) - b.h / 2, 0);
  return dx * dx + dy * dy < r * r;
}

type Span = { pts: XY[]; r: number; minX: number; maxX: number; minY: number; maxY: number };

function makeSpan(pts: XY[], r: number): Span {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { pts, r, minX, maxX, minY, maxY };
}

function spanHitsSpan(a: Span, b: Span): boolean {
  const rr = a.r + b.r;
  if (a.minX - rr > b.maxX || b.minX - rr > a.maxX || a.minY - rr > b.maxY || b.minY - rr > a.maxY)
    return false;
  for (const p of a.pts) {
    for (const q of b.pts) {
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
  }
  return false;
}

/** Soft cost for sitting close to an already placed name without touching it. */
function nearNameCost(a: Span, taken: readonly Span[]): number {
  const gap = 14;
  let worst = 0;
  for (const b of taken) {
    const rr = a.r + b.r;
    const reach = rr + gap;
    if (
      a.minX - reach > b.maxX ||
      b.minX - reach > a.maxX ||
      a.minY - reach > b.maxY ||
      b.minY - reach > a.maxY
    )
      continue;
    let sum = 0;
    for (const p of a.pts) {
      let best = reach * reach;
      for (const q of b.pts) {
        const d2 = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
        if (d2 < best) best = d2;
      }
      sum += Math.min(1, (reach - Math.sqrt(best)) / gap);
    }
    worst += sum / a.pts.length;
  }
  return worst * 1.5;
}

export type LabelGroup<T> = {
  name: string;
  selected: boolean;
  /** Placement priority (roughly the length of the line); higher goes first. */
  lengthM: number;
  /** Text width in CSS px. */
  textPx: number;
  fontPx: number;
  parts: { item: T; pts: readonly XY[] }[];
};

export type PlacedLabel<T> = {
  group: LabelGroup<T>;
  item: T;
  line: LineLabelPath;
  screen: XY[];
  radius: number;
};

export type LabelLayoutOptions = {
  scale: number;
  /** SVG world coordinates (y flipped) to screen px. */
  toScreen: (x: number, y: number) => XY;
  /** Area where a whole name must sit. */
  bounds: { left: number; top: number; right: number; bottom: number };
  /** Badges, summits and pins that names must avoid. */
  boxes: readonly LabelBox[];
  /** Direction triangles (screen px); spots clear of them are preferred. */
  arrows: readonly XY[];
  /** Extra, non-negative cost for a candidate (e.g. crowding by other lines). */
  penalty?: (screen: XY[], name: string) => number;
};

/** A drawn line in screen px, used to measure how crowded a label spot is. */
export type ClearanceLine = { owner: string; pts: readonly XY[] };

/** Cost of a spot with one other line hugging the whole name. */
const CLEARANCE_WEIGHT = 3;

/**
 * Builds a penalty that measures how much other drawn lines crowd a label spot.
 * Lines touching the letters count fully; lines running alongside fade out with distance.
 */
export function makeClearancePenalty(
  lines: readonly ClearanceLine[],
  width: number,
  height: number,
  fontPx: number,
): (pts: readonly XY[], owner: string) => number {
  const inner = fontPx * 0.5 + 4;
  const outer = inner + 14;
  const cell = outer / 2;
  const margin = outer;
  const cols = Math.ceil((width + margin * 2) / cell) + 1;
  const rows = Math.ceil((height + margin * 2) / cell) + 1;
  const grid: number[][] = new Array(cols * rows);
  const xs: number[] = [];
  const ys: number[] = [];
  const os: number[] = [];
  const owners = new Map<string, number>();
  const step = 3;
  for (const line of lines) {
    let o = owners.get(line.owner);
    if (o === undefined) owners.set(line.owner, (o = owners.size));
    for (let i = 1; i < line.pts.length; i++) {
      const a = line.pts[i - 1];
      const b = line.pts[i];
      if (
        Math.max(a.x, b.x) < -margin ||
        Math.min(a.x, b.x) > width + margin ||
        Math.max(a.y, b.y) < -margin ||
        Math.min(a.y, b.y) > height + margin
      )
        continue;
      const n = Math.max(1, Math.ceil(dist(a, b) / step));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n;
        const y = a.y + ((b.y - a.y) * k) / n;
        const cx = Math.floor((x + margin) / cell);
        const cy = Math.floor((y + margin) / cell);
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) continue;
        const key = cy * cols + cx;
        (grid[key] ??= []).push(xs.length);
        xs.push(x);
        ys.push(y);
        os.push(o);
      }
    }
  }
  const nearest = new Float64Array(owners.size).fill(Infinity);
  const seen: number[] = [];
  const outer2 = outer * outer;
  return (pts, owner) => {
    const self = owners.get(owner) ?? -1;
    let total = 0;
    let count = 0;
    // Every other sample is enough: the neighbourhood is wider than the spacing.
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i];
      count++;
      const cx = Math.floor((p.x + margin) / cell);
      const cy = Math.floor((p.y + margin) / cell);
      for (let gy = Math.max(0, cy - 2); gy <= Math.min(rows - 1, cy + 2); gy++) {
        for (let gx = Math.max(0, cx - 2); gx <= Math.min(cols - 1, cx + 2); gx++) {
          const bucket = grid[gy * cols + gx];
          if (!bucket) continue;
          for (const j of bucket) {
            const o = os[j];
            if (o === self) continue;
            const dx = xs[j] - p.x;
            const dy = ys[j] - p.y;
            const d2 = dx * dx + dy * dy;
            if (d2 >= outer2 || d2 >= nearest[o]) continue;
            if (nearest[o] === Infinity) seen.push(o);
            nearest[o] = d2;
          }
        }
      }
      let crowd = 0;
      for (const o of seen) {
        const d = Math.sqrt(nearest[o]);
        crowd += d <= inner ? 1 : (outer - d) / (outer - inner);
        nearest[o] = Infinity;
      }
      seen.length = 0;
      total += Math.min(crowd, 4);
    }
    return count ? (total / count) * CLEARANCE_WEIGHT : 0;
  };
}

/**
 * Places one name per piste or lift. The selected one goes first and is always shown;
 * the others follow by priority and are hidden when no free stretch exists.
 */
export function layoutLineLabels<T>(
  groups: readonly LabelGroup<T>[],
  opts: LabelLayoutOptions,
): PlacedLabel<T>[] {
  const { scale, toScreen, bounds } = opts;
  const ordered = [...groups].sort(
    (a, b) => Number(b.selected) - Number(a.selected) || b.lengthM - a.lengthM,
  );
  const taken: Span[] = [];
  const arrowSpans = opts.arrows.map((a) => makeSpan([a], 6));
  const placed: PlacedLabel<T>[] = [];

  for (const group of ordered) {
    const radius = group.fontPx * 0.5 + 1.5;
    const cands: { item: T; c: LabelCandidate; span: Span; score: number }[] = [];
    for (const part of group.parts) {
      for (const c of lineLabelCandidates(part.pts, group.textPx / scale, scale, group.selected)) {
        const mid = c.samples[c.samples.length >> 1];
        const m = toScreen(mid.x, mid.y);
        const reach = group.textPx / 2;
        if (
          !group.selected &&
          (m.x < bounds.left - reach ||
            m.x > bounds.right + reach ||
            m.y < bounds.top - reach ||
            m.y > bounds.bottom + reach)
        )
          continue;
        const span = makeSpan(
          c.samples.map((p) => toScreen(p.x, p.y)),
          radius,
        );
        const inside =
          span.minX >= bounds.left &&
          span.maxX <= bounds.right &&
          span.minY >= bounds.top &&
          span.maxY <= bounds.bottom;
        if (!inside && !group.selected) continue;
        cands.push({ item: part.item, c, span, score: c.score + (inside ? 0 : 100) });
      }
    }
    cands.sort((a, b) => a.score - b.score);

    const hitsFixed = (s: Span) => {
      let n = 0;
      for (const b of opts.boxes) {
        if (b.x + b.w / 2 + s.r < s.minX || b.x - b.w / 2 - s.r > s.maxX) continue;
        if (b.y + b.h / 2 + s.r < s.minY || b.y - b.h / 2 - s.r > s.maxY) continue;
        if (s.pts.some((p) => circleHitsBox(p, s.r, b))) n++;
      }
      return n;
    };
    const hitsName = (s: Span) => taken.some((t) => spanHitsSpan(s, t));
    const hitsArrow = (s: Span) => arrowSpans.some((a) => spanHitsSpan(s, a));

    let pick: (typeof cands)[number] | undefined;
    let best = Infinity;
    for (const cand of cands) {
      if (cand.score >= best) break;
      const fixed = hitsFixed(cand.span);
      const named = hitsName(cand.span);
      if (!group.selected && (fixed > 0 || named)) continue;
      const s = cand.span;
      const edge = Math.min(
        s.minX - bounds.left,
        bounds.right - s.maxX,
        s.minY - bounds.top,
        bounds.bottom - s.maxY,
      );
      const extra =
        (opts.penalty ? opts.penalty(s.pts, group.name) : 0) +
        nearNameCost(s, taken) +
        (edge < 16 ? (1 - Math.max(0, edge) / 16) * 0.4 : 0);
      // Triangles are nudged off the name afterwards, so they only lower a spot's rank.
      const cost =
        cand.score +
        extra +
        fixed * 20 +
        (named ? 50 : 0) +
        (hitsArrow(cand.span) ? ARROW_PENALTY : 0);
      if (cost < best) {
        best = cost;
        pick = cand;
      }
    }
    if (!pick) continue;
    taken.push(pick.span);
    placed.push({ group, item: pick.item, line: pick.c, screen: pick.span.pts, radius });
  }
  return placed;
}

/** True when a triangle at p (screen px) touches a placed name. */
export function arrowTouchesLabel(
  p: XY,
  label: { screen: readonly XY[]; radius: number },
): boolean {
  const rr = label.radius + 7;
  return label.screen.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < rr * rr);
}
