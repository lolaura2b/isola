import { useEffect, useRef, useState, type ReactNode } from "react";
import { CableCar, CloudSun, MountainSnow, RefreshCw, Snowflake, TriangleAlert, Wind } from "lucide-react";
import { bulletinTimeLabel, domainOpenCounts } from "@/lib/domain-status";
import type { DomainFilter } from "@/lib/domain-helpers";
import type { OpenCount, PisteColor } from "@/lib/lumiplan-status";
import type { ResortStatusPayload } from "@/lib/resort-status-client";

type Props = {
  status: ResortStatusPayload | null;
  onRefresh?: () => void;
  refreshing?: boolean;
  filter: DomainFilter;
  color: PisteColor | null;
  onColor: (color: PisteColor) => void;
  onFilter: (filter: "lift" | "piste") => void;
};

const AVALANCHE: Record<string, { label: string; cls: string }> = {
  "1": { label: "Faible", cls: "text-green-700" },
  "2": { label: "Limité", cls: "text-yellow-700" },
  "3": { label: "Marqué", cls: "text-orange-700" },
  "4": { label: "Fort", cls: "text-red-700" },
  "5": { label: "Très fort", cls: "text-red-800" },
};

function Ring({
  count,
  color,
  available,
  icon,
}: {
  count: OpenCount;
  color: string;
  available: boolean;
  icon?: ReactNode;
}) {
  const r = 21;
  const circumference = 2 * Math.PI * r;
  const ratio =
    available && count.total > 0 ? Math.max(0, Math.min(1, count.open / count.total)) : 0;
  return (
    <span className="relative flex size-12 shrink-0 items-center justify-center">
      <svg viewBox="0 0 50 50" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="25" cy="25" r={r} fill="none" stroke="#e2e8f0" strokeWidth="4" />
        {ratio > 0 && (
          <circle
            cx="25"
            cy="25"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="4"
            strokeLinecap={ratio >= 1 ? "butt" : "round"}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - ratio)}
          />
        )}
      </svg>
      <span className="relative flex flex-col items-center text-[12px] leading-none font-bold tracking-tight text-[#0b1f3a] tabular-nums">
        {icon}
        <span>
          {available ? count.open : "–"}
          <span className="text-[10px] font-semibold text-slate-500">/{count.total}</span>
        </span>
      </span>
    </span>
  );
}

const WIND_SHORT: Record<string, string> = {
  "Nord Ouest": "NO",
  "Nord Est": "NE",
  "Sud Ouest": "SO",
  "Sud Est": "SE",
};

const MIN_SPIN_MS = 1000;

const fr = (n: number) => n.toString().replace(".", ",");

