import { useEffect, useMemo, useState } from "react";
import {
  Beer,
  CableCar,
  Check,
  Coffee,
  LocateFixed,
  Mountain,
  Pencil,
  UserRound,
  X,
} from "lucide-react";
import { AvatarFace } from "@/components/avatar-face";
import { StatusBadge } from "@/components/status-badge";
import { SKIER_AVATARS, skierBadgeGlyph, type AvatarId } from "@/lib/avatars";
import { formatDuration, formatKm } from "@/lib/geo";
import {
  formatAltitude,
  formatFriendSpeed,
  locateSkierOnDomain,
  type SkierLocation,
} from "@/lib/friend-status";
import type { CatalogItem, Difficulty } from "@/lib/network";
import {
  itemLiveStatus,
  type LiveStatusOrUnknown,
  type ResortStatusPayload,
} from "@/lib/resort-status-client";
import { SELF_NAME_MAX_LENGTH, type SelfProfile } from "@/lib/self-profile";
import { useSheetDrag } from "@/lib/use-sheet-drag";

export type SelfGpsStatus = "off" | "searching" | "live" | "retrying" | "denied" | "unavailable";

export type SelfFix = {
  lon: number;
  lat: number;
  accuracy?: number;
  speed: number;
  ele: number | null;
  ts: number;
};

export type SelfOutingStats = {
  active: boolean;
  startedAt: number | null;
  endedAt: number | null;
  distanceM: number;
  maxMps: number;
};

function pisteDotClass(d: Difficulty | null): string {
  switch (d) {
    case "novice":
      return "bg-piste-green";
    case "easy":
      return "bg-piste-blue";
    case "intermediate":
      return "bg-piste-red";
    case "advanced":
      return "bg-piste-black";
    case "freeride":
      return "bg-piste-freeride";
    case "park":
      return "bg-piste-park";
    default:
      return "bg-[#64748b]";
  }
}

function LocationIcon({ location }: { location: SkierLocation }) {
  if (location.kind === "piste") {
    return (
      <span
        aria-hidden
        className={`size-3 shrink-0 rounded-full ring-2 ring-white ${pisteDotClass(location.difficulty)}`}
      />
    );
  }
  if (location.kind === "lift") return <CableCar className="size-4 shrink-0 text-[#0369a1]" />;
  if (location.kind === "poi") {
    return location.poiKind === "bar" ? (
      <Beer className="size-4 shrink-0 text-[#ff5a1f]" />
    ) : (
      <Coffee className="size-4 shrink-0 text-[#ff5a1f]" />
    );
  }
  return <Mountain className="size-4 shrink-0 text-[#64748b]" />;
}

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center rounded-xl border border-[#e2ecf6] bg-white px-1 py-1.5 text-center">
      <span className="text-[9.5px] font-bold tracking-wide text-[#64748b] uppercase">{label}</span>
      <span className="mt-0.5 truncate text-[13px] font-bold text-[#0b1f3a]">{value}</span>
      {hint && <span className="text-[9px] font-medium text-[#94a3b8]">{hint}</span>}
    </div>
  );
}

function gpsPill(
  status: SelfGpsStatus,
  fix: SelfFix | null,
): { text: string; cls: string; live: boolean } {
  if (status === "live" && fix) {
    const acc =
      fix.accuracy != null && Number.isFinite(fix.accuracy) ? ` · ±${Math.round(fix.accuracy)} m` : "";
    return { text: `GPS actif${acc}`, cls: "bg-emerald-100 text-emerald-800", live: true };
  }
  if (status === "searching") return { text: "Recherche GPS…", cls: "bg-[#e0f2fe] text-[#0369a1]", live: false };
  if (status === "retrying") return { text: "GPS en reconnexion…", cls: "bg-[#fef3c7] text-[#b45309]", live: false };
  if (status === "denied") return { text: "GPS refusé", cls: "bg-[#fee2e2] text-[#b91c1c]", live: false };
  if (status === "unavailable") return { text: "GPS indisponible", cls: "bg-[#f4f8fc] text-[#64748b]", live: false };
  return { text: "GPS en veille", cls: "bg-[#f4f8fc] text-[#64748b]", live: false };
}

function freshnessFromTs(ts: number | null | undefined, nowMs: number): string {
  if (ts == null || !Number.isFinite(ts)) return "—";
  const sec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (sec < 10) return "à l'instant";
  if (sec < 60) return `il y a ${sec} s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.floor(h / 24)} j`;
}

