import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronUp, MapPin, Navigation, Siren } from "lucide-react";
import { formatRelativeTime, type SessionPing } from "@/lib/sessions-types";
import { sosDistanceLabel, sosFirstName } from "@/lib/sos";
import { loadSeenSos, saveSeenSos, startSosAlarm } from "@/lib/sos-alarm";
import { markNativeSosSeen, nativeSos, pageSosAlarmIds, takeNativeSosOpen } from "@/lib/sos-native";

const CONFIRM_GUARD_MS = 600;
const CONFIRM_TIMEOUT_MS = 12_000;

/** Big SOS button of the group sheet, with a second confirmation tap. */
export function SosControl({
  mine,
  discrete = false,
  onSend,
  onCancel,
}: {
  mine: SessionPing | null;
  discrete?: boolean;
  onSend: () => Promise<boolean>;
  onCancel: (sos: SessionPing) => Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const openedAt = useRef(0);

  useEffect(() => {
    if (!confirming || busy) return;
    const t = window.setTimeout(() => setConfirming(false), CONFIRM_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [confirming, busy]);

  const send = async () => {
    if (busy || Date.now() - openedAt.current < CONFIRM_GUARD_MS) return;
    setBusy(true);
    setFailed(null);
    const ok = await onSend();
    setBusy(false);
    if (ok) setConfirming(false);
    else setFailed("Le SOS n'est pas parti. Réessaie.");
  };

  const cancel = async () => {
    if (!mine || busy) return;
    setBusy(true);
    setFailed(null);
    const ok = await onCancel(mine);
    setBusy(false);
    if (!ok) setFailed("Le SOS n'a pas pu être annulé. Réessaie.");
  };

  if (mine) {
    return (
      <div className="rounded-2xl border-2 border-red-600 bg-red-50 p-3">
        <p className="flex items-center gap-2 text-base font-extrabold text-red-700">
          <Siren className="size-5" />
          SOS envoyé
        </p>
        <p className="mt-0.5 text-xs font-medium text-red-800/80">
          {mine.lon != null && mine.lat != null
            ? "Tout le groupe a ta position."
            : "Tout le groupe est prévenu. Active le GPS pour partager ta position."}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void cancel()}
          className="mt-2.5 flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-red-600 bg-white px-3 text-sm font-bold text-red-700 active:scale-[0.98] disabled:opacity-60"
        >
          Annuler le SOS · Je vais bien
        </button>
        {failed && <p className="mt-1.5 text-xs font-semibold text-red-700">{failed}</p>}
      </div>
    );
  }

  if (confirming) {
    return (
      <div className="rounded-2xl border-2 border-red-600 bg-red-50 p-3">
        <p className="text-center text-sm font-bold text-red-800">
          Prévenir tout le groupe avec ta position ?
        </p>
        <div className="mt-2.5 grid grid-cols-[1fr_1.6fr] gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirming(false);
              setFailed(null);
            }}
            className="min-h-14 rounded-xl border border-slate-300 bg-white px-2 text-sm font-bold text-slate-700 active:scale-[0.98]"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void send()}
            className="min-h-14 rounded-xl bg-red-600 px-2 text-base font-extrabold text-white shadow-md active:scale-[0.98] disabled:opacity-70"
          >
            {busy ? "Envoi…" : "Envoyer le SOS"}
          </button>
        </div>
        {failed && <p className="mt-1.5 text-xs font-semibold text-red-700">{failed}</p>}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        openedAt.current = Date.now();
        setFailed(null);
        setConfirming(true);
      }}
      aria-label="SOS : alerter tout le groupe"
      className={
          discrete
            ? "flex min-h-13 w-full items-center justify-center gap-1.5 rounded-xl border border-red-500 bg-red-50 px-2 py-2 text-sm leading-tight font-bold text-red-600 transition active:scale-[0.98] active:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            : "mx-auto flex h-10 items-center justify-center gap-1.5 rounded-full border border-red-200 bg-white px-5 text-sm font-bold text-red-600 active:scale-[0.98] active:bg-red-50"
        }
    >
      <Siren className={discrete ? "size-5 shrink-0" : "size-4"} />
      SOS
    </button>
  );
}

