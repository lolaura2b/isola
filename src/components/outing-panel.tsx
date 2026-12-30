import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowLeft,
  CableCar,
  CalendarDays,
  ChevronRight,
  Download,
  Gauge,
  Pause,
  Play,
  Route,
  Share2,
  Square,
  Timer,
  Trash2,
  Trophy,
} from "lucide-react";
import { DayReplayModal } from "@/components/day-replay-modal";
import { LiftIcon } from "@/components/route-icons";
import { hasReplayableVisits } from "@/lib/day-replay";
import type { SelfProfile } from "@/lib/self-profile";
import { formatDuration, formatKm, formatKmh, project } from "@/lib/geo";
import { resort, type Difficulty } from "@/lib/network";
import {
  dayKeyOf,
  formatClock,
  formatDayDate,
  formatDayLabel,
  formatMeters,
  listDays,
  recapOf,
  totalMsOf,
  type OutingDay,
  type OutingJournal,
  type OutingRecap,
  type RecapFeature,
} from "@/lib/outings";
import { getIsolaNative } from "@/lib/native-bridge";
import { renderRecapImage } from "@/lib/recap-image";
import {
  downloadFile,
  recapShareLabel,
  recapShareMode,
  recapText,
  shareRecap,
  type RecapShareMode,
} from "@/lib/recap-share";
import { diffLabel, liftLabel } from "@/lib/ski";
import { buildTraceExport, traceExportJson, traceFileName } from "@/lib/trace-export";
import { shareTraceFile, traceChoiceAvailable, traceShareMode } from "@/lib/trace-share";
import { loadTraceDay } from "@/lib/trace-store";

const PISTE_COLOR: Record<string, string> = {
  novice: "#16a34a",
  easy: "#1d6fbf",
  intermediate: "#dc2626",
  advanced: "#0f172a",
  freeride: "#d97706",
  park: "#7c3aed",
};
const colorOf = (d: Difficulty | null) => (d && PISTE_COLOR[d]) || "#64748b";

const dur = (ms: number) => formatDuration(ms / 1000);
const plural = (n: number, one: string, many: string) => n + " " + (n > 1 ? many : one);

function ShareRecapButton({
  r,
  hours,
  day,
  prenom,
}: {
  r: OutingRecap;
  hours: string;
  day: OutingDay;
  prenom: string;
}) {
  const [mode, setMode] = useState<RecapShareMode>("native-image");
  const [failed, setFailed] = useState(false);
  const [choice, setChoice] = useState(false);
  const [canTrace, setCanTrace] = useState(false);
  useEffect(() => {
    setMode(recapShareMode(getIsolaNative(), navigator));
    let alive = true;
    const shareMode = traceShareMode(getIsolaNative(), navigator);
    void loadTraceDay(day.day).then((trace) => {
      if (!alive) return;
      setCanTrace(traceChoiceAvailable(Boolean(trace && trace.fixes.length), shareMode));
    });
    return () => {
      alive = false;
    };
  }, [day.day]);
  const shareImage = async () => {
    setChoice(false);
    setFailed(false);
    const res = await shareRecap(r, {
      native: getIsolaNative(),
      nav: navigator,
      image: () => renderRecapImage(r, hours),
      download: downloadFile,
    });
    if (res === "failed") setFailed(true);
  };
  const shareTrace = async () => {
    setChoice(false);
    setFailed(false);
    const trace = await loadTraceDay(day.day);
    if (!trace) return;
    const exp = buildTraceExport({ day, trace, prenom, now: Date.now() });
    const file = new File([traceExportJson(exp)], traceFileName(prenom, day.day), {
      type: "application/json",
    });
    await shareTraceFile(file, "Ma trace GPS", {
      native: getIsolaNative(),
      nav: navigator,
      download: downloadFile,
    });
  };
  const onClick = () => {
    if (canTrace) {
      setChoice((v) => !v);
      return;
    }
    void shareImage();
  };
  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#0ea5e9] text-base font-bold text-white active:scale-[0.98]"
      >
        {mode === "download" ? <Download className="size-5" /> : <Share2 className="size-5" />}
        {recapShareLabel(mode)}
      </button>
      {choice && canTrace && (
        <div className="mt-2 grid gap-2 rounded-2xl border border-[#d9e5f2] bg-[#f4f8fc] p-2">
          <button
            type="button"
            onClick={() => void shareImage()}
            className="flex h-12 items-center justify-center rounded-xl bg-white text-[15px] font-bold text-[#0b1f3a] active:scale-[0.98]"
          >
            Image du récap
          </button>
          <button
            type="button"
            onClick={() => void shareTrace()}
            className="flex h-12 items-center justify-center rounded-xl bg-white text-[15px] font-bold text-[#0b1f3a] active:scale-[0.98]"
          >
            Ma trace GPS
          </button>
        </div>
      )}
      {failed && (
        <div className="mt-2 rounded-2xl bg-slate-50 p-3">
          <p className="text-sm font-semibold text-slate-700">Copie ton récap ici :</p>
          <pre className="mt-1 font-sans text-sm whitespace-pre-wrap text-slate-600 select-all">
            {recapText(r)}
          </pre>
        </div>
      )}
    </div>
  );
}

