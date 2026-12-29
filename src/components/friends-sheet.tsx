import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  LogOut,
  MapPin,
  MessageCircle,
  Pencil,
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
  QUICK_PINGS,
  formatRelativeTime,
  type QuickPingKind,
  type SessionCredentials,
  type SessionMember,
  type SessionMessage,
  type SessionPing,
} from "@/lib/sessions-types";
import { SKIER_BG, normalizeCode } from "@/lib/ski";
import { useSheetDrag } from "@/lib/use-sheet-drag";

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
  onUpdateProfile,
  onLeave,
  onKick,
  onSendPing,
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
  onUpdateProfile?: (input: { name?: string; avatar?: AvatarId | null }) => Promise<unknown>;
  onLeave: () => Promise<void>;
  onKick: (targetId: string) => Promise<void>;
  onSendPing: (kind: QuickPingKind, label: string) => Promise<boolean>;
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
  const [pingFeedback, setPingFeedback] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(creds?.name ?? defaultName);
  const [profileAvatar, setProfileAvatar] = useState<AvatarId | null>(
    (creds?.avatar as AvatarId | null | undefined) ?? defaultAvatar,
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedToast, setProfileSavedToast] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { dragStyle, dragHandlers } = useSheetDrag({
    onDismiss: onClose,
  });

  useEffect(() => {
    if (initialJoinCode) setJoinCode(initialJoinCode);
  }, [initialJoinCode]);

  useEffect(() => {
    if (creds) {
      setProfileName(creds.name);
      setProfileAvatar((creds.avatar as AvatarId | null | undefined) ?? defaultAvatar);
    }
  }, [creds, defaultAvatar]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    onChatOpenChange(Boolean(creds && tab === "chat"));
    return () => onChatOpenChange(false);
  }, [creds, tab, onChatOpenChange]);

  useEffect(() => {
    if (tab === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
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

  const handleQuickPing = async (kind: QuickPingKind, label: string) => {
    const ok = await onSendPing(kind, label);
    if (ok) {
      setPingFeedback(`Ping « ${label} » envoyé !`);
      window.setTimeout(() => setPingFeedback(null), 2400);
    }
  };

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || sendingMsg) return;
    setSendingMsg(true);
    const ok = await onSendMessage(chatText.trim());
    if (ok) setChatText("");
    setSendingMsg(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateProfile || savingProfile) return;
    setSavingProfile(true);
    try {
      const res = await onUpdateProfile({
        name: profileName.trim() || "Skieur",
        avatar: profileAvatar,
      });
      if (res) {
        setEditingProfile(false);
        setProfileSavedToast(true);
        window.setTimeout(() => setProfileSavedToast(false), 2200);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const meMember = creds ? members.find((m) => m.id === creds.memberId) : null;
  const meDisplayName = meMember?.name ?? creds?.name ?? defaultName;
  const meAvatar = (meMember?.avatar ?? creds?.avatar ?? defaultAvatar) as AvatarId | null;
  const meGlyph = skierBadgeGlyph(meDisplayName, meAvatar);
  const groupMessages = messages.filter((m) => !m.recipientId);

  return (
    <div
      style={dragStyle}
      className="pointer-events-auto mx-auto flex max-h-[82dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-200/90 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-md"
    >
      {/* Draggable Header */}
      <div
        {...dragHandlers}
        className="shrink-0 cursor-grab select-none px-4 pt-3 pb-2 active:cursor-grabbing"
      >
        <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-slate-300" />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-2xl bg-[#0ea5e9]/12 text-[#0ea5e9]">
              <Users className="size-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold leading-tight text-slate-950">
                {creds ? `Session ${creds.code}` : "Skier entre amis"}
              </h2>
              <p className="text-xs text-slate-500">
                {creds
                  ? syncStatus === "retrying"
                    ? "Réseau faible · reconnexion auto…"
                    : `${members.length} / 8 skieurs · synchro temps réel`
                  : "Partage ta position, pings rapides et chat"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 active:bg-slate-200"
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
      <div className="flex-1 overflow-y-auto px-4 pb-5">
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
          <div className="space-y-3.5 pt-1">
            {/* Invite Bar + QR Code */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    Code d&apos;invitation
                  </span>
                  <div className="font-display text-2xl font-bold tracking-[0.18em] text-slate-950">
                    {creds.code}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleShareInvite()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0ea5e9] px-3 py-2 text-xs font-semibold text-white active:scale-95"
                  >
                    <Share2 className="size-3.5" />
                    Inviter
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    aria-label="Copier le lien"
                    className="flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 active:scale-95"
                  >
                    {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQr((s) => !s)}
                    aria-label="Afficher le QR code"
                    className={`flex size-9 items-center justify-center rounded-xl border active:scale-95 ${
                      showQr
                        ? "border-[#0b1f3a] bg-[#0b1f3a] text-white"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <QrCode className="size-4" />
                  </button>
                </div>
              </div>

              {showQr && qrDataUrl && (
                <div className="mt-3 flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-3">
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

            {/* Live Self Profile Card (Edit name + avatar anytime) */}
            {onUpdateProfile && (
              <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,29,42,0.03)]">
                {!editingProfile ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-white shadow-xs ${
                          meGlyph.avatarId ? "bg-white" : SKIER_BG[creds.colorIndex % SKIER_BG.length]
                        } text-sm font-bold`}
                      >
                        {meGlyph.avatarId ? <AvatarFace id={meGlyph.avatarId} size={36} /> : meGlyph.text}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {meDisplayName}{" "}
                          <span className="font-normal text-slate-500">(mon profil)</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {profileSavedToast
                            ? "Profil mis à jour pour le groupe !"
                            : "Modifie ton prénom ou ton avatar en direct"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileName(meDisplayName);
                        setProfileAvatar(meAvatar);
                        setEditingProfile(true);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0ea5e9] hover:text-[#0369a1] active:scale-95"
                    >
                      <Pencil className="size-3.5" />
                      Modifier
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveProfile} className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">Mon profil live</span>
                      <button
                        type="button"
                        onClick={() => setEditingProfile(false)}
                        aria-label="Annuler"
                        className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      maxLength={22}
                      placeholder="Ton prénom"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-[#0ea5e9] focus:bg-white"
                    />
                    <AvatarPicker value={profileAvatar} onChange={setProfileAvatar} />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingProfile(false)}
                        className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-600"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="flex-1 rounded-xl bg-[#0b1f3a] py-2 text-xs font-bold text-white active:scale-[0.98] disabled:opacity-50"
                      >
                        {savingProfile ? "Enregistrement…" : "Enregistrer"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* GPS prompt if off */}
            {!gpsActive && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                <p className="text-xs font-medium text-amber-900">
                  Ton GPS est coupé — tes amis voient ta dernière position connue.
                </p>
                <button
                  type="button"
                  onClick={onEnableGps}
                  className="shrink-0 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Activer GPS
                </button>
              </div>
            )}

            {/* Sub-tabs: Skiers & Pings | Group Chat */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setTab("skiers")}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  tab === "skiers" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"
                }`}
              >
                <Users className="size-3.5" />
                Skieurs & Pings ({members.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("chat")}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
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
              <div className="space-y-3.5">
                {/* 1-Tap Quick Pings */}
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    Pings rapides (avec ta position)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PINGS.map((p) => (
                      <button
                        key={p.kind}
                        type="button"
                        onClick={() => void handleQuickPing(p.kind, p.label)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                          p.urgent
                            ? "border-red-200 bg-red-50 text-red-700"
                            : "border-slate-200 bg-white text-slate-800 hover:border-[#0ea5e9]"
                        }`}
                      >
                        <span>{p.emoji}</span>
                        {p.shortLabel}
                      </button>
                    ))}
                  </div>
                  {pingFeedback && (
                    <p className="mt-1.5 text-xs font-semibold text-emerald-700">{pingFeedback}</p>
                  )}
                </div>

                {/* Recent Pings */}
                {pings.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                      Derniers pings
                    </p>
                    <div className="space-y-1.5">
                      {pings.slice(0, 4).map((ping) => {
                        const rel = formatRelativeTime(ping.createdAt, nowMs);
                        const emoji = QUICK_PINGS.find((q) => q.kind === ping.kind)?.emoji ?? "📍";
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

                {/* Members List */}
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    Skieurs du groupe
                  </p>
                  <div className="space-y-1.5">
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
                          className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(15,29,42,0.04)]"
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
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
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

                          <div className="flex items-center gap-1">
                            {hasPos && (
                              <button
                                type="button"
                                onClick={() => onLocateMember(m)}
                                aria-label={`Voir ${mDisplayName} sur la carte`}
                                className="flex size-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:scale-95"
                              >
                                <MapPin className="size-4" />
                              </button>
                            )}
                            {creds.role === "admin" && !isMe && (
                              <button
                                type="button"
                                onClick={() => void onKick(m.id)}
                                aria-label={`Retirer ${mDisplayName}`}
                                className="flex size-8 items-center justify-center rounded-xl bg-red-50 text-red-600 active:scale-95"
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

                {/* Leave Session */}
                <button
                  type="button"
                  onClick={() => void onLeave()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-600 active:bg-slate-50"
                >
                  <LogOut className="size-3.5" />
                  Quitter la session
                </button>
              </div>
            ) : (
              /* Group Chat Tab */
              <div className="flex flex-col">
                {showRdv ? (
                  <div ref={rdvRef} className="mb-2.5 scroll-mt-2">
                    <RdvPicker
                      onPropose={(spot, time) => onSendMessage(encodeRdv(spot, time))}
                      onClose={() => setShowRdv(false)}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowRdv(true)}
                    className="mb-2.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#bae6fd] bg-[#e0f2fe] px-3 text-sm font-bold text-[#0369a1] active:scale-[0.98]"
                  >
                    <MapPin className="size-4" />
                    Point de rencontre
                  </button>
                )}
                <div
                  className={`space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-3 ${
                    showRdv ? "max-h-[16dvh] min-h-[72px]" : "max-h-[38dvh] min-h-[200px]"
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
                    className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0ea5e9] focus:bg-white"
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