/** Full-width SOS banner shown above everything to the rest of the group. */
export function SosAlert({
  alerts,
  me,
  nameOf,
  reopenId,
  slot,
  onGo,
  onShow,
}: {
  alerts: SessionPing[];
  me: { lon: number; lat: number } | null;
  nameOf: (memberId: string, fallback: string) => string;
  reopenId: { id: string; n: number } | null;
  /** Where the reduced SOS reminder sits, below the search bar. */
  slot: HTMLElement | null;
  onGo: (sos: SessionPing) => void;
  onShow: (sos: SessionPing) => void;
}) {
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSeen(loadSeenSos());
    setReady(true);
  }, []);

  useEffect(() => {
    if (reopenId) setOpen(reopenId.id);
  }, [reopenId]);

  const [nativeTick, setNativeTick] = useState(0);
  const [fromNotif, setFromNotif] = useState<string | null>(null);
  const onShowRef = useRef(onShow);
  onShowRef.current = onShow;

  useEffect(() => {
    const api = nativeSos();
    if (!api) return;
    const sync = () => {
      const id = takeNativeSosOpen(api);
      if (id) setFromNotif(id);
      setNativeTick((n) => n + 1);
    };
    sync();
    window.addEventListener("isola-native-foreground", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("isola-native-foreground", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  useEffect(() => {
    if (!fromNotif) return;
    const t = window.setTimeout(() => setFromNotif(null), 30_000);
    return () => window.clearTimeout(t);
  }, [fromNotif]);

  const alertsKey = alerts.map((a) => a.id).join(",");
  useEffect(() => {
    if (!alertsKey) return;
    markNativeSosSeen(alertsKey.split(","), nativeSos());
  }, [alertsKey, nativeTick]);

  useEffect(() => {
    if (!fromNotif) return;
    const target = alerts.find((a) => a.id === fromNotif);
    if (!target) return;
    setFromNotif(null);
    setOpen(target.id);
    onShowRef.current(target);
  }, [fromNotif, alerts]);

  const ringing = ready ? alerts.filter((a) => !seen.has(a.id)) : [];
  const ringingKey = pageSosAlarmIds(
    ringing.map((a) => a.id),
    ringing.length ? nativeSos() : null,
  ).join(",");
  useEffect(() => {
    if (!ringingKey) return;
    return startSosAlarm();
  }, [ringingKey]);

  if (alerts.length === 0) return null;
  const current = ringing[0] ?? alerts.find((a) => a.id === open) ?? alerts[0];
  const expanded = ringing.length > 0 || open === current.id;
  const name = sosFirstName(nameOf(current.memberId, current.memberName));
  const hasPos = current.lon != null && current.lat != null;
  const distance = sosDistanceLabel(me, current);
  const rel = formatRelativeTime(current.createdAt, Date.now());
  const details = [
    distance ?? (hasPos ? null : "Position inconnue"),
    current.segName ? `Près de ${current.segName}` : null,
    rel.stale ? rel.text : "À l'instant",
  ]
    .filter(Boolean)
    .join(" · ");

  const acknowledge = () => {
    const next = new Set(seen);
    next.add(current.id);
    saveSeenSos(next);
    setSeen(next);
    setOpen(null);
  };

  if (!expanded) {
    const chip = (
      <button
        type="button"
        onClick={() => setOpen(current.id)}
        className="pointer-events-auto flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-red-600 px-3 text-sm font-extrabold text-white shadow-xl"
      >
        <Siren className="size-5 animate-pulse" />
        <span className="truncate">
          SOS · {name}
          {distance ? ` · ${distance}` : ""}
        </span>
      </button>
    );
    return slot ? createPortal(chip, slot) : null;
  }

  return (
    <div
      role="alert"
      className="absolute inset-x-0 top-0 z-50 mx-auto w-full max-w-lg px-2 pt-[max(0.5rem,env(safe-area-inset-top))]"
    >
      {
        <div className="rounded-3xl border-2 border-white bg-red-600 p-3.5 text-white shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white text-red-600">
              <Siren className="size-7 animate-pulse" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display truncate text-2xl leading-tight font-black">
                SOS · {name}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-red-50">{details}</p>
            </div>
            <button
              type="button"
              onClick={acknowledge}
              aria-label="Réduire l'alerte SOS"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/20 active:bg-white/30"
            >
              <ChevronUp className="size-6" />
            </button>
          </div>
          {hasPos && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  acknowledge();
                  onGo(current);
                }}
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white px-2 text-base font-extrabold text-red-700 active:scale-[0.98]"
              >
                <Navigation className="size-5" />Y aller
              </button>
              <button
                type="button"
                onClick={() => {
                  acknowledge();
                  onShow(current);
                }}
                className="flex min-h-14 items-center justify-center gap-1.5 rounded-2xl border-2 border-white bg-red-700/60 px-2 text-sm font-bold text-white active:scale-[0.98]"
              >
                <MapPin className="size-5 shrink-0" />
                Voir sur la carte
              </button>
            </div>
          )}
          {alerts.length > 1 && (
            <p className="mt-2 text-center text-xs font-bold text-red-50">
              +{alerts.length - 1} autre{alerts.length > 2 ? "s" : ""} SOS
            </p>
          )}
        </div>
      }
    </div>
  );
}

/** Reminder for the sender while their own SOS is live and the group sheet is closed. */
export function SosMineBanner({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="pointer-events-auto flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-3 text-sm font-extrabold text-white shadow-xl"
    >
      <Siren className="size-5" />
      SOS envoyé · Annuler
    </button>
  );
}
