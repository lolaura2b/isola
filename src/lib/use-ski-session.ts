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

import { getIsolaNative } from "@/lib/native-bridge";
import { isAppOffNow } from "@/lib/app-lifecycle";
import { FriendSegmentTracker } from "@/lib/live-friends";
import { PingOverrides, isSos } from "@/lib/sos";
import {
  FixUploadGate,
  GroupMotion,
  SYNC_TIMEOUT_MS,
  isMovingSample,
  nextPollDelay,
  pushDelay,
} from "@/lib/live-sync";

const CREDS_KEY = "isola-session-creds-v1";

function pageIsActive(): boolean {
  if (document.visibilityState === "hidden") return false;
  const native = getIsolaNative();
  try {
    if (native?.isForeground && !native.isForeground()) return false;
  } catch {
    // Older app versions don't expose this.
  }
  return true;
}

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

async function postSession<T>(
  body: Record<string, unknown>,
  timeoutMs?: number,
  externalCtrl?: AbortController,
): Promise<T> {
  const ctrl = externalCtrl ?? (timeoutMs ? new AbortController() : null);
  const timer = ctrl && timeoutMs ? window.setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    return await sendSession<T>(body, ctrl?.signal);
  } finally {
    if (timer != null) window.clearTimeout(timer);
  }
}

