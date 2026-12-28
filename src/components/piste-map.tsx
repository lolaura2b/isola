import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { project, unproject } from "@/lib/geo";
import { resort, type Match } from "@/lib/network";
import { SKIER_VAR, diffLabel } from "@/lib/ski";

export type MapFix = {
  lon: number;
  lat: number;
  accuracy?: number;
  heading?: number | null;
};

export type BuddyDot = {
  id: string;
  name: string;
  colorIndex: number;
  lon: number;
  lat: number;
};

export type TapHit =
  | { type: "segment"; segId: string; lon: number; lat: number }
  | { type: "poi"; poiId: string }
  | { type: "peer"; peerId: string };

type View = { cx: number; cy: number; scale: number };
type BaseMap = "topo" | "sat";

type Tile = {
  key: string;
  url: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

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
  if (!(view.scale > 0.001) || size.w < 40 || size.h < 40) return [];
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
        const round = (n: number) => Math.round(n);
        tiles.push({
          key: `${base}-${z}-${x}-${y}`,
          url: tileUrl(base, z, x, y),
          left: round(tl.left),
          top: round(tl.top),
          width: Math.max(1, round(width)),
          height: Math.max(1, round(height)),
        });
      }
    }
    return tiles;
  }
  return [];
}

const COLORS = {
  green: "var(--color-piste-green)",
  blue: "var(--color-piste-blue)",
  red: "var(--color-piste-red)",
  ink: "var(--color-ink)",
  sun: "var(--color-sun)",
  glacier: "var(--color-glacier)",
  wash: "var(--color-snow)",
  muted: "var(--color-muted)",
  paper: "var(--color-paper)",
};

function pisteStroke(difficulty: string | null) {
  if (difficulty === "novice") return COLORS.green;
  if (difficulty === "easy") return COLORS.blue;
  if (difficulty === "intermediate") return COLORS.red;
  return COLORS.ink;
}

