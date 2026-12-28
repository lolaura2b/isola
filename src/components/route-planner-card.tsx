import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  LocateFixed,
  Mountain,
  Navigation,
  Search,
  Utensils,
  X,
} from "lucide-react";
import { isFoodPoi, searchCatalogItems } from "@/lib/domain-helpers";
import { formatDuration, formatKm } from "@/lib/geo";
import { liftSpecFor } from "@/lib/lift-specs";
import {
  arrivalOf,
  departureOf,
  type CatalogItem,
  type RouteLeg,
  type RoutePlan,
  type SkierLevel,
} from "@/lib/network";
import { diffBarClass } from "@/lib/ski";
import {
  itemLiveStatus,
  STATUS_LABEL,
  type LiveStatusOrUnknown,
  type ResortStatusPayload,
} from "@/lib/resort-status-client";
import { StatusBadge, StatusDot } from "@/components/status-badge";

export type RouteEndpoint =
  | { kind: "gps"; label: string }
  | { kind: "point"; lon: number; lat: number; label: string; itemId?: string };

const LEVEL_OPTIONS: { id: SkierLevel; label: string }[] = [
  { id: "all", label: "Tous niveaux" },
  { id: "no_black", label: "Sans noires" },
  { id: "easy", label: "Vertes & Bleues" },
];

