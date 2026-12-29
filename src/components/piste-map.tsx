import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Compass, Layers, LocateFixed, Map as MapIcon, Minus, Navigation, Plus } from "lucide-react";
import { haversine, project, unproject } from "@/lib/geo";
import {
  gpsToOfficialWorld,
  OFFICIAL_MAP_HEIGHT,
  OFFICIAL_MAP_IMAGE_URL,
  OFFICIAL_MAP_WIDTH,
  OFFICIAL_MAP_WORLD_BOUNDS,
} from "@/lib/official-map-warp";
import {
  officialTrace,
  routeOnOfficialMap,
  segmentPointOnOfficialMap,
  snapToOfficialWorld,
  type OfficialSnap,
  type SnapHint,
} from "@/lib/official-map-snap";
import { LIFT_SPECS } from "@/lib/lift-specs";
import { resort, type Difficulty, type Segment } from "@/lib/network";
import { type SessionPing } from "@/lib/sessions-types";
import { isSos, pingGlyph as pingEmoji } from "@/lib/sos";
import { SKIER_VAR } from "@/lib/ski";
import { endpointsOfSegments, type GeoBounds } from "@/lib/domain-helpers";
import { AvatarFaceSvg } from "@/components/avatar-face";
import { selfMarkerLabel } from "@/lib/self-profile";
import { skierBadgeGlyph } from "@/lib/avatars";
import {
  arrowPathData,
  badgeGlyphPathData,
  buildDirectionArrows,
  nudgeArrowsOffLabels,
  DIRECTION_ARROW_STYLE,
  type ArrowLabelBox,
} from "@/lib/direction-arrows";
import {
  arrowTouchesLabel,
  layoutLineLabels,
  type LabelBox,
  type LabelGroup,
  type LineLabelPath,
  type XY,
} from "@/lib/piste-line-labels";
import {
  applyButtonZoom,
  applyPan,
  applyPinch,
  applyWheelZoom,
  reanchorGesture,
  type GestureState,
  type MapView,
} from "@/lib/map-view";

export type MapFix = {
  lon: number;
  lat: number;
  accuracy?: number;
  heading?: number | null;
  speed?: number | null;
  segId?: string | null;
};

export type BuddyDot = {
  id: string;
  name: string;
  avatar?: string | null;
  colorIndex: number;
  lon: number;
  lat: number;
  stale?: boolean;
  agoLabel?: string;
  unreadDmCount?: number;
  speed?: number | null;
  segName?: string | null;
  segKind?: string | null;
};

export type FocusRequest = {
  id: number;
  bounds?: GeoBounds;
  point?: { lon: number; lat: number; minZoom?: number };
  /** Extra bottom padding in px when a bottom sheet is open */
  bottomPad?: number;
};

export type TapHit =
  | { type: "segment"; segId: string; lon: number; lat: number }
  | { type: "poi"; poiId: string }
  | { type: "peer"; peerId: string }
  | { type: "ping"; pingId: string }
  | { type: "self" };

type View = MapView;
export type BaseMap = "ski" | "topo" | "sat" | "official";
type GpsBaseMap = Exclude<BaseMap, "official">;

const BASE_MAP_STORAGE_KEY = "isola-piste:base-map";

function loadSavedBaseMap(): BaseMap {
  if (typeof window === "undefined") return "ski";
  try {
    const raw = window.localStorage.getItem(BASE_MAP_STORAGE_KEY);
    if (raw === "ski" || raw === "topo" || raw === "sat" || raw === "official") {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return "ski";
}

function buildOfficialPolylinePath(coords: readonly (readonly number[])[]): string {
  if (coords.length < 2) return "";
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const [lon0, lat0] = coords[i];
    const [lon1, lat1] = coords[i + 1];
    const dist = Math.hypot(lon1 - lon0, lat1 - lat0);
    const steps = dist > 0.004 ? 8 : dist > 0.0015 ? 4 : 1;
    for (let s = i === 0 ? 0 : 1; s <= steps; s++) {
      const t = s / steps;
      const p = gpsToOfficialWorld(lon0 + (lon1 - lon0) * t, lat0 + (lat1 - lat0) * t);
      pts.push({ x: p.x, y: p.y });
    }
  }
  return pts.map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${(-p.y).toFixed(1)}`).join(" ");
}

function pixelPath(pts: readonly { x: number; y: number }[]): string {
  return pts.map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

type SnapMemo = { lon: number; lat: number; snap: OfficialSnap };

type Tile = {
  key: string;
  url: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

/** Below this zoom, overlapping food pins (closer than ~13 px) merge into a single pin. */
const FOOD_PIN_MERGE_BELOW_ZOOM = 5;

const SECTORS = [
  { name: "LOMBARDE", lon: 7.1528, lat: 44.2022 },
  { name: "COMBE GROSSE", lon: 7.1695, lat: 44.1945 },
  { name: "FRONT DE NEIGE", lon: 7.1575, lat: 44.1862 },
  { name: "PÉLEVOS", lon: 7.1558, lat: 44.1755 },
  { name: "SAINT-SAUVEUR", lon: 7.1318, lat: 44.1765 },
  { name: "MÉNÉ", lon: 7.1235, lat: 44.1912 },
] as const;

function latToTile(lat: number, z: number) {
  const r = (lat * Math.PI) / 180;
  const s = Math.sin(r);
  return ((1 - Math.log((1 + s) / (1 - s)) / (2 * Math.PI)) / 2) * 2 ** z;
}

function tileLat(y: number, z: number) {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(Math.sinh(n));
}

function tileLon(x: number, z: number) {
  return (x / 2 ** z) * 360 - 180;
}

function tileUrl(base: BaseMap, z: number, x: number, y: number) {
  if (base === "sat") {
    return `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2021_3857/default/g/${z}/${y}/${x}.jpg`;
  }
  return `https://tile.opentopomap.org/${z}/${x}/${y}.png`;
}

function collectTiles(view: View, size: { w: number; h: number }, base: BaseMap): Tile[] {
  if (base === "official" || !(view.scale > 0.001) || size.w < 40 || size.h < 40) return [];
  const cos = Math.cos((44.186 * Math.PI) / 180);
  let z = Math.round(Math.log2(156543.03 * cos * view.scale));
  z = Math.max(11, Math.min(17, z));
  const worldAt = (sx: number, sy: number) => ({
    x: view.cx + (sx - size.w / 2) / view.scale,
    y: view.cy - (sy - size.h / 2) / view.scale,
  });
  const nw = unproject(worldAt(-32, -32).x, worldAt(-32, -32).y);
  const se = unproject(worldAt(size.w + 32, size.h + 32).x, worldAt(size.w + 32, size.h + 32).y);
  const screenOf = (lon: number, lat: number) => {
    const p = project(lon, lat);
    return {
      left: size.w / 2 + (p.x - view.cx) * view.scale,
      top: size.h / 2 - (p.y - view.cy) * view.scale,
    };
  };
  for (let guard = 0; guard < 5; guard++) {
    const n = 2 ** z;
    let x0 = Math.floor(((Math.min(nw.lon, se.lon) + 180) / 360) * n);
    let x1 = Math.floor(((Math.max(nw.lon, se.lon) + 180) / 360) * n);
    let y0 = Math.floor(latToTile(Math.max(nw.lat, se.lat), z));
    let y1 = Math.floor(latToTile(Math.min(nw.lat, se.lat), z));
    x0 = Math.max(0, x0);
    x1 = Math.min(n - 1, x1);
    y0 = Math.max(0, y0);
    y1 = Math.min(n - 1, y1);
    if (x1 < x0 || y1 < y0) return [];
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 24) {
      z -= 1;
      continue;
    }
    const tiles: Tile[] = [];
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const tl = screenOf(tileLon(x, z), tileLat(y, z));
        const br = screenOf(tileLon(x + 1, z), tileLat(y + 1, z));
        const width = br.left - tl.left;
        const height = br.top - tl.top;
        if (!(width > 1) || !(height > 1)) continue;
        tiles.push({
          key: `${base === "sat" ? "sat" : "otm"}-${z}-${x}-${y}`,
          url: tileUrl(base, z, x, y),
          left: Math.round(tl.left),
          top: Math.round(tl.top),
          width: Math.max(1, Math.round(width)),
          height: Math.max(1, Math.round(height)),
        });
      }
    }
    return tiles;
  }
  return [];
}

/** Lighter tints of the piste colours, readable on the dark satellite imagery. */
const SAT_LABEL_COLORS: Record<string, string> = {
  "#16a34a": "#4ade80",
  "#1d6fbf": "#7cc0ff",
  "#dc2626": "#ff8a80",
  "#0f172a": "#f1f5f9",
  "#d97706": "#fbbf24",
  "#7c3aed": "#c4b5fd",
};

const labelWidthCache = new Map<string, number>();
let labelMeasureCtx: CanvasRenderingContext2D | null | undefined;

/** Width of a piste name in CSS px, measured with the map font when possible. */
function measurePisteLabel(name: string, fontPx: number, weight: number): number {
  const key = `${weight}|${fontPx}|${name}`;
  const hit = labelWidthCache.get(key);
  if (hit !== undefined) return hit;
  if (labelMeasureCtx === undefined) {
    labelMeasureCtx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  }
  let w = name.length * fontPx * 0.6;
  if (labelMeasureCtx) {
    labelMeasureCtx.font = `${weight} ${fontPx}px Outfit, ui-sans-serif, system-ui, sans-serif`;
    w = labelMeasureCtx.measureText(name).width;
  }
  w += name.length * 0.3 + 4;
  if (labelMeasureCtx && document.fonts?.status === "loaded") labelWidthCache.set(key, w);
  return w;
}