async function sendSession<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = (await res.json().catch((err: unknown) => {
    if (signal?.aborted) throw err;
    return {};
  })) as { error?: string; code?: string };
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
  const pingOverridesRef = useRef(new PingOverrides());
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
    friendSegmentsRef.current.clear();
    setPings([]);
    pingOverridesRef.current.clear();
    setMessages([]);
    setSyncStatus("idle");
    setUnreadGroupChat(0);
    setUnreadByFriend({});
    seenMsgIdsRef.current.clear();
    seenPingIdsRef.current.clear();
    initializedFeedRef.current = false;
  }, []);

  const credsRef = useRef(creds);
  credsRef.current = creds;
  const latestFixRef = options.latestFixRef;
  const gateRef = useRef<FixUploadGate | null>(null);
  const motionRef = useRef(new GroupMotion());
  const friendSegmentsRef = useRef(new FriendSegmentTracker());
  const inFlightRef = useRef<Promise<void> | null>(null);
  const queuedRef = useRef<Promise<void> | null>(null);
  const lastStartRef = useRef(0);
  const failuresRef = useRef(0);
  const hasOthersRef = useRef(true);
  const lastLocalFixRef = useRef<SessionFixInput | null>(null);
  const pushTimerRef = useRef<number | null>(null);
  const rescheduleRef = useRef<() => void>(() => {});
  const clearTimersRef = useRef<() => void>(() => {});
  const abortCtrlRef = useRef<AbortController | null>(null);
  const shutdownRef = useRef(false);

  const gate = useCallback(
    () => (gateRef.current ??= new FixUploadGate(Boolean(getIsolaNative()))),
    [],
  );

  const runSync = useCallback(
    async (overrideCreds?: SessionCredentials | null) => {
      if (shutdownRef.current || isAppOffNow()) return;
      const active = overrideCreds ?? credsRef.current;
      if (!active) return;
      const g = gate();
      const startMs = Date.now();
      lastStartRef.current = startMs;
      g.observe(latestFixRef.current, startMs);
      const fix = gpsActiveRef.current ? g.pick(startMs) : null;
      const ctrl = new AbortController();
      abortCtrlRef.current = ctrl;
      try {
        const data = await postSession<SessionSyncPayload>(
          {
            action: "sync",
            code: active.code,
            memberId: active.memberId,
            token: active.token,
            gpsActive: gpsActiveRef.current,
            fix,
          },
          SYNC_TIMEOUT_MS,
          ctrl,
        );
        if (shutdownRef.current) return;
        const current = credsRef.current;
        if (!current || current.code !== active.code || current.memberId !== active.memberId) return;
        failuresRef.current = 0;
        g.markSent(fix);
        g.recordServer(data.members.find((m) => m.id === active.memberId));
        hasOthersRef.current = data.members.some((m) => m.id !== active.memberId);

        const nowMs = Date.now();
        motionRef.current.update(data.members, nowMs);
        const freshPings = pingOverridesRef.current.apply(
          (data.pings ?? []).filter((p) => isPingFresh(p.createdAt, nowMs)),
          startMs,
        );

        setMembers(friendSegmentsRef.current.update(data.members, active.code, nowMs));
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
        if (shutdownRef.current) return;
        const current = credsRef.current;
        if (!current || current.code !== active.code || current.memberId !== active.memberId) return;
        const e = err as Error & { code?: string; status?: number };
        if (e.code === "KICKED" || e.code === "SESSION_NOT_FOUND" || e.code === "UNAUTHORIZED") {
          setError(e.message);
          resetLocalState();
          return;
        }
        failuresRef.current += 1;
        setSyncStatus("retrying");
      }
    },
    [gate, latestFixRef, resetLocalState],
  );

  // One request at a time; a request made meanwhile runs right after, with the newest position.
  const syncNow = useCallback(
    (overrideCreds?: SessionCredentials | null): Promise<void> => {
      if (shutdownRef.current || isAppOffNow()) return Promise.resolve();
      const start = () => {
        const p = runSync(overrideCreds).finally(() => {
          if (inFlightRef.current === p) inFlightRef.current = null;
        });
        inFlightRef.current = p;
        return p;
      };
      if (!inFlightRef.current) return start();
      queuedRef.current ??= inFlightRef.current.then(() => {
        queuedRef.current = null;
        return start();
      });
      return queuedRef.current;
    },
    [runSync],
  );

  /** Called whenever a new GPS fix lands, so movement is shared without waiting for the next tick. */
  const notifyFix = useCallback(() => {
    const fix = latestFixRef.current;
    if (!fix) return;
    const nowMs = Date.now();
    gate().observe(fix, nowMs);
    const prev = lastLocalFixRef.current;
    const moving = isMovingSample(prev, fix);
    if (moving || !prev) lastLocalFixRef.current = fix;
    if (shutdownRef.current || !credsRef.current || !gpsActiveRef.current || !pageIsActive()) return;
    if (moving) motionRef.current.noteLocalMove(nowMs);
    if (!moving && prev) return;
    if (pushTimerRef.current != null) return;
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      if (!credsRef.current || !pageIsActive()) return;
      void syncNow().then(() => rescheduleRef.current());
    }, pushDelay(nowMs, lastStartRef.current));
  }, [gate, latestFixRef, syncNow]);

  const sessionKey = creds ? `${creds.code}:${creds.memberId}:${creds.token}` : null;

  // Polling loop while in a session
  useEffect(() => {
    if (!sessionKey) {
      setSyncStatus("idle");
      return;
    }
    gateRef.current = new FixUploadGate(Boolean(getIsolaNative()));
    motionRef.current = new GroupMotion();
    failuresRef.current = 0;
    hasOthersRef.current = true;
    let stopped = false;
    let timer: number | null = null;

    const schedule = () => {
      if (stopped || shutdownRef.current) return;
      if (timer != null) window.clearTimeout(timer);
      const delay = nextPollDelay({
        hasOthers: hasOthersRef.current,
        moving: motionRef.current.isMoving(Date.now()),
        failures: failuresRef.current,
      });
      const elapsed = Date.now() - lastStartRef.current;
      timer = window.setTimeout(tick, Math.max(250, delay - elapsed));
    };
    const clearTimers = () => {
      if (timer != null) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (pushTimerRef.current != null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
    };
    const tick = () => {
      timer = null;
      if (stopped) return;
      if (!pageIsActive()) {
        gate().suspend();
        clearTimers();
        return;
      }
      gate().resume();
      void (inFlightRef.current ?? syncNow()).then(schedule);
    };
    rescheduleRef.current = schedule;
    clearTimersRef.current = clearTimers;

    if (shutdownRef.current || isAppOffNow()) return () => {};
    setSyncStatus("syncing");
    if (pageIsActive()) void syncNow().then(schedule);
    else gate().suspend();

    const onVis = () => {
      if (pageIsActive()) {
        gate().resume();
        void syncNow().then(schedule);
      } else {
        gate().suspend();
        clearTimers();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("isola-native-foreground", onVis);
    return () => {
      stopped = true;
      rescheduleRef.current = () => {};
      clearTimersRef.current = () => {};
      if (timer != null) window.clearTimeout(timer);
      if (pushTimerRef.current != null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("isola-native-foreground", onVis);
    };
  }, [gate, sessionKey, syncNow]);

  // Keep the Android background service in sync with the current group.
  useEffect(() => {
    const native = getIsolaNative();
    if (!native?.setSession) return;
    try {
      native.setSession(creds ? JSON.stringify(creds) : "");
    } catch {
      // ignore bridge errors
    }
  }, [creds]);

  // Immediately push GPS on/off state changes
  const prevGpsRef = useRef(options.gpsActive);
  useEffect(() => {
    if (prevGpsRef.current === options.gpsActive) return;
    prevGpsRef.current = options.gpsActive;
    if (!shutdownRef.current && sessionKey && pageIsActive()) void syncNow();
  }, [sessionKey, options.gpsActive, syncNow]);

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
        pingOverridesRef.current.add(ping);
        setPings((prev) =>
          [
            ping,
            ...prev.filter(
              (p) => p.id !== ping.id && !(isSos(ping) && isSos(p) && p.memberId === ping.memberId),
            ),
          ].slice(0, 25),
        );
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
        pingOverridesRef.current.remove(pingId);
        setPings((prev) => {
          const target = prev.find((p) => p.id === pingId);
          return prev.filter(
            (p) =>
              p.id !== pingId &&
              !(target && isSos(target) && isSos(p) && p.memberId === target.memberId),
          );
        });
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
    notifyFix,
    shutdown: useCallback(async () => {
      shutdownRef.current = true;
      clearTimersRef.current();
      if (pushTimerRef.current != null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      if (abortCtrlRef.current) {
        abortCtrlRef.current.abort();
        abortCtrlRef.current = null;
      }
      const active = credsRef.current;
      if (!active) return;
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 1500);
      try {
        await fetch("/api/sessions", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "sync",
            code: active.code,
            memberId: active.memberId,
            token: active.token,
            gpsActive: false,
            fix: null,
          }),
          keepalive: true,
          signal: ctrl.signal,
        });
      } catch {
        // never block quitting when offline
      } finally {
        window.clearTimeout(timer);
      }
    }, []),
  };
}
