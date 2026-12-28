import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isPingFresh,
  type QuickPingKind,
  type SessionCredentials,
  type SessionFixInput,
  type SessionMember,
  type SessionMessage,
  type SessionPing,
  type SessionSyncPayload,
} from "@/lib/sessions-types";

const CREDS_KEY = "isola-session-creds-v1";
const POLL_MS = 3500;

function loadStoredCreds(): SessionCredentials | null {
  try {
    const raw = localStorage.getItem(CREDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionCredentials>;
    if (parsed.code && parsed.memberId && parsed.token && parsed.name) {
      return {
        code: parsed.code,
        memberId: parsed.memberId,
        token: parsed.token,
        name: parsed.name,
        avatar: typeof parsed.avatar === "string" ? parsed.avatar : null,
        role: parsed.role === "admin" ? "admin" : "member",
        colorIndex: typeof parsed.colorIndex === "number" ? parsed.colorIndex : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredCreds(creds: SessionCredentials | null) {
  try {
    if (creds) localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
    else localStorage.removeItem(CREDS_KEY);
  } catch {
    // ignore storage errors
  }
}

async function postSession<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) {
    const err = new Error(data.error || "Erreur réseau") as Error & { code?: string; status?: number };
    err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export function useSkiSession(options: {
  gpsActive: boolean;
  latestFixRef: { current: SessionFixInput | null };
  onNewPing?: (ping: SessionPing) => void;
}) {
  const [creds, setCreds] = useState<SessionCredentials | null>(() =>
    typeof window !== "undefined" ? loadStoredCreds() : null,
  );
  const [members, setMembers] = useState<SessionMember[]>([]);
  const [pings, setPings] = useState<SessionPing[]>([]);
  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "live" | "retrying">("idle");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unreadGroupChat, setUnreadGroupChat] = useState(0);
  const [unreadByFriend, setUnreadByFriend] = useState<Record<string, number>>({});

  const chatOpenRef = useRef(false);
  const openDmFriendIdRef = useRef<string | null>(null);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const seenPingIdsRef = useRef<Set<string>>(new Set());
  const initializedFeedRef = useRef(false);
  const onNewPingRef = useRef(options.onNewPing);
  onNewPingRef.current = options.onNewPing;
  const gpsActiveRef = useRef(options.gpsActive);
  gpsActiveRef.current = options.gpsActive;

  const setChatOpen = useCallback((open: boolean) => {
    chatOpenRef.current = open;
    if (open) setUnreadGroupChat(0);
  }, []);

  const setOpenDmFriendId = useCallback((friendId: string | null) => {
    openDmFriendIdRef.current = friendId;
    if (friendId) {
      setUnreadByFriend((prev) => {
        if (!prev[friendId]) return prev;
        const next = { ...prev };
        delete next[friendId];
        return next;
      });
    }
  }, []);

  const totalUnreadChat = useMemo(() => {
    let total = unreadGroupChat;
    for (const count of Object.values(unreadByFriend)) {
      total += count;
    }
    return total;
  }, [unreadGroupChat, unreadByFriend]);

  const resetLocalState = useCallback(() => {
    setCreds(null);
    saveStoredCreds(null);
    setMembers([]);
    setPings([]);
    setMessages([]);
    setSyncStatus("idle");
    setUnreadGroupChat(0);
    setUnreadByFriend({});
    seenMsgIdsRef.current.clear();
    seenPingIdsRef.current.clear();
    initializedFeedRef.current = false;
  }, []);

  const syncNow = useCallback(
    async (overrideCreds?: SessionCredentials | null) => {
      const active = overrideCreds ?? creds;
      if (!active) return;
      try {
        const data = await postSession<SessionSyncPayload>({
          action: "sync",
          code: active.code,
          memberId: active.memberId,
          token: active.token,
          gpsActive: gpsActiveRef.current,
          fix: gpsActiveRef.current ? options.latestFixRef.current : null,
        });

        const nowMs = Date.now();
        const freshPings = data.pings.filter((p) => isPingFresh(p.createdAt, nowMs));

        setMembers(data.members);
        setPings(freshPings);
        setMessages(data.messages);
        setSyncStatus("live");
        setError(null);

        const meName = data.me.name ?? active.name;
        const meAvatar = data.me.avatar !== undefined ? data.me.avatar : (active.avatar ?? null);
        if (
          data.me.role !== active.role ||
          data.me.colorIndex !== active.colorIndex ||
          meName !== active.name ||
          meAvatar !== (active.avatar ?? null)
        ) {
          const updated = {
            ...active,
            name: meName,
            avatar: meAvatar,
            role: data.me.role,
            colorIndex: data.me.colorIndex,
          };
          setCreds(updated);
          saveStoredCreds(updated);
        }

        // Track unread group messages, unread private DMs & new pings from others
        if (!initializedFeedRef.current) {
          for (const m of data.messages) seenMsgIdsRef.current.add(m.id);
          for (const p of freshPings) seenPingIdsRef.current.add(p.id);
          initializedFeedRef.current = true;
        } else {
          let addedGroupUnread = 0;
          const addedDmUnread: Record<string, number> = {};
          for (const m of data.messages) {
            if (!seenMsgIdsRef.current.has(m.id)) {
              seenMsgIdsRef.current.add(m.id);
              if (m.memberId !== active.memberId) {
                if (m.recipientId === active.memberId) {
                  if (openDmFriendIdRef.current !== m.memberId) {
                    addedDmUnread[m.memberId] = (addedDmUnread[m.memberId] ?? 0) + 1;
                  }
                } else if (!m.recipientId) {
                  if (!chatOpenRef.current) {
                    addedGroupUnread += 1;
                  }
                }
              }
            }
          }
          if (addedGroupUnread > 0) setUnreadGroupChat((u) => u + addedGroupUnread);
          const dmKeys = Object.keys(addedDmUnread);
          if (dmKeys.length > 0) {
            setUnreadByFriend((prev) => {
              const next = { ...prev };
              for (const k of dmKeys) {
                next[k] = (next[k] ?? 0) + addedDmUnread[k];
              }
              return next;
            });
          }

          for (const p of freshPings) {
            if (!seenPingIdsRef.current.has(p.id)) {
              seenPingIdsRef.current.add(p.id);
              if (p.memberId !== active.memberId) {
                onNewPingRef.current?.(p);
              }
            }
          }
        }
      } catch (err) {
        const e = err as Error & { code?: string; status?: number };
        if (e.code === "KICKED" || e.code === "SESSION_NOT_FOUND" || e.code === "UNAUTHORIZED") {
          setError(e.message);
          resetLocalState();
          return;
        }
        setSyncStatus("retrying");
      }
    },
    [creds, options.latestFixRef, resetLocalState],
  );

  // Polling loop while in a session
  useEffect(() => {
    if (!creds) {
      setSyncStatus("idle");
      return;
    }
    setSyncStatus("syncing");
    void syncNow(creds);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void syncNow(creds);
    }, POLL_MS);

    const onVis = () => {
      if (document.visibilityState === "visible") void syncNow(creds);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [creds, syncNow]);

  // Immediately push GPS off state when user turns off GPS
  useEffect(() => {
    if (creds && !options.gpsActive) {
      void syncNow(creds);
    }
  }, [creds, options.gpsActive, syncNow]);

  const create = useCallback(
    async (name: string, avatar?: string | null) => {
      setBusy(true);
      setError(null);
      try {
        const res = await postSession<SessionCredentials>({
          action: "create",
          name,
          ...(avatar ? { avatar } : {}),
        });
        initializedFeedRef.current = false;
        seenMsgIdsRef.current.clear();
        seenPingIdsRef.current.clear();
        setCreds(res);
        saveStoredCreds(res);
        return res;
      } catch (err) {
        setError((err as Error).message);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const join = useCallback(async (code: string, name: string, avatar?: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const res = await postSession<SessionCredentials>({
        action: "join",
        code,
        name,
        ...(avatar ? { avatar } : {}),
      });
      initializedFeedRef.current = false;
      seenMsgIdsRef.current.clear();
      seenPingIdsRef.current.clear();
      setCreds(res);
      saveStoredCreds(res);
      return res;
    } catch (err) {
      setError((err as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const leave = useCallback(async () => {
    const active = creds;
    resetLocalState();
    if (!active) return;
    try {
      await postSession({
        action: "leave",
        code: active.code,
        memberId: active.memberId,
        token: active.token,
      });
    } catch {
      // ignore network error on leave
    }
  }, [creds, resetLocalState]);

  const kick = useCallback(
    async (targetId: string) => {
      if (!creds) return;
      try {
        await postSession({
          action: "kick",
          code: creds.code,
          memberId: creds.memberId,
          token: creds.token,
          targetId,
        });
        await syncNow(creds);
      } catch (err) {
        setError((err as Error).message);
      }
    },
    [creds, syncNow],
  );

  const sendPing = useCallback(
    async (input: { kind: QuickPingKind; label: string; lon?: number | null; lat?: number | null; segName?: string | null }) => {
      if (!creds) return false;
      try {
        const ping = await postSession<SessionPing>({
          action: "ping",
          code: creds.code,
          memberId: creds.memberId,
          token: creds.token,
          kind: input.kind,
          label: input.label,
          lon: input.lon ?? options.latestFixRef.current?.lon ?? null,
          lat: input.lat ?? options.latestFixRef.current?.lat ?? null,
          segName: input.segName ?? options.latestFixRef.current?.segName ?? null,
        });
        seenPingIdsRef.current.add(ping.id);
        setPings((prev) => [ping, ...prev.filter((p) => p.id !== ping.id)].slice(0, 25));
        return true;
      } catch (err) {
        setError((err as Error).message);
        return false;
      }
    },
    [creds, options.latestFixRef],
  );

  const deletePing = useCallback(
    async (pingId: string) => {
      if (!creds) return false;
      try {
        await postSession<{ ok: true; deletedId: string }>({
          action: "delete_ping",
          code: creds.code,
          memberId: creds.memberId,
          token: creds.token,
          pingId,
        });
        setPings((prev) => prev.filter((p) => p.id !== pingId));
        return true;
      } catch (err) {
        setError((err as Error).message);
        return false;
      }
    },
    [creds],
  );

  const updateProfile = useCallback(
    async (input: { name?: string; avatar?: string | null }) => {
      if (!creds) return null;
      try {
        const res = await postSession<{
          id: string;
          name: string;
          avatar: string | null;
          role: "admin" | "member";
          colorIndex: number;
        }>({
          action: "profile",
          code: creds.code,
          memberId: creds.memberId,
          token: creds.token,
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.avatar !== undefined ? { avatar: input.avatar } : {}),
        });
        const updated: SessionCredentials = {
          ...creds,
          name: res.name,
          avatar: res.avatar,
          role: res.role,
          colorIndex: res.colorIndex,
        };
        setCreds(updated);
        saveStoredCreds(updated);
        setMembers((prev) =>
          prev.map((m) =>
            m.id === creds.memberId ? { ...m, name: res.name, avatar: res.avatar } : m,
          ),
        );
        return res;
      } catch (err) {
        setError((err as Error).message);
        return null;
      }
    },
    [creds],
  );

  const sendMessage = useCallback(
    async (body: string, recipientId?: string | null) => {
      if (!creds || !body.trim()) return false;
      try {
        const msg = await postSession<SessionMessage>({
          action: "message",
          code: creds.code,
          memberId: creds.memberId,
          token: creds.token,
          body,
          ...(recipientId ? { recipientId } : {}),
        });
        seenMsgIdsRef.current.add(msg.id);
        setMessages((prev) => [...prev, msg]);
        return true;
      } catch (err) {
        setError((err as Error).message);
        return false;
      }
    },
    [creds],
  );

  return {
    creds,
    members,
    pings,
    messages,
    syncStatus,
    error,
    setError,
    busy,
    unreadChat: unreadGroupChat,
    unreadGroupChat,
    unreadByFriend,
    totalUnreadChat,
    setChatOpen,
    setOpenDmFriendId,
    create,
    join,
    leave,
    kick,
    sendPing,
    deletePing,
    sendMessage,
    updateProfile,
    syncNow,
  };
}