export function DomainOverview({
  status,
  onRefresh,
  refreshing = false,
  filter,
  color,
  onColor,
  onFilter,
}: Props) {
  const counts = domainOpenCounts(status);
  const summary = status?.summary;
  const rings = [
    {
      id: "lift",
      label: "Remontées",
      count: counts.lifts,
      stroke: "#0284c7",
      active: filter === "lift",
      onClick: () => onFilter("lift"),
      icon: <CableCar className="size-3 shrink-0 text-[#0284c7]" />,
    },
    {
      id: "piste",
      label: "Pistes",
      count: counts.totalPistes,
      stroke: "#0b1f3a",
      active: filter === "piste" && color === null,
      onClick: () => onFilter("piste"),
      icon: <MountainSnow className="size-3 shrink-0 text-[#0b1f3a]" />,
    },
    ...(
      [
        { id: "green", label: "Vertes", stroke: "#16a34a" },
        { id: "blue", label: "Bleues", stroke: "#1d6fbf" },
        { id: "red", label: "Rouges", stroke: "#dc2626" },
        { id: "black", label: "Noires", stroke: "#0f172a" },
      ] as const
    ).map((c) => ({
      id: c.id,
      label: c.label,
      count: counts.pistes[c.id],
      stroke: c.stroke,
      active: color === c.id,
      onClick: () => onColor(c.id),
      icon: (
        <span
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: c.stroke }}
          aria-hidden="true"
        />
      ),
    })),
  ];

  const time = bulletinTimeLabel(status?.updatedAtLabel);

  // Keep the arrow spinning for at least a second after a tap, even if the answer is instant.
  const [tapSpin, setTapSpin] = useState(false);
  const spinTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(spinTimer.current), []);
  const handleRefresh = () => {
    setTapSpin(true);
    window.clearTimeout(spinTimer.current);
    spinTimer.current = window.setTimeout(() => setTapSpin(false), MIN_SPIN_MS);
    onRefresh?.();
  };
  const spinning = refreshing || tapSpin;

  // Brief highlight of the time when a tap brought back a newer bulletin.
  const [flash, setFlash] = useState(false);
  const awaitingTap = useRef<string | null>(null);
  const label = status?.updatedAtLabel ?? null;
  const fetchedAt = status?.fetchedAt ?? null;
  const lastFetched = useRef(fetchedAt);
  useEffect(() => {
    if (fetchedAt === lastFetched.current) return;
    lastFetched.current = fetchedAt;
    if (awaitingTap.current === null) return;
    if (label === awaitingTap.current) {
      awaitingTap.current = null;
      return;
    }
    awaitingTap.current = null;
    setFlash(true);
    const id = window.setTimeout(() => setFlash(false), 1200);
    return () => window.clearTimeout(id);
  }, [fetchedAt, label]);
  const onPillTap = () => {
    awaitingTap.current = label ?? "";
    handleRefresh();
  };
  const conditions = summary?.conditions;
  const weather = conditions?.weather;
  const risk = summary?.avalancheRisk ?? null;
  const riskInfo = risk ? AVALANCHE[risk.split("/")[0]] : undefined;
  const hasConditions =
    !!summary &&
    (summary.snowBaseCm !== null || summary.snowSummitCm !== null || risk !== null || !!conditions);

  const baseLast = conditions?.base;
  const summitLast = conditions?.summit;
  const hasLast =
    (baseLast?.lastSnowfallCm ?? null) !== null || (summitLast?.lastSnowfallCm ?? null) !== null;
  const sameDate =
    baseLast?.lastSnowfallDate && baseLast.lastSnowfallDate === summitLast?.lastSnowfallDate
      ? baseLast.lastSnowfallDate
      : null;
  const shortDate = (date: string | null | undefined) =>
    date ? date.split("/").slice(0, 2).join("/") : "";

  return (
    <div className="mt-2.5">
      <div className="grid grid-cols-6 gap-0.5" role="group" aria-label="Ouvertures du domaine">
        {rings.map((ring) => (
          <button
            key={ring.id}
            type="button"
            onClick={ring.onClick}
            aria-pressed={ring.active}
            aria-label={
              counts.available
                ? `${ring.label} : ${ring.count.open} sur ${ring.count.total} ouvertes`
                : `${ring.label} : statut indisponible, ${ring.count.total} au total`
            }
            className={`relative z-10 flex min-w-0 flex-col items-center gap-1 rounded-xl border px-0 py-1.5 transition focus-visible:outline-2 focus-visible:outline-sky-500 ${
              ring.active
                ? "border-[#0b1f3a] bg-sky-50 ring-1 ring-[#0b1f3a]"
                : "border-transparent bg-slate-50 hover:bg-slate-100"
            }`}
          >
            <Ring
              count={ring.count}
              color={ring.stroke}
              available={counts.available}
              icon={ring.id === "lift" || ring.id === "piste" ? ring.icon : undefined}
            />
            <span className="flex max-w-full items-center justify-center gap-0.5 text-[10px] leading-tight font-semibold whitespace-nowrap text-slate-700">
              {ring.id !== "lift" && ring.id !== "piste" && ring.icon}
              {ring.id === "lift" ? "Remontées" : ring.label}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] leading-4 text-slate-500">
        <span>
          {!counts.available
            ? status
              ? "Statut indisponible"
              : "Chargement du bulletin…"
            : counts.fallback
              ? "Ouvertes / total · données partielles"
              : "Ouvertes / total"}
        </span>
        {(time || onRefresh) &&
          (onRefresh ? (
            <button
              type="button"
              onClick={onPillTap}
              aria-label="Actualiser le bulletin officiel"
              aria-busy={spinning || undefined}
              className="relative -my-3.5 -mr-2 inline-flex min-h-11 shrink-0 items-center rounded-full px-2 text-slate-500 after:absolute after:inset-x-0 after:top-full after:h-2 after:content-[''] active:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
            >
              <span
                className={`inline-flex items-center gap-1 rounded-full px-1 transition-colors duration-500 ${
                  flash ? "bg-sky-100 text-sky-800" : ""
                }`}
              >
                {time && (
                  <span title={status?.updatedAtLabel ?? undefined}>
                    Bulletin officiel · {time}
                    {status?.stale ? " · non actualisé" : ""}
                  </span>
                )}
                <RefreshCw
                  className={`size-3 text-slate-400 ${spinning ? "animate-spin motion-reduce:animate-none" : ""}`}
                  aria-hidden="true"
                />
              </span>
            </button>
          ) : (
            <span className="flex shrink-0 items-center gap-1">
              <span title={status?.updatedAtLabel ?? undefined}>
                Bulletin officiel · {time}
                {status?.stale ? " · non actualisé" : ""}
              </span>
            </span>
          ))}
      </div>

      {hasConditions && summary && (
        <div className="mt-2 rounded-xl border border-sky-100 bg-sky-50/60 px-2.5 py-2 text-[#0b1f3a]">
          <div className="grid grid-cols-3 divide-x divide-sky-100 text-center">
            <div className="min-w-0 px-1">
              <div className="flex items-center justify-center gap-1 text-[13px] leading-4 font-bold">
                <Snowflake className="size-3.5 shrink-0 text-sky-600" />
                {summary.snowBaseCm !== null ? `${summary.snowBaseCm} cm` : "–"}
              </div>
              <div className="text-[10px] leading-4 text-slate-600">
                Neige à {conditions?.base.altitudeM ?? 2000} m
              </div>
            </div>
            <div className="min-w-0 px-1">
              <div className="flex items-center justify-center gap-1 text-[13px] leading-4 font-bold">
                <MountainSnow className="size-3.5 shrink-0 text-sky-600" />
                {summary.snowSummitCm !== null ? `${summary.snowSummitCm} cm` : "–"}
              </div>
              <div className="text-[10px] leading-4 text-slate-600">
                Neige à {conditions?.summit.altitudeM ?? 2603} m
              </div>
            </div>
            <div className="min-w-0 px-1">
              <div
                className={`flex items-center justify-center gap-1 text-[13px] leading-4 font-bold ${riskInfo?.cls ?? ""}`}
              >
                <TriangleAlert className="size-3.5 shrink-0" />
                {risk ?? "–"}
                {riskInfo && <span className="text-[10px] font-semibold">{riskInfo.label}</span>}
              </div>
              <div className="text-[10px] leading-4 text-slate-600">Risque avalanche</div>
            </div>
          </div>

          {conditions && (
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-sky-100 pt-1.5 text-[11px] leading-4 text-slate-700">
              {(weather?.morningC != null || weather?.afternoonC != null) && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <CloudSun className="size-3.5 shrink-0 text-sky-600" />
                  {weather.morningC != null && <>Matin {fr(weather.morningC)}°</>}
                  {weather.morningC != null && weather.afternoonC != null && " · "}
                  {weather.afternoonC != null && <>Après-midi {fr(weather.afternoonC)}°</>}
                  {weather.feelsLikeC != null && <> · ressenti {fr(weather.feelsLikeC)}°</>}
                </span>
              )}
              {weather?.windKmh != null && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Wind className="size-3.5 shrink-0 text-sky-600" />
                  {fr(weather.windKmh)} km/h
                  {weather.windDirection
                    ? ` ${WIND_SHORT[weather.windDirection] ?? weather.windDirection}`
                    : ""}
                </span>
              )}
              {weather?.feelsLikeC != null &&
                weather.morningC == null &&
                weather.afternoonC == null && (
                  <span className="whitespace-nowrap">Ressenti {fr(weather.feelsLikeC)} °C</span>
                )}
              {hasLast && (
                <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-1">
                  <Snowflake className="size-3.5 shrink-0 text-sky-600" />
                  Dernière neige
                  {sameDate ? ` (${shortDate(sameDate)})` : ""} :
                  {baseLast?.lastSnowfallCm != null && (
                    <>
                      {" "}
                      {baseLast.lastSnowfallCm} cm à {baseLast.altitudeM ?? 2000} m
                      {!sameDate && baseLast.lastSnowfallDate
                        ? ` (${shortDate(baseLast.lastSnowfallDate)})`
                        : ""}
                    </>
                  )}
                  {baseLast?.lastSnowfallCm != null && summitLast?.lastSnowfallCm != null && " ·"}
                  {summitLast?.lastSnowfallCm != null && (
                    <>
                      {" "}
                      {summitLast.lastSnowfallCm} cm à {summitLast.altitudeM ?? 2603} m
                      {!sameDate && summitLast.lastSnowfallDate
                        ? ` (${shortDate(summitLast.lastSnowfallDate)})`
                        : ""}
                    </>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
