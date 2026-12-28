import { useEffect, useMemo, useState } from "react";
import {
  CableCar,
  Clock,
  Coffee,
  Beer,
  Compass,
  MapPin,
  Mountain,
  Navigation,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { formatDuration } from "@/lib/geo";
import { findMidpointMeetups, type MeetupRecommendation } from "@/lib/meetup";
import {
  distanceBetween,
  formatAltitude,
  formatFreshness,
  formatFriendDistance,
  formatFriendSpeed,
  locateSkierOnDomain,
  type SkierLocation,
} from "@/lib/friend-status";
import type { CatalogItem, Difficulty, SkierLevel } from "@/lib/network";
import { formatRelativeTime, type SessionMember } from "@/lib/sessions-types";
import { SKIER_BG } from "@/lib/ski";

const LEVEL_SHORT: { id: SkierLevel; label: string }[] = [
  { id: "all", label: "Tous niveaux" },
  { id: "no_black", label: "Sans noires" },
  { id: "easy", label: "Vertes & Bleues" },
];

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

export function FriendActionSheet({
  friend,
  userPos,
  gpsActive,
  skierLevel,
  onChangeLevel,
  onRouteToFriend,
  onProposeMeetup,
  onLocateFriend,
  onInspectFeature,
  onClose,
}: {
  friend: SessionMember;
  userPos: { lon: number; lat: number };
  gpsActive: boolean;
  skierLevel: SkierLevel;
  onChangeLevel: (level: SkierLevel) => void;
  onRouteToFriend: (friend: SessionMember) => void;
  onProposeMeetup: (friend: SessionMember, spot: MeetupRecommendation) => Promise<void>;
  onLocateFriend: (friend: SessionMember) => void;
  /** Opens the piste / lift / resto the friend is currently on. */
  onInspectFeature?: (item: CatalogItem) => void;
  onClose: () => void;
}) {
  const [showMeetups, setShowMeetups] = useState(false);
  const [sendingSpotId, setSendingSpotId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  const hasPos = friend.lon != null && friend.lat != null;
  const rel = formatRelativeTime(friend.lastFixAt, nowMs);
  const firstName = friend.name.trim().split(/\s+/)[0] || friend.name;

  const location = useMemo(
    () =>
      hasPos
        ? locateSkierOnDomain({ lat: friend.lat, lon: friend.lon, speed: friend.speed })
        : null,
    [hasPos, friend.lat, friend.lon, friend.speed],
  );
  const distanceM = gpsActive ? distanceBetween(userPos, friend) : null;
  const inspectTarget = location?.target ?? null;

  const meetups = useMemo(() => {
    if (!showMeetups || !hasPos) return [];
    return findMidpointMeetups(userPos, { lon: friend.lon!, lat: friend.lat! }, skierLevel, 3);
  }, [showMeetups, hasPos, userPos, friend.lon, friend.lat, skierLevel]);

  const handlePropose = async (spot: MeetupRecommendation) => {
    setSendingSpotId(spot.id);
    try {
      await onProposeMeetup(friend, spot);
    } finally {
      setSendingSpotId(null);
    }
  };

  return (
    <div className="pointer-events-auto mx-auto flex max-h-[68dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#d9e5f2] bg-white/98 text-[#0b1f3a] shadow-[0_-12px_36px_rgba(11,31,58,0.18)] backdrop-blur-md">
      <div className="min-h-0 shrink overflow-y-auto px-4 pt-2.5 pb-3">
        <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[#cbd9e8]" />

        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex size-11 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-white shadow-sm ${
                SKIER_BG[friend.colorIndex % SKIER_BG.length]
              }`}
            >
              {friend.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-xl font-bold text-[#0b1f3a]">
                  {friend.name}
                </h2>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    !rel.stale && friend.gpsActive
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-[#f4f8fc] text-[#64748b]"
                  }`}
                >
                  {rel.text}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs font-medium text-[#475b74]">
                {location ? location.label : "Position GPS pas encore partagée"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {hasPos && (
              <button
                type="button"
                onClick={() => onLocateFriend(friend)}
                aria-label="Centrer sur cet ami"
                className="flex size-8 items-center justify-center rounded-full bg-[#e0f2fe] text-[#0369a1]"
              >
                <MapPin className="size-4" />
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

        {/* Live location & stats */}
        {hasPos && location && (
          <div className="mt-3 rounded-2xl border border-[#d9e5f2] bg-gradient-to-br from-[#f4f8fc] to-[#eaf4fc] p-2.5">
            <div className="flex items-center justify-between gap-2">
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
                    {location.kind === "off-piste" && location.name
                      ? ` · secteur ${location.name}`
                      : ""}
                  </span>
                </button>
              ) : (
                <span className="flex min-w-0 items-center gap-2 rounded-full border border-[#cfe3f3] bg-white px-3 py-1.5 shadow-xs">
                  <LocationIcon location={location} />
                  <span className="truncate text-xs font-bold text-[#0b1f3a]">
                    <span className="text-[#0369a1]">{location.category}</span>
                    {location.name && location.kind !== "off-piste" ? ` · ${location.name}` : ""}
                    {location.kind === "off-piste" && location.name
                      ? ` · secteur ${location.name}`
                      : ""}
                  </span>
                </span>
              )}
              {rel.stale && (
                <span className="shrink-0 rounded-full bg-[#fff1eb] px-2 py-0.5 text-[10px] font-semibold text-[#c2410c]">
                  Dernière position connue
                </span>
              )}
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              <StatTile
                label="Altitude"
                value={formatAltitude(location.ele)}
                hint={location.eleSource === "domain" ? "carte" : undefined}
              />
              <StatTile label="Vitesse" value={formatFriendSpeed(friend.speed)} />
              <StatTile label="Distance" value={formatFriendDistance(distanceM)} />
              <StatTile label="Mis à jour" value={formatFreshness(friend.lastFixAt, nowMs)} />
            </div>
          </div>
        )}

        {/* Two Primary Actions */}
        {hasPos ? (
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onRouteToFriend(friend)}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#0b1f3a] px-3 py-3 text-xs font-bold text-white shadow-sm transition active:scale-[0.98]"
            >
              <Navigation className="size-4 text-[#38bdf8]" />
              Aller vers {firstName}
            </button>
            <button
              type="button"
              onClick={() => setShowMeetups((v) => !v)}
              className={`flex items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-xs font-bold shadow-sm transition active:scale-[0.98] ${
                showMeetups
                  ? "bg-[#0ea5e9] text-white"
                  : "border border-[#bae6fd] bg-[#e0f2fe] text-[#0369a1]"
              }`}
            >
              <Sparkles className="size-4" />
              Point de rencontre
            </button>
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-[#f4f8fc] px-3 py-2 text-xs text-[#64748b]">
            {firstName} n&apos;a pas encore partagé sa position GPS.
          </p>
        )}
      </div>

      {/* Midpoint Meetup Recommendations */}
      {showMeetups && hasPos && (
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-[#e8f0f7] bg-[#f4f8fc]/70 px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a]">
              <Compass className="size-3.5 text-[#0ea5e9]" />
              <span>Rendez-vous à mi-chemin</span>
            </div>
            {!gpsActive && (
              <span className="rounded-full bg-[#fff1eb] px-2 py-0.5 text-[10px] font-semibold text-[#c2410c]">
                Depuis Front de Neige (GPS off)
              </span>
            )}
          </div>

          {/* Quick Level Selector */}
          <div className="mb-2.5 flex gap-1">
            {LEVEL_SHORT.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeLevel(opt.id)}
                className={`flex-1 rounded-xl px-2 py-1 text-[11px] font-bold transition ${
                  skierLevel === opt.id
                    ? "bg-[#0b1f3a] text-white"
                    : "bg-white text-[#475b74] border border-[#d9e5f2]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {meetups.length === 0 ? (
            <p className="rounded-2xl border border-[#fed7aa] bg-[#fff1eb] px-3 py-2.5 text-xs font-medium text-[#c2410c]">
              Aucun point de rencontre joignable pour ce niveau de ski. Essaie « Tous niveaux ».
            </p>
          ) : (
            <div className="space-y-2">
              {meetups.map((spot, idx) => (
                <div
                  key={spot.id}
                  className={`rounded-2xl border p-3 shadow-xs ${
                    idx === 0 ? "border-[#0ea5e9] bg-white" : "border-[#d9e5f2] bg-white/90"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {idx === 0 && (
                          <span className="rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[10px] font-bold text-[#0369a1]">
                            Idéal
                          </span>
                        )}
                        <span className="truncate text-sm font-bold text-[#0b1f3a]">
                          {spot.name}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#475b74]">
                        <span className="inline-flex items-center gap-1 text-[#0369a1]">
                          <Clock className="size-3" />
                          Toi : {formatDuration(spot.userSeconds)}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-[#0b1f3a]">
                          {firstName} : {formatDuration(spot.friendSeconds)}
                        </span>
                      </div>
                    </div>
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-xl bg-[#fff1eb] text-[#ff5a1f]">
                      {spot.kind === "food" ? (
                        <Coffee className="size-3.5" />
                      ) : (
                        <MapPin className="size-3.5" />
                      )}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={sendingSpotId !== null}
                    onClick={() => handlePropose(spot)}
                    className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#ff5a1f] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#ea4e14] active:scale-[0.98] disabled:opacity-60"
                  >
                    <Send className="size-3.5" />
                    {sendingSpotId === spot.id ? "Envoi au groupe…" : "Proposer ce rendez-vous"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
