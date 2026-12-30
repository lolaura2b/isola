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
  Ban,
} from "lucide-react";
import { isFoodPoi, searchCatalogItems } from "@/lib/domain-helpers";
import { formatDuration, formatKm } from "@/lib/geo";
import { liftSpecFor } from "@/lib/lift-specs";
import { LiftIcon, RouteStepIcon } from "@/components/route-icons";
import {
  arrivalOf,
  departureOf,
  type CatalogItem,
  type RouteLeg,
  type RoutePlan,
  type RouteStep,
  type SkierLevel,
} from "@/lib/network";
import { diffBarClass, diffLabel, liftLabel } from "@/lib/ski";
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

export type AvoidedStep = { key: string; name: string; kind: "piste" | "lift" };

/** Vertical gain (+) for lifts / loss (−) for pistes, for the portion actually traversed. */
function verticalOf(step: RouteStep): number | null {
  const v = Math.round(step.verticalM);
  return v >= 10 ? v : null;
}

function liftTypeText(step: RouteStep): string {
  const label = liftLabel(step.aerialway);
  const spec = liftSpecFor([step.segId]);
  if (step.aerialway === "chair_lift" && spec?.seats) return `${label} ${spec.seats} pl.`;
  return label;
}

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
  avoided = [],
  onAvoidStep,
  onUnavoidStep,
  onClearAvoided,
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
  avoided?: AvoidedStep[];
  onAvoidStep?: (step: RouteStep) => void;
  onUnavoidStep?: (key: string) => void;
  onClearAvoided?: () => void;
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
  const hasLiveBulletin = !!resortStatus && Object.keys(resortStatus.segments).length > 0;
  const unknownSteps = hasLiveBulletin
    ? legSteps.filter((s) => stepStatus(s.segId) === "unknown")
    : [];
  const blockedByClosures = !!plan && !plan.ok && plan.blockedByClosures === true;
  const blockedByAvoided = !!plan && !plan.ok && plan.blockedByAvoided === true;

  const avoidedChips =
    avoided.length > 0 ? (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-[#64748b]">Sans :</span>
        {avoided.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={() => onUnavoidStep?.(a.key)}
            aria-label={`Réautoriser ${a.name}`}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-bold text-[#b91c1c] transition active:scale-[0.97]"
          >
            <span className="max-w-[150px] truncate">{a.name}</span>
            <X className="size-3.5 shrink-0" />
          </button>
        ))}
        {avoided.length > 1 && onClearAvoided && (
          <button
            type="button"
            onClick={onClearAvoided}
            className="min-h-8 rounded-full px-2 py-1 text-[11px] font-bold text-[#0369a1] underline-offset-2 hover:underline"
          >
            Tout réautoriser
          </button>
        )}
      </div>
    ) : null;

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
            {end
              ? `Itinéraire → ${end.kind === "gps" && !gpsAvailable ? "Front de Neige" : end.label}`
              : "Calculer un itinéraire"}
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
                  {end
                    ? end.kind === "gps"
                      ? gpsAvailable
                        ? "Ma position GPS"
                        : "Front de Neige (GPS inactif)"
                      : end.label
                    : "Choisir un resto, une remontée ou piste…"}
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
                        <span className="flex shrink-0 items-center gap-1 rounded bg-[#0b1f3a] px-1 py-0.5 text-[9px] font-bold text-white">
                          <LiftIcon aerialway={item.aerialway} className="size-3.5 text-[#7dd3fc]" />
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

              {avoidedChips && <div className="mt-1.5">{avoidedChips}</div>}

              {minimized && legSteps.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {legSteps.slice(0, 7).map((step, i) => {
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
                        <RouteStepIcon
                          kind={step.kind}
                          aerialway={step.aerialway}
                          difficulty={step.difficulty}
                          className={`size-3.5 ${step.kind === "lift" ? "text-[#0369a1]" : ""}`}
                        />
                        {step.name}
                      </span>
                    );
                  })}
                </div>
              )}

              {!minimized && legSteps.length > 0 && (
                <ol className="mt-1.5 max-h-[40dvh] space-y-1 overflow-y-auto pr-0.5">
                  {legSteps.map((step, i) => {
                    const st = stepStatus(step.segId);
                    const isLift = step.kind === "lift";
                    const vertical = verticalOf(step);
                    const closedStep = st === "closed";
                    return (
                      <li
                        key={`${step.segId}-${i}`}
                        className={`flex items-center gap-2 rounded-xl border px-2 py-1 ${
                          closedStep
                            ? "border-[#fecaca] bg-[#fef2f2]"
                            : isLift
                              ? "border-[#cfe6fb] bg-[#f0f7ff]"
                              : "border-[#e3ebf4] bg-white"
                        }`}
                      >
                        <span
                          className={`flex size-8 shrink-0 items-center justify-center rounded-xl ${
                            isLift ? "bg-[#0b1f3a] text-[#7dd3fc]" : "bg-[#f4f8fc]"
                          }`}
                        >
                          <RouteStepIcon
                            kind={step.kind}
                            aerialway={step.aerialway}
                            difficulty={step.difficulty}
                            className="size-6"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide">
                            {isLift ? (
                              <span className="text-[#0369a1]">↗ Remontée · {liftTypeText(step)}</span>
                            ) : (
                              <span className="flex items-center gap-1 text-[#475b74]">
                                <span className={`size-2 rounded-full ${diffBarClass(step.difficulty)}`} />
                                ↘ Piste {diffLabel(step.difficulty).toLowerCase()}
                              </span>
                            )}
                          </span>
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-[13px] font-bold text-[#0b1f3a]">{step.name}</span>
                            {hasLiveBulletin && st !== "open" && (
                              <StatusBadge
                                status={st}
                                size="sm"
                                label={st === "unknown" ? "Statut inconnu" : undefined}
                              />
                            )}
                          </span>
                          <span className="block text-[11px] font-semibold text-[#64748b]">
                            {formatKm(step.lengthM)}
                            {vertical != null && (
                              <>
                                {" · "}
                                <span className={isLift ? "text-[#0369a1]" : "text-[#475b74]"}>
                                  {isLift ? "+" : "−"}
                                  {vertical} m
                                </span>
                              </>
                            )}
                          </span>
                        </span>
                        {onAvoidStep && (
                          <button
                            type="button"
                            onClick={() => onAvoidStep(step)}
                            aria-label={`Éviter ${step.name}`}
                            className="flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-[#d9e5f2] bg-white px-2.5 py-1 text-[11px] font-bold text-[#475b74] transition hover:border-[#fca5a5] hover:text-[#b91c1c] active:scale-[0.96]"
                          >
                            <Ban className="size-3.5" />
                            Éviter
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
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
              {unknownSteps.length > 0 && (
                <p className="mt-1.5 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-2 py-1 text-[11px] font-semibold text-[#475b74]">
                  {(() => {
                    const names = [...new Set(unknownSteps.map((s) => s.name))];
                    return names.length <= 3
                      ? `Statut inconnu : ${names.join(", ")}`
                      : `Statut inconnu sur ${names.length} étapes`;
                  })()}
                </p>
              )}
            </>
          ) : blockedByClosures ? (
            <div className="space-y-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-2.5 py-2">
              {avoidedChips}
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
          ) : blockedByAvoided ? (
            <div className="space-y-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-2.5 py-2">
              {avoidedChips}
              <p className="text-xs font-semibold text-[#b91c1c]">{!plan.ok ? plan.reason : ""}</p>
              {onClearAvoided && (
                <button
                  type="button"
                  onClick={onClearAvoided}
                  className="w-full rounded-xl bg-[#0b1f3a] px-3 py-2 text-xs font-bold text-white transition active:scale-[0.98]"
                >
                  Tout réautoriser
                </button>
              )}
            </div>
          ) : (
            <>
              {avoidedChips && <div className="mb-1.5">{avoidedChips}</div>}
              <p className="rounded-xl bg-[#fff1eb] px-2.5 py-1.5 text-xs font-semibold text-[#c2410c]">
                {!plan.ok ? plan.reason : ""}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
