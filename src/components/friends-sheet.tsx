import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  LogOut,
  MapPin,
  MessageCircle,
  QrCode,
  Radio,
  Send,
  Share2,
  Trash2,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { AvatarFace } from "@/components/avatar-face";
import { RdvCard, RdvPicker } from "@/components/rdv-chat";
import { decodeRdv, encodeRdv, hasRepliedToRdv, rdvReply, type RdvSpot } from "@/lib/rdv";
import { SKIER_AVATARS, skierBadgeGlyph, type AvatarId } from "@/lib/avatars";
import { formatAltitude, formatFriendSpeed, locateSkierOnDomain } from "@/lib/friend-status";
import { generateQrSvgDataUrl } from "@/lib/qr";
import {
  formatRelativeTime,
  type SessionCredentials,
  type SessionMember,
  type SessionMessage,
  type SessionPing,
} from "@/lib/sessions-types";
import { SKIER_BG, normalizeCode } from "@/lib/ski";
import { activeSos, isSos, pingGlyph } from "@/lib/sos";
import { SosControl } from "@/components/sos";
import { useSheetDrag } from "@/lib/use-sheet-drag";
import { useVisibleClock } from "@/lib/use-visible-clock";

function AvatarPicker({
  value,
  onChange,
}: {
  value: AvatarId | null;
  onChange: (next: AvatarId | null) => void;
}) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {SKIER_AVATARS.map((av) => {
        const selected = value === av.id;
        return (
          <button
            key={av.id}
            type="button"
            onClick={() => onChange(selected ? null : av.id)}
            aria-pressed={selected}
            className={`flex flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition active:scale-95 ${
              selected
                ? "border-[#0ea5e9] bg-[#e0f2fe] ring-2 ring-[#0ea5e9]/30"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <AvatarFace id={av.id} size={34} />
            <span className="mt-1 truncate text-[10px] font-semibold text-slate-700">
              {av.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function FriendsSheet({
  creds,
  members,
  pings,
  messages,
  syncStatus,
  error,
  busy,
  unreadChat,
  unreadByFriend = {},
  initialJoinCode,
  defaultName,
  defaultAvatar,
  gpsActive,
  resolveName,
  onEnableGps,
  onCreate,
  onJoin,
  onLeave,
  onKick,
  onSendSos,
  onDeletePing,
  onSendMessage,
  onGoToRdv,
  onLocateMember,
  onSelectFriend,
  onLocatePing,
  onChatOpenChange,
  onClose,
}: {
  creds: SessionCredentials | null;
  members: SessionMember[];
  pings: SessionPing[];
  messages: SessionMessage[];
  syncStatus: "idle" | "syncing" | "live" | "retrying";
  error: string | null;
  busy: boolean;
  unreadChat: number;
  unreadByFriend?: Record<string, number>;
  initialJoinCode: string;
  defaultName: string;
  defaultAvatar: AvatarId | null;
  gpsActive: boolean;
  resolveName?: (memberId: string, fallbackName: string) => string;
  onEnableGps: () => void;
  onCreate: (name: string, avatar?: AvatarId | null) => Promise<unknown>;
  onJoin: (code: string, name: string, avatar?: AvatarId | null) => Promise<unknown>;
  onLeave: () => Promise<void>;
  onKick: (targetId: string) => Promise<void>;
  onSendSos: () => Promise<boolean>;
  onDeletePing?: (pingId: string) => Promise<boolean>;
  onSendMessage: (body: string) => Promise<boolean>;
  onGoToRdv?: (spot: RdvSpot) => void;
  onLocateMember: (member: SessionMember) => void;
  onSelectFriend?: (member: SessionMember) => void;
  onLocatePing: (ping: SessionPing) => void;
  onChatOpenChange: (open: boolean) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(defaultName);
  const [avatar, setAvatar] = useState<AvatarId | null>(defaultAvatar);
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [tab, setTab] = useState<"skiers" | "chat">("skiers");
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [showRdv, setShowRdv] = useState(false);
  const rdvRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showRdv) rdvRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [showRdv]);
  const nowMs = useVisibleClock(15000);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { dragStyle, dragHandlers } = useSheetDrag({
    onDismiss: onClose,
  });

  useEffect(() => {
    if (initialJoinCode) setJoinCode(initialJoinCode);
  }, [initialJoinCode]);

  useEffect(() => {
    onChatOpenChange(Boolean(creds && tab === "chat"));
    return () => onChatOpenChange(false);
  }, [creds, tab, onChatOpenChange]);

  useEffect(() => {
    if (tab === "chat") {
      const list = chatEndRef.current?.parentElement;
      if (list) list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
    }
  }, [messages.length, tab]);

  const inviteUrl = useMemo(() => {
    if (!creds || typeof window === "undefined") return "";
    return `${window.location.origin}/?join=${creds.code}`;
  }, [creds]);

  const qrDataUrl = useMemo(() => {
    if (!showQr || !inviteUrl) return "";
    return generateQrSvgDataUrl(inviteUrl);
  }, [showQr, inviteUrl]);

  const displayNameOf = (memberId: string, fallbackName: string) =>
    resolveName ? resolveName(memberId, fallbackName) : fallbackName;

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareInvite = async () => {
    if (!creds || !inviteUrl) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Isola Piste · Groupe ${creds.code}`,
          text: `Rejoins ma session ski sur Isola 2000 (code ${creds.code})`,
          url: inviteUrl,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyInvite();
  };

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || sendingMsg) return;
    setSendingMsg(true);
    const ok = await onSendMessage(chatText.trim());
    if (ok) setChatText("");
    setSendingMsg(false);
  };

  const groupMessages = messages.filter((m) => !m.recipientId);
  const mySos = creds
    ? (activeSos(pings, members, nowMs).find((p) => p.memberId === creds.memberId) ?? null)
    : null;
  const pins = pings.filter((p) => !isSos(p));

  return (
    <div
      style={dragStyle}
      className="pointer-events-auto mx-auto flex max-h-[min(82dvh,calc(100dvh_-_var(--fn-space,_60px)_-_8px_-_env(safe-area-inset-top)))] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-200/90 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-md"
    >
      {/* Draggable Header */}
      <div
        {...dragHandlers}
        className={`shrink-0 cursor-grab select-none px-4 active:cursor-grabbing ${creds ? "pt-2 pb-1" : "pt-3 pb-2"}`}
      >
        <div className={`mx-auto h-1.5 w-11 rounded-full bg-slate-300 ${creds ? "mb-1" : "mb-2.5"}`} />
        <div className="flex items-center justify-between gap-2">
          {creds ? (
            <div className="min-w-0 flex-1">
              <h2 className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap font-display text-lg font-bold leading-tight text-slate-950 max-[359px]:text-base">
                <span>Session {creds.code}</span>
                <span className="truncate font-sans text-sm font-medium text-slate-500">
                  · {members.length}/8 skieurs
                </span>
              </h2>
              {syncStatus === "retrying" && (
                <p className="text-xs text-amber-700">Réseau faible · reconnexion auto…</p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-2xl bg-[#0ea5e9]/12 text-[#0ea5e9]">
                <Users className="size-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold leading-tight text-slate-950">
                  Skier entre amis
                </h2>
                <p className="text-xs text-slate-500">
                  Partage ta position et discute avec tes amis
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className={`flex shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 active:bg-slate-200 ${creds ? "size-11" : "size-9"}`}
          >
            <X className="size-5" />
          </button>
        </div>

        {error && (
          <div className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
      </div>

      {/* Content */}
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 ${creds ? "pb-2" : "pb-5"}`}>
        {!creds ? (
          /* Create / Join Flow */
          <div className="space-y-4 pt-1">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Ton prénom</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={22}
                placeholder="Ex : Jean-Romain"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-medium text-slate-900 outline-none focus:border-[#0ea5e9] focus:bg-white"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600">
                  Ton avatar sur la carte
                </label>
                {avatar && (
                  <button
                    type="button"
                    onClick={() => setAvatar(null)}
                    className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
                  >
                    Initiale simple
                  </button>
                )}
              </div>
              <AvatarPicker value={avatar} onChange={setAvatar} />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void onCreate(name || "Skieur", avatar)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0b1f3a] px-4 py-3.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
            >
              <Radio className="size-4 text-emerald-400" />
              {busy ? "Création…" : "Créer une nouvelle session"}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t border-slate-200" />
              <span className="px-3 text-xs font-medium text-slate-400">ou rejoindre avec un code</span>
              <div className="flex-1 border-t border-slate-200" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.length === 4) void onJoin(joinCode, name || "Skieur", avatar);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(normalizeCode(e.target.value))}
                placeholder="CODE"
                maxLength={4}
                className="w-32 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-center font-display text-lg font-bold tracking-[0.22em] text-slate-950 uppercase outline-none focus:border-[#0ea5e9] focus:bg-white"
              />
              <button
                type="submit"
                disabled={busy || joinCode.length !== 4}
                className="flex-1 rounded-2xl bg-[#0ea5e9] px-4 py-3 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-40"
              >
                Rejoindre
              </button>
            </form>

            <p className="rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500">
              Aucun compte requis. La session expire automatiquement après 24 h. Fonctionne en 4G/5G entre tous les téléphones.
            </p>
          </div>
        ) : (
          /* Active Session View */
          <div className="space-y-2 pt-1">
            {/* Invite Bar + QR Code */}
            <div>
              <div className="flex items-center gap-1.5">
                <div className="flex h-11 min-w-0 flex-1 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 font-display text-lg font-bold tracking-[0.12em] text-slate-950">
                  <span className="sr-only">Code d&apos;invitation : </span>
                  {creds.code}
                </div>
                <button
                  type="button"
                  onClick={() => void handleShareInvite()}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0ea5e9] px-4 text-sm font-semibold text-white active:scale-95"
                >
                  <Share2 className="size-4" />
                  Inviter
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  aria-label="Copier le lien"
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 active:scale-95"
                >
                  {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowQr((s) => !s)}
                  aria-label="Afficher le QR code"
                  aria-expanded={showQr}
                  className={`flex size-11 shrink-0 items-center justify-center rounded-xl border active:scale-95 ${
                    showQr
                      ? "border-[#0b1f3a] bg-[#0b1f3a] text-white"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <QrCode className="size-4" />
                </button>
              </div>

              {showQr && qrDataUrl && (
                <div className="mt-2 flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-3">
                  <img
                    src={qrDataUrl}
                    alt={`QR code pour rejoindre le groupe ${creds.code}`}
                    className="size-44 rounded-lg"
                  />
                  <p className="mt-1.5 text-center text-[11px] font-medium text-slate-500">
                    Scanne au pied de la remontée pour rejoindre direct
                  </p>
                </div>
              )}
            </div>

            {/* GPS prompt if off */}
            {!gpsActive && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3">
                <p className="text-xs font-medium text-amber-900">
                  GPS coupé
                </p>
                <button
                  type="button"
                  onClick={onEnableGps}
                  className="min-h-11 shrink-0 rounded-xl bg-amber-600 px-3 text-xs font-semibold text-white"
                >
                  Activer GPS
                </button>
              </div>
            )}

            {/* Sub-tabs: Skiers | Group Chat */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setTab("skiers")}
                aria-pressed={tab === "skiers"}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-semibold transition ${
                  tab === "skiers" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"
                }`}
              >
                <Users className="size-3.5" />
                Skieurs ({members.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("chat")}
                aria-pressed={tab === "chat"}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-semibold transition ${
                  tab === "chat" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"
                }`}
              >
                <MessageCircle className="size-3.5" />
                Chat de groupe
                {unreadChat > 0 && (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                    {unreadChat}
                  </span>
                )}
              </button>
            </div>

            {tab === "skiers" ? (
              <div className="space-y-1.5">
                {/* SOS envoyé : reste en haut pour être bien visible */}
                {mySos && (
                  <SosControl
                    mine={mySos}
                    onSend={onSendSos}
                    onCancel={(sos) => onDeletePing?.(sos.id) ?? Promise.resolve(false)}
                  />
                )}

                {/* Members List */}
                <div>
                  <div aria-label="Skieurs du groupe" role="list" className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
                    {members.map((m) => {
                      const isMe = m.id === creds.memberId;
                      const mDisplayName = isMe ? m.name : displayNameOf(m.id, m.name);
                      const mGlyph = skierBadgeGlyph(mDisplayName, m.avatar);
                      const rel = formatRelativeTime(m.lastFixAt, nowMs);
                      const hasPos = m.lon != null && m.lat != null;
                      const liveLocation = hasPos
                        ? locateSkierOnDomain({ lat: m.lat, lon: m.lon, speed: m.speed })
                        : null;
                      return (
                        <div
                          key={m.id}
                          role="listitem"
                          className="flex items-center justify-between gap-1 bg-white px-2 py-1"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (!isMe && onSelectFriend) {
                                onSelectFriend(m);
                              } else if (hasPos) {
                                onLocateMember(m);
                              }
                            }}
                            className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <span
                              className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-white shadow-xs ${
                                mGlyph.avatarId ? "bg-white ring-1 ring-slate-200" : SKIER_BG[m.colorIndex % SKIER_BG.length]
                              } text-sm font-bold ${
                                rel.stale ? "opacity-65" : ""
                              }`}
                            >
                              {mGlyph.avatarId ? <AvatarFace id={mGlyph.avatarId} size={40} /> : mGlyph.text}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-slate-950">
                                  {mDisplayName} {isMe ? "(toi)" : ""}
                                </span>
                                {m.role === "admin" && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                    Chef
                                  </span>
                                )}
                                {!isMe && (unreadByFriend[m.id] ?? 0) > 0 && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                    💬 {unreadByFriend[m.id]}
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-xs text-slate-500">
                                {liveLocation ? (
                                  <span className="font-medium text-[#0369a1]">
                                    {liveLocation.shortLabel} ·{" "}
                                  </span>
                                ) : m.segName ? (
                                  `${m.segName} · `
                                ) : null}
                                {liveLocation?.ele != null
                                  ? `${formatAltitude(liveLocation.ele)} · `
                                  : ""}
                                {!rel.stale && m.speed != null
                                  ? (() => {
                                      const sp = formatFriendSpeed(m.speed, {
                                        accuracy: m.accuracy,
                                        lastFixAt: m.lastFixAt,
                                        nowMs,
                                      });
                                      return sp !== "À l'arrêt" && sp !== "—" ? `${sp} · ` : "";
                                    })()
                                  : ""}
                                <span className={rel.stale ? "text-amber-600" : "text-emerald-600 font-medium"}>
                                  {rel.text}
                                </span>
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center">
                            {hasPos && (
                              <button
                                type="button"
                                onClick={() => onLocateMember(m)}
                                aria-label={`Voir ${mDisplayName} sur la carte`}
                                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-700 active:scale-95 active:bg-slate-100"
                              >
                                <MapPin className="size-4" />
                              </button>
                            )}
                            {creds.role === "admin" && !isMe && (
                              <button
                                type="button"
                                onClick={() => void onKick(m.id)}
                                aria-label={`Retirer ${mDisplayName}`}
                                className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-red-500 active:scale-95 active:bg-red-50"
                              >
                                <UserMinus className="size-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Map pins */}
                {pins.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                      Épingles sur la carte
                    </p>
                    <div className="space-y-1.5">
                      {pins.slice(0, 4).map((ping) => {
                        const rel = formatRelativeTime(ping.createdAt, nowMs);
                        const emoji = pingGlyph(ping.kind);
                        const canDelete = Boolean(
                          onDeletePing &&
                            (ping.memberId === creds.memberId || creds.role === "admin"),
                        );
                        return (
                          <div
                            key={ping.id}
                            className="flex w-full items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-3 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => onLocatePing(ping)}
                              className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left active:opacity-80"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                  <span>{emoji}</span>
                                  <span className="truncate">
                                    {displayNameOf(ping.memberId, ping.memberName)}
                                  </span>
                                  <span className="font-normal text-slate-600">· {ping.label}</span>
                                </div>
                                {ping.segName && (
                                  <p className="mt-0.5 text-[11px] text-slate-500">Près de {ping.segName}</p>
                                )}
                              </div>
                              <span className="shrink-0 text-[11px] text-slate-400">{rel.text}</span>
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => void onDeletePing?.(ping.id)}
                                aria-label="Supprimer cette épingle"
                                title="Supprimer l'épingle"
                                className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 active:scale-95"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SOS et quitter la session */}
                <div className="grid grid-cols-2 gap-2 pt-0.5 [&>div]:col-span-2">
                {!mySos && (
                  <SosControl
                    discrete
                    mine={mySos}
                    onSend={onSendSos}
                    onCancel={(sos) => onDeletePing?.(sos.id) ?? Promise.resolve(false)}
                  />
                )}

                {/* Leave Session */}
                <button
                  type="button"
                  onClick={() => void onLeave()}
                  className={`flex min-h-13 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-400 bg-white px-2 py-2 text-center text-sm leading-tight font-semibold text-slate-700 transition active:scale-[0.98] active:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 max-[359px]:text-xs ${mySos ? "col-span-2" : ""}`}
                >
                  <LogOut className="size-4 shrink-0" aria-hidden="true" />
                  Quitter la session
                </button>
                </div>
              </div>
            ) : (
              /* Group Chat Tab */
              <div className="flex flex-col">
                {showRdv ? (
                  <div ref={rdvRef} className="mb-2.5 scroll-mt-2">
                    <RdvPicker
                      onPropose={(spot) => onSendMessage(encodeRdv(spot))}
                      onClose={() => setShowRdv(false)}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowRdv(true)}
                    className="mb-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#bae6fd] bg-[#e0f2fe] px-3 text-sm font-semibold text-[#0369a1] active:scale-[0.98]"
                  >
                    <MapPin className="size-4" />
                    Point de rencontre
                  </button>
                )}
                <div
                  className={`space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-3 ${
                    showRdv ? "max-h-[16dvh] min-h-[72px]" : "h-[38dvh] min-h-[200px] max-h-[440px]"
                  }`}
                >
                  {groupMessages.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      Aucun message de groupe pour l&apos;instant. Dis à tes amis où tu es !
                    </p>
                  ) : (
                    groupMessages.map((msg, idx) => {
                      const rdv = decodeRdv(msg.body);
                      const isMe = msg.memberId === creds.memberId;
                      const timeStr = new Date(msg.createdAt).toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      });
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                        >
                          <span className="mb-0.5 px-1 text-[10px] font-medium text-slate-400">
                            {isMe ? "Toi" : displayNameOf(msg.memberId, msg.memberName)} · {timeStr}
                          </span>
                          {rdv ? (
                            <RdvCard
                              rdv={rdv}
                              proposer={displayNameOf(msg.memberId, msg.memberName)}
                              isMe={isMe}
                              replied={hasRepliedToRdv(groupMessages, idx, creds.memberId, rdv.spot)}
                              onGo={onGoToRdv}
                              onComing={() => onSendMessage(rdvReply(rdv.spot))}
                            />
                          ) : (
                            <div
                              className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-snug ${
                                isMe
                                  ? "rounded-br-sm bg-[#0b1f3a] text-white"
                                  : "rounded-bl-sm border border-slate-200 bg-white text-slate-900"
                              }`}
                            >
                              {msg.body}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={handleSubmitMessage} className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    maxLength={400}
                    placeholder="Écrire au groupe…"
                    aria-label="Écrire au groupe"
                    className="h-11 min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none focus:border-[#0ea5e9] focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg || !chatText.trim()}
                    aria-label="Envoyer"
                    className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#0ea5e9] text-white active:scale-95 disabled:opacity-40"
                  >
                    <Send className="size-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
