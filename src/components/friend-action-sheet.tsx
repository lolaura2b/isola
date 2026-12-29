import { useEffect, useMemo, useRef, useState } from "react";
import {
  Beer,
  CableCar,
  Check,
  Clock,
  Coffee,
  Compass,
  Lock,
  MapPin,
  MessageCircle,
  Mountain,
  Navigation,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { AvatarFace } from "@/components/avatar-face";
import { RdvCard, RdvPicker } from "@/components/rdv-chat";
import { decodeRdv, encodeRdv, hasRepliedToRdv, rdvReply, type RdvSpot } from "@/lib/rdv";
import { skierBadgeGlyph } from "@/lib/avatars";
import { formatDuration } from "@/lib/geo";
import { findMidpointMeetups, type MeetupRecommendation } from "@/lib/meetup";
import { planRoute } from "@/lib/network";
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
import {
  formatRelativeTime,
  type SessionMember,
  type SessionMessage,
} from "@/lib/sessions-types";
import { SKIER_BG } from "@/lib/ski";
import { useSheetDrag } from "@/lib/use-sheet-drag";

const LEVEL_SHORT: { id: SkierLevel; label: string }[] = [
  { id: "all", label: "Tous niveaux" },
  { id: "no_black", label: "Sans noires" },
  { id: "easy", label: "Vertes & Bleues" },
];

const QUICK_DM_CHIPS = [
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
  meId,
  displayName,
  hasLocalAlias,
  userPos,
  gpsActive,
  skierLevel,
  privateMessages = [],
  onChangeLevel,
  onRouteToFriend,
  onProposeMeetup,
  onSendPrivateMessage,
  onGoToRdv,
  onRenameLocal,
  onLocateFriend,
  onInspectFeature,
  closedSegmentIds,
  onClose,
}: {
  friend: SessionMember;
  meId?: string;
  /** Resolved display name (local nickname if set, else friend.name). */
  displayName?: string;
  hasLocalAlias?: boolean;
  userPos: { lon: number; lat: number };
  gpsActive: boolean;
  skierLevel: SkierLevel;
  privateMessages?: SessionMessage[];
  onChangeLevel: (level: SkierLevel) => void;
  onRouteToFriend: (friend: SessionMember) => void;
  onProposeMeetup: (friend: SessionMember, spot: MeetupRecommendation) => Promise<void>;
  onSendPrivateMessage?: (
    friend: SessionMember,
    message: string,
    pinOnMap: boolean,
  ) => Promise<boolean>;
  onGoToRdv?: (spot: RdvSpot) => void;
  onRenameLocal?: (memberId: string, nickname: string | null) => void;
  onLocateFriend: (friend: SessionMember) => void;
  /** Opens the piste / lift / resto the friend is currently on. */
  onInspectFeature?: (item: CatalogItem) => void;
  /** Live closed lifts/pistes (official bulletin), avoided by meetup suggestions. */
  closedSegmentIds?: ReadonlySet<string>;
  onClose: () => void;
}) {
  const effectiveName = (displayName?.trim() || friend.name).trim();
  const [expanded, setExpanded] = useState(false);
  const [showMeetups, setShowMeetups] = useState(false);
  const [sendingSpotId, setSendingSpotId] = useState<string | null>(null);
  const [dmText, setDmText] = useState("");
  const [pinOnMap, setPinOnMap] = useState(false);
  const [sendingDm, setSendingDm] = useState(false);
  const [editingAlias, setEditingAlias] = useState(false);
  const [aliasDraft, setAliasDraft] = useState(effectiveName);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const dmEndRef = useRef<HTMLDivElement | null>(null);
  const meetupRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (showMeetups) meetupRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [showMeetups]);

  useEffect(() => {
    setAliasDraft(effectiveName);
  }, [effectiveName, friend.id]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    dmEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [privateMessages.length, friend.id]);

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
    return findMidpointMeetups(userPos, { lon: friend.lon!, lat: friend.lat! }, skierLevel, 3, {
      closedSegmentIds,
    });
  }, [showMeetups, hasPos, userPos, friend.lon, friend.lat, skierLevel, closedSegmentIds]);

  // Direct route to the friend, avoiding closed lifts/pistes when the live status is known.
  const directRouteBlocked = useMemo(() => {
    if (!hasPos || !closedSegmentIds || closedSegmentIds.size === 0) return false;
    const plan = planRoute(userPos.lon, userPos.lat, friend.lon!, friend.lat!, {
      level: skierLevel,
      closedSegmentIds,
    });
    return !plan.ok && plan.blockedByClosures === true;
  }, [hasPos, closedSegmentIds, userPos.lon, userPos.lat, friend.lon, friend.lat, skierLevel]);

  const handlePropose = async (spot: MeetupRecommendation) => {
    setSendingSpotId(spot.id);
    try {
      await onProposeMeetup(friend, spot);
      setShowMeetups(false);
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

  const handleSendDm = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || !onSendPrivateMessage || sendingDm) return;
    setSendingDm(true);
    try {
      const ok = await onSendPrivateMessage(friend, cleaned, pinOnMap);
      if (ok) {
        setDmText("");
        setPinOnMap(false);
      }
    } finally {
      setSendingDm(false);
    }
  };

  return (
    <div
      style={dragStyle}
      className={`pointer-events-auto mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#d9e5f2] bg-white/98 text-[#0b1f3a] shadow-[0_-12px_36px_rgba(11,31,58,0.18)] backdrop-blur-md transition-[max-height] duration-200 ease-out ${
        expanded ? "max-h-[86dvh]" : "max-h-[72dvh]"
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
              className={`relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-white shadow-sm ring-2 ring-white ${
                glyph.avatarId ? "bg-white" : SKIER_BG[friend.colorIndex % SKIER_BG.length]
              } text-lg font-extrabold`}
            >
              {glyph.avatarId ? (
                <AvatarFace id={glyph.avatarId} size={48} className="rounded-2xl" />
              ) : (
                glyph.text
              )}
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
              <StatTile
                label="Vitesse"
                value={formatFriendSpeed(friend.speed, {
                  accuracy: friend.accuracy,
                  lastFixAt: friend.lastFixAt,
                  nowMs,
                })}
              />
              <StatTile label="Distance" value={formatFriendDistance(distanceM)} />
              <StatTile label="Mis à jour" value={formatFreshness(friend.lastFixAt, nowMs)} />
            </div>
          </div>
        )}

        {/* Primary Actions */}
        {hasPos ? (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onRouteToFriend(friend)}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#0b1f3a] px-3 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98]"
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
              className={`flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-bold shadow-sm transition active:scale-[0.98] ${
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
          <>
            <p className="mt-2.5 rounded-xl bg-[#f4f8fc] px-3 py-2 text-xs text-[#64748b]">
              {firstName} n&apos;a pas encore partagé sa position GPS.
            </p>
            {onSendPrivateMessage && (
              <button
                type="button"
                onClick={() => {
                  setShowMeetups((v) => {
                    if (!v) setExpanded(true);
                    return !v;
                  });
                }}
                className={`mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-bold shadow-sm transition active:scale-[0.98] ${
                  showMeetups
                    ? "bg-[#0ea5e9] text-white"
                    : "border border-[#bae6fd] bg-[#e0f2fe] text-[#0369a1]"
                }`}
              >
                <Sparkles className="size-4" />
                Point de rencontre
              </button>
            )}
          </>
        )}
        {directRouteBlocked && (
          <p className="mt-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#b91c1c]">
            Aucun itinéraire 100 % ouvert vers {firstName} (remontées/pistes fermées). L&apos;itinéraire
            proposera d&apos;inclure les fermées.
          </p>
        )}

        {/* Private 1-to-1 Chat with this friend */}
        {onSendPrivateMessage && (
          <div className="mt-3 rounded-2xl border border-[#d9e5f2] bg-[#f8fbff] p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a]">
                <MessageCircle className="size-3.5 text-[#0ea5e9]" />
                Chat privé avec {firstName}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#64748b] ring-1 ring-[#e2ecf6]">
                <Lock className="size-2.5" />
                Entre vous deux
              </span>
            </div>

            {/* Private message thread */}
            <div
              className={`min-h-[76px] space-y-1.5 overflow-y-auto rounded-xl border border-[#e2ecf6] bg-white p-2.5 ${
                privateMessages.some((m) => decodeRdv(m.body)) ? "max-h-[260px]" : "max-h-[170px]"
              }`}
            >
              {privateMessages.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#94a3b8]">
                  Démarre une discussion privée avec {firstName}
                </p>
              ) : (
                privateMessages.map((msg, idx) => {
                  const rdv = decodeRdv(msg.body);
                  const isMe = msg.memberId === meId;
                  const timeStr = new Date(msg.createdAt).toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                    >
                      <span className="mb-0.5 px-1 text-[9.5px] font-medium text-[#94a3b8]">
                        {isMe ? "Toi" : firstName} · {timeStr}
                      </span>
                      {rdv ? (
                        <RdvCard
                          rdv={rdv}
                          proposer={firstName}
                          isMe={isMe}
                          replied={hasRepliedToRdv(privateMessages, idx, meId, rdv.spot)}
                          onGo={onGoToRdv}
                          onComing={() => onSendPrivateMessage(friend, rdvReply(rdv.spot), false)}
                        />
                      ) : (
                        <div
                          className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-snug ${
                            isMe
                              ? "rounded-br-sm bg-[#0b1f3a] text-white"
                              : "rounded-bl-sm border border-[#e2ecf6] bg-[#f4f8fc] text-[#0b1f3a]"
                          }`}
                        >
                          {msg.body}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={dmEndRef} />
            </div>

            {/* Quick 1-tap chips */}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_DM_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={sendingDm}
                  onClick={() => void handleSendDm(chip)}
                  className="rounded-full border border-[#d9e5f2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0b1f3a] transition hover:border-[#0ea5e9] hover:text-[#0369a1] active:scale-95 disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Input + Send */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendDm(dmText);
              }}
              className="mt-2 flex items-center gap-1.5"
            >
              <input
                type="text"
                value={dmText}
                onFocus={() => setExpanded(true)}
                onChange={(e) => setDmText(e.target.value)}
                maxLength={400}
                placeholder={`Écrire à ${firstName}…`}
                className="min-w-0 flex-1 rounded-xl border border-[#d9e5f2] bg-white px-3 py-2 text-xs text-[#0b1f3a] placeholder:text-[#94a3b8] outline-none focus:border-[#0ea5e9]"
              />
              <button
                type="submit"
                disabled={sendingDm || !dmText.trim()}
                aria-label="Envoyer le message privé"
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#0ea5e9] text-white shadow-xs active:scale-95 disabled:opacity-45"
              >
                <Send className="size-3.5" />
              </button>
            </form>

            {/* Optional pin checkbox — UNCHECKED by default */}
            <label className="mt-2 flex cursor-pointer items-center gap-2 select-none text-[11px] font-medium text-[#475b74]">
              <input
                type="checkbox"
                checked={pinOnMap}
                onChange={(e) => setPinOnMap(e.target.checked)}
                className="size-3.5 rounded border-[#cbd9e8] accent-[#0ea5e9]"
              />
              <span>📍 Épingler ma position sur la carte</span>
            </label>
          </div>
        )}

        {/* Midpoint Meetup Proposals */}
        {showMeetups && (hasPos || onSendPrivateMessage) && (
          <div ref={meetupRef} className="mt-3 space-y-2.5 border-t border-[#e2ecf6] pt-3">
            {onSendPrivateMessage && (
              <RdvPicker
                compact
                onPropose={(spot, time) =>
                  onSendPrivateMessage(friend, encodeRdv(spot, time), false)
                }
                onClose={() => setShowMeetups(false)}
              />
            )}
            {hasPos && (
              <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Compass className="size-3.5 text-[#0369a1]" />
                <span className="text-[11px] font-bold tracking-wider text-[#475b74] uppercase">
                  Meilleurs points de rencontre
                </span>
              </div>
              <div className="flex gap-1">
                {LEVEL_SHORT.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => onChangeLevel(lvl.id)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                      skierLevel === lvl.id
                        ? "bg-[#0b1f3a] text-white"
                        : "bg-[#f4f8fc] text-[#64748b]"
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>

            {meetups.length === 0 ? (
              <p className="rounded-xl bg-[#f4f8fc] px-3 py-2.5 text-xs text-[#64748b]">
                Aucun point de rencontre trouvé pour ce niveau de piste.
              </p>
            ) : (
              <div className="space-y-2">
                {meetups.map((spot, idx) => (
                  <div
                    key={spot.id}
                    className="rounded-2xl border border-[#d9e5f2] bg-[#f8fbff] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#0b1f3a] text-[10px] font-bold text-white">
                            {idx + 1}
                          </span>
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
                      {sendingSpotId === spot.id ? "Envoi…" : "Proposer ce rendez-vous"}
                    </button>
                  </div>
                ))}
              </div>
            )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