function pathOf(coords: [number, number, number][]) {
  return coords
    .map((c, i) => {
      const p = project(c[0], c[1]);
      return `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(" ");
}

export function PisteMap({
  fix,
  follow,
  onUserMove,
  match,
  highlightIds,
  routeLine,
  buddies,
  onTap,
  meColor,
}: {
  fix: MapFix | null;
  follow: boolean;
  onUserMove: () => void;
  match: Match | null;
  highlightIds: string[];
  routeLine: [number, number][] | null;
  buddies: BuddyDot[];
  onTap: (hit: TapHit) => void;
  meColor?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 360, h: 480 });
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 0.08 });
  const [base, setBase] = useState<BaseMap>("topo");
  const [mounted, setMounted] = useState(false);
  const fitScale = useRef(0.08);
  const viewRef = useRef(view);
  const followRef = useRef(follow);
  const onTapRef = useRef(onTap);
  const onUserMoveRef = useRef(onUserMove);
  const moved = useRef(false);
  onTapRef.current = onTap;
  onUserMoveRef.current = onUserMove;
  viewRef.current = view;
  followRef.current = follow;

  const drawn = useMemo(() => {
    return resort.segments.map((seg) => {
      const pts = seg.coords.map(([lon, lat]) => project(lon, lat));
      let best = 0;
      let at = 1;
      for (let i = 1; i < pts.length; i++) {
        const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        if (len > best) {
          best = len;
          at = i;
        }
      }
      const a = pts[Math.max(0, at - 1)];
      const b = pts[at] ?? a;
      let deg = Math.round(((-Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) * 100) / 100;
      if (deg > 90) deg -= 180;
      if (deg < -90) deg += 180;
      return {
        seg,
        d: pathOf(seg.coords),
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        worldLen: best,
        deg,
      };
    });
  }, []);

  const fitAll = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const seg of resort.segments) {
      for (const [lon, lat] of seg.coords) {
        const p = project(lon, lat);
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w < 80 || h < 80) return;
    const scale = Math.max(
      0.01,
      Math.min((w - 36) / Math.max(maxX - minX, 1), (h - 36) / Math.max(maxY - minY, 1)),
    );
    fitScale.current = scale;
    setView({ cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, scale });
  };

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const apply = () => setSize({ w: wrap.clientWidth, h: wrap.clientHeight });
    apply();
    fitAll();
    setMounted(true);
    const observer = new ResizeObserver(() => {
      apply();
      if (fitScale.current < 0.01) fitAll();
    });
    observer.observe(wrap);
    return () => observer.disconnect();
    // fit once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!follow || !fix || !Number.isFinite(fix.lon) || !Number.isFinite(fix.lat)) return;
    const p = project(fix.lon, fix.lat);
    setView((current) => {
      const floor = Math.max(fitScale.current, 0.02);
      const scale = Math.min(floor * 16, Math.max(current?.scale ?? floor, floor * 2.1));
      return { cx: p.x, cy: p.y, scale };
    });
  }, [follow, fix]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; cx: number; cy: number } | null = null;
    let pinch: { dist: number; scale: number; cx: number; cy: number; sx: number; sy: number } | null = null;
    let lastTap = 0;

    const local = (event: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top, w: rect.width, h: rect.height, cx: event.clientX, cy: event.clientY };
    };

    const onDown = (event: PointerEvent) => {
      if ((event.target as Element | null)?.closest("button")) return;
      wrap.setPointerCapture(event.pointerId);
      const p = local(event);
      pointers.set(event.pointerId, p);
      moved.current = false;
      if (pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        pinch = { dist, scale: viewRef.current.scale, cx: viewRef.current.cx, cy: viewRef.current.cy, sx: (a.x + b.x) / 2, sy: (a.y + b.y) / 2 };
        drag = null;
      } else {
        drag = { x: p.x, y: p.y, cx: viewRef.current.cx, cy: viewRef.current.cy };
      }
    };
    const onMove = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      const p = local(event);
      pointers.set(event.pointerId, p);
      if (pointers.size >= 2 && pinch) {
        const [a, b] = [...pointers.values()];
        const dist = Math.max(16, Math.hypot(a.x - b.x, a.y - b.y));
        const scale = Math.min(fitScale.current * 16, Math.max(fitScale.current * 0.7, pinch.scale * (dist / pinch.dist)));
        const worldX = pinch.cx + (pinch.sx - p.w / 2) / pinch.scale;
        const worldY = pinch.cy - (pinch.sy - p.h / 2) / pinch.scale;
        setView({
          scale,
          cx: worldX - (pinch.sx - p.w / 2) / scale,
          cy: worldY + (pinch.sy - p.h / 2) / scale,
        });
        moved.current = true;
        if (followRef.current) onUserMoveRef.current();
        return;
      }
      if (!drag) return;
      const dx = p.x - drag.x;
      const dy = p.y - drag.y;
      const originX = drag.cx;
      const originY = drag.cy;
      if (Math.hypot(dx, dy) > 6) {
        moved.current = true;
        if (followRef.current) onUserMoveRef.current();
      }
      setView((current) => ({
        cx: originX - dx / Math.max(current.scale, 0.0001),
        cy: originY + dy / Math.max(current.scale, 0.0001),
        scale: Math.max(current.scale, 0.0001),
      }));
    };
    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinch = null;
      const wasMoved = moved.current;
      if (pointers.size === 0) drag = null;
      if (wasMoved || event.type === "pointercancel") return;
      const now = Date.now();
      const p = local(event);
      if (now - lastTap < 280) {
        lastTap = 0;
        const worldX = viewRef.current.cx + (p.x - p.w / 2) / viewRef.current.scale;
        const worldY = viewRef.current.cy - (p.y - p.h / 2) / viewRef.current.scale;
        const scale = Math.min(fitScale.current * 16, viewRef.current.scale * 1.8);
        setView({
          scale,
          cx: worldX - (p.x - p.w / 2) / scale,
          cy: worldY + (p.y - p.h / 2) / scale,
        });
        return;
      }
      lastTap = now;
      const target = document.elementFromPoint(p.cx, p.cy);
      const peer = target?.closest("[data-peer]")?.getAttribute("data-peer");
      if (peer) {
        onTapRef.current({ type: "peer", peerId: peer });
        return;
      }
      const poi = target?.closest("[data-poi]")?.getAttribute("data-poi");
      if (poi) {
        onTapRef.current({ type: "poi", poiId: poi });
        return;
      }
      const segId = target?.closest("[data-seg]")?.getAttribute("data-seg");
      if (segId) {
        const worldX = viewRef.current.cx + (p.x - p.w / 2) / viewRef.current.scale;
        const worldY = viewRef.current.cy - (p.y - p.h / 2) / viewRef.current.scale;
        const lon = worldX / (111320 * Math.cos((44.186 * Math.PI) / 180)) + 7.155;
        const lat = worldY / 111320 + 44.186;
        onTapRef.current({ type: "segment", segId, lon, lat });
      }
    };
    wrap.addEventListener("pointerdown", onDown);
    wrap.addEventListener("pointermove", onMove);
    wrap.addEventListener("pointerup", onUp);
    wrap.addEventListener("pointercancel", onUp);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = wrap.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
      setView((current) => {
        const scale = Math.min(fitScale.current * 16, Math.max(fitScale.current * 0.7, current.scale * factor));
        const worldX = current.cx + (sx - rect.width / 2) / current.scale;
        const worldY = current.cy - (sy - rect.height / 2) / current.scale;
        return { scale, cx: worldX - (sx - rect.width / 2) / scale, cy: worldY + (sy - rect.height / 2) / scale };
      });
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      wrap.removeEventListener("pointerdown", onDown);
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerup", onUp);
      wrap.removeEventListener("pointercancel", onUp);
      wrap.removeEventListener("wheel", onWheel);
    };
  }, []);

  const zoom = view.scale / Math.max(fitScale.current, 0.0001);
  const labels = (() => {
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const toScreen = (x: number, y: number) => ({
      sx: size.w / 2 + (x - view.cx) * view.scale,
      sy: size.h / 2 - (y - view.cy) * view.scale,
    });
    return drawn
      .filter((item) => item.seg.kind !== "link" && item.seg.name && !item.seg.name.startsWith("Piste "))
      .sort((a, b) => b.seg.lengthM - a.seg.lengthM)
      .filter((item) => {
        const pix = item.worldLen * view.scale;
        const showLift = item.seg.kind === "lift" && (pix > 78 || zoom > 1.6);
        const showPiste = item.seg.kind === "piste" && ((zoom > 1.15 && item.seg.lengthM > 1400 && pix > 80) || (zoom > 2 && pix > 48));
        if (!showLift && !showPiste) return false;
        const text = item.seg.kind === "lift" ? item.seg.name : `${diffLabel(item.seg.difficulty)} ${item.seg.name}`;
        const s = toScreen(item.mid.x, item.mid.y);
        const w = text.length * 7.2;
        const h = 16;
        if (s.sx < 8 || s.sy < 8 || s.sx > size.w - 8 || s.sy > size.h - 8) return false;
        if (placed.some((box) => Math.abs(box.x - s.sx) < (box.w + w) / 2 && Math.abs(box.y - s.sy) < (box.h + h) / 2)) return false;
        placed.push({ x: s.sx, y: s.sy, w, h });
        return true;
      });
  })();
  const drawScale = Number.isFinite(view.scale) && view.scale > 0 ? view.scale : 0.08;
  const drawCx = Number.isFinite(view.cx) ? view.cx : 0;
  const drawCy = Number.isFinite(view.cy) ? view.cy : 0;
  const px = (n: number) => n / drawScale;
  const tiles = mounted ? collectTiles({ cx: drawCx, cy: drawCy, scale: drawScale }, size, base) : [];
  const me = fix && Number.isFinite(fix.lon) && Number.isFinite(fix.lat) ? project(fix.lon, fix.lat) : null;
  const routeD =
    routeLine && routeLine.length > 1
      ? routeLine
          .filter((c) => c && Number.isFinite(c[0]) && Number.isFinite(c[1]))
          .map((c, i) => {
            const p = project(c[0], c[1]);
            return `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          })
          .join(" ")
      : "";

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden bg-[#d5e2ea] touch-none">
      <div className="pointer-events-none absolute inset-0">
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={tile.url}
            alt=""
            draggable={false}
            className="absolute max-w-none select-none"
            style={{ left: tile.left, top: tile.top, width: tile.width, height: tile.height }}
          />
        ))}
      </div>
      <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label="Plan des pistes d'Isola 2000">
        <g transform={`translate(${size.w / 2} ${size.h / 2}) scale(${drawScale} ${-drawScale}) translate(${-drawCx} ${-drawCy})`}>
          {drawn
            .filter((item) => item.seg.kind === "link")
            .map((item) => (
              <path key={item.seg.id} d={item.d} fill="none" stroke={COLORS.muted} strokeOpacity={0.45} strokeWidth={px(1.5)} strokeDasharray={`${px(4)} ${px(6)}`} strokeLinecap="round" />
            ))}
          {drawn
            .filter((item) => item.seg.kind === "lift")
            .map((item) => (
              <g key={item.seg.id}>
                <path d={item.d} fill="none" stroke={COLORS.wash} strokeWidth={px(8)} strokeLinecap="round" />
                <path data-seg={item.seg.id} d={item.d} fill="none" stroke={COLORS.ink} strokeWidth={px(4)} strokeLinecap="round" strokeDasharray={`${px(8)} ${px(6)}`} className="cursor-pointer" />
              </g>
            ))}
          {drawn
            .filter((item) => item.seg.kind === "piste")
            .map((item) => {
              const active = match?.segId === item.seg.id || highlightIds.includes(item.seg.id);
              return (
                <g key={item.seg.id}>
                  <path d={item.d} fill="none" stroke={COLORS.wash} strokeWidth={px(active ? 12 : 8)} strokeLinecap="round" strokeLinejoin="round" />
                  <path
                    data-seg={item.seg.id}
                    d={item.d}
                    fill="none"
                    stroke={pisteStroke(item.seg.difficulty)}
                    strokeWidth={px(active ? 7 : 4.5)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="cursor-pointer"
                  />
                </g>
              );
            })}
          {routeD && (
            <path d={routeD} fill="none" stroke={COLORS.sun} strokeWidth={px(6)} strokeLinecap="round" strokeLinejoin="round" />
          )}
          {resort.pois.map((poi) => {
            const p = project(poi.lon, poi.lat);
            return (
              <g key={poi.id} data-poi={poi.id} className="cursor-pointer">
                {poi.kind === "peak" ? (
                  <path d={`M${p.x} ${p.y + px(7)} L${p.x + px(6)} ${p.y - px(5)} L${p.x - px(6)} ${p.y - px(5)} Z`} fill={COLORS.ink} />
                ) : (
                  <circle cx={p.x} cy={p.y} r={px(4)} fill={COLORS.ink} />
                )}
                {zoom > 2.2 && (
                  <text x={p.x + px(8)} y={p.y} fill={COLORS.ink} fontSize={px(11)} fontFamily="Outfit, sans-serif" transform={`translate(${p.x} ${p.y}) scale(1 -1) translate(${-p.x} ${-p.y})`}>
                    {poi.name}
                  </text>
                )}
              </g>
            );
          })}
          {labels.map((item) => {
            const text = item.seg.kind === "lift" ? item.seg.name : `${diffLabel(item.seg.difficulty)} ${item.seg.name}`;
            return (
              <text
                key={`l-${item.seg.id}`}
                x={item.mid.x}
                y={item.mid.y}
                fill={item.seg.kind === "lift" ? COLORS.ink : pisteStroke(item.seg.difficulty)}
                stroke={COLORS.wash}
                strokeWidth={px(3)}
                paintOrder="stroke"
                fontSize={px(13)}
                fontWeight={600}
                fontFamily="Outfit, sans-serif"
                textAnchor="middle"
                dominantBaseline="middle"
                transform={`rotate(${item.deg} ${item.mid.x} ${item.mid.y}) translate(${item.mid.x} ${item.mid.y}) scale(1 -1) translate(${-item.mid.x} ${-item.mid.y})`}
              >
                {text}
              </text>
            );
          })}
          {buddies.map((buddy) => {
            const p = project(buddy.lon, buddy.lat);
            const color = `var(${SKIER_VAR[buddy.colorIndex]})`;
            return (
              <g key={buddy.id} data-peer={buddy.id} className="cursor-pointer">
                <circle cx={p.x} cy={p.y} r={px(8)} fill={COLORS.wash} />
                <circle cx={p.x} cy={p.y} r={px(5.5)} fill={color} />
                <text x={p.x + px(12)} y={p.y} fill={COLORS.ink} stroke={COLORS.wash} strokeWidth={px(3)} paintOrder="stroke" fontSize={px(12)} fontWeight={600} fontFamily="Outfit, sans-serif" transform={`translate(${p.x} ${p.y}) scale(1 -1) translate(${-p.x} ${-p.y})`}>
                  {buddy.name}
                </text>
              </g>
            );
          })}
          {me && (
            <g>
              {fix?.accuracy != null && fix.accuracy > 3 && fix.accuracy < 120 && (
                <circle cx={me.x} cy={me.y} r={fix.accuracy} fill="rgba(46,140,180,0.18)" stroke={COLORS.glacier} strokeWidth={px(1.5)} />
              )}
              <circle cx={me.x} cy={me.y} r={px(9)} fill={COLORS.wash} />
              <circle cx={me.x} cy={me.y} r={px(5.5)} fill={meColor || COLORS.glacier} />
            </g>
          )}
        </g>
      </svg>
      {zoom < 1.25 && <p className="pointer-events-none absolute bottom-8 left-3 text-xs text-ink-soft">Zoome pour lire tous les noms</p>}
      <p className="pointer-events-none absolute bottom-2 left-3 max-w-[70%] text-[10px] leading-tight text-ink/80">
        {base === "topo" ? "Relief © OpenStreetMap, OpenTopoMap (CC BY-SA)" : "Satellite Copernicus / EOX (CC BY 4.0) · © OpenStreetMap"}
      </p>
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        <button type="button" className="flex size-11 items-center justify-center rounded-full bg-snow text-ink shadow-sm" onClick={() => setView((v) => ({ ...v, scale: Math.min(Math.max(fitScale.current, 0.02) * 16, v.scale * 1.4) }))} aria-label="Zoomer">
          <Plus className="size-5" />
        </button>
        <button type="button" className="flex size-11 items-center justify-center rounded-full bg-snow text-ink shadow-sm" onClick={() => setView((v) => ({ ...v, scale: Math.max(Math.max(fitScale.current, 0.02) * 0.7, v.scale / 1.4) }))} aria-label="Dézoomer">
          <Minus className="size-5" />
        </button>
        <button type="button" className="flex size-11 items-center justify-center rounded-full bg-snow text-ink shadow-sm" onClick={fitAll} aria-label="Voir tout le domaine">
          <span className="font-display text-lg leading-none">N</span>
        </button>
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-full bg-snow text-[10px] font-semibold tracking-wide text-ink shadow-sm"
          onClick={() => setBase((current) => (current === "topo" ? "sat" : "topo"))}
          aria-label={base === "topo" ? "Afficher le satellite" : "Afficher le relief"}
        >
          {base === "topo" ? "SAT" : "TOPO"}
        </button>
      </div>
    </div>
  );
}
