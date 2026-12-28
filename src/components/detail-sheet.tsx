import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  Gauge,
  MapPin,
  Mountain,
  Navigation,
  Ruler,
  Send,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { formatKm } from "@/lib/geo";
import { formatRideDuration, liftSpecFor } from "@/lib/lift-specs";
import { isFoodPoi, servedPistesOfLift } from "@/lib/domain-helpers";
import type { CatalogItem } from "@/lib/network";
import { diffBarClass, diffLabel, liftLabel, poiLabel } from "@/lib/ski";

export function DetailSheet({
  item,
  inSession,
  onClose,
  onRouteTo,
  onSelectItem,
  onPingHere,
}: {
  item: CatalogItem;
  inSession: boolean;
  onClose: () => void;
  onRouteTo: (item: CatalogItem) => void;
  onSelectItem: (item: CatalogItem) => void;
  onPingHere?: (item: CatalogItem) => void;
}) {
  const isLift = item.kind === "lift";
  const isPiste = item.kind === "piste";
  const isFood = isFoodPoi(item);
  const spec = isLift ? liftSpecFor(item.segIds) : null;
  const servedPistes = isLift ? servedPistesOfLift(item.segIds) : [];

  const verticalM =
    spec?.verticalM ?? (item.top > item.base ? Math.round(item.top - item.base) : null);
  const baseEle = spec?.baseEleM ?? (item.base > 0 ? Math.round(item.base) : null);
  const topEle = spec?.topEleM ?? (item.top > 0 ? Math.round(item.top) : null);
  const lengthM = spec?.lengthM ?? (item.lengthM > 0 ? Math.round(item.lengthM) : null);

  return (
    <div className="pointer-events-auto mx-auto w-full max-w-lg rounded-t-3xl border-t border-slate-200/90 bg-white/98 px-4 pt-3 pb-5 text-slate-900 shadow-2xl backdrop-blur-md">
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300" />

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {isLift && (
              <>
                <span className="inline-flex items-center rounded-lg bg-[#0f1d2a] px-2 py-0.5 text-xs font-bold tracking-wide text-white">
                  {spec?.shortCode ?? "RM"}
                </span>
                <span className="text-xs font-medium text-slate-600">
                  {spec?.typeLabel ?? liftLabel(item.aerialway)}
                  {spec?.seatsLabel ? ` · ${spec.seatsLabel}` : ""}
                </span>
              </>
            )}
            {isPiste && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                <span className={`size-2.5 rounded-full ${diffBarClass(item.difficulty)}`} />
                Piste {diffLabel(item.difficulty).toLowerCase()}
              </span>
            )}
            {item.kind === "poi" && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isFood ? "bg-orange-100 text-orange-800" : "bg-slate-100 text-slate-700"
                }`}
              >
                {isFood ? <Utensils className="size-3" /> : <Mountain className="size-3" />}
                {poiLabel(item.poiKind)}
              </span>
            )}
            {spec?.sector && (
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-[#0e7c9b]">
                {spec.sector}
              </span>
            )}
          </div>
          <h2 className="truncate font-display text-2xl font-bold tracking-tight text-slate-950">
            {item.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la fiche"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 active:bg-slate-200"
        >
          <X className="size-5" />
        </button>
      </div>

      {/* Stat Grid */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {verticalM != null && verticalM > 0 && (
          <StatChip
            icon={isLift ? <ArrowUpRight className="size-3.5 text-[#0e7c9b]" /> : <ArrowDownRight className="size-3.5 text-[#0e7c9b]" />}
            label="Dénivelé"
            value={`${verticalM} m`}
          />
        )}
        {baseEle != null && topEle != null && topEle !== baseEle && (
          <StatChip
            icon={<Mountain className="size-3.5 text-slate-500" />}
            label={isLift ? "Départ → Arrivée" : "Altitudes"}
            value={`${baseEle} → ${topEle} m`}
          />
        )}
        {item.kind === "poi" && item.top > 0 && (
          <StatChip
            icon={<Mountain className="size-3.5 text-slate-500" />}
            label="Altitude"
            value={`${Math.round(item.top)} m`}
          />
        )}
        {spec?.speedMps != null && (
          <StatChip
            icon={<Gauge className="size-3.5 text-amber-600" />}
            label="Vitesse"
            value={`${spec.speedMps.toString().replace(".", ",")} m/s`}
          />
        )}
        {spec?.durationSec != null && (
          <StatChip
            icon={<Clock className="size-3.5 text-slate-500" />}
            label="Durée"
            value={formatRideDuration(spec.durationSec)}
          />
        )}
        {spec?.capacityPerHour != null && (
          <StatChip
            icon={<Users className="size-3.5 text-slate-500" />}
            label="Débit"
            value={`${spec.capacityPerHour.toLocaleString("fr-FR")} p/h`}
          />
        )}
        {lengthM != null && lengthM > 0 && (
          <StatChip
            icon={<Ruler className="size-3.5 text-slate-500" />}
            label="Longueur"
            value={formatKm(lengthM)}
          />
        )}
      </div>

      {/* Manufacturer / Year footnote for lifts */}
      {isLift && (spec?.manufacturer || spec?.year) && (
        <p className="mt-2.5 text-[11px] text-slate-500">
          {[spec.manufacturer, spec.year ? `mise en service ${spec.year}` : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      {/* Served Pistes (clickable to zoom directly to that piste!) */}
      {isLift && servedPistes.length > 0 && (
        <div className="mt-3.5 border-t border-slate-100 pt-3">
          <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Pistes directes desservies ({servedPistes.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {servedPistes.map(({ item: piste }) => (
              <button
                key={piste.id}
                type="button"
                onClick={() => onSelectItem(piste)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 transition hover:border-[#0e7c9b] hover:bg-sky-50 active:scale-95"
              >
                <span className={`size-2 rounded-full ${diffBarClass(piste.difficulty)}`} />
                {piste.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => onRouteTo(item)}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0f1d2a] px-4 py-3 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
        >
          <Navigation className="size-4" />
          Itinéraire vers ici
        </button>

        {inSession && onPingHere && (isFood || item.kind === "poi") && (
          <button
            type="button"
            onClick={() => onPingHere(item)}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-orange-200 bg-orange-50 px-3.5 py-3 text-sm font-semibold text-orange-800 active:scale-[0.98]"
          >
            {isFood ? <MapPin className="size-4" /> : <Send className="size-4" />}
            Pinger ici
          </button>
        )}
      </div>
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
    <div className="rounded-2xl border border-slate-100 bg-slate-50/90 px-3 py-2">
      <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-0.5 text-sm font-bold text-slate-900">{value}</div>
    </div>
  );
}