function pisteStrokeColor(d: Difficulty | null): string {
  switch (d) {
    case "novice":
      return "#16a34a";
    case "easy":
      return "#1d6fbf";
    case "intermediate":
      return "#dc2626";
    case "advanced":
      return "#0f172a";
    case "freeride":
      return "#d97706";
    case "park":
      return "#7c3aed";
    default:
      return "#1d6fbf";
  }
}


type ProjectedSeg = {
  seg: Segment;
  pts: { x: number; y: number }[];
  path: string;
  mid: { x: number; y: number };
  start: { x: number; y: number };
  end: { x: number; y: number };
};

export function PisteMap({
  meFix,
  meColor,
  meAvatar,
  meName,
  follow,
  onFollowToggle,
  onUserInteract,
  buddies,
  pings,
  routeLine,
  routeSegIds,
  selectedSegIds,
  selectedPoiId,
  focusRequest,
  gpsActive,
  onTap,
  closedSegIds,
}: {
  meFix: MapFix | null;
  meColor?: string;
  /** User's own illustrated avatar (personal profile), shown on their GPS marker. */
  meAvatar?: string | null;
  /** User's own display name, shown in the "Moi" pill. */
  meName?: string | null;
  follow: boolean;
  onFollowToggle: () => void;
  onUserInteract: () => void;
  buddies: BuddyDot[];
  pings: SessionPing[];
  routeLine: [number, number][] | null;
  /** Segment ids of the route steps, used to follow the drawn lines on Plan Officiel. */
  routeSegIds?: readonly string[];
  selectedSegIds: string[];
  selectedPoiId: string | null;
  focusRequest: FocusRequest | null;
  gpsActive: boolean;
  onTap: (hit: TapHit) => void;
  /** Segment ids reported closed by the official live bulletin (dimmed on Carte GPS). */
  closedSegIds?: ReadonlySet<string>;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 720 });
  const [base, setBase] = useState<BaseMap>(() => loadSavedBaseMap());
  const lastGpsBaseRef = useRef<GpsBaseMap>(base === "official" ? "ski" : base);
  const isOfficial = base === "official";
  const fitScale = useRef(0.12);

  useEffect(() => {
    if (base !== "official") {
      lastGpsBaseRef.current = base;
    }
    try {
      window.localStorage.setItem(BASE_MAP_STORAGE_KEY, base);
    } catch {
      // ignore storage errors
    }
  }, [base]);
  const animRef = useRef<number | null>(null);

  const projected = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const segs: ProjectedSeg[] = resort.segments.map((seg) => {
      const pts = seg.coords.map(([lon, lat]) => {
        const p = project(lon, lat);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
        return p;
      });
      const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${(-p.y).toFixed(1)}`).join(" ");
      const mid = pts[Math.floor(pts.length / 2)] ?? { x: 0, y: 0 };
      const start = pts[0] ?? mid;
      const end = pts[pts.length - 1] ?? mid;
      return { seg, pts, path, mid, start, end };
    });

    const poiPts = resort.pois.map((poi) => ({
      poi,
      ...project(poi.lon, poi.lat),
    }));

    const sectorPts = SECTORS.map((s) => ({
      ...s,
      ...project(s.lon, s.lat),
    }));

    return {
      segs,
      pistes: segs.filter((s) => s.seg.kind === "piste"),
      lifts: segs.filter((s) => s.seg.kind === "lift"),
      links: segs.filter((s) => s.seg.kind === "link"),
      poiPts,
      sectorPts,
      bounds: { minX, maxX, minY, maxY },
    };
  }, []);

  const activeBounds = isOfficial ? OFFICIAL_MAP_WORLD_BOUNDS : projected.bounds;

  const projectPoint = useCallback(
    (lon: number, lat: number, mode: BaseMap = base) =>
      mode === "official" ? gpsToOfficialWorld(lon, lat) : project(lon, lat),
    [base],
  );

  const snapMemoRef = useRef(new Map<string, SnapMemo>());
  const officialSkierPoint = useCallback(
    (key: string, lon: number, lat: number, hint: SnapHint): OfficialSnap => {
      const prev = snapMemoRef.current.get(key);
      if (prev && prev.lon === lon && prev.lat === lat) return prev.snap;
      const snap = snapToOfficialWorld(lon, lat, { ...hint, prevSegId: prev?.snap.segId ?? null });
      snapMemoRef.current.set(key, { lon, lat, snap });
      return snap;
    },
    [],
  );
  const selfPoint = useCallback(
    (fix: MapFix, mode: BaseMap = base) =>
      mode === "official"
        ? officialSkierPoint("self", fix.lon, fix.lat, { speed: fix.speed, currentSegId: fix.segId })
        : project(fix.lon, fix.lat),
    [base, officialSkierPoint],
  );
  const buddyPoint = useCallback(
    (b: BuddyDot) =>
      base === "official"
        ? officialSkierPoint(b.id, b.lon, b.lat, {
            speed: b.speed,
            currentSegName: b.segName,
            currentSegKind: b.segKind,
          })
        : project(b.lon, b.lat),
    [base, officialSkierPoint],
  );
  /** SOS sits on the sender's avatar when they are still there, so both maps agree. */
  const sosPoint = useCallback(
    (ping: SessionPing) => {
      const lon = ping.lon!;
      const lat = ping.lat!;
      const raw =
        base === "official"
          ? officialSkierPoint(`sos:${ping.id}`, lon, lat, { currentSegName: ping.segName })
          : project(lon, lat);
      const buddy = buddies.find((b) => b.id === ping.memberId);
      const owner = buddy
        ? { lon: buddy.lon, lat: buddy.lat, at: buddyPoint(buddy) }
        : meFix
          ? { lon: meFix.lon, lat: meFix.lat, at: selfPoint(meFix) }
          : null;
      if (owner && haversine(owner.lon, owner.lat, lon, lat) < 40) {
        return { x: owner.at.x, y: owner.at.y, onAvatar: true };
      }
      return { x: raw.x, y: raw.y, onAvatar: false };
    },
    [base, buddies, buddyPoint, meFix, officialSkierPoint, selfPoint],
  );
  const skiersRef = useRef({ meFix, buddies });
  skiersRef.current = { meFix, buddies };

  const computeFitAll = useCallback(
    (w: number, h: number, mode: BaseMap = base): View => {
      const b = mode === "official" ? OFFICIAL_MAP_WORLD_BOUNDS : projected.bounds;
      const spanX = Math.max(100, b.maxX - b.minX);
      const spanY = Math.max(100, b.maxY - b.minY);
      const scale =
        mode === "official"
          ? Math.min((w * 0.96) / spanX, (h * 0.8) / spanY)
          : Math.min((w * 0.86) / spanX, (h * 0.72) / spanY);
      fitScale.current = scale;
      return {
        cx: (b.minX + b.maxX) / 2,
        cy: (b.minY + b.maxY) / 2,
        scale,
      };
    },
    [base, projected.bounds],
  );

  const [view, setView] = useState<View>(() => computeFitAll(390, 720, base));
  const viewRef = useRef(view);
  viewRef.current = view;

  const stopAnim = useCallback(() => {
    if (animRef.current != null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
  }, []);

  const animateTo = useCallback(
    (target: View, durationMs = 380) => {
      stopAnim();
      const start = { ...viewRef.current };
      const t0 = performance.now();
      const tick = (now: number) => {
        const raw = Math.min(1, (now - t0) / durationMs);
        const t = 1 - (1 - raw) ** 3; // cubic ease-out
        setView({
          cx: start.cx + (target.cx - start.cx) * t,
          cy: start.cy + (target.cy - start.cy) * t,
          scale: start.scale + (target.scale - start.scale) * t,
        });
        if (raw < 1) {
          animRef.current = requestAnimationFrame(tick);
        } else {
          animRef.current = null;
        }
      };
      animRef.current = requestAnimationFrame(tick);
    },
    [stopAnim],
  );

  useEffect(() => stopAnim, [stopAnim]);

  // Resize observer
  const didInitialFit = useRef(false);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 40 || rect.height < 40) return;
      setSize({ w: rect.width, h: rect.height });
      const fit = computeFitAll(rect.width, rect.height);
      if (!didInitialFit.current) {
        didInitialFit.current = true;
        setView(fit);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [computeFitAll]);

  const lastHandledFocusIdRef = useRef<number | null>(null);

  // Handle smooth focus requests (search result, served piste, buddy, ping, route)
  // Each focusRequest.id is applied at most once so viewport resizes never re-snap the camera.
  useEffect(() => {
    if (!focusRequest) return;
    if (lastHandledFocusIdRef.current === focusRequest.id) return;
    lastHandledFocusIdRef.current = focusRequest.id;
    const minS = Math.max(fitScale.current, 0.02) * 0.7;
    const maxS = Math.max(fitScale.current, 0.02) * 16;
    const bottomPad = focusRequest.bottomPad ?? 0;
    const topPad = 104;
    const usableH = Math.max(160, size.h - bottomPad - topPad);
    const usableW = Math.max(180, size.w - 64);
    const offsetScreenY = Math.max(0, (bottomPad - topPad) / 2);

    if (focusRequest.bounds) {
      const { minLon, maxLon, minLat, maxLat } = focusRequest.bounds;
      const corners = [
        projectPoint(minLon, minLat),
        projectPoint(maxLon, minLat),
        projectPoint(minLon, maxLat),
        projectPoint(maxLon, maxLat),
      ];
      const minX = Math.min(...corners.map((c) => c.x));
      const maxX = Math.max(...corners.map((c) => c.x));
      const minY = Math.min(...corners.map((c) => c.y));
      const maxY = Math.max(...corners.map((c) => c.y));
      const spanX = Math.max(160, maxX - minX);
      const spanY = Math.max(160, maxY - minY);
      const rawScale = Math.min((usableW * 0.78) / spanX, (usableH * 0.72) / spanY);
      const targetScale = Math.max(minS * 1.35, Math.min(maxS * 0.78, rawScale));
      const cx = (minX + maxX) / 2;
      // Shift camera center so the full bounding box sits centered in the visible map area above the bottom sheet
      const cy = (minY + maxY) / 2 - offsetScreenY / targetScale;
      animateTo({ cx, cy, scale: targetScale });
    } else if (focusRequest.point) {
      const { lon, lat } = focusRequest.point;
      const me = skiersRef.current.meFix;
      const buddy = skiersRef.current.buddies.find((b) => b.lon === lon && b.lat === lat);
      const p = buddy ? buddyPoint(buddy) : me && me.lon === lon && me.lat === lat ? selfPoint(me) : projectPoint(lon, lat);
      const desiredZoom = focusRequest.point.minZoom ?? 2.4;
      const targetScale = Math.min(maxS, Math.max(viewRef.current.scale, fitScale.current * desiredZoom));
      animateTo({ cx: p.x, cy: p.y - offsetScreenY / targetScale, scale: targetScale });
    }
  }, [focusRequest, size.w, size.h, animateTo, projectPoint, selfPoint, buddyPoint]);

  // Follow user GPS ONLY when follow === true
  useEffect(() => {
    if (!follow || !meFix) return;
    const p = selfPoint(meFix);
    const minFollowScale = fitScale.current * 2.1;
    setView((v) => ({
      cx: p.x,
      cy: p.y,
      scale: Math.max(v.scale, minFollowScale),
    }));
  }, [follow, meFix, selfPoint]);

  const fitAll = useCallback(() => {
    onUserInteract();
    animateTo(computeFitAll(size.w, size.h), 320);
  }, [onUserInteract, animateTo, computeFitAll, size.w, size.h]);

  const commitView = useCallback((nextView: View) => {
    viewRef.current = nextView;
    setView(nextView);
  }, []);

  // Pointer & pinch gestures
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<GestureState | null>(null);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    try {
      (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length >= 2) {
      stopAnim();
      onUserInteract();
    }
    gesture.current = reanchorGesture(pts, viewRef.current, gesture.current);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const pts = [...pointers.current.values()];

    if (pts.length === 1) {
      const dx = pts[0].x - g.startX;
      const dy = pts[0].y - g.startY;
      if (!g.moved && Math.hypot(dx, dy) > 6) {
        g.moved = true;
        stopAnim();
        onUserInteract();
      }
      if (g.moved) {
        commitView(
          applyPan(g.startView, dx, dy, activeBounds, size, fitScale.current),
        );
      }
    } else if (pts.length >= 2 && g.pinchDist > 0) {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!rect || rect.width < 10 || rect.height < 10) return;
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      commitView(
        applyPinch(
          g.startView,
          g.pinchMid,
          mid,
          g.pinchDist,
          dist,
          { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          activeBounds,
          fitScale.current,
        ),
      );
    }
  };

  const handleTapAt = (clientX: number, clientY: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = viewRef.current.cx + (sx - size.w / 2) / viewRef.current.scale;
    const wy = viewRef.current.cy - (sy - size.h / 2) / viewRef.current.scale;
    const toScreen = (x: number, y: number) => ({
      x: size.w / 2 + (x - viewRef.current.cx) * viewRef.current.scale,
      y: size.h / 2 - (y - viewRef.current.cy) * viewRef.current.scale,
    });

    // 1. Live markers: pings, buddies and the user's own GPS avatar.
    // When several overlap, the closest marker to the finger wins.
    let bestMarker: { hit: TapHit; d: number } | null = null;
    const considerMarker = (hit: TapHit, lon: number, lat: number, radius: number, at?: { x: number; y: number }) => {
      const p = at ?? projectPoint(lon, lat);
      const sp = toScreen(p.x, p.y);
      const d = Math.hypot(sp.x - sx, sp.y - sy);
      if (d < radius && (!bestMarker || d < bestMarker.d)) bestMarker = { hit, d };
    };
    for (const ping of pings) {
      if (ping.lon == null || ping.lat == null) continue;
      if (isSos(ping)) {
        const s = sosPoint(ping);
        const at = s.onAvatar ? { x: s.x, y: s.y - 34 / viewRef.current.scale } : s;
        considerMarker({ type: "ping", pingId: ping.id }, ping.lon, ping.lat, 26, at);
        continue;
      }
      considerMarker({ type: "ping", pingId: ping.id }, ping.lon, ping.lat, 26);
    }
    // Buddies (generous glove-friendly hit target for enlarged avatar badges)
    for (const b of buddies) {
      considerMarker({ type: "peer", peerId: b.id }, b.lon, b.lat, 32, buddyPoint(b));
    }
    // Own GPS marker (same generous glove-friendly radius as friends)
    if (meFix) {
      considerMarker({ type: "self" }, meFix.lon, meFix.lat, 32, selfPoint(meFix));
    }
    if (bestMarker) {
      const chosen: { hit: TapHit; d: number } = bestMarker;
      onTap(chosen.hit);
      return;
    }

    // In Plan Officiel mode, the base map is the official panoramic artwork (only live markers are tappable)
    if (isOfficial) return;

    // 3. POIs (a food pin hidden inside a zoomed-out cluster never steals the tap
    // from the pin that is actually drawn there)
    const drawnFood = drawnFoodIds.current;
    let bestPoi: { id: string; d: number } | null = null;
    for (const item of projected.poiPts) {
      const k = item.poi.kind;
      const isFood = k === "restaurant" || k === "cafe" || k === "food" || k === "bar";
      if (isFood && drawnFood && !drawnFood.has(item.poi.id)) continue;
      const sp = toScreen(item.x, item.y);
      const d = Math.hypot(sp.x - sx, sp.y - sy);
      if (d < 24 && (!bestPoi || d < bestPoi.d)) {
        bestPoi = { id: item.poi.id, d };
      }
    }
    if (bestPoi) {
      onTap({ type: "poi", poiId: bestPoi.id });
      return;
    }

    // 4. Lifts & Pistes
    let bestSeg: { segId: string; d: number } | null = null;
    for (const item of [...projected.lifts, ...projected.pistes]) {
      for (let i = 1; i < item.pts.length; i++) {
        const a = toScreen(item.pts[i - 1].x, item.pts[i - 1].y);
        const b = toScreen(item.pts[i].x, item.pts[i].y);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 > 0 ? Math.max(0, Math.min(1, ((sx - a.x) * dx + (sy - a.y) * dy) / len2)) : 0;
        const d = Math.hypot(sx - (a.x + dx * t), sy - (a.y + dy * t));
        if (d < 18 && (!bestSeg || d < bestSeg.d)) {
          bestSeg = { segId: item.seg.id, d };
        }
      }
    }
    if (bestSeg) {
      const ll = unproject(wx, wy);
      onTap({ type: "segment", segId: bestSeg.segId, lon: ll.lon, lat: ll.lat });
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    const remaining = [...pointers.current.values()];
    if (remaining.length === 0) {
      if (g && !g.moved && !g.wasPinching) handleTapAt(e.clientX, e.clientY);
      gesture.current = null;
    } else {
      // Re-anchor cleanly to remaining pointer(s) at the current view so lifting 1 of 2 fingers never teleports
      gesture.current = reanchorGesture(remaining, viewRef.current, g);
    }
  };

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    stopAnim();
    onUserInteract();
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return;
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    commitView(
      applyWheelZoom(
        viewRef.current,
        factor,
        { x: e.clientX, y: e.clientY },
        { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        activeBounds,
        fitScale.current,
      ),
    );
  };

  const zoom = view.scale / Math.max(fitScale.current, 0.001);
  const px = (n: number) => n / view.scale;
  const selectedSet = useMemo(() => new Set(selectedSegIds), [selectedSegIds]);

  // Direction arrows (Carte GPS only): 1 arrow mid-segment on short pistes/lifts,
  // 2-3 on long ones; hidden when the whole domain is in view.
  const directionArrows = useMemo(() => {
    if (isOfficial) return [];
    const arrows = buildDirectionArrows(projected.segs.map((p) => p.seg), view.scale, zoom);
    const colorOf = new Map<string, string>();
    for (const item of projected.pistes) colorOf.set(item.seg.id, pisteStrokeColor(item.seg.difficulty));
    for (const item of projected.lifts) {
      const aw = item.seg.aerialway;
      colorOf.set(item.seg.id, aw === "gondola" ? "#0f172a" : aw === "chair_lift" ? "#1e293b" : "#334155");
    }
    return arrows.map((a) => ({
      ...a,
      color: colorOf.get(a.segId) ?? "#1d6fbf",
      closed: !!closedSegIds?.has(a.segId) && !selectedSet.has(a.segId),
    }));
  }, [isOfficial, projected, view.scale, zoom, closedSegIds, selectedSet]);
  const selectedEndpoints = useMemo(() => {
    if (selectedSegIds.length === 0) return null;
    const ep = endpointsOfSegments(selectedSegIds);
    if (!ep) return null;
    if (isOfficial) {
      const top = segmentPointOnOfficialMap(selectedSegIds, ep.top[0], ep.top[1]);
      const bottom = segmentPointOnOfficialMap(selectedSegIds, ep.bottom[0], ep.bottom[1]);
      return { top: { x: top.x, y: -top.y }, bottom: { x: bottom.x, y: -bottom.y } };
    }
    return {
      top: projectPoint(ep.top[0], ep.top[1]),
      bottom: projectPoint(ep.bottom[0], ep.bottom[1]),
    };
  }, [selectedSegIds, projectPoint, isOfficial]);
  const tiles = useMemo(() => collectTiles(view, size, base), [view, size, base]);

  const routePath = useMemo(() => {
    if (!routeLine || routeLine.length < 2) return null;
    if (isOfficial) {
      return pixelPath(routeOnOfficialMap(routeLine, routeSegIds));
    }
    return routeLine
      .map(([lon, lat], i) => {
        const p = project(lon, lat);
        return `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${(-p.y).toFixed(1)}`;
      })
      .join(" ");
  }, [routeLine, routeSegIds, isOfficial]);

  const officialHighlights = useMemo(() => {
    if (!isOfficial) return null;
    const segPaths =
      selectedSegIds.length > 0
        ? resort.segments
            .filter((s) => selectedSet.has(s.id))
            .map((seg) => ({
              id: seg.id,
              kind: seg.kind,
              difficulty: seg.difficulty,
              path: (() => {
                const trace = officialTrace(seg.id);
                return trace ? pixelPath(trace.map(([x, y]) => ({ x, y }))) : buildOfficialPolylinePath(seg.coords);
              })(),
            }))
        : [];
    const poi = selectedPoiId ? resort.pois.find((p) => p.id === selectedPoiId) ?? null : null;
    const poiPt = poi ? { poi, ...gpsToOfficialWorld(poi.lon, poi.lat) } : null;
    return { segPaths, poiPt };
  }, [isOfficial, selectedSegIds.length, selectedSet, selectedPoiId]);

  // Smart screen-space collision avoidance for piste & lift labels so the map stays crisp
  const visibleLabels = useMemo(() => {
    const occupied: { x: number; y: number; w: number; h: number }[] = [];
    const toScreen = (x: number, y: number) => ({
      x: size.w / 2 + (x - view.cx) * view.scale,
      y: size.h / 2 - (y - view.cy) * view.scale,
    });
    const tryPlace = (sx: number, sy: number, w: number, h: number) => {
      if (sx < -40 || sx > size.w + 40 || sy < 50 || sy > size.h - 70) return false;
      for (const box of occupied) {
        if (Math.abs(box.x - sx) < (box.w + w) * 0.52 && Math.abs(box.y - sy) < (box.h + h) * 0.55) {
          return false;
        }
      }
      occupied.push({ x: sx, y: sy, w, h });
      return true;
    };

    // Reserve space for summits first
    const peakLabels: { id: string; name: string; ele: number; x: number; y: number }[] = [];
    if (zoom >= 0.65) {
      for (const item of projected.poiPts) {
        if (item.poi.kind !== "peak") continue;
        const sp = toScreen(item.x, item.y);
        if (tryPlace(sp.x, sp.y - 14, item.poi.name.length * 6 + 34, 20)) {
          peakLabels.push({ id: item.poi.id, name: item.poi.name, ele: item.poi.ele, x: item.x, y: item.y });
        }
      }
    }

    // Reserve space for lift badges
    const liftLabels: { id: string; name: string; shortCode: string; x: number; y: number; selected: boolean }[] = [];
    const sortedLifts = [...projected.lifts].sort((a, b) => {
      const aSel = selectedSet.has(a.seg.id) ? 1 : 0;
      const bSel = selectedSet.has(b.seg.id) ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;
      const aMajor = a.seg.aerialway === "gondola" || a.seg.aerialway === "chair_lift" ? 1 : 0;
      const bMajor = b.seg.aerialway === "gondola" || b.seg.aerialway === "chair_lift" ? 1 : 0;
      return bMajor - aMajor || b.seg.lengthM - a.seg.lengthM;
    });
    for (const item of sortedLifts) {
      const selected = selectedSet.has(item.seg.id);
      const isMajor = item.seg.aerialway === "gondola" || item.seg.aerialway === "chair_lift";
      if (!selected && !isMajor && zoom < 1.25) continue;
      if (!selected && isMajor && zoom < 0.85) continue;
      const spec = LIFT_SPECS[item.seg.id];
      const shortCode = spec?.shortCode ?? "RM";
      const sp = toScreen(item.mid.x, item.mid.y);
      const approxW = (shortCode.length + item.seg.name.length) * 5.8 + 26;
      if (selected || tryPlace(sp.x, sp.y, approxW, 22)) {
        liftLabels.push({
          id: item.seg.id,
          name: item.seg.name,
          shortCode,
          x: item.mid.x,
          y: item.mid.y,
          selected,
        });
      }
    }

    // Piste names written along the trace (curved text following the piste).
    const pisteLabels: {
      id: string;
      name: string;
      color: string;
      selected: boolean;
      closed: boolean;
      line: LineLabelPath;
      fontPx: number;
      screen: XY[];
      radius: number;
    }[] = [];
    const foodItems = projected.poiPts.filter(
      (item) =>
        item.poi.kind === "restaurant" || item.poi.kind === "cafe" || item.poi.kind === "food" || item.poi.kind === "bar",
    );
    if (!isOfficial && view.scale > 0) {
      const fontPx = zoom < 1.6 ? 12 : zoom < 3 ? 13 : 14;
      const svgToScreen = (x: number, y: number) => toScreen(x, -y);
      const boxes: LabelBox[] = [];
      for (const pk of peakLabels) {
        const sp = toScreen(pk.x, pk.y);
        boxes.push({ x: sp.x, y: sp.y - 9, w: (pk.name.length + 8) * 5.6 + 6, h: 26 });
      }
      for (const lbl of liftLabels) {
        const sp = toScreen(lbl.x, lbl.y);
        boxes.push({ x: sp.x, y: sp.y, w: `${lbl.shortCode} · ${lbl.name}`.length * 5.4 + 16, h: 20 });
      }
      for (const item of foodItems) {
        const sp = toScreen(item.x, item.y);
        if (sp.x < -20 || sp.x > size.w + 20 || sp.y < -20 || sp.y > size.h + 20) continue;
        boxes.push({ x: sp.x, y: sp.y, w: 12, h: 12 });
        if (item.poi.id === selectedPoiId) boxes.push({ x: sp.x, y: sp.y - 16, w: item.poi.name.length * 5.3 + 16, h: 18 });
      }
      if (selectedEndpoints) {
        for (const ep of [selectedEndpoints.top, selectedEndpoints.bottom]) {
          const sp = toScreen(ep.x, ep.y);
          boxes.push({ x: sp.x, y: sp.y, w: 14, h: 14 });
        }
      }

      const groups = new Map<string, LabelGroup<(typeof projected.pistes)[number]>>();
      for (const item of projected.pistes) {
        const name = item.seg.name;
        if (!name || name === "Liaison") continue;
        const selected = selectedSet.has(item.seg.id);
        if (!selected && zoom < 1.05) continue;
        let g = groups.get(name);
        if (!g) {
          const px = selected ? fontPx + 1 : fontPx;
          g = {
            name,
            selected,
            lengthM: 0,
            textPx: measurePisteLabel(name, px, selected ? 800 : 700),
            fontPx: px,
            parts: [],
          };
          groups.set(name, g);
        }
        g.lengthM += item.seg.lengthM;
        g.parts.push({ item, pts: item.pts });
      }

      // Prefer stretches where the piste runs on its own, away from other lines.
      const CELL = 10;
      const lineCells = new Map<number, Set<string>>();
      const cellKey = (cx: number, cy: number) => cx * 4096 + cy;
      for (const item of [...projected.pistes, ...projected.lifts]) {
        const owner = item.seg.kind === "piste" ? item.seg.name : `lift:${item.seg.id}`;
        for (let i = 1; i < item.pts.length; i++) {
          const a = toScreen(item.pts[i - 1].x, item.pts[i - 1].y);
          const b = toScreen(item.pts[i].x, item.pts[i].y);
          if (Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > size.w || Math.max(a.y, b.y) < 0 || Math.min(a.y, b.y) > size.h)
            continue;
          const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 2)));
          for (let k = 0; k <= n; k++) {
            const key = cellKey(Math.floor((a.x + ((b.x - a.x) * k) / n) / CELL), Math.floor((a.y + ((b.y - a.y) * k) / n) / CELL));
            let set = lineCells.get(key);
            if (!set) lineCells.set(key, (set = new Set()));
            set.add(owner);
          }
        }
      }
      const penalty = (pts: XY[], name: string) => {
        let hits = 0;
        for (const p of pts) {
          const set = lineCells.get(cellKey(Math.floor(p.x / CELL), Math.floor(p.y / CELL)));
          if (set && (set.size > 1 || !set.has(name))) hits++;
        }
        return (hits / pts.length) * 1.2;
      };

      const hasSelection = selectedSet.size > 0;
      const placed = layoutLineLabels([...groups.values()], {
        scale: view.scale,
        toScreen: svgToScreen,
        bounds: {
          left: 8,
          top: 122,
          right: size.w - 8,
          bottom: size.h - (hasSelection ? Math.min(260, size.h * 0.3) : 90),
        },
        boxes,
        arrows: directionArrows.map((a) => svgToScreen(a.x, a.y)),
        penalty,
      });
      for (const p of placed) {
        const item = p.item;
        const selected = p.group.selected;
        for (const sp of p.screen) occupied.push({ x: sp.x, y: sp.y, w: p.radius * 2, h: p.radius * 2 });
        pisteLabels.push({
          id: item.seg.id,
          name: item.seg.name,
          color: pisteStrokeColor(item.seg.difficulty),
          selected,
          closed: !!closedSegIds?.has(item.seg.id) && !selected,
          line: p.line,
          fontPx: p.group.fontPx,
          screen: p.screen,
          radius: p.radius,
        });
      }
    }

    // Food / restaurant POI pins.
    // Front de Neige and the galerie marchande pack many restaurants within a few dozen
    // metres: when zoomed out (below FOOD_PIN_MERGE_BELOW_ZOOM), pins closer than ~13 px on
    // screen merge into one pin (the selected one wins, otherwise the first in data order)
    // so the map stays readable. Hidden places stay searchable and selectable from the list.
    const foodPois: { id: string; name: string; kind: string; x: number; y: number; showLabel: boolean; selected: boolean }[] = [];
    const orderedFood = [...foodItems].sort(
      (a, b) => (b.poi.id === selectedPoiId ? 1 : 0) - (a.poi.id === selectedPoiId ? 1 : 0),
    );
    const keptScreens: { x: number; y: number }[] = [];
    const PIN_MERGE_PX = 13;
    // From this zoom on, every pin is drawn (even neighbours a few metres apart), so
    // zooming in on the Front de Neige shows and lets you tap each restaurant.
    for (const item of orderedFood) {
      const selected = selectedPoiId === item.poi.id;
      const sp = toScreen(item.x, item.y);
      if (
        !selected &&
        zoom < FOOD_PIN_MERGE_BELOW_ZOOM &&
        keptScreens.some((k) => Math.hypot(k.x - sp.x, k.y - sp.y) < PIN_MERGE_PX)
      )
        continue;
      keptScreens.push(sp);
      const showLabel =
        selected ||
        (zoom >= 0.95 && tryPlace(sp.x, sp.y - 14, item.poi.name.length * 5.6 + 26, 20));
      foodPois.push({
        id: item.poi.id,
        name: item.poi.name,
        kind: item.poi.kind,
        x: item.x,
        y: item.y,
        showLabel,
        selected,
      });
    }

    return { peakLabels, liftLabels, pisteLabels, foodPois };
  }, [projected, view, size, zoom, selectedSet, selectedPoiId, closedSegIds, directionArrows, isOfficial, selectedEndpoints]);

  // Name labels sit on the middle of their segment, on top of the arrows: slide any
  // arrow hidden under a label along its own line so the triangle stays visible.
  const placedDirectionArrows = useMemo(() => {
    if (directionArrows.length === 0) return directionArrows;
    const px = (n: number) => n / view.scale;
    const boxes: ArrowLabelBox[] = [];
    for (const lbl of visibleLabels.liftLabels) {
      const fullText = (LIFT_SPECS[lbl.id]?.shortCode ?? "RM") + " · " + lbl.name;
      boxes.push({ cx: lbl.x, cy: -lbl.y, w: px(fullText.length * 5.4 + 14), h: px(17.5) });
    }
    for (const lbl of visibleLabels.pisteLabels) {
      const side = px(lbl.radius * 2 + 3);
      for (const p of lbl.line.samples) boxes.push({ cx: p.x, cy: p.y, w: side, h: side });
    }
    const nudged = nudgeArrowsOffLabels(directionArrows, projected.segs.map((p) => p.seg), boxes, px);
    // A triangle that still sits on a piste name is left out.
    return nudged.filter((a) => {
      const sp = { x: size.w / 2 + (a.x - view.cx) * view.scale, y: size.h / 2 + (a.y + view.cy) * view.scale };
      return !visibleLabels.pisteLabels.some((lbl) => arrowTouchesLabel(sp, lbl));
    });
  }, [directionArrows, visibleLabels, projected, view, size]);

  const renderPisteLabel = (lbl: (typeof visibleLabels.pisteLabels)[number]) => {
    const fill = lbl.selected
      ? "#0b1f3a"
      : lbl.closed
        ? "#64748b"
        : base === "sat"
          ? (SAT_LABEL_COLORS[lbl.color] ?? lbl.color)
          : lbl.color;
    return (
      <text
        key={lbl.id}
        dy={px(lbl.fontPx * 0.35)}
        fontSize={px(lbl.fontPx)}
        fontWeight={lbl.selected ? 800 : 700}
        letterSpacing={px(0.3)}
        fill={fill}
        stroke={base === "sat" && !lbl.selected ? "#0b1f3a" : "#ffffff"}
        strokeWidth={px(lbl.selected ? 4 : 3.4)}
        strokeLinejoin="round"
        paintOrder="stroke"
        style={{ pointerEvents: "none" }}
      >
        <textPath href={`#piste-name-${lbl.id}`} startOffset={lbl.line.centerM} textAnchor="middle">
          {lbl.name}
        </textPath>
      </text>
    );
  };

  const drawnFoodIds = useRef<Set<string> | null>(null);
  drawnFoodIds.current = new Set(visibleLabels.foodPois.map((p) => p.id));

  const mePt = meFix ? selfPoint(meFix) : null;
  const switchBase = useCallback(
    (next: BaseMap) => {
      if (next === base) return;
      const changingCoordSpace = (base === "official") !== (next === "official");
      if (changingCoordSpace) {
        stopAnim();
        const fit = computeFitAll(size.w, size.h, next);
        if (follow && meFix) {
          const p = selfPoint(meFix, next);
          commitView({ cx: p.x, cy: p.y, scale: fit.scale * 2.1 });
        } else {
          commitView(fit);
        }
      }
      setBase(next);
    },
    [base, stopAnim, computeFitAll, size.w, size.h, follow, meFix, selfPoint, commitView],
  );
  const cycleBase = () => {
    if (base === "official") {
      switchBase(lastGpsBaseRef.current);
    } else {
      switchBase(base === "ski" ? "topo" : base === "topo" ? "sat" : "ski");
    }
  };
  const baseLabel =
    base === "official" ? "PLAN" : base === "ski" ? "SKI" : base === "topo" ? "TOPO" : "SAT";

  const vbX = view.cx - size.w / 2 / view.scale;
  const vbY = -view.cy - size.h / 2 / view.scale;
  const vbW = size.w / view.scale;
  const vbH = size.h / view.scale;

  const tileLayerStyle: React.CSSProperties =
    base === "ski"
      ? {
          opacity: 0.48,
          filter: "saturate(0.16) brightness(1.18) contrast(0.92)",
        }
      : base === "topo"
        ? { opacity: 0.88 }
        : { opacity: 0.95 };

  return (
    <div
      ref={wrapRef}
      className="relative h-full w-full overflow-hidden select-none touch-none"
      style={{
        background: isOfficial ? "#0B1F3A" : base === "sat" ? "#0f1d2a" : "#eaf2f7",
        touchAction: "none",
      }}
    >
      {/* Base Map Tiles (GPS modes only) */}
      {!isOfficial && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" style={tileLayerStyle}>
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={tile.url}
            alt=""
            draggable={false}
            className="absolute max-w-none"
            style={{
              left: tile.left,
              top: tile.top,
              width: tile.width,
              height: tile.height,
            }}
          />
        ))}
        </div>
      )}

      {/* Subtle cool alpine snow veil in Plan Ski mode so pistes pop like a resort map */}
      {base === "ski" && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 40%, rgba(255,255,255,0.22), rgba(226,238,247,0.34))",
          }}
        />
      )}

      {/* Vector Ski Map Layer */}
      <svg
        className="absolute inset-0 h-full w-full touch-none"
        style={{ touchAction: "none" }}
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        {/* Official HD Panoramic Piste Map Layer */}
        {isOfficial && (
          <g>
            <image
              href={OFFICIAL_MAP_IMAGE_URL}
              x={0}
              y={0}
              width={OFFICIAL_MAP_WIDTH}
              height={OFFICIAL_MAP_HEIGHT}
              preserveAspectRatio="none"
            />

            {/* Selected Piste / Lift Highlight on Official Map */}
            {officialHighlights && officialHighlights.segPaths.length > 0 && (
              <g>
                {officialHighlights.segPaths.map((item) => (
                  <g key={`off-hl-${item.id}`}>
                    <path
                      d={item.path}
                      fill="none"
                      stroke="#0ea5e9"
                      strokeOpacity={0.38}
                      strokeWidth={px(18)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={item.path}
                      fill="none"
                      stroke="#ff5a1f"
                      strokeOpacity={0.92}
                      strokeWidth={px(10)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={item.path}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={px(4.8)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                ))}
                {selectedEndpoints && (
                  <g>
                    <circle
                      cx={selectedEndpoints.top.x}
                      cy={-selectedEndpoints.top.y}
                      r={px(10)}
                      fill="#0ea5e9"
                      fillOpacity={0.3}
                      className="animate-map-pulse"
                    />
                    <circle
                      cx={selectedEndpoints.top.x}
                      cy={-selectedEndpoints.top.y}
                      r={px(6)}
                      fill="#0b1f3a"
                      stroke="#ffffff"
                      strokeWidth={px(2.4)}
                    />
                    <circle
                      cx={selectedEndpoints.bottom.x}
                      cy={-selectedEndpoints.bottom.y}
                      r={px(6)}
                      fill="#ff5a1f"
                      stroke="#ffffff"
                      strokeWidth={px(2.4)}
                    />
                  </g>
                )}
              </g>
            )}

            {/* Selected POI Pin on Official Map */}
            {officialHighlights?.poiPt && (() => {
              const pt = officialHighlights.poiPt;
              const labelW = px(pt.poi.name.length * 6 + 20);
              return (
                <g>
                  <circle
                    cx={pt.x}
                    cy={-pt.y}
                    r={px(16)}
                    fill="#ff5a1f"
                    fillOpacity={0.32}
                    className="animate-map-pulse"
                  />
                  <circle
                    cx={pt.x}
                    cy={-pt.y}
                    r={px(8.5)}
                    fill="#ff5a1f"
                    stroke="#ffffff"
                    strokeWidth={px(2.6)}
                  />
                  <g style={{ pointerEvents: "none" }}>
                    <rect
                      x={pt.x - labelW / 2}
                      y={-pt.y - px(31)}
                      width={labelW}
                      height={px(18)}
                      rx={px(9)}
                      fill="#ff5a1f"
                      stroke="#ffffff"
                      strokeWidth={px(1.4)}
                    />
                    <text
                      x={pt.x}
                      y={-pt.y - px(18.8)}
                      textAnchor="middle"
                      fontSize={px(9.6)}
                      fontWeight={700}
                      fill="#ffffff"
                    >
                      {pt.poi.name}
                    </text>
                  </g>
                </g>
              );
            })()}

            {/* Active Route Overlay on Official Map */}
            {routePath && (
              <g>
                <path
                  d={routePath}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeOpacity={0.35}
                  strokeWidth={px(15)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={routePath}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={px(8.5)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={routePath}
                  fill="none"
                  stroke="#0e7c9b"
                  strokeWidth={px(4.8)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )}
          </g>
        )}

        {/* Vector GPS Map Layers (Plan Ski / Topo / Satellite) */}
        {!isOfficial && (
          <g>
        {/* Sector watermarks */}
        {zoom < 2.6 &&
          projected.sectorPts.map((s) => (
            <text
              key={s.name}
              x={s.x}
              y={-s.y}
              textAnchor="middle"
              fontSize={px(10.5)}
              fontWeight={700}
              letterSpacing={px(1.8)}
              fill={base === "sat" ? "rgba(255,255,255,0.62)" : "rgba(15,29,42,0.32)"}
              style={{ pointerEvents: "none" }}
            >
              {s.name}
            </text>
          ))}

        {/* Link paths */}
        {projected.links.map((item) => (
          <path
            key={item.seg.id}
            d={item.path}
            fill="none"
            stroke={base === "sat" ? "rgba(255,255,255,0.35)" : "rgba(71,85,105,0.35)"}
            strokeWidth={px(1.6)}
            strokeDasharray={`${px(3)} ${px(3)}`}
            strokeLinecap="round"
          />
        ))}

        {/* Pistes — crisp white halo/casing + vivid difficulty color */}
        {projected.pistes.map((item) => {
          const isSelected = selectedSet.has(item.seg.id);
          const isClosed = !isSelected && !!closedSegIds?.has(item.seg.id);
          const color = pisteStrokeColor(item.seg.difficulty);
          const isFreeride = item.seg.difficulty === "freeride";
          return (
            <g key={item.seg.id}>
              {isSelected && (
                <path
                  d={item.path}
                  fill="none"
                  stroke="#facc15"
                  strokeOpacity={0.78}
                  strokeWidth={px(12)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <path
                d={item.path}
                fill="none"
                stroke="#ffffff"
                strokeOpacity={isClosed ? 0.45 : base === "sat" ? 0.92 : 0.96}
                strokeWidth={px(isSelected ? 7.6 : 5.4)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={item.path}
                fill="none"
                stroke={isClosed ? "#94a3b8" : color}
                strokeOpacity={isClosed ? 0.75 : 1}
                strokeWidth={px(isSelected ? 4.8 : 3.1)}
                strokeDasharray={
                  isClosed ? `${px(5)} ${px(4)}` : isFreeride ? `${px(6)} ${px(4)}` : undefined
                }
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* Lifts — distinct cable style with dark casing, dashed line & station dots */}
        {projected.lifts.map((item) => {
          const isSelected = selectedSet.has(item.seg.id);
          const isClosed = !isSelected && !!closedSegIds?.has(item.seg.id);
          const isGondola = item.seg.aerialway === "gondola";
          const isChair = item.seg.aerialway === "chair_lift";
          const cableColor = isGondola ? "#0f172a" : isChair ? "#1e293b" : "#334155";
          return (
            <g key={item.seg.id} opacity={isClosed ? 0.45 : undefined}>
              {isSelected && (
                <path
                  d={item.path}
                  fill="none"
                  stroke="#facc15"
                  strokeOpacity={0.85}
                  strokeWidth={px(11)}
                  strokeLinecap="round"
                />
              )}
              <path
                d={item.path}
                fill="none"
                stroke="#ffffff"
                strokeOpacity={0.92}
                strokeWidth={px(isSelected ? 6.2 : 4.2)}
                strokeLinecap="round"
              />
              <path
                d={item.path}
                fill="none"
                stroke={isClosed ? "#94a3b8" : cableColor}
                strokeWidth={px(isSelected ? 3.2 : isGondola ? 2.6 : 2.1)}
                strokeDasharray={
                  isClosed
                    ? `${px(2.5)} ${px(4)}`
                    : isGondola
                      ? `${px(7)} ${px(3)}`
                      : `${px(4.5)} ${px(3.5)}`
                }
                strokeLinecap="round"
              />
              {/* Base & top station nodes */}
              <circle
                cx={item.start.x}
                cy={-item.start.y}
                r={px(isSelected ? 4.8 : 3.3)}
                fill="#ffffff"
                stroke={cableColor}
                strokeWidth={px(1.8)}
              />
              <circle
                cx={item.end.x}
                cy={-item.end.y}
                r={px(isSelected ? 5.2 : 3.6)}
                fill={isSelected ? "#eab308" : cableColor}
                stroke="#ffffff"
                strokeWidth={px(1.6)}
              />
            </g>
          );
        })}

        {/* Selected Piste / Lift Top-of-Stack Multi-Segment Glow Highlight */}
        {selectedSegIds.length > 0 && (
          <g>
            {projected.pistes
              .filter((item) => selectedSet.has(item.seg.id))
              .map((item) => {
                const color = pisteStrokeColor(item.seg.difficulty);
                return (
                  <g key={`hl-piste-${item.seg.id}`}>
                    <path
                      d={item.path}
                      fill="none"
                      stroke="#0ea5e9"
                      strokeOpacity={0.34}
                      strokeWidth={px(20)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={item.path}
                      fill="none"
                      stroke="#ff5a1f"
                      strokeOpacity={0.9}
                      strokeWidth={px(12.5)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={item.path}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={px(8.4)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={item.path}
                      fill="none"
                      stroke={color}
                      strokeWidth={px(5.2)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                );
              })}
            {projected.lifts
              .filter((item) => selectedSet.has(item.seg.id))
              .map((item) => (
                <g key={`hl-lift-${item.seg.id}`}>
                  <path
                    d={item.path}
                    fill="none"
                    stroke="#0ea5e9"
                    strokeOpacity={0.38}
                    strokeWidth={px(19)}
                    strokeLinecap="round"
                  />
                  <path
                    d={item.path}
                    fill="none"
                    stroke="#0ea5e9"
                    strokeOpacity={0.92}
                    strokeWidth={px(11)}
                    strokeLinecap="round"
                  />
                  <path
                    d={item.path}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={px(6.8)}
                    strokeLinecap="round"
                  />
                  <path
                    d={item.path}
                    fill="none"
                    stroke="#0b1f3a"
                    strokeWidth={px(3.6)}
                    strokeDasharray={`${px(6)} ${px(3.5)}`}
                    strokeLinecap="round"
                  />
                </g>
              ))}
            {selectedEndpoints && (
              <g>
                <circle
                  cx={selectedEndpoints.top.x}
                  cy={-selectedEndpoints.top.y}
                  r={px(10)}
                  fill="#0ea5e9"
                  fillOpacity={0.28}
                  className="animate-map-pulse"
                />
                <circle
                  cx={selectedEndpoints.top.x}
                  cy={-selectedEndpoints.top.y}
                  r={px(6.2)}
                  fill="#0b1f3a"
                  stroke="#ffffff"
                  strokeWidth={px(2.4)}
                />
                <circle
                  cx={selectedEndpoints.bottom.x}
                  cy={-selectedEndpoints.bottom.y}
                  r={px(6.2)}
                  fill="#ff5a1f"
                  stroke="#ffffff"
                  strokeWidth={px(2.4)}
                />
              </g>
            )}
          </g>
        )}

        {/* Active Route Overlay */}
        {routePath && (
          <g>
            <path
              d={routePath}
              fill="none"
              stroke="#ffffff"
              strokeWidth={px(9)}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={routePath}
              fill="none"
              stroke="#0e7c9b"
              strokeWidth={px(5.2)}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Direction arrows on pistes (downhill) and lifts (uphill) — Carte GPS only */}
        {!isOfficial && placedDirectionArrows.length > 0 && (() => {
          const style = DIRECTION_ARROW_STYLE;
          const glyphColor = (a: { color: string; closed: boolean }) =>
            style.color === "white" ? "#ffffff" : a.closed ? "#94a3b8" : a.color;
          const groups = [
            { key: "open", items: placedDirectionArrows.filter((a) => !a.closed), opacity: 1 },
            { key: "closed", items: placedDirectionArrows.filter((a) => a.closed), opacity: 0.5 },
          ];
          return (
            <g style={{ pointerEvents: "none" }} aria-hidden="true">
              {groups.map(({ key, items, opacity }) => {
                if (items.length === 0) return null;
                if (style.shape === "triangle") {
                  // Plain filled triangle in the line colour, no outline; one path per colour.
                  const byColor = new Map<string, typeof items>();
                  for (const a of items) {
                    const c = glyphColor(a);
                    byColor.set(c, [...(byColor.get(c) ?? []), a]);
                  }
                  return (
                    <g key={key} opacity={opacity}>
                      {[...byColor.entries()].map(([c, list]) => (
                        <path key={c} d={arrowPathData(list, style, px)} fill={c} stroke="none" />
                      ))}
                    </g>
                  );
                }
                if (style.shape === "badge") {
                  return (
                    <g key={key} opacity={opacity}>
                      <path d={arrowPathData(items, style, px)} fill="#ffffff" stroke="#cbd5e1" strokeWidth={px(1)} />
                      {items.map((a) => (
                        <path
                          key={a.segId + "-" + a.along.toFixed(0)}
                          d={badgeGlyphPathData([a], style, px)}
                          fill={a.closed ? "#94a3b8" : a.color}
                        />
                      ))}
                    </g>
                  );
                }
                if (style.color === "white") {
                  return (
                    <path
                      key={key}
                      d={arrowPathData(items, style, px)}
                      fill="none"
                      stroke="#ffffff"
                      strokeOpacity={opacity}
                      strokeWidth={px(style.strokePx)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                }
                const byColor = new Map<string, typeof items>();
                for (const a of items) {
                  const c = glyphColor(a);
                  byColor.set(c, [...(byColor.get(c) ?? []), a]);
                }
                return (
                  <g key={key} opacity={opacity}>
                    {[...byColor.entries()].map(([c, list]) => (
                      <path
                        key={c}
                        d={arrowPathData(list, style, px)}
                        fill="none"
                        stroke={c}
                        strokeWidth={px(style.strokePx)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                  </g>
                );
              })}
            </g>
          );
        })()}

        {/* Summit peaks */}
        {visibleLabels.peakLabels.map((pk) => (
          <g key={pk.id} style={{ pointerEvents: "none" }}>
            <polygon
              points={`${pk.x},${-pk.y - px(6)} ${pk.x - px(5.2)},${-pk.y + px(3.5)} ${pk.x + px(5.2)},${-pk.y + px(3.5)}`}
              fill="#0f1d2a"
              stroke="#ffffff"
              strokeWidth={px(1.3)}
            />
            <text
              x={pk.x}
              y={-pk.y - px(9)}
              textAnchor="middle"
              fontSize={px(9.5)}
              fontWeight={700}
              fill={base === "sat" ? "#ffffff" : "#0f1d2a"}
              stroke={base === "sat" ? "#0f1d2a" : "#ffffff"}
              strokeWidth={px(2.8)}
              paintOrder="stroke"
            >
              {pk.name} · {pk.ele} m
            </text>
          </g>
        ))}

        {/* Piste names written along the trace */}
        <defs>
          {visibleLabels.pisteLabels.map((lbl) => (
            <path key={lbl.id} id={`piste-name-${lbl.id}`} d={lbl.line.d} fill="none" />
          ))}
        </defs>
        {visibleLabels.pisteLabels.filter((lbl) => !lbl.selected).map(renderPisteLabel)}

        {/* Lift Technical Badges (TSD6, TCD8/10, TSF4...) */}
        {visibleLabels.liftLabels.map((lbl) => {
          const fullText = `${lbl.shortCode} · ${lbl.name}`;
          const w = px(fullText.length * 5.4 + 14);
          const h = px(17.5);
          return (
            <g key={lbl.id} style={{ pointerEvents: "none" }}>
              <rect
                x={lbl.x - w / 2}
                y={-lbl.y - h / 2}
                width={w}
                height={h}
                rx={px(5)}
                fill={lbl.selected ? "#0ea5e9" : "#0b1f3a"}
                stroke="#ffffff"
                strokeWidth={px(1.3)}
              />
              <text
                x={lbl.x}
                y={-lbl.y + px(3.3)}
                textAnchor="middle"
                fontSize={px(9)}
                fontWeight={700}
                fill={lbl.selected ? "#ffffff" : "#ffffff"}
              >
                {fullText}
              </text>
            </g>
          );
        })}

        {/* Restaurants & Food POIs */}
        {visibleLabels.foodPois.map((poi) => {
          const labelW = px(poi.name.length * 5.3 + 14);
          return (
            <g key={poi.id}>
              <circle
                cx={poi.x}
                cy={-poi.y}
                r={px(poi.selected ? 8 : 5.6)}
                fill="#ea580c"
                stroke="#ffffff"
                strokeWidth={px(2)}
              />
              <circle cx={poi.x} cy={-poi.y} r={px(2)} fill="#ffffff" />
              {poi.showLabel && (
                <g style={{ pointerEvents: "none" }}>
                  <rect
                    x={poi.x - labelW / 2}
                    y={-poi.y - px(24)}
                    width={labelW}
                    height={px(15.5)}
                    rx={px(7.75)}
                    fill={poi.selected ? "#ff5a1f" : "rgba(255,247,237,0.96)"}
                    stroke="#ea580c"
                    strokeWidth={px(1)}
                  />
                  <text
                    x={poi.x}
                    y={-poi.y - px(13.2)}
                    textAnchor="middle"
                    fontSize={px(8.8)}
                    fontWeight={600}
                    fill={poi.selected ? "#ffffff" : "#9a3412"}
                  >
                    {poi.name}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* The selected piste's name stays above every badge */}
        {visibleLabels.pisteLabels.filter((lbl) => lbl.selected).map(renderPisteLabel)}

          </g>
        )}

        {/* Active Quick Pings on Map */}
        {pings.map((ping) => {
          if (ping.lon == null || ping.lat == null || isSos(ping)) return null;
          const p = projectPoint(ping.lon, ping.lat);
          const fill = "#0e7c9b";
          return (
            <g key={ping.id}>
              <circle
                cx={p.x}
                cy={-p.y}
                r={px(13)}
                fill={fill}
                fillOpacity={0.35}
                className="animate-map-pulse"
              />
              <circle
                cx={p.x}
                cy={-p.y}
                r={px(11)}
                fill={fill}
                stroke="#ffffff"
                strokeWidth={px(2.2)}
              />
              <text
                x={p.x}
                y={-p.y + px(4)}
                textAnchor="middle"
                fontSize={px(11)}
                style={{ pointerEvents: "none" }}
              >
                {pingEmoji(ping.kind)}
              </text>
            </g>
          );
        })}

        {/* Friends (big, unmistakable avatar badges — live halo when active, dashed ring when stale) */}
        {buddies.map((b) => {
          const p = buddyPoint(b);
          const color = `var(${SKIER_VAR[b.colorIndex % SKIER_VAR.length]})`;
          const glyph = skierBadgeGlyph(b.name, b.avatar);
          const badgeText = b.stale && b.agoLabel ? `${b.name} · ${b.agoLabel}` : b.name;
          const bw = px(badgeText.length * 6.3 + 22);
          return (
            <g key={b.id} opacity={b.stale ? 0.78 : 1}>
              {!b.stale && (
                <circle
                  cx={p.x}
                  cy={-p.y}
                  r={px(21)}
                  fill={color}
                  fillOpacity={0.28}
                  className="animate-map-pulse"
                />
              )}
              {b.stale && (
                <circle
                  cx={p.x}
                  cy={-p.y}
                  r={px(19.5)}
                  fill="none"
                  stroke={color}
                  strokeWidth={px(2)}
                  strokeDasharray={`${px(3.5)} ${px(3)}`}
                />
              )}
              {/* Soft drop shadow for contrast on bright snow */}
              <circle
                cx={p.x}
                cy={-p.y + px(1.8)}
                r={px(16.2)}
                fill="rgba(11,31,58,0.24)"
              />
              {/* Main circular skier badge */}
              <circle
                cx={p.x}
                cy={-p.y}
                r={px(15.5)}
                fill={glyph.avatarId ? "#ffffff" : color}
                stroke={glyph.avatarId ? color : "#ffffff"}
                strokeWidth={px(3.2)}
              />
              {glyph.avatarId ? (
                <g
                  transform={`translate(${p.x - px(14)}, ${-p.y - px(14)}) scale(${px(28) / 64})`}
                  style={{ pointerEvents: "none" }}
                >
                  <AvatarFaceSvg id={glyph.avatarId} />
                </g>
              ) : (
                <text
                  x={p.x}
                  y={-p.y + px(4.8)}
                  textAnchor="middle"
                  fontSize={px(13.5)}
                  fontWeight={800}
                  fill="#ffffff"
                  style={{ pointerEvents: "none" }}
                >
                  {glyph.text}
                </text>
              )}
              {b.unreadDmCount != null && b.unreadDmCount > 0 && (
                <g style={{ pointerEvents: "none" }}>
                  <circle
                    cx={p.x + px(12)}
                    cy={-p.y - px(12)}
                    r={px(6.5)}
                    fill="#dc2626"
                    stroke="#ffffff"
                    strokeWidth={px(1.8)}
                  />
                  <text
                    x={p.x + px(12)}
                    y={-p.y - px(9.5)}
                    textAnchor="middle"
                    fontSize={px(8)}
                    fontWeight={800}
                    fill="#ffffff"
                  >
                    {b.unreadDmCount > 9 ? "9+" : b.unreadDmCount}
                  </text>
                </g>
              )}
              {/* High-contrast name pill */}
              <g style={{ pointerEvents: "none" }}>
                <rect
                  x={p.x - bw / 2}
                  y={-p.y - px(39)}
                  width={bw}
                  height={px(19.5)}
                  rx={px(9.75)}
                  fill="#0b1f3a"
                  fillOpacity={0.94}
                  stroke="#ffffff"
                  strokeWidth={px(1.4)}
                />
                <circle
                  cx={p.x - bw / 2 + px(8.5)}
                  cy={-p.y - px(29.25)}
                  r={px(3.4)}
                  fill={color}
                />
                <text
                  x={p.x + px(4.5)}
                  y={-p.y - px(25.6)}
                  textAnchor="middle"
                  fontSize={px(10.5)}
                  fontWeight={700}
                  fill="#ffffff"
                >
                  {badgeText}
                </text>
              </g>
            </g>
          );
        })}

        {/* User GPS Position: own illustrated avatar + pulsing cyan GPS halo + "Moi" pill */}
        {mePt && (() => {
          const selfGlyph = skierBadgeGlyph(meName ?? "", meAvatar);
          const selfLabel = selfMarkerLabel(meName);
          const selfPillW = px(selfLabel.length * 6.3 + 22);
          const halo = "#0ea5e9";
          return (
            <g data-self-marker="true">
              {!isOfficial && meFix?.accuracy != null && meFix.accuracy > 5 && meFix.accuracy < 180 && (
                <circle
                  cx={mePt.x}
                  cy={-mePt.y}
                  r={meFix.accuracy}
                  fill={halo}
                  fillOpacity={0.12}
                  stroke={halo}
                  strokeOpacity={0.35}
                  strokeWidth={px(1.2)}
                />
              )}
              {/* Pulsing cyan GPS halo, distinct from friends' colour halos */}
              <circle
                cx={mePt.x}
                cy={-mePt.y}
                r={px(23)}
                fill={halo}
                fillOpacity={0.3}
                className="animate-map-pulse"
              />
              <circle
                cx={mePt.x}
                cy={-mePt.y}
                r={px(19.5)}
                fill="none"
                stroke={halo}
                strokeOpacity={0.75}
                strokeWidth={px(1.6)}
              />
              {/* Soft drop shadow for contrast on bright snow */}
              <circle cx={mePt.x} cy={-mePt.y + px(1.8)} r={px(16.2)} fill="rgba(11,31,58,0.24)" />
              <circle
                cx={mePt.x}
                cy={-mePt.y}
                r={px(15.5)}
                fill={selfGlyph.avatarId ? "#ffffff" : meColor || halo}
                stroke={halo}
                strokeWidth={px(3.4)}
              />
              {selfGlyph.avatarId ? (
                <g
                  transform={`translate(${mePt.x - px(14)}, ${-mePt.y - px(14)}) scale(${px(28) / 64})`}
                  style={{ pointerEvents: "none" }}
                >
                  <AvatarFaceSvg id={selfGlyph.avatarId} />
                </g>
              ) : (
                <text
                  x={mePt.x}
                  y={-mePt.y + px(4.8)}
                  textAnchor="middle"
                  fontSize={px(13.5)}
                  fontWeight={800}
                  fill="#ffffff"
                  style={{ pointerEvents: "none" }}
                >
                  {selfGlyph.text}
                </text>
              )}
              {/* "Moi" pill */}
              <g style={{ pointerEvents: "none" }}>
                <rect
                  x={mePt.x - selfPillW / 2}
                  y={-mePt.y - px(41)}
                  width={selfPillW}
                  height={px(19.5)}
                  rx={px(9.75)}
                  fill={halo}
                  fillOpacity={0.96}
                  stroke="#ffffff"
                  strokeWidth={px(1.6)}
                />
                <text
                  x={mePt.x}
                  y={-mePt.y - px(27.6)}
                  textAnchor="middle"
                  fontSize={px(10.5)}
                  fontWeight={800}
                  fill="#ffffff"
                >
                  {selfLabel}
                </text>
              </g>
            </g>
          );
        })()}

        {/* SOS alerts, drawn above the avatars */}
        {pings.map((ping) => {
          if (!isSos(ping) || ping.lon == null || ping.lat == null) return null;
          const s = sosPoint(ping);
          const cy = -s.y;
          const pillY = s.onAvatar ? cy + px(22) : cy - px(12);
          const ringR = s.onAvatar ? 22 : 20;
          return (
            <g key={ping.id} data-sos-marker="true" style={{ pointerEvents: "none" }}>
              <circle cx={s.x} cy={cy} r={px(ringR)} fill="none" stroke="#dc2626" strokeWidth={px(6)} className="animate-sos-pulse" />
              <circle cx={s.x} cy={cy} r={px(ringR)} fill="none" stroke="#dc2626" strokeWidth={px(6)} className="animate-sos-pulse" style={{ animationDelay: "-0.55s" }} />
              <circle cx={s.x} cy={cy} r={px(ringR)} fill="none" stroke="#dc2626" strokeWidth={px(4)} />
              <rect
                x={s.x - px(24)}
                y={pillY}
                width={px(48)}
                height={px(24)}
                rx={px(12)}
                fill="#dc2626"
                stroke="#ffffff"
                strokeWidth={px(2.2)}
              />
              <text
                x={s.x}
                y={pillY + px(17)}
                textAnchor="middle"
                fontSize={px(14)}
                fontWeight={900}
                fill="#ffffff"
              >
                SOS
              </text>
            </g>
          );
        })}
      </svg>

      {/* Right-side Glove-Friendly Floating Map Controls */}
      <div className="absolute right-3 bottom-24 z-10 flex flex-col gap-2">
        <button
          type="button"
          onClick={cycleBase}
          aria-label="Changer le style de carte"
          className="flex size-11 flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white/95 text-slate-900 shadow-md backdrop-blur-md active:scale-95"
        >
          <Layers className="size-4 text-[#0e7c9b]" />
          <span className="mt-0.5 text-[9px] font-bold tracking-wider">{baseLabel}</span>
        </button>

        <button
          type="button"
          onClick={onFollowToggle}
          aria-label={follow ? "Suivi GPS actif" : "Centrer sur ma position"}
          className={`flex size-11 items-center justify-center rounded-2xl border shadow-md backdrop-blur-md transition active:scale-95 ${
            follow
              ? "border-[#0e7c9b] bg-[#0e7c9b] text-white"
              : gpsActive
                ? "border-slate-200/90 bg-white/95 text-[#0e7c9b]"
                : "border-slate-200/90 bg-white/95 text-slate-700"
          }`}
        >
          <LocateFixed className="size-5" />
        </button>

        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              stopAnim();
              onUserInteract();
              commitView(
                applyButtonZoom(viewRef.current, 1.45, activeBounds, size, fitScale.current),
              );
            }}
            aria-label="Zoomer"
            className="flex size-11 items-center justify-center border-b border-slate-200/80 text-slate-900 active:bg-slate-100"
          >
            <Plus className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              stopAnim();
              onUserInteract();
              commitView(
                applyButtonZoom(viewRef.current, 1 / 1.45, activeBounds, size, fitScale.current),
              );
            }}
            aria-label="Dézoomer"
            className="flex size-11 items-center justify-center border-b border-slate-200/80 text-slate-900 active:bg-slate-100"
          >
            <Minus className="size-5" />
          </button>
          <button
            type="button"
            onClick={fitAll}
            aria-label="Voir tout le domaine"
            className="flex size-11 items-center justify-center text-slate-900 active:bg-slate-100"
          >
            <Compass className="size-5" />
          </button>
        </div>
      </div>

      {/* 1-Tap Mode Toggle: Carte GPS <-> Plan Officiel */}
      <div className="absolute bottom-[98px] left-3 z-10 flex flex-col items-start gap-1.5">
        {isOfficial && (routePath || selectedSegIds.length > 0 || selectedPoiId) && (
          <button
            type="button"
            onClick={() => switchBase(lastGpsBaseRef.current)}
            className="flex items-center gap-1 rounded-full border border-sky-300/60 bg-[#0b1f3a]/90 px-2.5 py-1 text-[10.5px] font-semibold text-sky-200 shadow-md backdrop-blur-md active:scale-95"
          >
            <Navigation className="size-3 text-sky-300" />
            Intersections précises · Carte GPS
          </button>
        )}
        <div
          role="group"
          aria-label="Mode de carte"
          className="flex items-center rounded-2xl border border-slate-200/90 bg-white/95 p-0.5 shadow-md backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => switchBase(lastGpsBaseRef.current)}
            aria-pressed={!isOfficial}
            className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95 ${
              !isOfficial
                ? "bg-[#0b1f3a] text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Navigation className="size-3.5" />
            Carte GPS
          </button>
          <button
            type="button"
            onClick={() => switchBase("official")}
            aria-pressed={isOfficial}
            className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95 ${
              isOfficial
                ? "bg-[#0e7c9b] text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <MapIcon className="size-3.5" />
            Plan Officiel
          </button>
        </div>
      </div>

      {/* Attribution */}
      <p
        className={`pointer-events-none absolute bottom-[74px] left-3 z-10 rounded-md px-1.5 py-0.5 text-[9.5px] font-medium backdrop-blur-sm ${
          isOfficial ? "bg-[#0b1f3a]/80 text-white/90" : "bg-white/75 text-slate-700"
        }`}
      >
        {isOfficial
          ? "Plan officiel Isola 2000 · position GPS calibrée"
          : base === "sat"
            ? "Satellite Copernicus / EOX · © OpenStreetMap"
            : "Plan Ski · Relief © OpenTopoMap, © OpenStreetMap"}
      </p>
    </div>
  );
}
