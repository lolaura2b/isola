import { LiftIcon } from "@/components/route-icons";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Flag,
  Gauge,
  MapPin,
  Mountain,
  Navigation,
  Ruler,
  Send,
  Users,
  X,
} from "lucide-react";
import { formatKm } from "@/lib/geo";
import { formatRideDuration, liftSpecFor } from "@/lib/lift-specs";
import {
  allSegmentIdsForItem,
  isFoodPoi,
  servedPistesOfLift,
} from "@/lib/domain-helpers";
import type { CatalogItem } from "@/lib/network";
import {
  groomingLabel,
  itemLiveStatus,
  type ResortStatusPayload,
} from "@/lib/resort-status-client";
import { StatusBadge, StatusDot } from "@/components/status-badge";
import { diffBarClass, diffLabel, liftLabel, poiLabel } from "@/lib/ski";

export type DetailSnapState = "collapsed" | "peek" | "expanded";

export function DetailSheet({
  item,
  inSession,
  onClose,
  onRouteTo,
  onStartFrom,
  onSelectItem,
  onPingHere,
  onSnapChange,
  resortStatus,
}: {
  item: CatalogItem;
  inSession: boolean;
  onClose: () => void;
  onRouteTo: (item: CatalogItem) => void;
  onStartFrom?: (item: CatalogItem) => void;
  onSelectItem: (item: CatalogItem) => void;
  onPingHere?: (item: CatalogItem) => void;
  onSnapChange?: (snap: DetailSnapState) => void;
  resortStatus?: ResortStatusPayload | null;
}) {
  const [snap, setSnap] = useState<DetailSnapState>("peek");
  const [dragDeltaY, setDragDeltaY] = useState(0);
  const dragStartY = useRef<number | null>(null);
  const didDrag = useRef(false);

  // Reset to compact peek whenever a new item is selected so the map stays ~62% visible
  useEffect(() => {
    setSnap("peek");
    setDragDeltaY(0);
    onSnapChange?.("peek");
  }, [item.id, onSnapChange]);

  const updateSnap = (next: DetailSnapState) => {
    setSnap(next);
    onSnapChange?.(next);
  };

  const allSegIds = allSegmentIdsForItem(item);
  const spec = item.kind === "lift" ? liftSpecFor(allSegIds) : null;
  const served = item.kind === "lift" ? servedPistesOfLift(allSegIds) : [];
  const verticalM =
    spec?.verticalM ??
    (item.top > item.base ? Math.round(item.top - item.base) : null);
  const lengthM = spec?.lengthM ?? (item.lengthM > 0 ? Math.round(item.lengthM) : null);
  const baseEle = spec?.baseEleM ?? (item.base > 0 ? Math.round(item.base) : null);
  const topEle = spec?.topEleM ?? (item.top > 0 ? Math.round(item.top) : null);
  const isFood = isFoodPoi(item);
  const live =
    item.kind === "poi" || !resortStatus
      ? null
      : itemLiveStatus(item, resortStatus.segments);
  const liveGrooming = live?.info ? groomingLabel(live.info.grooming) : null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Don't hijack taps on interactive controls inside the header
    if (e.target instanceof Element && e.target.closest("button, input, textarea, a")) return;
    dragStartY.current = e.clientY;
    didDrag.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartY.current === null) return;
    const dy = e.clientY - dragStartY.current;
    if (Math.abs(dy) > 6) didDrag.current = true;
    setDragDeltaY(Math.max(-220, Math.min(240, dy)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartY.current === null) return;
    const dy = e.clientY - dragStartY.current;
    dragStartY.current = null;
    setDragDeltaY(0);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (dy < -36) {
      // Swipe up
      updateSnap(snap === "collapsed" ? "peek" : "expanded");
    } else if (dy > 36) {
      // Swipe down
      if (snap === "collapsed") {
        onClose();
      } else {
        updateSnap(snap === "expanded" ? "peek" : "collapsed");
      }
    } else if (!didDrag.current) {
      // Tap on handle area toggles between peek & expanded (or collapsed -> peek)
      updateSnap(snap === "expanded" ? "peek" : snap === "collapsed" ? "peek" : "expanded");
    }
  };

  const cycleSnap = () => {
    updateSnap(snap === "expanded" ? "peek" : snap === "collapsed" ? "peek" : "expanded");
  };

  const heightClass =
    snap === "collapsed"
      ? "max-h-[76px]"
      : snap === "peek"
        ? "max-h-[37dvh]"
        : "max-h-[min(82dvh,calc(100dvh_-_var(--fn-space,_60px)_-_144px_-_env(safe-area-inset-top)))]";

  return (
    <div
      style={{
        transform: dragDeltaY !== 0 ? `translateY(${Math.round(dragDeltaY * 0.6)}px)` : undefined,
      }}
      className={`pointer-events-auto mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#d9e5f2] bg-white/98 text-[#0b1f3a] shadow-[0_-12px_36px_rgba(11,31,58,0.18)] backdrop-blur-md transition-[max-height] duration-200 ease-out ${heightClass}`}
    >
      {/* Draggable Handle + Compact Header */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: "none" }}
        className="shrink-0 cursor-grab select-none px-4 pt-2.5 pb-2 active:cursor-grabbing"
      >
        <div className="mx-auto mb-2 h-1.5 w-11 rounded-full bg-[#cbd9e8]" />

        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {item.kind === "piste" && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${diffBarClass(item.difficulty)}`}
                >
                  {diffLabel(item.difficulty)}
                </span>
              )}
              {item.kind === "lift" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0b1f3a] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  <LiftIcon aerialway={item.aerialway} className="size-3.5 text-[#7dd3fc]" />
                  {spec?.shortCode ?? liftLabel(item.aerialway)}
                </span>
              )}
              {item.kind === "poi" && (
                <span className="inline-flex items-center rounded-full bg-[#fff1eb] px-2.5 py-0.5 text-[11px] font-bold text-[#ff5a1f]">
                  {poiLabel(item.poiKind)}
                </span>
              )}
              {spec?.sector && (
                <span className="rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[11px] font-semibold text-[#0369a1]">
                  {spec.sector}
                </span>
              )}
              {live && <StatusBadge status={live.status} />}
              {allSegIds.length > 1 && (
                <span className="rounded-full bg-[#f4f8fc] px-2 py-0.5 text-[10px] font-semibold text-[#475b74]">
                  {allSegIds.length} tronçons
                </span>
              )}
            </div>

            <div className="mt-1 flex items-baseline gap-2">
              <h2 className="truncate font-display text-xl font-bold tracking-tight text-[#0b1f3a]">
                {item.name}
              </h2>
              {snap !== "expanded" && (verticalM != null || lengthM != null) && (
                <span className="shrink-0 text-xs font-semibold text-[#475b74]">
                  {[
                    verticalM != null ? `${verticalM} m ${item.kind === "piste" ? "D−" : "D+"}` : null,
                    lengthM != null ? formatKm(lengthM) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={cycleSnap}
              aria-label={snap === "expanded" ? "Réduire la fiche" : "Agrandir la fiche"}
              className="flex size-8 items-center justify-center rounded-full bg-[#f4f8fc] text-[#0b1f3a] transition hover:bg-[#e0f2fe] active:scale-95"
            >
              {snap === "expanded" ? (
                <ChevronDown className="size-4" />
              ) : (
                <ChevronUp className="size-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fiche"
              className="flex size-8 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74] transition hover:bg-slate-200 active:scale-95"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Body (hidden when collapsed to slim pill) */}
      {snap !== "collapsed" && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {/* Primary Action Buttons right in peek mode so user can act immediately */}
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onRouteTo(item)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0b1f3a] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98]"
            >
              <Navigation className="size-3.5 text-[#38bdf8]" />
              Itinéraire vers ici
            </button>

            {onStartFrom && (
              <button
                type="button"
                onClick={() => onStartFrom(item)}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#bae6fd] bg-[#e0f2fe] px-3 py-2.5 text-xs font-bold text-[#0369a1] transition active:scale-[0.98]"
              >
                <Flag className="size-3.5" />
                Partir d&apos;ici
              </button>
            )}

            {inSession && onPingHere && (isFood || item.kind === "poi") && (
              <button
                type="button"
                onClick={() => onPingHere(item)}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#ff5a1f]/30 bg-[#fff1eb] px-3 py-2.5 text-xs font-bold text-[#ff5a1f] transition active:scale-[0.98]"
              >
                {isFood ? <MapPin className="size-3.5" /> : <Send className="size-3.5" />}
                Pinger
              </button>
            )}
          </div>

          {live && (live.info?.hours || live.info?.message || liveGrooming || resortStatus?.stale) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {live.info?.hours && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#f4f8fc] px-2 py-0.5 text-[#475b74]">
                  <Clock className="size-3 text-[#0ea5e9]" />
                  {live.info.hours}
                </span>
              )}
              {liveGrooming && (
                <span className="rounded-full bg-[#f4f8fc] px-2 py-0.5 text-[#475b74]">{liveGrooming}</span>
              )}
              {live.info?.message && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fef3c7] px-2 py-0.5 font-bold text-[#b45309]">
                  <span aria-hidden>⚠️</span>
                  {live.info.message}
                </span>
              )}
              {resortStatus?.stale && (
                <span className="text-[10px] font-medium text-[#94a3b8]">Dernier état connu</span>
              )}
            </div>
          )}

          {/* Hint bar in peek mode to expand full specs */}
          {snap === "peek" && (
            <button
              type="button"
              onClick={() => updateSnap("expanded")}
              className="mt-2.5 flex w-full items-center justify-center gap-1 rounded-xl bg-[#f4f8fc] py-1.5 text-[11px] font-semibold text-[#475b74] transition hover:bg-[#e0f2fe] hover:text-[#0369a1]"
            >
              <ChevronUp className="size-3.5" />
              Glisser vers le haut pour les infos détaillées
              {served.length > 0 ? ` et ${served.length} pistes desservies` : ""}
            </button>
          )}

          {/* Full Technical Specs & Served Pistes (visible when expanded, or scrollable) */}
          {snap === "expanded" && (
            <div className="mt-3 space-y-3">
              {spec && (
                <p className="text-xs font-medium text-[#475b74]">
                  {spec.typeLabel}
                  {spec.seatsLabel ? ` · ${spec.seatsLabel}` : ""}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {verticalM != null && (
                  <StatChip
                    icon={<ArrowUpDown className="size-3.5 text-[#0ea5e9]" />}
                    label="Dénivelé"
                    value={`${verticalM} m`}
                  />
                )}
                {baseEle != null && topEle != null && topEle > baseEle ? (
                  <StatChip
                    icon={<Mountain className="size-3.5 text-[#0ea5e9]" />}
                    label="Altitudes"
                    value={item.kind === "piste" ? `${topEle} → ${baseEle} m` : `${baseEle} → ${topEle} m`}
                  />
                ) : baseEle != null ? (
                  <StatChip
                    icon={<Mountain className="size-3.5 text-[#0ea5e9]" />}
                    label="Altitude"
                    value={`${baseEle} m`}
                  />
                ) : null}
                {lengthM != null && (
                  <StatChip
                    icon={<Ruler className="size-3.5 text-[#0ea5e9]" />}
                    label="Longueur"
                    value={formatKm(lengthM)}
                  />
                )}
                {spec?.durationSec != null && (
                  <StatChip
                    icon={<Clock className="size-3.5 text-[#0ea5e9]" />}
                    label="Montée"
                    value={formatRideDuration(spec.durationSec)}
                  />
                )}
                {spec?.speedMps != null && (
                  <StatChip
                    icon={<Gauge className="size-3.5 text-[#0ea5e9]" />}
                    label="Vitesse"
                    value={`${spec.speedMps.toFixed(1).replace(".", ",")} m/s`}
                  />
                )}
                {spec?.capacityPerHour != null && (
                  <StatChip
                    icon={<Users className="size-3.5 text-[#0ea5e9]" />}
                    label="Débit"
                    value={`${spec.capacityPerHour.toLocaleString("fr-FR")} p/h`}
                  />
                )}
              </div>

              {spec && (spec.manufacturer || spec.year) && (
                <div className="flex items-center justify-between text-[11px] text-[#64748b]">
                  <span>
                    {[spec.manufacturer, spec.year ? `Mis en service ${spec.year}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="text-[#94a3b8]">Fiche {spec.source}</span>
                </div>
              )}

              {served.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a]">
                    <Compass className="size-3.5 text-[#0ea5e9]" />
                    <span>Pistes desservies ({served.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {served.map(({ item: piste }) => (
                      <button
                        key={piste.id}
                        type="button"
                        onClick={() => onSelectItem(piste)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#d9e5f2] bg-[#f4f8fc] px-2.5 py-1 text-xs font-semibold text-[#0b1f3a] transition hover:border-[#0ea5e9] hover:bg-[#e0f2fe] active:scale-95"
                      >
                        <span className={`size-2 rounded-full ${diffBarClass(piste.difficulty)}`} />
                        {piste.name}
                        {resortStatus && (
                          <StatusDot status={itemLiveStatus(piste, resortStatus.segments).status} className="size-2" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatChip({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-[#d9e5f2] bg-[#f4f8fc] px-3 py-2">
      <div className="flex items-center gap-1 text-[11px] font-medium text-[#64748b]">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-0.5 text-sm font-bold text-[#0b1f3a]">{value}</div>
    </div>
  );
}
