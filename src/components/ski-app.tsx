import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Compass,
  Download,
  Map as MapIcon,
  Mountain,
  Navigation,
  Play,
  Radio,
  Route,
  Search,
  Square,
  Sun,
  Users,
  Utensils,
  X,
  Trash2,
  UserRound,
} from "lucide-react";
import { DetailSheet } from "@/components/detail-sheet";
import { FriendActionSheet } from "@/components/friend-action-sheet";
import { SelfActionSheet } from "@/components/self-action-sheet";
import { FriendsSheet } from "@/components/friends-sheet";
import { GlacierLogo } from "@/components/glacier-logo";
import { LiftIcon } from "@/components/route-icons";
import {
  RoutePlannerCard,
  type AvoidedStep,
  type RouteEndpoint,
} from "@/components/route-planner-card";
import {
  PisteMap,
  type BuddyDot,
  type FocusRequest,
  type MapFix,
  type TapHit,
} from "@/components/piste-map";
import {
  allSegmentIdsForItem,
  boundsOfCatalogItem,
  boundsOfLine,
  isFoodPoi,
  searchCatalogItems,
  type DomainFilter,
} from "@/lib/domain-helpers";
import { isValidOutingSample, sanitizeGpsSpeed } from "@/lib/friend-status";
import { formatDuration, formatKm, formatKmh, haversine } from "@/lib/geo";
import { liftSpecFor } from "@/lib/lift-specs";
import type { MeetupRecommendation } from "@/lib/meetup";
import {
  arrivalOf,
  catalog,
  departureOf,
  matchHere,
  planRoute,
  pois,
  relatedSegmentIds,
  resort,
  segmentById,
  type CatalogItem,
  type Difficulty,
  type Match,
  type RoutePlan,
  type RouteStep,
  type SkierLevel,
} from "@/lib/network";
import {
  QUICK_PINGS,
  formatRelativeTime,
  type QuickPingKind,
  type SessionFixInput,
  type SessionMember,
  type SessionPing,
} from "@/lib/sessions-types";
import {
  SKIER_VAR,
  diffBarClass,
  diffLabel,
  liftLabel,
  normalizeCode,
  poiLabel,
} from "@/lib/ski";
import { skierBadgeGlyph, type AvatarId } from "@/lib/avatars";
import { AvatarFace } from "@/components/avatar-face";
import { loadSelfProfile, saveSelfProfile, type SelfProfile } from "@/lib/self-profile";
import {
  aliasKey,
  loadFriendAliases,
  resolveDisplayName,
  sanitizeAlias,
  saveFriendAliases,
  type FriendAliasMap,
} from "@/lib/friend-aliases";
import { useSheetDrag } from "@/lib/use-sheet-drag";
import { useSkiSession } from "@/lib/use-ski-session";
import { RDV_PIN_PREFIX, activeRdvPins, encodeRdv, rdvSpotForMeetup, type RdvSpot } from "@/lib/rdv";
import { getIsolaNative } from "@/lib/native-bridge";
import {
  closedSegmentIdsOf,
  itemLiveStatus,
  useResortStatus,
} from "@/lib/resort-status-client";
import { StatusBadge } from "@/components/status-badge";
import { DomainOverview } from "@/components/domain-overview";
import { filterDomainItems, groupDomainBySector } from "@/lib/domain-status";
import type { PisteColor } from "@/lib/lumiplan-status";

type GpsStatus = "off" | "searching" | "live" | "retrying" | "denied" | "unavailable";

type Sheet =
  | null
  | { kind: "domain" }
  | { kind: "friends" }
  | { kind: "outing" }
  | { kind: "detail"; item: CatalogItem }
  | { kind: "friend"; memberId: string }
  | { kind: "self" };

type LiveFix = MapFix & { ts: number; speed: number; ele: number | null; segId?: string };

type Visit = {
  segId: string;
  kind: "piste" | "lift";
  name: string;
  difficulty: Difficulty | null;
  startedAt: number;
  endedAt: number;
  distanceM: number;
};

type OutingState = {
  active: boolean;
  startedAt: number | null;
  endedAt: number | null;
  distanceM: number;
  pisteMs: number;
  liftMs: number;
  maxMps: number;
  glideSum: number;
  glideN: number;
  visits: Visit[];
  open: Visit | null;
};

const OUTING_STORAGE_KEY = "isola-piste-outing-v1";


const EMPTY_OUTING: OutingState = {
  active: false,
  startedAt: null,
  endedAt: null,
  distanceM: 0,
  pisteMs: 0,
  liftMs: 0,
  maxMps: 0,
  glideSum: 0,
  glideN: 0,
  visits: [],
  open: null,
};

function loadOuting(): OutingState {
  try {
    const raw = localStorage.getItem(OUTING_STORAGE_KEY);
    if (!raw) return EMPTY_OUTING;
    return { ...EMPTY_OUTING, ...(JSON.parse(raw) as Partial<OutingState>) };
  } catch {
    return EMPTY_OUTING;
  }
}

function loadInitialSelfProfile(): SelfProfile {
  try {
    return loadSelfProfile();
  } catch {
    return { name: "", avatar: null };
  }
}

function recordOutingSample(
  current: OutingState,
  ev: {
    dtMs: number;
    distM: number;
    speedMps: number;
    accuracy?: number | null;
    match: Match | null;
    now: number;
  },
): OutingState {
  if (!current.active) return current;
  if (!isValidOutingSample(ev)) return current;
  const kind = ev.match?.kind;
  const isPiste = kind === "piste";
  const isLift = kind === "lift";
  const next: OutingState = {
    ...current,
    distanceM: current.distanceM + (ev.distM > 1.5 && ev.distM < 180 ? ev.distM : 0),
    pisteMs: current.pisteMs + (isPiste ? ev.dtMs : 0),
    liftMs: current.liftMs + (isLift ? ev.dtMs : 0),
    maxMps: isPiste ? Math.max(current.maxMps, ev.speedMps) : current.maxMps,
    glideSum: isPiste && ev.speedMps > 1 ? current.glideSum + ev.speedMps : current.glideSum,
    glideN: isPiste && ev.speedMps > 1 ? current.glideN + 1 : current.glideN,
    visits: [...current.visits],
    open: current.open ? { ...current.open } : null,
  };

  if (ev.match && (ev.match.kind === "piste" || ev.match.kind === "lift")) {
    if (next.open && next.open.name === ev.match.name && next.open.kind === ev.match.kind) {
      next.open.endedAt = ev.now;
      next.open.distanceM += ev.distM > 1.5 && ev.distM < 180 ? ev.distM : 0;
    } else {
      if (next.open) next.visits.push(next.open);
      next.open = {
        segId: ev.match.segId,
        kind: ev.match.kind,
        name: ev.match.name,
        difficulty: ev.match.difficulty,
        startedAt: ev.now,
        endedAt: ev.now,
        distanceM: 0,
      };
    }
  }
  return next;
}

function finishOuting(current: OutingState): OutingState {
  const endedAt = Date.now();
  const visits = current.open ? [...current.visits, { ...current.open, endedAt }] : current.visits;
  return { ...current, active: false, endedAt, visits, open: null };
}

