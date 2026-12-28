import { useEffect, useMemo, useState } from "react";
import {
  Beer,
  Bell,
  CableCar,
  Check,
  Clock,
  Coffee,
  Compass,
  MapPin,
  Mountain,
  Navigation,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { skierBadgeGlyph } from "@/lib/avatars";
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
import { useSheetDrag } from "@/lib/use-sheet-drag";

const LEVEL_SHORT: { id: SkierLevel; label: string }[] = [
  { id: "all", label: "Tous niveaux" },
  { id: "no_black", label: "Sans noires" },
  { id: "easy", label: "Vertes & Bleues" },
];

const FRIEND_PING_CHIPS = [
  "On se rejoint ?",
  "Je t'attends en bas",
  "Pause resto ?",
] as const;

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
  displayName,
  hasLocalAlias,
  userPos,
  gpsActive,
  skierLevel,
  onChangeLevel,
  onRouteToFriend,
  onProposeMeetup,
  onPingFriend,
  onRenameLocal,
  onLocateFriend,
  onInspectFeature,
  onClose,
}: {
  friend: SessionMember;
  /** Resolved display name (local nickname if set, else friend.name). */
  displayName?: string;
  hasLocalAlias?: boolean;
  userPos: { lon: number; lat: number };
  gpsActive: boolean;
  skierLevel: SkierLevel;
  onChangeLevel: (level: SkierLevel) => void;
  onRouteToFriend: (friend: SessionMember) => void;
  onProposeMeetup: (friend: SessionMember, spot: MeetupRecommendation) => Promise<void>;
  onPingFriend?: (friend: SessionMember, message: string) => Promise<boolean>;
  onRenameLocal?: (memberId: string, nickname: string | null) => void;
  onLocateFriend: (friend: SessionMember) => void;
  /** Opens the piste / lift / resto the friend is currently on. */
  onInspectFeature?: (item: CatalogItem) => void;
  onClose: () => void;
}) {
  const effectiveName = (displayName?.trim() || friend.name).trim();
  const [expanded, setExpanded] = useState(false);
  const [showMeetups, setShowMeetups] = useState(false);
  const [sendingSpotId, setSendingSpotId] = useState<string | null>(null);
  const [showPingBox, setShowPingBox] = useState(false);
  const [pingMsg, setPingMsg] = useState("");
  const [sendingPing, setSendingPing] = useState(false);
  const [pingSentFeedback, setPingSentFeedback] = useState(false);
  const [editingAlias, setEditingAlias] = useState(false);
  const [aliasDraft, setAliasDraft] = useState(effectiveName);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setAliasDraft(effectiveName);
  }, [effectiveName, friend.id]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  const { dragStyle, dragHandlers } = useSheetDrag({
    isExpanded: expanded,
    onExpand: () => setExpanded(true),
    onCollapse: () => setExpanded(false),
    onDismiss: onClose,
    onTapHandle: () => setExpanded((v) => !v),
  });

  const hasPos = friend.lon != null && friend.lat != null;
  const rel = formatRelativeTime(friend.lastFixAt, nowMs);
  const firstName = effectiveName.split(/\s+/)[0] || effectiveName;
  const glyph = skierBadgeGlyph(effectiveName, friend.avatar);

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

  const handleSaveAlias = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = aliasDraft.trim();
    if (!trimmed || trimmed === friend.name) {
      onRenameLocal?.(friend.id, null);
    } else {
      onRenameLocal?.(friend.id, trimmed);
    }
    setEditingAlias(false);
  };

  const handleSendCustomPing = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || !onPingFriend || sendingPing) return;
    setSendingPing(true);
    try {
      const ok = await onPingFriend(friend, cleaned);
      if (ok) {
        setPingMsg("");
        setShowPingBox(false);
        setPingSentFeedback(true);
        window.setTimeout(() => setPingSentFeedback(false), 2600);
      }
    } finally {
      setSendingPing(false);
    }
  };

  return (
    <div
      style={dragStyle}
      className={`pointer-events-auto mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#d9e5f2] bg-white/98 text-[#0b1f3a] shadow-[0_-12px_36px_rgba(11,31,58,0.18)] backdrop-blur-md transition-[max-height] duration-200 ease-out ${
        expanded ? "max-h-[84dvh]" : "max-h-[68dvh]"
      }`}
    >
      {/* Draggable Handle + Header */}
      <div
        {...dragHandlers}
        className="shrink-0 cursor-grab select-none px-4 pt-2.5 pb-2 active:cursor-grabbing"
      >
        <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[#cbd9e8]" />

        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className={`relative flex size-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ring-2 ring-white ${
                SKIER_BG[friend.colorIndex % SKIER_BG.length]
              } ${glyph.isEmoji ? "text-2xl" : "text-lg font-extrabold"}`}
            >
              {glyph.text}
              {!rel.stale && friend.gpsActive && (
                <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              {editingAlias ? (
                <form onSubmit={handleSaveAlias} className="space-y-1">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={aliasDraft}
                      onChange={(e) => setAliasDraft(e.target.value)}
                      maxLength={22}
                      autoFocus
                      placeholder={friend.name}
                      className="min-w-0 flex-1 rounded-xl border border-[#0ea5e9] bg-[#f8fbff] px-2.5 py-1 text-sm font-bold text-[#0b1f3a] outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Enregistrer le surnom"
                      className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#0b1f3a] text-white active:scale-95"
                    >
                      <Check className="size-3.5" />
                    </button>
                    {hasLocalAlias && (
                      <button
                        type="button"
                        onClick={() => {
                          onRenameLocal?.(friend.id, null);
                          setAliasDraft(friend.name);
                          setEditingAlias(false);
                        }}
                        aria-label="Revenir au nom d'origine"
                        title="Revenir au nom d'origine"
                        className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#f4f8fc] text-[#475b74] active:scale-95"
                      >
                        <RotateCcw className="size-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAliasDraft(effectiveName);
                        setEditingAlias(false);
                      }}
                      aria-label="Annuler"
                      className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#f4f8fc] text-[#64748b] active:scale-95"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  <p className="text-[10px] text-[#64748b]">
                    Surnom local · visible uniquement sur ton téléphone
                  </p>
                </form>
              ) : (
                <>
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate font-display text-xl font-bold text-[#0b1f3a]">
                      {effectiveName}
                    </h2>
                    {onRenameLocal && (
                      <button
                        type="button"
                        onClick={() => {
                          setAliasDraft(effectiveName);
                          setEditingAlias(true);
                        }}
                        aria-label="Renommer localement"
                        title="Donner un surnom local"
                        className="flex size-6 shrink-0 items-center justify-center rounded-lg text-[#64748b] transition hover:bg-[#f4f8fc] hover:text-[#0b1f3a] active:scale-95"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    )}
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
                </>
              )}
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
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3.5">
        {/* Live location & stats */}
        {hasPos && location && (
          <div className="mt-1 rounded-2xl border border-[#d9e5f2] bg-gradient-to-br from-[#f4f8fc] to-[#eaf4fc] p-2.5">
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

        {/* Primary Actions */}
        {hasPos ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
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
              onClick={() => {
                setShowMeetups((v) => {
                  const next = !v;
                  if (next) setExpanded(true);
                  return next;
                });
              }}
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
          <p className="mt-2.5 rounded-xl bg-[#f4f8fc] px-3 py-2 text-xs text-[#64748b]">
            {firstName} n&apos;a pas encore partagé sa position GPS.
          </p>
        )}

        {/* Ping friend with a custom message */}
        {onPingFriend && (
          <div className="mt-2.5">
            {!showPingBox ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPingBox(true);
                    setExpanded(true);
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[#ffd8c7] bg-[#fff5f0] px-3 py-2.5 text-xs font-bold text-[#c2410c] transition hover:bg-[#ffebe0] active:scale-[0.98]"
                >
                  <Bell className="size-3.5 text-[#ff5a1f]" />
                  Pinger {firstName} avec un message
                </button>
                {pingSentFeedback && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    <Check className="size-3" />
                    Ping envoyé !
                  </span>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#ffd8c7] bg-[#fff8f5] p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#c2410c]">
                    <Bell className="size-3.5 text-[#ff5a1f]" />
                    Pinger {firstName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPingBox(false)}
                    aria-label="Fermer le message"
                    className="rounded-full p-1 text-[#64748b] hover:bg-white"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>

                <div className="mb-2 flex flex-wrap gap-1.5">
                  {FRIEND_PING_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={sendingPing}
                      onClick={() => void handleSendCustomPing(chip)}
                      className="rounded-full border border-[#ffd8c7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#9a3412] transition hover:border-[#ff5a1f] active:scale-95 disabled:opacity-50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendCustomPing(pingMsg);
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={pingMsg}
                    onChange={(e) => setPingMsg(e.target.value)}
                    maxLength={120}
                    placeholder="Ex. On se rejoint en bas ?"
                    className="min-w-0 flex-1 rounded-xl border border-[#e2ecf6] bg-white px-3 py-2 text-xs font-medium text-[#0b1f3a] outline-none focus:border-[#ff5a1f]"
                  />
                  <button
                    type="submit"
                    disabled={sendingPing || !pingMsg.trim()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#ff5a1f] px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#ea4e14] active:scale-95 disabled:opacity-45"
                  >
                    <Send className="size-3.5" />
                    Envoyer
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* Midpoint Meetup Recommendations */}
        {showMeetups && hasPos && (
          <div className="mt-3 rounded-2xl border border-[#e2ecf6] bg-[#f4f8fc]/80 p-3">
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
                      : "border border-[#d9e5f2] bg-white text-[#475b74]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {meetups.length === 0 ? (
              <p className="rounded-xl bg-white px-3 py-2.5 text-xs text-[#64748b]">
                Aucun point de rencontre accessible avec ce niveau de pistes. Essaie « Tous niveaux ».
              </p>
            ) : (
              <div className="space-y-2">
                {meetups.map((spot, idx) => (
                  <div
                    key={spot.id}
                    className="rounded-2xl border border-[#d9e5f2] bg-white p-2.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {idx === 0 && (
                            <span className="rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[10px] font-bold text-[#0369a1]">
                              Meilleur choix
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
    </div>
  );
}