function Tile({
  icon,
  label,
  value,
  unit,
  tone = "text-[#0369a1]",
}: {
  icon: ReactNode;
  label: string;
  value: string;
  unit?: string;
  tone?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#d9e5f2] bg-[#f4f8fc] px-3 py-2">
      <div className={"flex items-center gap-1.5 text-[12px] font-semibold text-slate-600"}>
        <span className={tone}>{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className="font-display text-[23px] leading-tight font-bold text-[#0b1f3a]">
        {value}
        {unit && <span className="ml-1 text-sm font-semibold text-slate-500">{unit}</span>}
      </div>
    </div>
  );
}

let domainPaths: { id: string; d: string; color: string; lift: boolean }[] | null = null;
function getDomainPaths() {
  domainPaths ??= resort.segments
    .filter((s) => s.kind !== "link" && s.coords.length > 1)
    .map((s) => ({
      id: s.id,
      lift: s.kind === "lift",
      color: s.kind === "lift" ? "#94a3b8" : colorOf(s.difficulty),
      d: s.coords
        .map(([lon, lat], i) => {
          const p = project(lon, lat);
          return (i ? "L" : "M") + Math.round(p.x) + " " + Math.round(-p.y);
        })
        .join(""),
    }));
  return domainPaths;
}

function TraceMap({ day }: { day: OutingDay }) {
  const view = useMemo(() => {
    const pts = day.trace;
    if (pts.length < 2) return null;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const [x, y] of pts) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, -y);
      maxY = Math.max(maxY, -y);
    }
    const ratio = 2;
    let w = Math.max(400, (maxX - minX) * 1.25);
    let h = Math.max(200, (maxY - minY) * 1.25);
    if (w / h < ratio) w = h * ratio;
    else h = w / ratio;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const d = pts.map(([x, y, brk], i) => (i === 0 || brk ? "M" : "L") + x + " " + -y).join("");
    return { box: [cx - w / 2, cy - h / 2, w, h].join(" "), w, d, end: pts[pts.length - 1] };
  }, [day.trace]);
  if (!view) return null;
  const u = view.w / 340;
  return (
    <div className="overflow-hidden rounded-2xl border border-[#d9e5f2] bg-gradient-to-b from-[#eef6fd] to-[#f8fbfe]">
      <svg
        viewBox={view.box}
        className="block aspect-[2/1] w-full"
        role="img"
        aria-label="Mon parcours du jour"
      >
        {getDomainPaths().map((p) => (
          <path
            key={p.id}
            d={p.d}
            fill="none"
            stroke={p.color}
            strokeOpacity={0.28}
            strokeWidth={2 * u}
            strokeDasharray={p.lift ? 4 * u + " " + 4 * u : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        <path
          d={view.d}
          fill="none"
          stroke="#ffffff"
          strokeWidth={6 * u}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={view.d}
          fill="none"
          stroke="#ff5a1f"
          strokeWidth={3 * u}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={view.end[0]}
          cy={-view.end[1]}
          r={5 * u}
          fill="#0b1f3a"
          stroke="#ffffff"
          strokeWidth={2 * u}
        />
      </svg>
    </div>
  );
}

function FeatureRow({ f, kind }: { f: RecapFeature; kind: "piste" | "lift" }) {
  return (
    <li className="flex items-center gap-3 py-1.5">
      {kind === "piste" ? (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-50">
          <span className="size-4 rounded-full" style={{ background: colorOf(f.difficulty) }} />
        </span>
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#e0f2fe] text-[#0b1f3a]">
          <LiftIcon aerialway={f.aerialway} className="size-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-slate-900">{f.name}</div>
        <div className="text-xs text-slate-500">
          {kind === "piste"
            ? diffLabel(f.difficulty) + " · " + formatKm(f.distanceM)
            : liftLabel(f.aerialway)}
        </div>
      </div>
      <span className="shrink-0 rounded-full bg-[#0b1f3a] px-2.5 py-1 text-sm font-bold text-white">
        ×{f.count}
      </span>
    </li>
  );
}

function FeatureList({
  title,
  kind,
  items,
  empty,
}: {
  title: string;
  kind: "piste" | "lift";
  items: RecapFeature[];
  empty: string;
}) {
  const [all, setAll] = useState(false);
  const shown = all || items.length <= 5 ? items : items.slice(0, 4);
  return (
    <section className="rounded-2xl border border-[#d9e5f2] px-3 py-2">
      <h4 className="flex items-center justify-between pt-1 text-sm font-bold text-[#0b1f3a]">
        {title}
        <span className="text-xs font-semibold text-slate-500">{items.length}</span>
      </h4>
      {items.length ? (
        <ul className="divide-y divide-slate-100">
          {shown.map((f) => (
            <FeatureRow key={f.key} f={f} kind={kind} />
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-slate-500">{empty}</p>
      )}
      {items.length > 5 && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="h-11 w-full text-sm font-semibold text-[#0369a1]"
        >
          {all ? "Voir moins" : "Voir les " + items.length}
        </button>
      )}
    </section>
  );
}

function RecapView({
  day,
  now,
  selfProfile,
  onBack,
  onDelete,
}: {
  day: OutingDay;
  now: number;
  selfProfile?: SelfProfile;
  onBack: () => void;
  onDelete: () => void;
}) {
  const r = recapOf(day, now);
  const [confirm, setConfirm] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const canReplay = useMemo(() => hasReplayableVisits(day), [day]);
  const end = day.endedAt ?? (day.status === "running" ? now : day.lastSeenAt);
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour"
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#0b1f3a] active:scale-95"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-xl font-bold text-[#0b1f3a]">
            Récap · {formatDayLabel(day.day, now)}
          </h3>
          <p className="text-xs text-slate-500">
            {formatDayDate(day.day)} · {formatClock(day.startedAt)} – {formatClock(end)}
          </p>
        </div>
      </div>

      <div className="flex items-end justify-between rounded-3xl bg-[#0b1f3a] px-4 py-3 text-white">
        <div>
          <div className="text-xs font-semibold text-[#7dd3fc]">Distance skiée</div>
          <div className="font-display text-4xl leading-none font-bold">
            {formatKm(r.distanceM)}
          </div>
        </div>
        <div className="text-right">
          <div className="font-display text-2xl leading-none font-bold">{dur(r.totalMs)}</div>
          <div className="mt-0.5 text-xs font-semibold text-[#7dd3fc]">temps total</div>
        </div>
        <div className="text-right">
          <div className="font-display text-3xl leading-none font-bold text-[#ff8a5c]">
            {r.descents}
          </div>
          <div className="text-xs font-semibold text-slate-200">
            {r.descents > 1 ? "descentes" : "descente"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Tile
          icon={<ArrowDownRight className="size-4" />}
          label="Dénivelé descendu"
          value={formatMeters(r.downM)}
        />
        <Tile
          icon={<CableCar className="size-4" />}
          label={r.liftRides === 1 ? "Remontée" : "Remontées"}
          value={String(r.liftRides)}
        />
        <Tile
          icon={<Gauge className="size-4" />}
          tone="text-[#ff5a1f]"
          label="Vitesse max"
          value={formatKmh(r.maxMps)}
          unit="km/h"
        />
        <Tile
          icon={<Timer className="size-4" />}
          tone="text-emerald-600"
          label="Temps de ski"
          value={dur(r.movingMs)}
        />
      </div>

      <ShareRecapButton
        r={r}
        hours={formatClock(day.startedAt) + " – " + formatClock(end)}
        day={day}
        prenom={selfProfile?.name ?? ""}
      />

      {canReplay && (
        <button
          type="button"
          onClick={() => setReplaying(true)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#d9e5f2] bg-[#f4f8fc] text-sm font-bold text-[#0b1f3a] active:scale-[0.98]"
        >
          <Play className="size-4 fill-current text-[#0369a1]" />
          Rejouer ma journée
        </button>
      )}

      {replaying && (
        <DayReplayModal
          day={day}
          now={now}
          profile={selfProfile}
          onClose={() => setReplaying(false)}
        />
      )}

      <FeatureList
        title="Pistes faites"
        kind="piste"
        items={r.pistes}
        empty="Pas encore de piste."
      />
      <FeatureList
        title="Remontées prises"
        kind="lift"
        items={r.lifts}
        empty="Pas encore de remontée."
      />

      <TraceMap day={day} />

      {confirm ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3">
          <p className="text-sm font-semibold text-red-900">Supprimer cette journée ?</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirm(false)}
              className="h-12 flex-1 rounded-xl bg-white text-sm font-semibold text-slate-700"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="h-12 flex-1 rounded-xl bg-red-600 text-sm font-semibold text-white"
            >
              Supprimer
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-red-600"
        >
          <Trash2 className="size-4" /> Supprimer cette journée
        </button>
      )}
    </div>
  );
}

function HistoryView({
  journal,
  now,
  onOpen,
  onDelete,
}: {
  journal: OutingJournal;
  now: number;
  onOpen: (day: string) => void;
  onDelete: (day: string) => void;
}) {
  const days = listDays(journal);
  const [confirm, setConfirm] = useState<string | null>(null);
  const recaps = days.map((d) => recapOf(d, now));
  if (days.length === 0) {
    return (
      <div className="rounded-3xl bg-[#f4f8fc] px-4 py-8 text-center">
        <CalendarDays className="mx-auto size-9 text-[#0ea5e9]" />
        <p className="mt-2 font-display text-xl font-bold text-[#0b1f3a]">
          Aucune journée pour l&apos;instant
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Tes sorties ski apparaîtront ici, jour par jour.
        </p>
      </div>
    );
  }
  const km = recaps.reduce((s, r) => s + r.distanceM, 0);
  const down = recaps.reduce((s, r) => s + r.downM, 0);
  const best = recaps.reduce((s, r) => Math.max(s, r.maxMps), 0);
  const today = dayKeyOf(now);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 rounded-3xl bg-[#0b1f3a] p-3 text-center text-white">
        {[
          [String(days.length), days.length > 1 ? "journées" : "journée"],
          [formatKm(km), "skiés"],
          [formatMeters(down), "descendus"],
        ].map(([v, l]) => (
          <div key={l}>
            <div className="font-display text-2xl leading-tight font-bold">{v}</div>
            <div className="text-[11px] font-semibold text-[#7dd3fc]">{l}</div>
          </div>
        ))}
      </div>
      <ul className="space-y-2">
        {recaps.map((r) => {
          const [, , dd] = r.day.split("-");
          const month = new Date(r.day + "T12:00:00Z")
            .toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" })
            .replace(".", "");
          const isToday = r.day === today;
          return (
            <li
              key={r.day}
              className={
                "rounded-2xl border " +
                (isToday ? "border-[#0ea5e9] bg-[#f0f9ff]" : "border-[#d9e5f2] bg-white")
              }
            >
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => onOpen(r.day)}
                  className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-2.5 text-left active:scale-[0.99]"
                >
                  <span
                    className={
                      "flex size-12 shrink-0 flex-col items-center justify-center rounded-xl " +
                      (isToday ? "bg-[#0ea5e9] text-white" : "bg-[#f4f8fc] text-[#0b1f3a]")
                    }
                  >
                    <span className="font-display text-xl leading-none font-bold">
                      {Number(dd)}
                    </span>
                    <span className="text-[10px] font-semibold uppercase">{month}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-bold text-[#0b1f3a]">
                        {formatDayLabel(r.day, now)}
                      </span>
                      {best > 0 && r.maxMps === best && days.length > 1 && (
                        <Trophy
                          className="size-3.5 shrink-0 text-[#ff5a1f]"
                          aria-label="Record de vitesse"
                        />
                      )}
                    </span>
                    <span className="block font-display text-lg leading-tight font-bold text-[#0369a1]">
                      {formatKm(r.distanceM)}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      ↓ {formatMeters(r.downM)} · {formatKmh(r.maxMps)} km/h ·{" "}
                      {plural(r.pistes.length, "piste", "pistes")}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm(confirm === r.day ? null : r.day)}
                  aria-label={"Supprimer " + formatDayDate(r.day)}
                  className="flex size-12 shrink-0 items-center justify-center text-slate-400 active:text-red-600"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              {confirm === r.day && (
                <div className="flex items-center gap-2 border-t border-red-100 px-2.5 py-2">
                  <span className="flex-1 text-xs font-semibold text-red-900">Supprimer ?</span>
                  <button
                    type="button"
                    onClick={() => setConfirm(null)}
                    className="h-12 rounded-xl bg-slate-100 px-5 text-sm font-semibold text-slate-700"
                  >
                    Non
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirm(null);
                      onDelete(r.day);
                    }}
                    className="h-12 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white"
                  >
                    Oui
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function OutingPanel({
  journal,
  today,
  now: clock,
  gpsEnabled,
  inSession,
  selfProfile,
  onStart,
  onPause,
  onFinish,
  onDelete,
  onExpand,
}: {
  journal: OutingJournal;
  today: OutingDay | null;
  now: number;
  gpsEnabled: boolean;
  inSession: boolean;
  selfProfile?: SelfProfile;
  onStart: () => void;
  onPause: () => void;
  onFinish: () => void;
  onDelete: (day: string) => void;
  onExpand?: (expanded: boolean) => void;
}) {
  const [tab, setTab] = useState<"today" | "history">("today");
  const [openDay, setOpenDay] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const now = Math.max(clock, today?.lastSeenAt ?? 0);
  const opened = openDay ? journal.days[openDay] : undefined;
  const expanded = Boolean(opened) || tab === "history";

  useEffect(() => {
    onExpand?.(expanded);
    rootRef.current?.parentElement?.scrollTo({ top: 0 });
  }, [expanded, openDay, tab, onExpand]);

  const count = Object.keys(journal.days).length;

  if (opened) {
    return (
      <div ref={rootRef}>
        <RecapView
          key={opened.day}
          day={opened}
          now={now}
          selfProfile={selfProfile}
          onBack={() => setOpenDay(null)}
          onDelete={() => {
            onDelete(opened.day);
            setOpenDay(null);
          }}
        />
      </div>
    );
  }

  const r = today ? recapOf(today, now) : null;
  const status = today?.status;

  return (
    <div ref={rootRef} className="space-y-2.5">
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1" role="tablist">
        {(
          [
            ["today", "Aujourd'hui"],
            ["history", "Mes journées" + (count ? " (" + count + ")" : "")],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={
              "h-12 rounded-xl text-[15px] font-bold transition " +
              (tab === id ? "bg-white text-[#0b1f3a] shadow-sm" : "text-slate-500")
            }
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "history" ? (
        <HistoryView journal={journal} now={now} onOpen={setOpenDay} onDelete={onDelete} />
      ) : (
        <>
          {today && r ? (
            <>
              <div
                className={
                  "rounded-3xl p-4 text-white " +
                  (status === "paused" ? "bg-[#475b74]" : "bg-[#0b1f3a]")
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <span
                      className={
                        "size-2.5 rounded-full " +
                        (status === "running"
                          ? "animate-pulse bg-[#ff5a1f]"
                          : status === "paused"
                            ? "bg-amber-300"
                            : "bg-emerald-400")
                      }
                    />
                    {status === "running"
                      ? "Sortie en cours"
                      : status === "paused"
                        ? "Sortie en pause"
                        : "Sortie terminée"}
                  </span>
                  <span className="text-sm text-slate-300">
                    depuis {formatClock(today.startedAt)}
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-[52px] leading-[1.05] font-bold whitespace-nowrap">
                      {formatKm(r.distanceM)}
                    </div>
                    <div className="text-sm font-semibold text-[#7dd3fc]">
                      skiés aujourd&apos;hui
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-display text-[28px] leading-none font-bold">
                      {dur(totalMsOf(today, now))}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-[#7dd3fc]">durée</div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 pt-3 text-center">
                  {[
                    [formatMeters(r.downM), "dénivelé"],
                    [formatKmh(r.maxMps) + " km/h", "vitesse max"],
                    [String(r.descents), r.descents > 1 ? "descentes" : "descente"],
                  ].map(([v, l]) => (
                    <div key={l}>
                      <div className="font-display text-2xl leading-tight font-bold">{v}</div>
                      <div className="text-xs text-slate-200">{l}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                {status === "running" ? (
                  <button
                    type="button"
                    onClick={onPause}
                    className="flex h-16 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#ff5a1f] text-lg font-bold text-white active:scale-[0.98]"
                  >
                    <Pause className="size-6 fill-current" /> Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStart}
                    className="flex h-16 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-lg font-bold text-white active:scale-[0.98]"
                  >
                    <Play className="size-6 fill-current" /> Reprendre
                  </button>
                )}
                {status !== "finished" && (
                  <button
                    type="button"
                    onClick={onFinish}
                    className="flex h-16 items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white px-4 text-base font-semibold text-slate-700 active:scale-[0.98]"
                  >
                    <Square className="size-4 fill-current" /> Terminer
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOpenDay(today.day)}
                className="flex h-16 w-full items-center gap-3 rounded-2xl bg-[#e0f2fe] px-4 text-left text-[#0b1f3a] active:scale-[0.99]"
              >
                <Route className="size-6 text-[#0369a1]" />
                <span className="flex-1">
                  <span className="block text-base font-bold">Voir mon récap</span>
                  <span className="block text-sm text-slate-600">
                    {plural(r.pistes.length, "piste", "pistes")} ·{" "}
                    {plural(r.liftRides, "remontée", "remontées")}
                  </span>
                </span>
                <ChevronRight className="size-6" />
              </button>
            </>
          ) : (
            <div className="rounded-3xl bg-[#0b1f3a] p-4 text-white">
              <div className="font-display text-2xl font-bold">Prêt à skier ?</div>
              <p className="mt-1 text-sm text-slate-300">
                {gpsEnabled && journal.suppressedDay !== dayKeyOf(now)
                  ? "Ta journée démarre toute seule dès que tu glisses sur les pistes."
                  : "Lance ta sortie pour compter tes kilomètres et tes descentes."}
              </p>
              <button
                type="button"
                onClick={onStart}
                className="mt-3 flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-[#0ea5e9] text-lg font-bold text-white active:scale-[0.98]"
              >
                <Play className="size-5 fill-current" /> Démarrer ma sortie
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