function downloadOutingRecap(current: OutingState) {
  const start = current.startedAt ?? Date.now();
  const end = current.endedAt ?? Date.now();
  const avg = current.glideN > 0 ? current.glideSum / current.glideN : 0;
  const visits = current.open ? [...current.visits, current.open] : current.visits;
  const lines = [
    "Isola Piste — Récapitulatif de sortie",
    `Date : ${new Date(start).toLocaleDateString("fr-FR")}`,
    `Durée : ${formatDuration((end - start) / 1000)}`,
    `Distance : ${formatKm(current.distanceM)}`,
    `Vitesse max : ${formatKmh(current.maxMps)} km/h`,
    `Vitesse moyenne glisse : ${formatKmh(avg)} km/h`,
    "",
    "Parcours :",
    ...visits.map((v) => {
      const label = v.kind === "lift" ? "Remontée" : `Piste ${diffLabel(v.difficulty).toLowerCase()}`;
      return `- ${label} · ${v.name} (${formatKm(v.distanceM)})`;
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `isola-piste-${new Date(start).toISOString().slice(0, 10)}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export function SkiApp() {
  // Navigation & Search state
  const [sheet, setSheet] = useState<Sheet>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [domainFilter, setDomainFilter] = useState<DomainFilter>("all");
  const [domainQuery, setDomainQuery] = useState("");
  const [domainColor, setDomainColor] = useState<PisteColor | null>(null);
  const [domainOpenOnly, setDomainOpenOnly] = useState(false);
  const domainSearchRef = useRef<HTMLInputElement>(null);
  const domainListRef = useRef<HTMLDivElement>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const focusSeq = useRef(0);

  // GPS & Map Follow state
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("off");
  const [follow, setFollow] = useState(false);
  const [meFix, setMeFix] = useState<LiveFix | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const prevFixRef = useRef<LiveFix | null>(null);
  const prevMatchRef = useRef<Match | null>(null);
  const latestSessionFixRef = useRef<SessionFixInput | null>(null);

  // Screen Wake Lock
  const [wakeLockWanted, setWakeLockWanted] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const wakeLockSupported =
    typeof navigator !== "undefined" && "wakeLock" in navigator;

  // Outing recorder
  const [outing, setOuting] = useState<OutingState>(() =>
    typeof window !== "undefined" ? loadOuting() : EMPTY_OUTING,
  );
  const outingRef = useRef(outing);
  outingRef.current = outing;

  // Route calculator (A -> B)
  const [routeOpen, setRouteOpen] = useState(false);
  const [routeStart, setRouteStart] = useState<RouteEndpoint>({
    kind: "gps",
    label: "Ma position GPS",
  });
  const [routeEnd, setRouteEnd] = useState<RouteEndpoint | null>(null);
  const [skierLevel, setSkierLevel] = useState<SkierLevel>("all");
  const [routePlan, setRoutePlan] = useState<RoutePlan | null>(null);
  const [useAltRoute, setUseAltRoute] = useState(false);
  const [avoidClosed, setAvoidClosed] = useState(true);
  const [avoidedSteps, setAvoidedSteps] = useState<(AvoidedStep & { segIds: string[] })[]>([]);
  const avoidedSegmentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const a of avoidedSteps) for (const id of a.segIds) ids.add(id);
    return ids;
  }, [avoidedSteps]);
  const avoidedKey = useMemo(() => [...avoidedSegmentIds].sort().join(","), [avoidedSegmentIds]);
  const routeEndpointsKey = JSON.stringify([
    routeStart.kind === "gps" ? "gps" : [routeStart.lon, routeStart.lat, routeStart.label],
    routeEnd,
  ]);
  // New start/destination: forget the steps the skier had chosen to avoid.
  useEffect(() => {
    setAvoidedSteps([]);
  }, [routeEndpointsKey]);
  const {
    status: resortStatus,
    refresh: refreshResortStatus,
    refreshing: refreshingResortStatus,
  } = useResortStatus();
  const closedSegmentIds = useMemo(
    () => closedSegmentIdsOf(resortStatus?.segments),
    [resortStatus],
  );
  const closedKey = useMemo(() => [...closedSegmentIds].sort().join(","), [closedSegmentIds]);

  // Incoming Ping Toast
  const [pingToast, setPingToast] = useState<SessionPing | null>(null);

  // Invite ?join=CODE support
  const [initialJoinCode, setInitialJoinCode] = useState("");
  // Loaded after mount (not during SSR hydration) so the server and client markup match.
  const [selfProfile, setSelfProfile] = useState<SelfProfile>({ name: "", avatar: null });
  useEffect(() => {
    setSelfProfile(loadInitialSelfProfile());
  }, []);
  const savedName = selfProfile.name;
  const savedAvatar = selfProfile.avatar;
  const [friendAliases, setFriendAliases] = useState<FriendAliasMap>(() =>
    typeof window !== "undefined" ? loadFriendAliases() : {},
  );

  const domainSheetDrag = useSheetDrag({ onDismiss: () => setSheet(null) });
  const outingSheetDrag = useSheetDrag({ onDismiss: () => setSheet(null) });

  // Server-backed Friend Session
  const session = useSkiSession({
    gpsActive: gpsEnabled,
    latestFixRef: latestSessionFixRef,
    onNewPing: (ping) => {
      setPingToast(ping);
      window.setTimeout(() => {
        setPingToast((cur) => (cur?.id === ping.id ? null : cur));
      }, 9000);
    },
  });

  const notifyFixRef = useRef(session.notifyFix);
  notifyFixRef.current = session.notifyFix;

  // Persist outing state
  useEffect(() => {
    try {
      localStorage.setItem(OUTING_STORAGE_KEY, JSON.stringify(outing));
    } catch {
      // ignore storage errors
    }
  }, [outing]);

  // Check ?join=CODE on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const join = normalizeCode(params.get("join") ?? "");
    if (join.length === 4 && session.creds?.code !== join) {
      setInitialJoinCode(join);
      setSheet({ kind: "friends" });
    }
  }, [session.creds?.code]);

  // Register Service Worker for PWA shell caching
  useEffect(() => {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Optional native Android ForegroundService bridge (no-op in normal browsers)
  const isNativeAndroid = Boolean(getIsolaNative());
  useEffect(() => {
    const native = getIsolaNative();
    if (!native) return;
    if (native.isTrackingEnabled?.()) {
      setGpsEnabled(true);
    }
    window.__isolaNativeTrackingState = (active: boolean) => {
      setGpsEnabled(active);
    };
    window.__isolaNativeForeground = () => {
      window.dispatchEvent(new Event("isola-native-foreground"));
    };
    return () => {
      delete window.__isolaNativeTrackingState;
      delete window.__isolaNativeForeground;
    };
  }, []);

  const trackingSyncedRef = useRef<boolean | null>(null);
  useEffect(() => {
    const native = getIsolaNative();
    if (!native) return;
    const prev = trackingSyncedRef.current;
    trackingSyncedRef.current = gpsEnabled;
    // Don't stop a background service that is already running while the page starts up.
    if (!gpsEnabled && !prev && native.isTrackingEnabled?.()) return;
    native.setTrackingEnabled?.(gpsEnabled);
  }, [gpsEnabled]);

  // Resilient GPS watcher (never dies permanently on temporary mountain timeouts)
  useEffect(() => {
    if (!gpsEnabled) {
      setGpsStatus("off");
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("unavailable");
      return;
    }

    let watchId: number | null = null;
    let clearWatch = (id: number) => navigator.geolocation.clearWatch(id);
    let retryTimer: number | null = null;
    let cancelled = false;

    const native = getIsolaNative();
    let lastNativeAt = 0;

    const handlePosition = (pos: {
      coords: {
        longitude: number;
        latitude: number;
        accuracy: number;
        altitude: number | null;
        heading: number | null;
        speed: number | null;
      };
    }) => {
      if (cancelled) return;
      const now = Date.now();
      const lon = pos.coords.longitude;
      const lat = pos.coords.latitude;
      const ele = pos.coords.altitude ?? null;
      const prev = prevFixRef.current;

      const acc = pos.coords.accuracy;
      const goodAccuracy = acc == null || !Number.isFinite(acc) || acc <= 25;
      let speed = sanitizeGpsSpeed(pos.coords.speed, acc);
      let climbMps = 0;
      let distM = 0;
      let dtMs = 0;

      if (prev) {
        dtMs = Math.max(200, now - prev.ts);
        distM = haversine(prev.lon, prev.lat, lon, lat);
        const moveThreshold = Math.max(8, (acc ?? 10) * 0.6);
        if (goodAccuracy && speed === 0 && dtMs > 500 && distM > moveThreshold && distM < 200) {
          speed = sanitizeGpsSpeed(distM / (dtMs / 1000), acc);
        }
        if (ele != null && prev.ele != null && dtMs > 1000) {
          climbMps = (ele - prev.ele) / (dtMs / 1000);
        }
      }

      const matched = matchHere(lon, lat, {
        speedMps: speed,
        climbMps,
        prevSegId: prevMatchRef.current?.segId ?? null,
      });

      const fix: LiveFix = {
        lon,
        lat,
        accuracy: pos.coords.accuracy,
        heading: pos.coords.heading,
        speed,
        ele,
        ts: now,
        segId: matched?.segId,
      };

      prevFixRef.current = fix;
      prevMatchRef.current = matched;
      latestSessionFixRef.current = {
        lon,
        lat,
        speed,
        heading: pos.coords.heading,
        accuracy: pos.coords.accuracy,
        segName: matched?.name ?? null,
        segKind: matched?.kind ?? null,
      };

      notifyFixRef.current();
      setMeFix(fix);
      setMatch(matched);
      setGpsStatus("live");

      if (outingRef.current.active && prev) {
        setOuting((cur) =>
          recordOutingSample(cur, {
            dtMs,
            distM,
            speedMps: speed,
            accuracy: pos.coords.accuracy,
            match: matched,
            now,
          }),
        );
      }
    };

    if (native) {
      // Listen to the Android GPS directly, even if the watcher started before the bridge was ready.
      window.__isolaNativeLocation = (f) => {
        lastNativeAt = Date.now();
        handlePosition({
          coords: {
            longitude: f.lon,
            latitude: f.lat,
            accuracy: f.accuracy ?? 15,
            altitude: f.altitude ?? null,
            heading: f.heading ?? null,
            speed: f.speed ?? null,
          },
        });
      };
    }

    const startWatch = () => {
      if (cancelled) return;
      setGpsStatus((prev) => (prev === "live" ? "live" : "searching"));
      clearWatch = navigator.geolocation.clearWatch.bind(navigator.geolocation);
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (lastNativeAt && Date.now() - lastNativeAt < 15_000) return;
          handlePosition(pos);
        },
        (err) => {
          if (cancelled) return;
          if (lastNativeAt && Date.now() - lastNativeAt < 15_000) return;
          if (err.code === 1) {
            // Permission denied — cannot auto-retry
            setGpsStatus("denied");
            setGpsEnabled(false);
            setFollow(false);
            return;
          }
          // Temporary timeout or signal loss — keep trying automatically!
          setGpsStatus("retrying");
          if (watchId != null) {
            clearWatch(watchId);
            watchId = null;
          }
          retryTimer = window.setTimeout(startWatch, 3500);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
      );
    };

    startWatch();

    return () => {
      cancelled = true;
      if (native) delete window.__isolaNativeLocation;
      if (watchId != null) clearWatch(watchId);
      if (retryTimer != null) window.clearTimeout(retryTimer);
    };
  }, [gpsEnabled]);

  // Screen Wake Lock management
  useEffect(() => {
    if (!wakeLockWanted || !wakeLockSupported) {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      setWakeLockActive(false);
      return;
    }

    let cancelled = false;
    const requestLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
        };
        const sentinel = await nav.wakeLock?.request("screen");
        if (!cancelled && sentinel) {
          wakeLockRef.current = sentinel;
          setWakeLockActive(true);
        }
      } catch {
        if (!cancelled) setWakeLockActive(false);
      }
    };

    void requestLock();
    const onVis = () => {
      if (document.visibilityState === "visible") void requestLock();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      setWakeLockActive(false);
    };
  }, [wakeLockWanted, wakeLockSupported]);

  const triggerFocus = useCallback((req: Omit<FocusRequest, "id">) => {
    focusSeq.current += 1;
    setFollow(false);
    setFocusRequest({ ...req, id: focusSeq.current });
  }, []);

  const userOrigin = useMemo(
    () => ({
      lon: meFix?.lon ?? resort.pois[0]?.lon ?? 7.14976,
      lat: meFix?.lat ?? resort.pois[0]?.lat ?? 44.18946,
    }),
    [meFix?.lon, meFix?.lat],
  );

  const lastFocusedRouteKeyRef = useRef<string | null>(null);

  // Recalculate route when start, destination, skier level, or GPS position changes.
  // Only auto-frame the camera ONCE when the user explicitly starts/changes the route,
  // never when live GPS coordinates tick in the background.
  useEffect(() => {
    if (!routeEnd) {
      setRoutePlan(null);
      lastFocusedRouteKeyRef.current = null;
      return;
    }
    const routeKey = JSON.stringify([routeStart, routeEnd, skierLevel]);
    const isNewRoute = routeKey !== lastFocusedRouteKeyRef.current;
    const fromLon = routeStart.kind === "gps" ? userOrigin.lon : routeStart.lon;
    const fromLat = routeStart.kind === "gps" ? userOrigin.lat : routeStart.lat;
    const toLon = routeEnd.kind === "gps" ? userOrigin.lon : routeEnd.lon;
    const toLat = routeEnd.kind === "gps" ? userOrigin.lat : routeEnd.lat;
    const plan = planRoute(fromLon, fromLat, toLon, toLat, {
      level: skierLevel,
      closedSegmentIds,
      avoidClosed,
      avoidedSegmentIds,
    });
    setRoutePlan(plan);
    if (isNewRoute) {
      lastFocusedRouteKeyRef.current = routeKey;
      setUseAltRoute(false);
      if (plan.ok && plan.line.length >= 2) {
        const b = boundsOfLine(plan.line);
        if (b) triggerFocus({ bounds: b, bottomPad: 140 });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeStart, routeEnd, skierLevel, userOrigin.lon, userOrigin.lat, triggerFocus, closedKey, avoidClosed, avoidedKey]);

  const selectCatalogItem = useCallback(
    (item: CatalogItem) => {
      setSearchFocused(false);
      setSheet({ kind: "detail", item });
      const vh = typeof window !== "undefined" ? window.innerHeight : 780;
      // Reserve bottom space for the compact ~37dvh sheet + 66px nav bar so the highlighted piste sits centered above it
      const bottomPad = Math.round(vh * 0.37) + 66;
      triggerFocus({
        bounds: boundsOfCatalogItem(item),
        bottomPad,
      });
    },
    [triggerFocus],
  );

  const handleRouteToItem = useCallback((item: CatalogItem) => {
    const arrival = arrivalOf(item);
    setRouteEnd({ kind: "point", lon: arrival.lon, lat: arrival.lat, label: item.name, itemId: item.id });
    setRouteOpen(true);
    setSheet(null);
  }, []);

  const handleStartFromItem = useCallback((item: CatalogItem) => {
    const dep = departureOf(item);
    setRouteStart({ kind: "point", lon: dep.lon, lat: dep.lat, label: item.name, itemId: item.id });
    setRouteOpen(true);
    setSheet(null);
  }, []);

  const handleSwapRoute = useCallback(() => {
    if (!routeEnd) return;
    const prevStart = routeStart;
    setRouteStart(routeEnd);
    setRouteEnd(prevStart);
  }, [routeStart, routeEnd]);

  const openFriendSheet = useCallback(
    (member: SessionMember) => {
      setSearchFocused(false);
      setSheet({ kind: "friend", memberId: member.id });
      if (member.lon != null && member.lat != null) {
        const vh = typeof window !== "undefined" ? window.innerHeight : 780;
        triggerFocus({
          point: { lon: member.lon, lat: member.lat, minZoom: 2.8 },
          bottomPad: Math.round(vh * 0.36) + 66,
        });
      }
    },
    [triggerFocus],
  );

  const resolveMemberDisplayName = useCallback(
    (memberId: string, fallbackName: string) =>
      resolveDisplayName({ id: memberId, name: fallbackName }, session.creds?.code, friendAliases),
    [session.creds?.code, friendAliases],
  );

  const handleRenameLocal = useCallback(
    (memberId: string, nickname: string | null) => {
      const key = aliasKey(session.creds?.code, memberId);
      setFriendAliases((prev) => {
        const next = { ...prev };
        const cleaned = nickname ? sanitizeAlias(nickname) : "";
        if (cleaned) {
          next[key] = cleaned;
        } else {
          delete next[key];
          delete next[memberId];
        }
        saveFriendAliases(next);
        return next;
      });
    },
    [session.creds?.code],
  );

  const handleRouteToFriend = useCallback(
    (friend: SessionMember) => {
      if (friend.lon == null || friend.lat == null) return;
      const label = resolveMemberDisplayName(friend.id, friend.name);
      setRouteStart({ kind: "gps", label: "Ma position GPS" });
      setRouteEnd({ kind: "point", lon: friend.lon, lat: friend.lat, label });
      setRouteOpen(true);
      setSheet(null);
    },
    [resolveMemberDisplayName],
  );

  const { setOpenDmFriendId } = session;
  useEffect(() => {
    setOpenDmFriendId(sheet?.kind === "friend" ? sheet.memberId : null);
  }, [sheet, setOpenDmFriendId]);

  const handleSendPrivateMessage = useCallback(
    async (friend: SessionMember, message: string, pinOnMap: boolean) => {
      const cleaned = message.trim();
      if (!cleaned) return false;
      const display = resolveMemberDisplayName(friend.id, friend.name);
      const firstName = display.split(/\s+/)[0] || display;
      if (pinOnMap) {
        const pingLabel = `@${firstName} · ${cleaned}`.slice(0, 80);
        const [msgOk, pingOk] = await Promise.all([
          session.sendMessage(cleaned, friend.id),
          session.sendPing({ kind: "meet", label: pingLabel }),
        ]);
        return Boolean(msgOk || pingOk);
      }
      return session.sendMessage(cleaned, friend.id);
    },
    [resolveMemberDisplayName, session],
  );

  const { sendMessage: sendSessionMessage } = session;
  const handleProposeMeetup = useCallback(
    async (friend: SessionMember, spot: MeetupRecommendation) => {
      const rdvSpot = rdvSpotForMeetup(spot);
      await sendSessionMessage(encodeRdv(rdvSpot ?? { label: spot.name }), friend.id);
    },
    [sendSessionMessage],
  );

  const handleGoToRdv = useCallback((spot: RdvSpot) => {
    setRouteStart({ kind: "gps", label: "Ma position GPS" });
    setRouteEnd({ kind: "point", lon: spot.lon, lat: spot.lat, label: spot.label, itemId: spot.id });
    setRouteOpen(true);
    setSheet(null);
  }, []);

  const handleMapTap = useCallback(
    (hit: TapHit) => {
      setSearchFocused(false);
      if (hit.type === "segment") {
        const seg = segmentById(hit.segId);
        if (!seg) return;
        const found = catalog.find((c) => c.segIds.includes(seg.id));
        if (found) selectCatalogItem(found);
      } else if (hit.type === "poi") {
        const found = pois.find((c) => c.id === hit.poiId);
        if (found) selectCatalogItem(found);
      } else if (hit.type === "peer") {
        const m = session.members.find((x) => x.id === hit.peerId);
        if (m) openFriendSheet(m);
      } else if (hit.type === "self") {
        setSheet({ kind: "self" });
      } else if (hit.type === "ping") {
        const p =
          session.pings.find((x) => x.id === hit.pingId) ??
          activeRdvPins(session.messages, session.creds?.memberId).find((x) => x.id === hit.pingId);
        if (p) {
          setPingToast(p);
          if (p.lon != null && p.lat != null) {
            triggerFocus({ point: { lon: p.lon, lat: p.lat, minZoom: 3.0 }, bottomPad: 120 });
          }
        }
      }
    },
    [
      selectCatalogItem,
      openFriendSheet,
      session.members,
      session.pings,
      session.messages,
      session.creds?.memberId,
      triggerFocus,
    ],
  );

  const handleFollowToggle = useCallback(() => {
    if (!gpsEnabled) {
      setGpsEnabled(true);
      setFollow(true);
      return;
    }
    setFollow((f) => {
      const next = !f;
      if (next && meFix) {
        focusSeq.current += 1;
        setFocusRequest({ id: focusSeq.current, point: { lon: meFix.lon, lat: meFix.lat, minZoom: 2.4 } });
      }
      return next;
    });
  }, [gpsEnabled, meFix]);

  const handleUserInteract = useCallback(() => {
    setFollow(false);
  }, []);

  // Search results
  const quickSearchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchCatalogItems(searchQuery, "all").slice(0, 8);
  }, [searchQuery]);

  const domainGroups = useMemo(
    () =>
      groupDomainBySector(
        filterDomainItems({
          query: domainQuery,
          filter: domainFilter,
          color: domainColor,
          openOnly: domainOpenOnly,
          status: resortStatus,
        }),
        resortStatus,
      ),
    [domainQuery, domainFilter, domainColor, domainOpenOnly, resortStatus],
  );

  // Friends dots on map (all peers with a known position — NEVER deleted after 15s!)
  const nowMs = Date.now();
  const buddyDots: BuddyDot[] = useMemo(() => {
    return session.members
      .filter((m) => m.id !== session.creds?.memberId && m.lon != null && m.lat != null)
      .map((m) => {
        const rel = formatRelativeTime(m.lastFixAt, nowMs);
        return {
          id: m.id,
          name: resolveMemberDisplayName(m.id, m.name),
          avatar: m.avatar ?? null,
          colorIndex: m.colorIndex,
          lon: m.lon!,
          lat: m.lat!,
          stale: rel.stale || !m.gpsActive,
          agoLabel: rel.stale ? rel.text : undefined,
          unreadDmCount: session.unreadByFriend[m.id] ?? 0,
          speed: m.speed,
          segName: m.segName,
          segKind: m.segKind,
        };
      });
  }, [session.members, session.creds?.memberId, session.unreadByFriend, nowMs, resolveMemberDisplayName]);

  // Active pings from last 30 minutes for map display, plus the current rendez-vous.
  const [hiddenRdvPins, setHiddenRdvPins] = useState<ReadonlySet<string>>(() => new Set());
  const activeMapPings = useMemo(() => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    const pings = session.pings.filter(
      (p) => p.lon != null && p.lat != null && new Date(p.createdAt).getTime() >= cutoff,
    );
    const rdvPins = activeRdvPins(session.messages, session.creds?.memberId).filter(
      (p) => !hiddenRdvPins.has(p.id),
    );
    return rdvPins.length ? [...rdvPins, ...pings] : pings;
  }, [session.pings, session.messages, session.creds?.memberId, hiddenRdvPins]);

  const activeLeg = useMemo(() => {
    if (!routePlan || !routePlan.ok) return null;
    return useAltRoute && routePlan.alt ? routePlan.alt : routePlan;
  }, [routePlan, useAltRoute]);

  const routeSegIds = useMemo(() => activeLeg?.steps.map((s) => s.segId) ?? [], [activeLeg]);

  const selectedSegIds = useMemo(() => (sheet?.kind === "detail" ? allSegmentIdsForItem(sheet.item) : []), [sheet]);
  const selectedPoiId =
    sheet?.kind === "detail" && sheet.item.kind === "poi" ? sheet.item.id : null;

  const meColor =
    session.creds != null
      ? `var(${SKIER_VAR[session.creds.colorIndex % SKIER_VAR.length]})`
      : "#0ea5e9";

  /** Persists the personal profile locally (new key + legacy mirrors) and updates state. */
  const persistSelfProfile = (next: { name?: string | null; avatar?: AvatarId | null }): SelfProfile => {
    const saved = saveSelfProfile({ name: next.name ?? "", avatar: next.avatar ?? null });
    setSelfProfile(saved);
    return saved;
  };

  const handleSaveSelfProfile = async (next: SelfProfile): Promise<{ synced: boolean }> => {
    const saved = persistSelfProfile(next);
    if (!session.creds) return { synced: true };
    const res = await session.updateProfile({
      name: saved.name || "Skieur",
      avatar: saved.avatar,
    });
    return { synced: Boolean(res) };
  };

  const openSelfSheet = () => {
    setSearchFocused(false);
    setSheet({ kind: "self" });
  };

  const handleCreateSession = async (name: string, avatar?: AvatarId | null) => {
    persistSelfProfile({ name, avatar: avatar ?? null });
    const created = await session.create(name, avatar ?? null);
    if (created && !gpsEnabled) setGpsEnabled(true);
    return created;
  };

  const handleJoinSession = async (code: string, name: string, avatar?: AvatarId | null) => {
    persistSelfProfile({ name, avatar: avatar ?? null });
    const joined = await session.join(code, name, avatar ?? null);
    if (joined && !gpsEnabled) setGpsEnabled(true);
    return joined;
  };

  const handleUpdateProfile = async (input: { name?: string; avatar?: AvatarId | null }) => {
    const res = await session.updateProfile(input);
    if (res) {
      persistSelfProfile({
        name: res.name,
        avatar: (res.avatar as AvatarId | null) ?? null,
      });
    }
    return res;
  };

  const locateMember = (m: SessionMember) => {
    if (m.lon == null || m.lat == null) return;
    setSheet(null);
    triggerFocus({ point: { lon: m.lon, lat: m.lat, minZoom: 2.8 }, bottomPad: 80 });
  };

  const locatePing = (p: SessionPing) => {
    if (p.lon == null || p.lat == null) return;
    setSheet(null);
    triggerFocus({ point: { lon: p.lon, lat: p.lat, minZoom: 3.0 }, bottomPad: 80 });
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#eef5fb] text-slate-900">
      {/* Full-bleed Interactive Alpine Ski Map */}
      <PisteMap
        meFix={meFix}
        meColor={meColor}
        meAvatar={savedAvatar}
        meName={savedName}
        follow={follow}
        onFollowToggle={handleFollowToggle}
        onUserInteract={handleUserInteract}
        buddies={buddyDots}
        pings={activeMapPings}
        routeLine={activeLeg?.line ?? null}
        routeSegIds={routeSegIds}
        closedSegIds={closedSegmentIds}
        selectedSegIds={selectedSegIds}
        selectedPoiId={selectedPoiId}
        focusRequest={focusRequest}
        gpsActive={gpsEnabled}
        onTap={handleMapTap}
      />

      {/* Top Floating Bar: Search + Live GPS Telemetry */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto flex max-w-lg flex-col gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {/* Glacier Pro Brand Header + Search Input Pill */}
        <div className="pointer-events-auto relative">
          <div className="flex items-center gap-2 rounded-2xl border border-[#d9e5f2] bg-white/96 px-2.5 py-2 shadow-[0_8px_24px_rgba(11,31,58,0.14)] backdrop-blur-md">
            <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0b1f3a] py-1 pr-2.5 pl-1 text-white shadow-xs">
              <GlacierLogo className="size-6 shrink-0" />
              <div className="hidden leading-none sm:block">
                <div className="font-display text-xs font-bold tracking-wider text-white">
                  ISOLA PISTE
                </div>
                <div className="text-[9px] font-semibold tracking-widest text-[#38bdf8]">
                  2000
                </div>
              </div>
            </div>
            <Search className="size-4 shrink-0 text-[#64748b]" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Piste, remontée, resto…"
              className="min-w-0 flex-1 bg-transparent text-sm font-medium text-[#0b1f3a] placeholder:text-[#94a3b8] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchFocused(false);
                }}
                aria-label="Effacer la recherche"
                className="flex size-6 items-center justify-center rounded-full bg-[#f4f8fc] text-[#64748b]"
              >
                <X className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchFocused(false);
                setRouteOpen((o) => !o);
              }}
              aria-label="Calculer un itinéraire"
              title="Itinéraire Départ → Arrivée"
              className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition active:scale-95 ${
                routeOpen || routeEnd
                  ? "bg-[#0ea5e9] text-white shadow-xs"
                  : "bg-[#f4f8fc] text-[#0b1f3a] hover:bg-[#e0f2fe] hover:text-[#0369a1]"
              }`}
            >
              <Navigation className="size-3.5" />
              <span className="hidden xs:inline sm:inline">Trajet</span>
            </button>
            <button
              type="button"
              onClick={openSelfSheet}
              aria-label="Mon profil"
              title="Mon profil"
              className={`relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 text-xs font-extrabold transition active:scale-95 ${
                sheet?.kind === "self"
                  ? "border-[#0369a1] ring-2 ring-[#0ea5e9]/30"
                  : "border-[#0ea5e9]"
              } ${savedAvatar ? "bg-white" : "bg-[#e0f2fe] text-[#0369a1]"}`}
            >
              {savedAvatar ? (
                <AvatarFace id={savedAvatar} size={32} />
              ) : savedName ? (
                skierBadgeGlyph(savedName, null).text
              ) : (
                <UserRound className="size-4.5" />
              )}
            </button>
          </div>

          {/* Instant Search Dropdown */}
          {searchFocused && quickSearchResults.length > 0 && (
            <div className="mt-1.5 max-h-[46dvh] overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/98 p-1.5 shadow-xl backdrop-blur-md">
              {quickSearchResults.map((item) => {
                const spec = item.kind === "lift" ? liftSpecFor(item.segIds) : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectCatalogItem(item)}
                    className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50 active:bg-slate-100"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {item.kind === "piste" && (
                        <span className={`size-3 shrink-0 rounded-full ${diffBarClass(item.difficulty)}`} />
                      )}
                      {item.kind === "lift" && (
                        <span className="flex shrink-0 items-center gap-1 rounded-md bg-[#0b1f3a] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          <LiftIcon aerialway={item.aerialway} className="size-3.5 text-[#7dd3fc]" />
                          {spec?.shortCode ?? "RM"}
                        </span>
                      )}
                      {item.kind === "poi" && (
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                          {isFoodPoi(item) ? (
                            <Utensils className="size-3" />
                          ) : (
                            <Mountain className="size-3" />
                          )}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {item.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {item.kind === "lift"
                            ? [spec?.typeLabel ?? liftLabel(item.aerialway), spec?.seatsLabel]
                                .filter(Boolean)
                                .join(" · ")
                            : item.kind === "piste"
                              ? `Piste ${diffLabel(item.difficulty).toLowerCase()} · ${formatKm(item.lengthM)}`
                              : `${poiLabel(item.poiKind)} · ${Math.round(item.top)} m`}
                        </div>
                      </div>
                    </div>
                    {resortStatus && item.kind !== "poi" ? (
                      <StatusBadge status={itemLiveStatus(item, resortStatus.segments).status} size="sm" />
                    ) : (
                      <span className="shrink-0 text-[11px] font-semibold text-[#0ea5e9]">Zoomer</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Telemetry & GPS Status Pill */}
        <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/92 px-3 py-1.5 text-xs shadow-sm backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`size-2 shrink-0 rounded-full ${
                gpsStatus === "live"
                  ? "bg-emerald-500"
                  : gpsStatus === "searching" || gpsStatus === "retrying"
                    ? "animate-pulse bg-amber-500"
                    : gpsStatus === "denied"
                      ? "bg-red-500"
                      : "bg-slate-300"
              }`}
            />
            <span className="truncate font-semibold text-slate-800">
              {gpsStatus === "live" && match
                ? `${match.kind === "lift" ? "Remontée" : "Piste"} ${match.name}`
                : gpsStatus === "live"
                  ? "GPS actif · Isola 2000"
                  : gpsStatus === "searching"
                    ? "Recherche du signal GPS…"
                    : gpsStatus === "retrying"
                      ? "Signal faible · reconnexion GPS…"
                      : gpsStatus === "denied"
                        ? "Localisation refusée dans le navigateur"
                        : "GPS en veille"}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {gpsStatus === "live" && meFix && (
              <>
                <span className="font-display text-sm font-bold text-slate-950">
                  {formatKmh(meFix.speed)} <span className="text-[10px] font-medium text-slate-500">km/h</span>
                </span>
                {meFix.ele != null && (
                  <span className="text-[11px] font-semibold text-slate-600">
                    {Math.round(meFix.ele)} m
                  </span>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                if (gpsEnabled) {
                  setGpsEnabled(false);
                  setFollow(false);
                } else {
                  setGpsEnabled(true);
                  setFollow(true);
                }
              }}
              className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                gpsEnabled
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-[#0b1f3a] text-white"
              }`}
            >
              {gpsEnabled ? "GPS ON" : "Activer GPS"}
            </button>
          </div>
        </div>

        {/* Incoming Ping Toast */}
        {pingToast && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-[#0ea5e9]/30 bg-[#0b1f3a] px-3.5 py-2.5 text-white shadow-xl">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold">
                {QUICK_PINGS.find((q) => q.kind === pingToast.kind)?.emoji ?? "📍"}{" "}
                {resolveMemberDisplayName(pingToast.memberId, pingToast.memberName)} · {pingToast.label}
              </p>
              {pingToast.segName && (
                <p className="truncate text-[11px] text-slate-300">Près de {pingToast.segName}</p>
              )}
            </div>
            {pingToast.lon != null && pingToast.lat != null && (
              <button
                type="button"
                onClick={() => {
                  locatePing(pingToast);
                  setPingToast(null);
                }}
                className="shrink-0 rounded-xl bg-[#0ea5e9] px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                Voir
              </button>
            )}
            {(pingToast.id.startsWith(RDV_PIN_PREFIX) ||
              pingToast.memberId === session.creds?.memberId ||
              session.creds?.role === "admin") && (
              <button
                type="button"
                onClick={async () => {
                  const id = pingToast.id;
                  setPingToast(null);
                  if (id.startsWith(RDV_PIN_PREFIX)) {
                    setHiddenRdvPins((prev) => new Set(prev).add(id));
                    return;
                  }
                  await session.deletePing(id);
                }}
                aria-label="Supprimer l'épingle"
                title="Supprimer l'épingle de la carte"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-red-600/90 px-2.5 py-1.5 text-xs font-semibold text-white active:scale-95"
              >
                <Trash2 className="size-3.5" />
                Supprimer
              </button>
            )}
            <button
              type="button"
              onClick={() => setPingToast(null)}
              aria-label="Fermer l'alerte"
              className="text-slate-400"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {/* Free Start -> Destination Route Planner Card */}
        {(routeOpen || routeEnd) && (
          <RoutePlannerCard
            start={routeStart}
            end={routeEnd}
            level={skierLevel}
            gpsAvailable={gpsEnabled && Boolean(meFix)}
            plan={routePlan}
            activeLeg={activeLeg}
            useAltRoute={useAltRoute}
            onStartChange={setRouteStart}
            onEndChange={setRouteEnd}
            onSwap={handleSwapRoute}
            onLevelChange={setSkierLevel}
            onToggleAlt={() => setUseAltRoute((v) => !v)}
            resortStatus={resortStatus}
            avoidClosed={avoidClosed}
            hasClosures={closedSegmentIds.size > 0}
            onToggleAvoidClosed={() => setAvoidClosed((v) => !v)}
            onIncludeClosed={() => setAvoidClosed(false)}
            avoided={avoidedSteps}
            onAvoidStep={(step: RouteStep) => {
              if (step.kind !== "piste" && step.kind !== "lift") return;
              const key = step.kind + "|" + step.name;
              setAvoidedSteps((cur) =>
                cur.some((a) => a.key === key)
                  ? cur
                  : [
                      ...cur,
                      {
                        key,
                        name: step.name,
                        kind: step.kind as "piste" | "lift",
                        segIds: relatedSegmentIds(step.segId),
                      },
                    ],
              );
            }}
            onUnavoidStep={(key) => setAvoidedSteps((cur) => cur.filter((a) => a.key !== key))}
            onClearAvoided={() => setAvoidedSteps([])}
            onClose={() => {
              setRouteOpen(false);
              setRouteEnd(null);
              setAvoidedSteps([]);
            }}
          />
        )}
      </div>

      {/* Bottom Sheets Container */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[66px] z-30 flex justify-center">
        {sheet?.kind === "detail" && (
          <DetailSheet
            item={sheet.item}
            inSession={Boolean(session.creds)}
            onClose={() => setSheet(null)}
            onRouteTo={handleRouteToItem}
            onStartFrom={handleStartFromItem}
            onSelectItem={selectCatalogItem}
            resortStatus={resortStatus}
            onPingHere={async (item) => {
              const kind: QuickPingKind = isFoodPoi(item) ? "resto" : "meet";
              const label = isFoodPoi(item)
                ? `Rendez-vous à ${item.name}`
                : `Rejoins-moi à ${item.name}`;
              await session.sendPing({
                kind,
                label,
                lon: item.lon,
                lat: item.lat,
                segName: item.name,
              });
              setSheet({ kind: "friends" });
            }}
          />
        )}

        {sheet?.kind === "friend" && (() => {
          const friend = session.members.find((m) => m.id === sheet.memberId);
          if (!friend) return null;
          const resolvedName = resolveMemberDisplayName(friend.id, friend.name);
          const hasAlias = resolvedName !== friend.name;
          const meId = session.creds?.memberId;
          const privateMessages = meId
            ? session.messages.filter(
                (m) =>
                  (m.memberId === meId && m.recipientId === friend.id) ||
                  (m.memberId === friend.id && m.recipientId === meId),
              )
            : [];
          return (
            <FriendActionSheet
              friend={friend}
              meId={meId}
              displayName={resolvedName}
              hasLocalAlias={hasAlias}
              userPos={userOrigin}
              gpsActive={gpsEnabled && Boolean(meFix)}
              skierLevel={skierLevel}
              privateMessages={privateMessages}
              onChangeLevel={setSkierLevel}
              onRouteToFriend={handleRouteToFriend}
              onProposeMeetup={handleProposeMeetup}
              onSendPrivateMessage={handleSendPrivateMessage}
              onGoToRdv={handleGoToRdv}
              onRenameLocal={handleRenameLocal}
              onLocateFriend={locateMember}
              onInspectFeature={selectCatalogItem}
              closedSegmentIds={closedSegmentIds}
              onClose={() => setSheet(null)}
            />
          );
        })()}

        {sheet?.kind === "self" && (
          <SelfActionSheet
            profile={selfProfile}
            fix={gpsEnabled ? meFix : null}
            gpsStatus={gpsStatus}
            outing={outing}
            resortStatus={resortStatus}
            inSession={Boolean(session.creds)}
            onSaveProfile={handleSaveSelfProfile}
            onInspectFeature={selectCatalogItem}
            onLocateSelf={() => {
              if (!meFix) return;
              setSheet(null);
              triggerFocus({ point: { lon: meFix.lon, lat: meFix.lat, minZoom: 2.8 }, bottomPad: 80 });
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet?.kind === "domain" && (
          <div
            style={domainSheetDrag.dragStyle}
            className="pointer-events-auto mx-auto flex max-h-[80dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-slate-200/90 bg-white text-slate-900 shadow-2xl"
          >
            <div
              {...domainSheetDrag.dragHandlers}
              className="shrink-0 cursor-grab touch-none select-none px-4 pt-2.5 pb-0 active:cursor-grabbing"
            >
              <div className="mx-auto mb-2 h-1.5 w-11 rounded-full bg-slate-300" />
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-xl leading-tight font-bold text-slate-950">
                    Domaine d&apos;Isola 2000
                  </h2>
                  <p className="text-xs text-slate-500">
                    Appuie sur un élément pour zoomer dessus
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSheet(null)}
                  aria-label="Fermer"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600"
                >
                  <X className="size-5" />
                </button>
              </div>
            </div>

            <div
              ref={domainListRef}
              className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-5"
            >
              <DomainOverview
                status={resortStatus}
                onRefresh={refreshResortStatus}
                refreshing={refreshingResortStatus}
                filter={domainFilter}
                color={domainColor}
                onColor={(color) => {
                  if (domainColor === color) {
                    setDomainColor(null);
                  } else {
                    setDomainColor(color);
                    setDomainFilter("piste");
                  }
                  domainListRef.current?.scrollTo({ top: 0 });
                }}
                onFilter={(filter) => {
                  const active =
                    domainFilter === filter && (filter === "lift" || domainColor === null);
                  setDomainColor(null);
                  setDomainFilter(active ? "all" : filter);
                  domainListRef.current?.scrollTo({ top: 0 });
                }}
              />

              <div
                ref={(el) => {
                  if (el) {
                    el.parentElement?.style.setProperty("--domain-controls-height", el.offsetHeight + "px");
                  }
                }}
                className="sticky top-0 z-20 -mx-4 bg-white px-4 pt-2 pb-1.5"
              >
                <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-sky-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-sky-100">
                  <Search className="size-4 shrink-0 text-slate-400" />
                  <input
                    ref={domainSearchRef}
                    type="text"
                    enterKeyHint="search"
                    autoComplete="off"
                    value={domainQuery}
                    onChange={(e) => setDomainQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    placeholder="Rechercher une piste, remontée, resto..."
                    aria-label="Rechercher dans le domaine"
                    className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-[#0b1f3a] outline-none placeholder:text-slate-400"
                  />
                  {domainQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setDomainQuery("");
                        domainSearchRef.current?.focus();
                      }}
                      aria-label="Effacer la recherche du domaine"
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: "all", label: "Tout" },
                      { id: "lift", label: "Remontées" },
                      { id: "piste", label: "Pistes" },
                      { id: "food", label: "Restos & Snacks" },
                    ] as { id: DomainFilter; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={domainFilter === f.id}
                      onClick={() => {
                        setDomainFilter(f.id);
                        setDomainColor(null);
                        if (f.id === "food") setDomainOpenOnly(false);
                      }}
                      className={`shrink-0 rounded-full px-2.5 py-1.5 text-[11px] leading-none font-semibold whitespace-nowrap transition ${
                        domainFilter === f.id
                          ? "bg-[#0b1f3a] text-white"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={domainOpenOnly}
                    title="Afficher uniquement les pistes et remontées ouvertes"
                    onClick={() => {
                      const next = !domainOpenOnly;
                      setDomainOpenOnly(next);
                      if (next && domainFilter === "food") setDomainFilter("all");
                    }}
                    className={`ml-auto flex shrink-0 items-center gap-1 rounded-full border px-2 py-1.5 text-[11px] leading-none font-semibold whitespace-nowrap transition ${
                      domainOpenOnly
                        ? "border-green-600 bg-green-600 text-white"
                        : "border-green-200 bg-green-50 text-green-800"
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${domainOpenOnly ? "bg-white" : "bg-green-600"}`}
                      aria-hidden="true"
                    />
                    Ouvertes
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {domainGroups.map((group) => (
                  <section key={group.sector} aria-label={group.sector}>
                    <h3
                      style={{ top: "var(--domain-controls-height, 90px)" }}
                      className="sticky z-10 flex items-center justify-between gap-2 bg-white px-1 py-1.5 text-xs font-bold text-[#0b1f3a]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-3.5 w-1 shrink-0 rounded-full bg-sky-500" />
                        <span className="truncate">{group.sector}</span>
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-slate-500 tabular-nums">
                        {group.total > 0
                          ? resortStatus && Object.keys(resortStatus.segments).length > 0
                            ? `${group.open}/${group.total} ouvertes`
                            : `${group.items.length} éléments`
                          : `${group.items.length} ${group.items.length > 1 ? "lieux" : "lieu"}`}
                      </span>
                    </h3>
                    <div className="space-y-1.5">
                      {group.items.map((item) => {
                const spec = item.kind === "lift" ? liftSpecFor(item.segIds) : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectCatalogItem(item)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-slate-200 hover:bg-slate-50 active:scale-[0.99]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {item.kind === "piste" && (
                        <span className={`size-3 shrink-0 rounded-full ${diffBarClass(item.difficulty)}`} />
                      )}
                      {item.kind === "lift" && (
                        <span className="flex shrink-0 items-center gap-1 rounded-lg bg-[#0b1f3a] px-2 py-0.5 text-[11px] font-bold text-white">
                          <LiftIcon aerialway={item.aerialway} className="size-4 text-[#7dd3fc]" />
                          {spec?.shortCode ?? "RM"}
                        </span>
                      )}
                      {item.kind === "poi" && (
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                          {isFoodPoi(item) ? (
                            <Utensils className="size-3.5" />
                          ) : (
                            <Mountain className="size-3.5" />
                          )}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-950">
                          {item.name}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {item.kind === "lift"
                            ? [
                                spec?.seatsLabel,
                                spec?.verticalM ? `+${spec.verticalM} m` : null,
                                spec?.speedMps ? `${spec.speedMps.toString().replace(".", ",")} m/s` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "Remontée"
                            : item.kind === "piste"
                              ? `${diffLabel(item.difficulty)} · ${formatKm(item.lengthM)}${
                                  item.top > item.base ? ` · -${Math.round(item.top - item.base)} m` : ""
                                }`
                              : `${poiLabel(item.poiKind)} · ${Math.round(item.top)} m`}
                        </div>
                      </div>
                    </div>
                    {resortStatus && item.kind !== "poi" ? (
                      <StatusBadge status={itemLiveStatus(item, resortStatus.segments).status} size="sm" />
                    ) : (
                      <Compass className="size-4 shrink-0 text-slate-400" />
                    )}
                  </button>
                );
                      })}
                    </div>
                  </section>
                ))}
                {domainGroups.length === 0 && (
                  <div className="px-3 py-6 text-center text-sm text-slate-500">
                    <p>Aucun résultat dans le domaine.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setDomainQuery("");
                        setDomainFilter("all");
                        setDomainColor(null);
                        setDomainOpenOnly(false);
                      }}
                      className="mt-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-[#0b1f3a]"
                    >
                      Réinitialiser les filtres
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {sheet?.kind === "friends" && (
          <FriendsSheet
            creds={session.creds}
            members={session.members}
            pings={session.pings}
            messages={session.messages}
            syncStatus={session.syncStatus}
            error={session.error}
            busy={session.busy}
            unreadChat={session.unreadGroupChat}
            unreadByFriend={session.unreadByFriend}
            initialJoinCode={initialJoinCode}
            defaultName={savedName}
            defaultAvatar={savedAvatar}
            gpsActive={gpsEnabled}
            resolveName={resolveMemberDisplayName}
            onEnableGps={() => setGpsEnabled(true)}
            onCreate={handleCreateSession}
            onJoin={handleJoinSession}
            onUpdateProfile={handleUpdateProfile}
            onLeave={session.leave}
            onKick={session.kick}
            onSendPing={(kind, label) => session.sendPing({ kind, label })}
            onDeletePing={session.deletePing}
            onSendMessage={session.sendMessage}
            onGoToRdv={handleGoToRdv}
            onLocateMember={locateMember}
            onSelectFriend={openFriendSheet}
            onLocatePing={locatePing}
            onChatOpenChange={session.setChatOpen}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet?.kind === "outing" && (
          <div
            style={outingSheetDrag.dragStyle}
            className="pointer-events-auto mx-auto flex max-h-[72dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-200/90 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-md"
          >
            <div
              {...outingSheetDrag.dragHandlers}
              className="shrink-0 cursor-grab select-none px-4 pt-3 pb-2 active:cursor-grabbing"
            >
              <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-slate-300" />
              <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-950">Ma sortie ski</h2>
                <p className="text-xs text-slate-500">
                  Suivi local, batterie & calcul d&apos;itinéraire
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheet(null)}
                aria-label="Fermer"
                className="flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-600"
              >
                <X className="size-5" />
              </button>
            </div>

            </div>

            <div className="mt-1.5 space-y-3 overflow-y-auto px-4 pb-5">
              {/* Mon profil entry (works even when GPS is off) */}
              <button
                type="button"
                onClick={openSelfSheet}
                className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#d9e5f2] bg-gradient-to-br from-[#f4f8fc] to-[#eaf4fc] px-3.5 py-3 text-left active:scale-[0.99]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#0ea5e9] text-sm font-extrabold ${
                      savedAvatar ? "bg-white" : "bg-[#e0f2fe] text-[#0369a1]"
                    }`}
                  >
                    {savedAvatar ? (
                      <AvatarFace id={savedAvatar} size={36} />
                    ) : savedName ? (
                      skierBadgeGlyph(savedName, null).text
                    ) : (
                      <UserRound className="size-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900">
                      {savedName ? `${savedName} · Mon profil` : "Mon profil"}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Prénom, avatar et mes stats en direct
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0369a1] shadow-xs">
                  Ouvrir
                </span>
              </button>

              {/* Recorder Stats */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-slate-50 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Distance</div>
                  <div className="mt-0.5 font-display text-xl font-bold text-slate-950">
                    {formatKm(outing.distanceM)}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Durée</div>
                  <div className="mt-0.5 font-display text-xl font-bold text-slate-950">
                    {outing.startedAt
                      ? formatDuration(((outing.endedAt ?? Date.now()) - outing.startedAt) / 1000)
                      : "0 min"}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3">
                  <div className="text-[11px] font-medium text-slate-500">Vitesse max</div>
                  <div className="mt-0.5 font-display text-xl font-bold text-slate-950">
                    {formatKmh(outing.maxMps)} <span className="text-xs font-medium">km/h</span>
                  </div>
                </div>
              </div>

              {/* Start / Stop / Export Buttons */}
              <div className="flex gap-2">
                {!outing.active ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!gpsEnabled) setGpsEnabled(true);
                      setOuting({ ...EMPTY_OUTING, active: true, startedAt: Date.now() });
                    }}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0b1f3a] py-3 text-sm font-semibold text-white active:scale-[0.98]"
                  >
                    <Play className="size-4 fill-current" />
                    Démarrer l&apos;enregistrement
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOuting((cur) => finishOuting(cur))}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-red-600 py-3 text-sm font-semibold text-white active:scale-[0.98]"
                  >
                    <Square className="size-4 fill-current" />
                    Terminer la sortie
                  </button>
                )}

                {outing.startedAt && (
                  <button
                    type="button"
                    onClick={() => downloadOutingRecap(outing)}
                    aria-label="Télécharger le récap"
                    className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700"
                  >
                    <Download className="size-4" />
                    Récap
                  </button>
                )}
              </div>

              {/* Screen Wake Lock Toggle (web only) or Native Android confirmation pill */}
              {isNativeAndroid ? (
                <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-900">
                  <span className="size-2.5 shrink-0 rounded-full bg-emerald-500" />
                  <span className="text-xs font-bold">
                    Suivi GPS natif actif même écran verrouillé
                  </span>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Sun className="size-4 text-amber-600" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Garder l&apos;écran allumé
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {wakeLockSupported
                            ? wakeLockActive
                              ? "Écran maintenu actif (Wake Lock)"
                              : "Empêche la mise en veille sur les pistes"
                            : "Non pris en charge par ce navigateur"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!wakeLockSupported}
                      onClick={() => setWakeLockWanted((w) => !w)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 ${
                        wakeLockWanted ? "bg-[#0ea5e9] text-white" : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {wakeLockWanted ? "Actif" : "Off"}
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                    Astuce navigateur : sur smartphone, le GPS web se met en pause si l&apos;écran est verrouillé longtemps. Garde l&apos;app ouverte ou rouvre-la en haut de la remontée pour actualiser ta position.
                  </p>
                </div>
              )}

              {/* Quick Route Shortcut */}
              <button
                type="button"
                onClick={() => {
                  setDomainFilter("all");
                  setDomainColor(null);
                  setDomainQuery("");
                  setDomainOpenOnly(false);
                  setSheet({ kind: "domain" });
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Route className="size-4 text-[#0ea5e9]" />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Calculer un itinéraire A → B
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Choisis une piste, remontée ou resto puis « Itinéraire vers ici »
                    </div>
                  </div>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Navigation Bar (4 Glove-Friendly Tabs) */}
      <nav className="absolute inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,29,42,0.06)] backdrop-blur-md">
        <div className="mx-auto grid h-[64px] max-w-lg grid-cols-4 px-2">
          <NavTab
            active={sheet === null}
            icon={<MapIcon className="size-5" />}
            label="Carte"
            onClick={() => setSheet(null)}
          />
          <NavTab
            active={sheet?.kind === "domain" || sheet?.kind === "detail"}
            icon={<Compass className="size-5" />}
            label="Domaine"
            onClick={() =>
              setSheet((cur) => (cur?.kind === "domain" ? null : { kind: "domain" }))
            }
          />
          <NavTab
            active={sheet?.kind === "friends"}
            icon={
              session.creds ? (
                <Radio className="size-5 text-emerald-600" />
              ) : (
                <Users className="size-5" />
              )
            }
            label={session.creds ? `Amis (${session.members.length})` : "Amis"}
            badge={session.totalUnreadChat > 0 ? session.totalUnreadChat : undefined}
            onClick={() =>
              setSheet((cur) => (cur?.kind === "friends" ? null : { kind: "friends" }))
            }
          />
          <NavTab
            active={sheet?.kind === "outing"}
            icon={
              <Activity className={`size-5 ${outing.active ? "text-red-600" : ""}`} />
            }
            label="Sortie"
            dot={outing.active}
            onClick={() =>
              setSheet((cur) => (cur?.kind === "outing" ? null : { kind: "outing" }))
            }
          />
        </div>
      </nav>
    </div>
  );
}

function NavTab({
  active,
  icon,
  label,
  badge,
  dot,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  dot?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center gap-0.5 rounded-2xl transition active:scale-95 ${
        active ? "text-[#0ea5e9]" : "text-slate-500"
      }`}
    >
      <div className="relative">
        {icon}
        {badge != null && badge > 0 && (
          <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
        {dot && (
          <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-red-600" />
        )}
      </div>
      <span className="text-[11px] font-semibold">{label}</span>
    </button>
  );
}