export function RoutePlannerCard({
  start,
  end,
  level,
  gpsAvailable,
  plan,
  activeLeg,
  useAltRoute,
  onStartChange,
  onEndChange,
  onSwap,
  onLevelChange,
  onToggleAlt,
  onClose,
  resortStatus,
  avoidClosed = true,
  hasClosures = false,
  onToggleAvoidClosed,
  onIncludeClosed,
}: {
  start: RouteEndpoint;
  end: RouteEndpoint | null;
  level: SkierLevel;
  gpsAvailable: boolean;
  plan: RoutePlan | null;
  activeLeg: RouteLeg | null;
  useAltRoute: boolean;
  onStartChange: (ep: RouteEndpoint) => void;
  onEndChange: (ep: RouteEndpoint | null) => void;
  onSwap: () => void;
  onLevelChange: (level: SkierLevel) => void;
  onToggleAlt: () => void;
  onClose: () => void;
  resortStatus?: ResortStatusPayload | null;
  avoidClosed?: boolean;
  hasClosures?: boolean;
  onToggleAvoidClosed?: () => void;
  onIncludeClosed?: () => void;
}) {
  const [editing, setEditing] = useState<"start" | "end" | null>(end ? null : "end");
  const [query, setQuery] = useState("");
  const [minimized, setMinimized] = useState(false);

  const stepStatus = (segId: string): LiveStatusOrUnknown =>
    resortStatus?.segments[segId]?.status ?? "unknown";
  const legSteps = plan?.ok && activeLeg ? activeLeg.steps.filter((s) => s.kind !== "link") : [];
  const closedSteps = legSteps.filter((s) => stepStatus(s.segId) === "closed");
  const cautionSteps = legSteps.filter((s) => {
    const st = stepStatus(s.segId);
    return st === "scheduled" || st === "delayed";
  });
  const blockedByClosures = !!plan && !plan.ok && plan.blockedByClosures === true;

  const results = useMemo(() => {
    const q = query.trim();
    return searchCatalogItems(q, "all").slice(0, 8);
  }, [query]);

  const pickCatalogItem = (item: CatalogItem) => {
    if (editing === "start") {
      const pt = departureOf(item);
      onStartChange({ kind: "point", lon: pt.lon, lat: pt.lat, label: item.name, itemId: item.id });
    } else if (editing === "end") {
      const pt = arrivalOf(item);
      onEndChange({ kind: "point", lon: pt.lon, lat: pt.lat, label: item.name, itemId: item.id });
    }
    setEditing(null);
    setQuery("");
  };

  return (
    <div className="pointer-events-auto rounded-2xl border border-[#d9e5f2] bg-white/98 p-3 text-[#0b1f3a] shadow-[0_12px_32px_rgba(11,31,58,0.16)] backdrop-blur-md">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#0b1f3a] text-[#38bdf8]">
            <Navigation className="size-3.5" />
          </span>
          <span className="truncate text-xs font-bold text-[#0b1f3a]">
            {end ? `Itinéraire → ${end.label}` : "Calculer un itinéraire"}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? "Déplier l'itinéraire" : "Réduire l'itinéraire"}
            className="flex size-7 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74] hover:bg-[#e0f2fe]"
          >
            {minimized ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'itinéraire"
            className="flex size-7 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74] hover:bg-slate-200"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Start / End Inputs + Swap + Level Filter */}
      {!minimized && (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              {/* Départ */}
              <button
                type="button"
                onClick={() => {
                  setEditing((cur) => (cur === "start" ? null : "start"));
                  setQuery("");
                }}
                className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition ${
                  editing === "start"
                    ? "border-[#0ea5e9] bg-[#e0f2fe]/60"
                    : "border-[#d9e5f2] bg-[#f4f8fc] hover:border-[#0ea5e9]/60"
                }`}
              >
                <span className="size-2 shrink-0 rounded-full bg-[#0ea5e9]" />
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#64748b]">
                  Départ
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold text-[#0b1f3a]">
                  {start.kind === "gps"
                    ? gpsAvailable
                      ? "Ma position GPS"
                      : "Front de Neige (GPS inactif)"
                    : start.label}
                </span>
              </button>

              {/* Arrivée */}
              <button
                type="button"
                onClick={() => {
                  setEditing((cur) => (cur === "end" ? null : "end"));
                  setQuery("");
                }}
                className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition ${
                  editing === "end"
                    ? "border-[#ff5a1f] bg-[#fff1eb]/60"
                    : "border-[#d9e5f2] bg-[#f4f8fc] hover:border-[#ff5a1f]/60"
                }`}
              >
                <span className="size-2 shrink-0 rounded-full bg-[#ff5a1f]" />
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#64748b]">
                  Arrivée
                </span>
                <span
                  className={`min-w-0 flex-1 truncate font-semibold ${
                    end ? "text-[#0b1f3a]" : "text-[#94a3b8]"
                  }`}
                >
                  {end ? end.label : "Choisir un resto, une remontée ou piste…"}
                </span>
              </button>
            </div>

            {/* Swap Button */}
            <button
              type="button"
              onClick={onSwap}
              disabled={!end}
              title="Inverser départ et arrivée"
              aria-label="Inverser départ et arrivée"
              className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#d9e5f2] bg-[#f4f8fc] text-[#0b1f3a] transition hover:border-[#0ea5e9] hover:bg-[#e0f2fe] disabled:opacity-40"
            >
              <ArrowUpDown className="size-4" />
            </button>
          </div>

          {/* Searchable Picker Dropdown */}
          {editing && (
            <div className="rounded-xl border border-[#bae6fd] bg-white p-2 shadow-inner">
              <div className="flex items-center gap-1.5 rounded-lg border border-[#d9e5f2] bg-[#f4f8fc] px-2.5 py-1.5">
                <Search className="size-3.5 text-[#64748b]" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    editing === "start"
                      ? "Chercher un point de départ (resto, remontée, piste)…"
                      : "Chercher une destination…"
                  }
                  className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#0b1f3a] placeholder:text-[#94a3b8] outline-none"
                />
              </div>

              <div className="mt-1.5 max-h-44 space-y-0.5 overflow-y-auto">
                {editing === "start" && (
                  <button
                    type="button"
                    onClick={() => {
                      onStartChange({ kind: "gps", label: "Ma position GPS" });
                      setEditing(null);
                      setQuery("");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-[#0369a1] hover:bg-[#e0f2fe]"
                  >
                    <LocateFixed className="size-3.5 shrink-0 text-[#0ea5e9]" />
                    <span>Ma position GPS {gpsAvailable ? "(en direct)" : "(ou Front de Neige)"}</span>
                  </button>
                )}

                {results.map((item) => {
                  const spec = item.kind === "lift" ? liftSpecFor(item.segIds) : null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => pickCatalogItem(item)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[#f4f8fc]"
                    >
                      {item.kind === "piste" && (
                        <span className={`size-2.5 shrink-0 rounded-full ${diffBarClass(item.difficulty)}`} />
                      )}
                      {item.kind === "lift" && (
                        <span className="shrink-0 rounded bg-[#0b1f3a] px-1 py-0.5 text-[9px] font-bold text-white">
                          {spec?.shortCode ?? "RM"}
                        </span>
                      )}
                      {item.kind === "poi" && (
                        <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-[#fff1eb] text-[#ff5a1f]">
                          {isFoodPoi(item) ? (
                            <Utensils className="size-2.5" />
                          ) : (
                            <Mountain className="size-2.5" />
                          )}
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate font-semibold text-[#0b1f3a]">
                        {item.name}
                      </span>
                      {resortStatus && item.kind !== "poi" && (
                        <StatusDot status={itemLiveStatus(item, resortStatus.segments).status} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Avoid closed lifts / pistes toggle (live official status) */}
          {onToggleAvoidClosed && (hasClosures || !avoidClosed) && (
            <button
              type="button"
              role="switch"
              aria-checked={avoidClosed}
              onClick={onToggleAvoidClosed}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#d9e5f2] bg-[#f4f8fc] px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0b1f3a] transition hover:border-[#0ea5e9]/60"
            >
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#dc2626]" />
                Éviter pistes/remontées fermées
              </span>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                  avoidClosed ? "bg-[#16a34a]" : "bg-[#cbd5e1]"
                }`}
              >
                <span
                  className={`inline-block size-4 rounded-full bg-white shadow transition ${
                    avoidClosed ? "translate-x-[18px]" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>
          )}

          {/* Skier Level Filter Pills */}
          <div className="flex items-center gap-1">
            {LEVEL_OPTIONS.map((opt) => {
              const active = level === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onLevelChange(opt.id)}
                  className={`flex-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? "bg-[#0b1f3a] text-white shadow-sm"
                      : "bg-[#f4f8fc] text-[#475b74] hover:bg-[#e0f2fe] hover:text-[#0369a1]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Computed Route Result */}
      {end && plan && (
        <div className="mt-2.5 border-t border-[#e8f0f7] pt-2">
          {plan.ok && activeLeg ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0b1f3a]">
                  <span className="text-[#0ea5e9]">{formatDuration(activeLeg.seconds)}</span>
                  {" · "}
                  {formatKm(activeLeg.distanceM)}
                  {" · "}
                  {activeLeg.steps.filter((s) => s.kind !== "link").length} étapes
                </p>
                {plan.alt && (
                  <button
                    type="button"
                    onClick={onToggleAlt}
                    className="rounded-full border border-[#0ea5e9]/40 bg-[#e0f2fe] px-2.5 py-0.5 text-[11px] font-bold text-[#0369a1]"
                  >
                    {useAltRoute ? "Trajet principal" : "Variante"}
                  </button>
                )}
              </div>

              {activeLeg.steps.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {activeLeg.steps
                    .filter((s) => s.kind !== "link")
                    .slice(0, 7)
                    .map((step, i) => {
                      const st = stepStatus(step.segId);
                      return (
                        <span
                          key={`${step.segId}-${i}`}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            st === "closed"
                              ? "border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                              : "bg-[#f4f8fc] text-[#0b1f3a]"
                          }`}
                        >
                          {step.kind === "piste" ? (
                            <span className={`size-2 rounded-full ${diffBarClass(step.difficulty)}`} />
                          ) : (
                            <span className="text-[10px]">🚡</span>
                          )}
                          {step.name}
                          {resortStatus && st !== "unknown" && st !== "open" && (
                            <StatusBadge status={st} size="sm" />
                          )}
                        </span>
                      );
                    })}
                </div>
              )}

              {closedSteps.length > 0 && (
                <p className="mt-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-2 py-1 text-[11px] font-semibold text-[#b91c1c]">
                  ⚠️ Itinéraire incluant {closedSteps.length} tronçon{closedSteps.length > 1 ? "s" : ""} fermé
                  {closedSteps.length > 1 ? "s" : ""} : {[...new Set(closedSteps.map((s) => s.name))].join(", ")}
                </p>
              )}
              {cautionSteps.length > 0 && (
                <p className="mt-1.5 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-2 py-1 text-[11px] font-semibold text-[#b45309]">
                  Attention : {[...new Set(cautionSteps.map((s) => `${s.name} (${STATUS_LABEL[stepStatus(s.segId)].toLowerCase()})`))].join(", ")}
                </p>
              )}
            </>
          ) : blockedByClosures ? (
            <div className="space-y-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-2.5 py-2">
              <p className="text-xs font-semibold text-[#b91c1c]">{!plan.ok ? plan.reason : ""}</p>
              {onIncludeClosed && (
                <button
                  type="button"
                  onClick={onIncludeClosed}
                  className="w-full rounded-xl bg-[#0b1f3a] px-3 py-2 text-xs font-bold text-white transition active:scale-[0.98]"
                >
                  Inclure les fermées
                </button>
              )}
            </div>
          ) : (
            <p className="rounded-xl bg-[#fff1eb] px-2.5 py-1.5 text-xs font-semibold text-[#c2410c]">
              {!plan.ok ? plan.reason : ""}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