export function SelfActionSheet({
  profile,
  fix,
  gpsStatus,
  outing,
  resortStatus,
  inSession,
  onSaveProfile,
  onInspectFeature,
  onLocateSelf,
  onClose,
}: {
  profile: SelfProfile;
  fix: SelfFix | null;
  gpsStatus: SelfGpsStatus;
  outing: SelfOutingStats;
  resortStatus: ResortStatusPayload | null;
  inSession: boolean;
  /** Persists the profile locally and syncs it to the live session when in a group. */
  onSaveProfile: (profile: SelfProfile) => Promise<{ synced: boolean } | void> | void;
  onInspectFeature?: (item: CatalogItem) => void;
  onLocateSelf?: () => void;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(!profile.name && !profile.avatar);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftAvatar, setDraftAvatar] = useState<AvatarId | null>(profile.avatar);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!editing) {
      setDraftName(profile.name);
      setDraftAvatar(profile.avatar);
    }
  }, [profile.name, profile.avatar, editing]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!savedMsg) return;
    const t = window.setTimeout(() => setSavedMsg(null), 3500);
    return () => window.clearTimeout(t);
  }, [savedMsg]);

  const { dragStyle, dragHandlers } = useSheetDrag({
    isExpanded: expanded,
    onExpand: () => setExpanded(true),
    onCollapse: () => setExpanded(false),
    onDismiss: onClose,
    onTapHandle: () => setExpanded((v) => !v),
  });

  const displayName = profile.name.trim() || "Moi";
  const glyph = skierBadgeGlyph(displayName, profile.avatar);
  const pill = gpsPill(gpsStatus, fix);
  const hasPos = Boolean(fix);

  const location = useMemo(
    () => (fix ? locateSkierOnDomain({ lat: fix.lat, lon: fix.lon, ele: fix.ele, speed: fix.speed }) : null),
    [fix],
  );
  const inspectTarget = location?.target ?? null;
  const liveStatus: LiveStatusOrUnknown | null =
    inspectTarget && inspectTarget.kind !== "poi" && resortStatus
      ? itemLiveStatus(inspectTarget, resortStatus.segments).status
      : null;

  const altitude =
    fix?.ele != null && Number.isFinite(fix.ele)
      ? formatAltitude(fix.ele)
      : location
        ? formatAltitude(location.ele)
        : "—";
  const altitudeHint =
    fix?.ele != null && Number.isFinite(fix.ele) ? undefined : location?.eleSource === "domain" ? "carte" : undefined;

  const durationLabel = outing.startedAt
    ? formatDuration(((outing.endedAt ?? nowMs) - outing.startedAt) / 1000)
    : "—";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await onSaveProfile({ name: draftName, avatar: draftAvatar });
      setEditing(false);
      setSavedMsg(
        res && res.synced === false
          ? "Profil enregistré sur ton téléphone (synchro groupe impossible pour l'instant)"
          : inSession
            ? "Profil enregistré et partagé avec le groupe !"
            : "Profil enregistré !",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={dragStyle}
      className={`pointer-events-auto mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#d9e5f2] bg-white/98 text-[#0b1f3a] shadow-[0_-12px_36px_rgba(11,31,58,0.18)] backdrop-blur-md transition-[max-height] duration-200 ease-out ${
        expanded ? "max-h-[86dvh]" : "max-h-[76dvh]"
      }`}
    >
      {/* Draggable Handle + Header */}
      <div
        {...dragHandlers}
        className="shrink-0 cursor-grab touch-none select-none px-4 pt-2.5 pb-2 active:cursor-grabbing"
      >
        <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[#cbd9e8]" />

        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className={`relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-xl font-extrabold text-white shadow-sm ring-[3px] ring-[#0ea5e9] ${
                glyph.avatarId ? "bg-white" : "bg-[#0ea5e9]"
              }`}
            >
              {glyph.avatarId ? (
                <AvatarFace id={glyph.avatarId} size={56} className="rounded-2xl" />
              ) : profile.name ? (
                glyph.text
              ) : (
                <UserRound className="size-7" />
              )}
              {pill.live && (
                <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-white bg-emerald-500" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate font-display text-xl font-bold text-[#0b1f3a]">{displayName}</h2>
                <span className="shrink-0 rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[10px] font-bold text-[#0369a1]">
                  Moi
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${pill.cls}`}>
                  {pill.text}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs font-medium text-[#475b74]">
                {location
                  ? location.label
                  : gpsStatus === "off"
                    ? "Active le GPS pour te voir sur la carte"
                    : "En attente de ta position GPS"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {hasPos && onLocateSelf && (
              <button
                type="button"
                onClick={onLocateSelf}
                aria-label="Centrer sur ma position"
                className="flex size-8 items-center justify-center rounded-full bg-[#e0f2fe] text-[#0369a1]"
              >
                <LocateFixed className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex size-8 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {/* Live location & stats */}
        <div className="mt-1 rounded-2xl border border-[#d9e5f2] bg-gradient-to-br from-[#f4f8fc] to-[#eaf4fc] p-2.5">
          {hasPos && location && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {inspectTarget && onInspectFeature ? (
                <button
                  type="button"
                  onClick={() => onInspectFeature(inspectTarget)}
                  className="flex min-w-0 items-center gap-2 rounded-full border border-[#cfe3f3] bg-white px-3 py-1.5 text-left shadow-xs active:scale-[0.98]"
                  aria-label={`Voir ${inspectTarget.name} sur la carte`}
                >
                  <LocationIcon location={location} />
                  <span className="truncate text-xs font-bold text-[#0b1f3a]">
                    <span className="text-[#0369a1]">{location.category}</span>
                    {location.name && location.kind !== "off-piste" ? ` · ${location.name}` : ""}
                    {location.kind === "off-piste" && location.name ? ` · secteur ${location.name}` : ""}
                  </span>
                </button>
              ) : (
                <span className="flex min-w-0 items-center gap-2 rounded-full border border-[#cfe3f3] bg-white px-3 py-1.5 shadow-xs">
                  <LocationIcon location={location} />
                  <span className="truncate text-xs font-bold text-[#0b1f3a]">
                    <span className="text-[#0369a1]">{location.category}</span>
                    {location.name && location.kind !== "off-piste" ? ` · ${location.name}` : ""}
                    {location.kind === "off-piste" && location.name ? ` · secteur ${location.name}` : ""}
                  </span>
                </span>
              )}
              {liveStatus && liveStatus !== "unknown" && <StatusBadge status={liveStatus} size="sm" />}
            </div>
          )}

          <div className={`${hasPos && location ? "mt-2" : ""} grid grid-cols-4 gap-1.5`}>
            <StatTile label="Altitude" value={altitude} hint={altitudeHint} />
            <StatTile
              label="Vitesse"
              value={
                fix
                  ? formatFriendSpeed(fix.speed, { accuracy: fix.accuracy })
                  : "—"
              }
            />
            <StatTile
              label="Vitesse max"
              value={outing.startedAt ? `${Math.round(outing.maxMps * 3.6)} km/h` : "—"}
              hint={outing.startedAt ? "sortie" : undefined}
            />
            <StatTile
              label="Distance"
              value={outing.startedAt ? formatKm(outing.distanceM) : "—"}
              hint={outing.startedAt ? "sortie" : undefined}
            />
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <StatTile
              label="Durée"
              value={durationLabel}
              hint={outing.startedAt ? (outing.active ? "en cours" : "terminée") : "sortie non démarrée"}
            />
            <StatTile label="Mis à jour" value={fix ? freshnessFromTs(fix.ts, nowMs) : "—"} />
          </div>
        </div>

        {/* Mon profil */}
        <div className="mt-2.5 rounded-2xl border border-[#d9e5f2] bg-white p-3 shadow-[0_1px_2px_rgba(15,29,42,0.03)]">
          {!editing ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0b1f3a]">Mon profil</p>
                <p className={`text-[11px] ${savedMsg ? "font-semibold text-emerald-700" : "text-[#64748b]"}`}>
                  {savedMsg ??
                    (inSession
                      ? "Ton prénom et ton avatar, visibles par ton groupe"
                      : "Ton prénom et ton avatar, gardés sur ton téléphone")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftName(profile.name);
                  setDraftAvatar(profile.avatar);
                  setEditing(true);
                  setExpanded(true);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#d9e5f2] bg-[#f4f8fc] px-3 py-2 text-xs font-semibold text-[#0b1f3a] transition hover:border-[#0ea5e9] hover:text-[#0369a1] active:scale-95"
              >
                <Pencil className="size-3.5" />
                Modifier
              </button>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#0b1f3a]">Mon profil</span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(profile.name);
                    setDraftAvatar(profile.avatar);
                    setEditing(false);
                  }}
                  aria-label="Annuler"
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="size-4" />
                </button>
              </div>
              <label className="block">
                <span className="text-[11px] font-semibold text-[#475b74]">Prénom / pseudo</span>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={SELF_NAME_MAX_LENGTH}
                  placeholder="Ton prénom"
                  autoComplete="given-name"
                  className="mt-1 w-full rounded-xl border border-[#d9e5f2] bg-[#f8fbff] px-3 py-2 text-sm font-semibold text-[#0b1f3a] outline-none focus:border-[#0ea5e9] focus:bg-white"
                />
              </label>
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#475b74]">Ton avatar</span>
                  {draftAvatar && (
                    <button
                      type="button"
                      onClick={() => setDraftAvatar(null)}
                      className="text-[11px] font-semibold text-[#64748b] underline-offset-2 hover:underline"
                    >
                      Aucun avatar
                    </button>
                  )}
                </div>
                <div className="mt-1 grid grid-cols-5 gap-1.5">
                  {SKIER_AVATARS.map((av) => {
                    const selected = draftAvatar === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setDraftAvatar(selected ? null : av.id)}
                        aria-pressed={selected}
                        aria-label={av.label}
                        className={`flex flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition active:scale-95 ${
                          selected
                            ? "border-[#0ea5e9] bg-[#e0f2fe] ring-2 ring-[#0ea5e9]/30"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <AvatarFace id={av.id} size={34} />
                        <span className="mt-1 max-w-full truncate text-[10px] font-semibold text-slate-700">
                          {av.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(profile.name);
                    setDraftAvatar(profile.avatar);
                    setEditing(false);
                  }}
                  className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-600"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0b1f3a] py-2.5 text-xs font-bold text-white active:scale-[0.98] disabled:opacity-50"
                >
                  <Check className="size-3.5" />
                  {saving ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
