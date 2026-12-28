import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Download, LocateFixed, Play, Search, Square, UserMinus, Users, X } from "lucide-react";
import { PisteMap, type BuddyDot, type MapFix, type TapHit } from "@/components/piste-map";
import { formatDuration, formatKm, formatKmh, haversine } from "@/lib/geo";
import {
  arrivalOf,
  catalog,
  matchHere,
  planRoute,
  pois,
  resort,
  segmentById,
  type CatalogItem,
  type Difficulty,
  type Match,
  type RoutePlan,
} from "@/lib/network";
import { useP2PRoom } from "@/lib/multiplayer/use-p2p-room";
import {
  SKIER_BG,
  SKIER_VAR,
  diffBarClass,
  diffLabel,
  liftLabel,
  makeGroupCode,
  normalizeCode,
  poiLabel,
  roomFromCode,
  skierIndex,
} from "@/lib/ski";

type Mode = "idle" | "gps";
type Role = "admin" | "member";
type Sheet =
  | null
  | { kind: "install" }
  | { kind: "group" }
  | { kind: "domain" }
  | { kind: "detail"; item: CatalogItem; point?: { lon: number; lat: number } }
  | { kind: "route" }
  | { kind: "session" };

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

type SessionState = {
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

type Presence = {
  lon: number;
  lat: number;
  speed: number;
  heading: number | null;
  accuracy: number;
  segName: string | null;
  segKind: string | null;
  ts: number;
  role?: Role;
  adminId?: string | null;
  heartbeat?: boolean;
  palette?: Record<string, number>;
};

type Buddy = {
  id: string;
  name: string;
  colorIndex: number;
  connection: string;
  fix: Presence | null;
};

type Target = { lon: number; lat: number; label: string; peerId?: string };

const STORAGE_KEY = "isola-piste-v2";
const BAN_KEY = "isola-piste-bans";
const EMPTY_SESSION: SessionState = {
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

function loadSelfId() {
  const key = "isola-self";
  try {
    const existing = localStorage.getItem(key);
    if (existing && /^p-[a-z0-9]{4,16}$/.test(existing)) return existing;
    const id = `p-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, id);
    return id;
  } catch {
    return `p-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function bannedRooms() {
  try {
    const raw = JSON.parse(localStorage.getItem(BAN_KEY) || "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function banRoom(room: string) {
  const next = [...new Set([...bannedRooms(), room])];
  localStorage.setItem(BAN_KEY, JSON.stringify(next));
}

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as {
      name?: string;
      room?: string | null;
      role?: Role | null;
      adminId?: string | null;
      session?: SessionState;
      palette?: Record<string, number>;
    };
  } catch {
    return null;
  }
}

function recordSample(
  current: SessionState,
  ev: { dt: number; moved: number; match: Match | null; ts: number; spd: number },
): SessionState {
  if (!current.active) return current;
  const kind = ev.match?.kind;
  let open = current.open;
  let visits = current.visits;
  if (ev.match && (kind === "piste" || kind === "lift")) {
    if (!open || open.segId !== ev.match.segId) {
      if (open) visits = [...visits, open];
      open = {
        segId: ev.match.segId,
        kind,
        name: ev.match.name,
        difficulty: ev.match.difficulty,
        startedAt: ev.ts,
        endedAt: ev.ts,
        distanceM: 0,
      };
    } else {
      open = { ...open, endedAt: ev.ts, distanceM: open.distanceM + ev.moved };
    }
  } else if (open) {
    visits = [...visits, { ...open, endedAt: ev.ts }];
    open = null;
  }
  let maxMps = current.maxMps;
  let glideSum = current.glideSum;
  let glideN = current.glideN;
  if (kind === "piste" && ev.moved > 0 && ev.spd > maxMps && ev.spd < 36) maxMps = ev.spd;
  if (kind === "piste" && ev.moved > 0 && ev.spd >= 1.4 && ev.spd < 36) {
    glideSum += ev.spd;
    glideN += 1;
  }
  return {
    ...current,
    pisteMs: current.pisteMs + (kind === "piste" ? ev.dt * 1000 : 0),
    liftMs: current.liftMs + (kind === "lift" ? ev.dt * 1000 : 0),
    distanceM: current.distanceM + ev.moved,
    maxMps,
    glideSum,
    glideN,
    visits,
    open,
  };
}

function finishSession(current: SessionState): SessionState {
  const endedAt = Date.now();
  const visits = current.open ? [...current.visits, { ...current.open, endedAt }] : current.visits;
  return { ...current, active: false, endedAt, open: null, visits };
}

function recapText(current: SessionState) {
  const start = current.startedAt ?? Date.now();
  const end = current.endedAt ?? Date.now();
  const avg = current.glideN > 0 ? current.glideSum / current.glideN : 0;
  const visits = current.open ? [...current.visits, current.open] : current.visits;
  const lines = [
    "Isola Piste — récapitulatif de session",
    `Début : ${new Date(start).toLocaleString("fr-FR")}`,
    `Fin : ${new Date(end).toLocaleString("fr-FR")}`,
    `Temps de ski : ${formatDuration((end - start) / 1000)}`,
    `Temps sur les pistes : ${formatDuration(current.pisteMs / 1000)}`,
    `Temps sur les remontées : ${formatDuration(current.liftMs / 1000)}`,
    `Distance : ${formatKm(current.distanceM)}`,
    `Vitesse max : ${formatKmh(current.maxMps)} km/h`,
    `Vitesse moyenne sur piste : ${formatKmh(avg)} km/h`,
    "",
    "Parcours, dans l'ordre",
  ];
  if (visits.length === 0) lines.push("Aucune piste ni remontée reconnue.");
  visits.forEach((visit, index) => {
    const label = visit.kind === "lift" ? "Remontée" : `Piste ${diffLabel(visit.difficulty).toLowerCase()}`;
    lines.push(
      `${index + 1}. ${label} — ${visit.name} — ${formatDuration(Math.max(0, visit.endedAt - visit.startedAt) / 1000)} — ${formatKm(visit.distanceM)}`,
    );
  });
  return lines.join("\n");
}

function downloadRecap(current: SessionState) {
  const blob = new Blob([recapText(current)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const stamp = new Date(current.startedAt ?? Date.now());
  const pad = (n: number) => String(n).padStart(2, "0");
  const a = document.createElement("a");
  a.href = url;
  a.download = `isola-session-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function statusCopy(mode: Mode, match: Match | null, gps: "idle" | "searching" | "live" | "denied" | "unavailable") {
  if (mode === "idle") {
    if (gps === "denied") return { title: "GPS refusé", sub: "Autorise la position pour savoir où tu skie." };
    if (gps === "unavailable") return { title: "GPS indisponible", sub: "Sans position, la session ne peut pas enregistrer la sortie." };
    return { title: "En attente du GPS", sub: "Active la position, puis lance une session pour enregistrer ta sortie." };
  }
  if (!match) return { title: "Hors piste", sub: "Aucune piste ni remontée à proximité" };
  if (match.kind === "lift") {
    return {
      title: `${liftLabel(match.aerialway)} · ${match.name}`,
      sub: match.near ? "Proche de la remontée" : "Tu es sur la remontée",
    };
  }
  if (match.kind === "link") {
    return { title: "Liaison", sub: "Entre deux pistes" };
  }
  const color = diffLabel(match.difficulty);
  return {
    title: `Piste ${color.toLowerCase()} · ${match.name}`,
    sub: match.near ? "Proche de la piste" : "Tu es sur la piste",
  };
}

function GroupBridge({
  room,
  name,
  selfId,
  role,
  adminId,
  palette,
  hidden,
  publishRef,
  kickId,
  onKickHandled,
  onBuddies,
  onAdmin,
  onKicked,
  onHide,
  onPalette,
}: {
  room: string;
  name: string;
  selfId: string;
  role: Role | null;
  adminId: string | null;
  palette: Record<string, number>;
  hidden: string[];
  publishRef: MutableRefObject<Presence | null>;
  kickId: string | null;
  onKickHandled: () => void;
  onBuddies: (buddies: Buddy[]) => void;
  onAdmin: (id: string) => void;
  onKicked: () => void;
  onHide: (id: string) => void;
  onPalette: (palette: Record<string, number>) => void;
}) {
  const p2p = useP2PRoom({ room, name, selfId });
  const positions = useRef(new Map<string, Presence>());
  const hiddenRef = useRef(hidden);
  const adminRef = useRef(adminId);
  const roleRef = useRef(role);
  const paletteRef = useRef(palette);
  hiddenRef.current = hidden;
  adminRef.current = adminId;
  roleRef.current = role;
  paletteRef.current = palette;

  const publish = useCallback(() => {
    const skip = new Set(hiddenRef.current);
    const peers = p2p.peers
      .filter((peer) => !skip.has(peer.id))
      .map((peer) => ({
        id: peer.id,
        name: peer.name || "Skieur",
        colorIndex: paletteRef.current[peer.id] ?? skierIndex(peer.id),
        connection: peer.connectionState,
        fix: positions.current.get(peer.id) ?? null,
      }));
    onBuddies(peers);
  }, [onBuddies, p2p.peers]);

  useEffect(() => {
    return p2p.onMessage((from, data, channel) => {
      if (!data || typeof data !== "object") return;
      const msg = data as Presence & { op?: string; targetId?: string };
      if (msg.op === "kick") {
        const boss = adminRef.current;
        if (boss && from !== boss) return;
        if (!boss) onAdmin(from);
        if (!msg.targetId) return;
        if (msg.targetId === selfId) onKicked();
        else onHide(msg.targetId);
        positions.current.delete(msg.targetId);
        publish();
        return;
      }
      if (channel !== "state") return;
      if (msg.role === "admin" && msg.adminId) onAdmin(msg.adminId);
      if (msg.palette && (from === msg.adminId || from === adminRef.current)) onPalette(msg.palette);
      if (msg.heartbeat) return;
      if (typeof msg.lon !== "number" || typeof msg.lat !== "number") return;
      positions.current.set(from, msg);
      publish();
    });
  }, [onAdmin, onHide, onKicked, onPalette, p2p.onMessage, publish, selfId]);

  useEffect(() => {
    const known = new Set(p2p.peers.map((peer) => peer.id));
    for (const id of positions.current.keys()) {
      if (!known.has(id)) positions.current.delete(id);
    }
    publish();
  }, [p2p.peers, publish]);

  useEffect(() => {
    if (!kickId || roleRef.current !== "admin") return;
    p2p.send({ op: "kick", v: 2, targetId: kickId });
    onKickHandled();
  }, [kickId, onKickHandled, p2p.send]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, fix] of positions.current) {
        if (now - fix.ts > 15000) {
          positions.current.delete(id);
          changed = true;
        }
      }
      const spot = publishRef.current;
      const stamp = {
        role: roleRef.current ?? "member",
        adminId: adminRef.current,
        palette: roleRef.current === "admin" ? paletteRef.current : undefined,
      };
      if (spot && now - spot.ts < 8000) {
        p2p.broadcast({ ...spot, ...stamp });
      } else if (roleRef.current === "admin") {
        p2p.broadcast({
          lon: 0,
          lat: 0,
          speed: 0,
          heading: null,
          accuracy: 0,
          segName: null,
          segKind: null,
          ts: now,
          heartbeat: true,
          ...stamp,
        });
      }
      if (changed) publish();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [p2p.broadcast, publish, publishRef]);

  return null;
}

export function SkiApp() {
  const [mode, setMode] = useState<Mode>("idle");
  const [gps, setGps] = useState<"idle" | "searching" | "live" | "denied" | "unavailable">("idle");
  const [fix, setFix] = useState<LiveFix | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [session, setSession] = useState<SessionState>(EMPTY_SESSION);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [follow, setFollow] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const [route, setRoute] = useState<RoutePlan | null>(null);
  const [highlightIds, setHighlightIds] = useState<string[]>([]);
  const [name, setName] = useState("Skieur");
  const [selfId, setSelfId] = useState<string | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [adminId, setAdminId] = useState<string | null>(null);
  const [palette, setPalette] = useState<Record<string, number>>({});
  const [hidden, setHidden] = useState<string[]>([]);
  const [kickId, setKickId] = useState<string | null>(null);
  const [groupNote, setGroupNote] = useState<string | null>(null);
  const [codeDraft, setCodeDraft] = useState("");
  const [buddies, setBuddies] = useState<Buddy[]>([]);
  const [showAlt, setShowAlt] = useState(false);
  const [query, setQuery] = useState("");
  const [domainTab, setDomainTab] = useState<"piste" | "lift" | "poi">("piste");
  const [installed, setInstalled] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);
  const promptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const publishRef = useRef<Presence | null>(null);
  const prevFix = useRef<LiveFix | null>(null);
  const prevMatch = useRef<string | null>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const roleRef = useRef(role);
  roleRef.current = role;
  const adminRef = useRef(adminId);
  adminRef.current = adminId;

  useEffect(() => {
    const id = loadSelfId();
    setSelfId(id);
    const saved = loadStore();
    if (saved?.name) setName(saved.name);
    if (saved?.session) setSession({ ...EMPTY_SESSION, ...saved.session, visits: saved.session.visits ?? [], open: saved.session.open ?? null });
    if (saved?.palette) setPalette(saved.palette);
    const savedRoom = saved?.room ?? null;
    if (savedRoom && !bannedRooms().includes(savedRoom)) {
      setRoom(savedRoom);
      const savedRole = saved?.role ?? null;
      const savedAdmin = saved?.adminId ?? null;
      if (savedRole === "admin" && savedAdmin === id) {
        setRole("admin");
        setAdminId(id);
      } else if (savedRole === "member") {
        setRole("member");
        setAdminId(savedAdmin);
      }
    }
    if (saved?.session?.active) setMode("gps");
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      promptRef.current = event as BeforeInstallPromptEvent;
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  useEffect(() => {
    const payload = { name, room, role, adminId, session, palette };
    const timer = window.setTimeout(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(payload)), 400);
    return () => window.clearTimeout(timer);
  }, [name, room, role, adminId, session, palette]);

  const applySample = useCallback((sample: LiveFix) => {
    const hintMatch = matchHere(sample.lon, sample.lat, {
      speedMps: sample.speed,
      climbMps: 0,
      prevSegId: prevMatch.current,
    });
    const forced = sample.segId ? segmentById(sample.segId) : null;
    const nextMatch: Match | null =
      hintMatch ??
      (forced
        ? {
            segId: forced.id,
            name: forced.name,
            kind: forced.kind,
            difficulty: forced.difficulty,
            aerialway: forced.aerialway,
            distanceM: 0,
            near: false,
          }
        : null);
    prevMatch.current = nextMatch?.segId ?? null;
    setMatch(nextMatch);
    setFix(sample);
    const prev = prevFix.current;
    prevFix.current = sample;
    if (modeRef.current === "gps") {
      publishRef.current = {
        lon: sample.lon,
        lat: sample.lat,
        speed: sample.speed,
        heading: sample.heading ?? null,
        accuracy: sample.accuracy ?? 20,
        segName: nextMatch?.name ?? null,
        segKind: nextMatch?.kind ?? null,
        ts: sample.ts,
        role: roleRef.current ?? undefined,
        adminId: adminRef.current,
      };
    }
    if (!sessionRef.current.active) return;
    if (!prev) return;
    const dt = (sample.ts - prev.ts) / 1000;
    if (dt <= 0 || dt > 20) return;
    const movedRaw = haversine(prev.lon, prev.lat, sample.lon, sample.lat);
    const implied = movedRaw / dt;
    const moved = movedRaw >= 3 && implied <= 36 && !(sample.accuracy != null && sample.accuracy > 40) ? movedRaw : 0;
    const spd = sample.speed > 0.3 ? sample.speed : implied;
    setSession((current) => recordSample(current, { dt, moved, match: nextMatch, ts: sample.ts, spd }));
  }, []);

  useEffect(() => {
    if (mode !== "gps") return;
    if (!navigator.geolocation) {
      setGps("unavailable");
      setMode("idle");
      return;
    }
    setGps("searching");
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGps("live");
        setFollow(true);
        const speed = pos.coords.speed != null && pos.coords.speed >= 0 ? pos.coords.speed : 0;
        applySample({
          lon: pos.coords.longitude,
          lat: pos.coords.latitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
          ts: pos.timestamp || Date.now(),
          speed,
          ele: pos.coords.altitude,
        });
      },
      (err) => {
        setGps(err.code === 1 ? "denied" : "unavailable");
        setMode("idle");
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [mode, applySample]);

  useEffect(() => {
    if (!target || !fix) {
      setRoute(null);
      return;
    }
    let lon = target.lon;
    let lat = target.lat;
    if (target.peerId) {
      const buddy = buddies.find((item) => item.id === target.peerId);
      if (buddy?.fix) {
        lon = buddy.fix.lon;
        lat = buddy.fix.lat;
      }
    }
    setRoute(planRoute(fix.lon, fix.lat, lon, lat));
  }, [target, fix, buddies]);

  const copy = statusCopy(mode, match, gps);
  const avg = session.glideN > 0 ? session.glideSum / session.glideN : 0;
  const dots: BuddyDot[] = buddies
    .filter((buddy) => buddy.fix)
    .map((buddy) => ({
      id: buddy.id,
      name: buddy.name,
      colorIndex: buddy.colorIndex,
      lon: buddy.fix!.lon,
      lat: buddy.fix!.lat,
    }));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = domainTab === "poi" ? pois : catalog.filter((item) => item.kind === domainTab);
    return source.filter((item) => !q || item.name.toLowerCase().includes(q));
  }, [domainTab, query]);

  const onTap = (hit: TapHit) => {
    if (hit.type === "peer") {
      const buddy = buddies.find((item) => item.id === hit.peerId);
      if (!buddy?.fix) return;
      setTarget({ lon: buddy.fix.lon, lat: buddy.fix.lat, label: buddy.name, peerId: buddy.id });
      setSheet({ kind: "route" });
      setFollow(false);
      return;
    }
    if (hit.type === "poi") {
      const item = pois.find((poi) => poi.id === hit.poiId);
      if (item) setSheet({ kind: "detail", item });
      return;
    }
    const item = catalog.find((entry) => entry.segIds.includes(hit.segId));
    const seg = segmentById(hit.segId);
    if (item) {
      setHighlightIds(item.segIds);
      setSheet({ kind: "detail", item, point: { lon: hit.lon, lat: hit.lat } });
      return;
    }
    if (!seg) return;
    setHighlightIds([seg.id]);
    setSheet({
      kind: "detail",
      item: {
        id: seg.id,
        name: seg.name,
        kind: seg.kind === "link" ? "piste" : seg.kind,
        difficulty: seg.difficulty,
        aerialway: seg.aerialway,
        poiKind: null,
        lengthM: seg.lengthM,
        base: seg.base,
        top: seg.top,
        lon: hit.lon,
        lat: hit.lat,
        segIds: [seg.id],
      },
      point: { lon: hit.lon, lat: hit.lat },
    });
  };

  const goTo = (lon: number, lat: number, label: string, peerId?: string) => {
    setTarget({ lon, lat, label, peerId });
    setShowAlt(false);
    setSheet({ kind: "route" });
    setFollow(true);
  };

  const install = async () => {
    const prompt = promptRef.current;
    if (prompt) {
      await prompt.prompt();
      promptRef.current = null;
      return;
    }
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIosHelp(ios);
    setSheet({ kind: "install" });
  };

  useEffect(() => {
    if (role !== "admin" || !selfId) return;
    setPalette((prev) => {
      const ids = [selfId, ...buddies.map((buddy) => buddy.id)];
      const next = { ...prev };
      const used = new Set<number>();
      let changed = false;
      for (const id of ids) {
        if (next[id] != null) used.add(next[id]);
      }
      let n = 0;
      for (const id of ids) {
        if (next[id] != null) continue;
        while (used.has(n)) n += 1;
        next[id] = n % 8;
        used.add(next[id]);
        n += 1;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [role, selfId, buddies]);

  const startSession = () => {
    setSession({ ...EMPTY_SESSION, active: true, startedAt: Date.now() });
    setMode("gps");
    setFollow(true);
  };

  const stopSession = () => {
    const done = finishSession(sessionRef.current);
    setSession(done);
    downloadRecap(done);
    setSheet({ kind: "session" });
  };

  const leaveGroup = (banned = false) => {
    if (banned && room) banRoom(room);
    setRoom(null);
    setRole(null);
    setAdminId(null);
    setHidden([]);
    setKickId(null);
    setBuddies([]);
    publishRef.current = null;
    if (banned) {
      setGroupNote("L'administrateur t'a retiré du groupe.");
      setSheet({ kind: "group" });
    }
  };

  const createGroup = () => {
    if (!selfId) return;
    const codeNext = makeGroupCode();
    setGroupNote(null);
    setHidden([]);
    setPalette({ [selfId]: 0 });
    setRole("admin");
    setAdminId(selfId);
    setRoom(roomFromCode(codeNext));
    if (!name.trim()) setName("Skieur");
  };

  const joinGroup = () => {
    const next = roomFromCode(codeDraft);
    if (bannedRooms().includes(next)) {
      setGroupNote("Tu as été retiré de ce groupe. Tu peux en créer un autre.");
      return;
    }
    setGroupNote(null);
    setHidden([]);
    setRole("member");
    setAdminId(null);
    setPalette({});
    setRoom(next);
    if (!name.trim()) setName("Skieur");
  };

  const code = room?.startsWith("g-") ? room.slice(2) : "";
  const myColor = selfId ? (palette[selfId] ?? skierIndex(selfId)) : 0;
  const runs = session.open ? [...session.visits, session.open] : session.visits;
  const skiMs = session.startedAt ? (session.endedAt ?? Date.now()) - session.startedAt : 0;

  return (
    <main className="relative flex h-dvh flex-col bg-night text-snow">
      <header className="flex items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <div className="min-w-0 flex-1">
          <p className="font-display text-3xl leading-none tracking-wide">ISOLA PISTE</p>
          <p className="truncate text-xs text-muted">Isola 2000 · plan en temps réel</p>
        </div>
        {!installed && (
          <button type="button" className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-night-2 px-3 text-sm font-semibold text-snow" onClick={() => void install()} aria-label="Installer l'application">
            <Download className="size-4" />
            Installer
          </button>
        )}
        <button type="button" className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-sun px-3 text-sm font-semibold text-ink" onClick={() => setSheet({ kind: "group" })}>
          <Users className="size-4" />
          {buddies.length > 0 ? buddies.length + 1 : "Groupe"}
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <PisteMap
          fix={fix}
          follow={follow}
          onUserMove={() => setFollow(false)}
          match={match}
          highlightIds={highlightIds}
          routeLine={route && route.ok ? (showAlt && route.alt ? route.alt.line : route.line) : null}
          buddies={dots}
          onTap={onTap}
          meColor={room && selfId ? `var(${SKIER_VAR[myColor]})` : undefined}
        />
      </div>

      <section className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs tracking-widest text-muted uppercase">
              {session.active ? "Session" : gps === "live" ? "Live" : "Position"}
              {room ? ` · groupe ${code}` : ""}
            </p>
            <h1 className="text-lg leading-tight font-semibold text-balance">{copy.title}</h1>
            <p className="text-sm text-muted text-pretty">{copy.sub}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-5xl leading-none tabular-nums">{formatKmh(fix?.speed ?? 0)}</p>
            <p className="text-xs text-muted">km/h</p>
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Moy. piste" value={formatKmh(avg)} unit="km/h" />
          <Stat label="Vitesse max" value={formatKmh(session.maxMps)} unit="km/h" />
          <Stat label="Parcouru" value={formatKm(session.distanceM)} />
        </dl>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" className="min-h-11 rounded-full bg-glacier px-2 text-sm font-semibold text-snow" onClick={() => { setMode(mode === "gps" ? "idle" : "gps"); if (mode === "gps") setGps("idle"); }}>
            <LocateFixed className="mr-1 inline size-4" />
            {mode === "gps" ? "Stop GPS" : "GPS"}
          </button>
          <button
            type="button"
            className={`min-h-11 rounded-full px-2 text-sm font-semibold ${session.active ? "bg-sun text-ink" : "bg-night-2"}`}
            aria-label={session.active ? "Arrêter la session" : "Lancer la session"}
            onClick={() => (session.active ? stopSession() : startSession())}
          >
            {session.active ? <Square className="mr-1 inline size-4" /> : <Play className="mr-1 inline size-4" />}
            {session.active ? "Stop" : "Lancer"}
          </button>
          <button type="button" className="min-h-11 rounded-full bg-night-2 px-2 text-sm font-semibold" onClick={() => setSheet({ kind: "domain" })}>
            Domaine
          </button>
        </div>
        <div className="mt-2 flex gap-2">
          {route?.ok && (
            <button type="button" className="min-h-11 flex-1 rounded-full bg-sun px-3 text-sm font-semibold text-ink" onClick={() => setSheet({ kind: "route" })}>
              Itinéraire · {route.steps.length === 0 ? "déjà là" : formatDuration(route.seconds)}
            </button>
          )}
          {route && !route.ok && (
            <p className="flex-1 text-sm text-muted">{route.reason}</p>
          )}
          <button type="button" className="min-h-11 rounded-full bg-night-2 px-4 text-sm font-semibold" onClick={() => setSheet({ kind: "session" })}>
            Récap
          </button>
          {fix && (
            <button type="button" className="min-h-11 rounded-full bg-night-2 px-4 text-sm font-semibold" onClick={() => setFollow(true)}>
              Centrer
            </button>
          )}
        </div>
      </section>

      {room && selfId && (
        <GroupBridge
          key={`${room}|${name}|${selfId}`}
          room={room}
          name={name}
          selfId={selfId}
          role={role}
          adminId={role === "admin" ? selfId : adminId}
          palette={palette}
          hidden={hidden}
          publishRef={publishRef}
          kickId={kickId}
          onKickHandled={() => setKickId(null)}
          onBuddies={setBuddies}
          onAdmin={(id) => {
            if (roleRef.current === "member") setAdminId(id);
          }}
          onKicked={() => leaveGroup(true)}
          onHide={(id) => setHidden((list) => (list.includes(id) ? list : [...list, id]))}
          onPalette={(next) => {
            if (roleRef.current !== "admin") setPalette(next);
          }}
        />
      )}

      {sheet && (
        <div className="absolute inset-0 z-30 flex flex-col justify-end">
          <button type="button" className="absolute inset-0 bg-night/60" aria-label="Fermer" onClick={() => setSheet(null)} />
          <div role="dialog" aria-modal="true" className="sheet relative max-h-[78dvh] overflow-y-auto rounded-t-3xl bg-snow px-4 pt-3 pb-6 text-ink">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-3xl tracking-wide">
                {sheet.kind === "install" && "Sur l'écran d'accueil"}
                {sheet.kind === "group" && "Se retrouver"}
                {sheet.kind === "domain" && "Le domaine"}
                {sheet.kind === "detail" && sheet.item.name}
                {sheet.kind === "route" && (target ? `Vers ${target.label}` : "Itinéraire")}
                {sheet.kind === "session" && "Session"}
              </h2>
              <button type="button" className="flex size-11 items-center justify-center rounded-full bg-paper" onClick={() => setSheet(null)} aria-label="Fermer le panneau">
                <X className="size-5" />
              </button>
            </div>

            {sheet.kind === "install" && (
              <div className="space-y-4 text-sm leading-relaxed">
                <div className="flex items-center gap-3">
                  <img src="/__grok/icon-180.png" alt="" width={64} height={64} className="size-16 rounded-[18px]" />
                  <div>
                    <p className="text-base font-semibold">Isola Piste</p>
                    <p className="text-muted">Cette icône s'ajoute sur l'écran d'accueil, en plein écran.</p>
                  </div>
                </div>
                <div className={iosHelp ? "rounded-2xl bg-paper p-3" : "rounded-2xl border border-line p-3"}>
                  <p className="font-semibold">iPhone et iPad</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    <li>Ouvre la page dans Safari. Chrome sur iPhone ne peut pas poser l'icône.</li>
                    <li>Touche Partager, le carré avec la flèche.</li>
                    <li>Choisis Sur l'écran d'accueil, puis Ajouter.</li>
                  </ol>
                </div>
                <div className={!iosHelp ? "rounded-2xl bg-paper p-3" : "rounded-2xl border border-line p-3"}>
                  <p className="font-semibold">Android</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    <li>Ouvre la page dans Chrome.</li>
                    <li>Menu en haut à droite, les trois points.</li>
                    <li>Choisis Installer l'application, ou Ajouter à l'écran d'accueil, puis confirme.</li>
                  </ol>
                </div>
              </div>
            )}

            {sheet.kind === "group" && (
              <div className="space-y-4">
                <p className="text-sm text-pretty text-muted">
                  Le groupe est indépendant de ta session. Une personne crée le code et peut retirer un skieur. Les autres rejoignent, ou quittent pour fonder leur propre groupe. Chacun a un point de couleur.
                </p>
                {groupNote && <p className="rounded-2xl bg-paper px-3 py-2 text-sm">{groupNote}</p>}
                <label className="block text-sm font-semibold">
                  Ton prénom
                  <input
                    value={name}
                    maxLength={16}
                    disabled={Boolean(room)}
                    onChange={(event) => setName(event.target.value.slice(0, 16))}
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-base"
                  />
                </label>
                {room ? (
                  <>
                    <p className="text-center text-sm font-semibold">{role === "admin" ? "Tu es l'administrateur" : "Tu as rejoint le groupe"}</p>
                    <p className="font-display text-center text-5xl tracking-[0.3em]">{code}</p>
                    <p className="text-center text-sm text-muted">
                      {role === "admin" ? "Donne ce code. Huit skieurs maximum." : "Seul l'administrateur peut exclure quelqu'un."}
                    </p>
                    <ul className="space-y-2">
                      <li className="flex items-center gap-3 rounded-2xl bg-paper px-3 py-2">
                        <span className={`size-3 rounded-full ${SKIER_BG[myColor]}`} />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{name} · toi{role === "admin" ? " · admin" : ""}</p>
                          <p className="text-sm text-muted">{match ? match.name : "Position en attente"}</p>
                        </div>
                      </li>
                      {buddies.map((buddy) => {
                        const dist = fix && buddy.fix ? haversine(fix.lon, fix.lat, buddy.fix.lon, buddy.fix.lat) : null;
                        return (
                          <li key={buddy.id} className="flex items-center gap-2 rounded-2xl bg-paper px-3 py-2">
                            <span className={`size-3 shrink-0 rounded-full ${SKIER_BG[buddy.colorIndex] ?? SKIER_BG[0]}`} />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold">{buddy.name}</p>
                              <p className="text-sm text-muted">
                                {buddy.connection === "failed"
                                  ? "Connexion impossible"
                                  : buddy.fix
                                    ? `${buddy.fix.segName ?? "Sur le domaine"}${dist != null ? ` · ${formatKm(dist)}` : ""}`
                                    : "En ligne, sans GPS"}
                              </p>
                            </div>
                            {buddy.fix && (
                              <button
                                type="button"
                                className="min-h-11 rounded-full bg-glacier px-3 text-sm font-semibold text-snow"
                                onClick={() => goTo(buddy.fix!.lon, buddy.fix!.lat, buddy.name, buddy.id)}
                              >
                                Rejoindre
                              </button>
                            )}
                            {role === "admin" && (
                              <button
                                type="button"
                                className="flex size-11 items-center justify-center rounded-full bg-snow text-ink"
                                aria-label={`Retirer ${buddy.name}`}
                                onClick={() => {
                                  setHidden((list) => (list.includes(buddy.id) ? list : [...list, buddy.id]));
                                  setKickId(buddy.id);
                                }}
                              >
                                <UserMinus className="size-4" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                      {buddies.length === 0 && <li className="text-sm text-muted">En attente des autres avec ce code.</li>}
                    </ul>
                    <button type="button" className="min-h-11 w-full rounded-full bg-ink text-sm font-semibold text-snow" onClick={() => leaveGroup(false)}>
                      Quitter le groupe
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="min-h-11 w-full rounded-full bg-sun text-sm font-semibold text-ink" onClick={createGroup}>
                      Créer un groupe
                    </button>
                    <label className="block text-sm font-semibold">
                      Code reçu
                      <input
                        value={codeDraft}
                        onChange={(event) => setCodeDraft(normalizeCode(event.target.value))}
                        placeholder="AB7K"
                        className="mt-1 min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-base tracking-widest uppercase"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={codeDraft.length < 4}
                      className="min-h-11 w-full rounded-full bg-glacier text-sm font-semibold text-snow disabled:opacity-40"
                      onClick={joinGroup}
                    >
                      Rejoindre
                    </button>
                  </>
                )}
              </div>
            )}

            {sheet.kind === "domain" && (
              <div>
                <div className="relative">
                  <Search className="absolute top-3 left-3 size-4 text-muted" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Piste, remontée, resto…"
                    className="min-h-11 w-full rounded-xl border border-line bg-paper pr-3 pl-9 text-base"
                  />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      ["piste", "Pistes"],
                      ["lift", "Remontées"],
                      ["poi", "Lieux"],
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} type="button" className={`min-h-11 rounded-full text-sm font-semibold ${domainTab === id ? "bg-ink text-snow" : "bg-paper"}`} onClick={() => setDomainTab(id)}>
                      {label}
                    </button>
                  ))}
                </div>
                <ul className="mt-3 space-y-2">
                  {filtered.map((item) => (
                    <li key={item.id}>
                      <button type="button" className="flex min-h-11 w-full items-center gap-3 rounded-2xl bg-paper px-3 py-2 text-left" onClick={() => { setHighlightIds(item.segIds); setSheet({ kind: "detail", item }); }}>
                        <span className={`h-8 w-1.5 rounded-full ${item.kind === "piste" ? diffBarClass(item.difficulty) : "bg-ink"}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{item.name}</span>
                          <span className="block text-sm text-muted">
                            {item.kind === "piste" && `${diffLabel(item.difficulty)} · ${formatKm(item.lengthM)} · ${item.top - item.base} m`}
                            {item.kind === "lift" && `${liftLabel(item.aerialway)} · ${formatKm(item.lengthM)} · +${item.top - item.base} m`}
                            {item.kind === "poi" && `${poiLabel(item.poiKind)} · ${item.top} m`}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs text-muted">Tracés {resort.source}. Altitudes EU-DEM, indicatives.</p>
              </div>
            )}

            {sheet.kind === "detail" && (
              <Detail
                item={sheet.item}
                point={sheet.point}
                onGo={(lon, lat, label) => goTo(lon, lat, label)}
              />
            )}

            {sheet.kind === "route" && (
              <RouteBody route={route} showAlt={showAlt} onToggleAlt={() => setShowAlt((value) => !value)} />
            )}

            {sheet.kind === "session" && (
              <div className="space-y-3 text-sm">
                <p className="text-muted">
                  {session.active
                    ? "Session en cours, sur ce téléphone seulement. Arrête-la pour télécharger le récapitulatif."
                    : session.startedAt
                      ? "Dernière session. Tu peux retélécharger le fichier."
                      : "Lance une session pour enregistrer pistes, remontées, temps et vitesses."}
                </p>
                <ul className="grid grid-cols-2 gap-2">
                  <Stat label="Temps de ski" value={formatDuration(skiMs / 1000)} dark={false} />
                  <Stat label="Sur les pistes" value={formatDuration(session.pisteMs / 1000)} dark={false} />
                  <Stat label="Remontées" value={formatDuration(session.liftMs / 1000)} dark={false} />
                  <Stat label="Distance" value={formatKm(session.distanceM)} dark={false} />
                  <Stat label="Vitesse max" value={`${formatKmh(session.maxMps)} km/h`} dark={false} />
                  <Stat label="Moyenne piste" value={`${formatKmh(avg)} km/h`} dark={false} />
                </ul>
                {runs.length > 0 && (
                  <ol className="space-y-2">
                    {runs.map((visit, index) => (
                      <li key={`${visit.segId}-${visit.startedAt}`} className="rounded-2xl bg-paper px-3 py-2">
                        <p className="font-semibold">
                          {index + 1}. {visit.kind === "lift" ? "Remontée" : `Piste ${diffLabel(visit.difficulty).toLowerCase()}`} · {visit.name}
                        </p>
                        <p className="text-muted">
                          {formatDuration(Math.max(0, visit.endedAt - visit.startedAt) / 1000)} · {formatKm(visit.distanceM)}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
                {!session.active && session.startedAt && (
                  <button type="button" className="min-h-11 w-full rounded-full bg-ink text-sm font-semibold text-snow" onClick={() => downloadRecap(session)}>
                    Télécharger le récapitulatif
                  </button>
                )}
                {session.active && (
                  <button type="button" className="min-h-11 w-full rounded-full bg-sun text-sm font-semibold text-ink" onClick={stopSession}>
                    <Square className="mr-1 inline size-4" />
                    Arrêter et télécharger
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function Stat({ label, value, unit, dark = true }: { label: string; value: string; unit?: string; dark?: boolean }) {
  return (
    <div className={dark ? "rounded-2xl bg-night-2 px-2 py-2" : "rounded-2xl bg-paper px-2 py-2"}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-display text-2xl leading-none tabular-nums">
        {value}
        {unit ? <span className="ml-1 font-sans text-xs text-muted">{unit}</span> : null}
      </dd>
    </div>
  );
}

function Detail({
  item,
  point,
  onGo,
}: {
  item: CatalogItem;
  point?: { lon: number; lat: number };
  onGo: (lon: number, lat: number, label: string) => void;
}) {
  const arrival = arrivalOf(item);
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted">
        {item.kind === "piste" && `${diffLabel(item.difficulty)} · ${formatKm(item.lengthM)} · dénivelé ${item.top - item.base} m · ${item.base}–${item.top} m`}
        {item.kind === "lift" && `${liftLabel(item.aerialway)} · ${formatKm(item.lengthM)} · montée ${item.top - item.base} m · ${item.base}–${item.top} m`}
        {item.kind === "poi" && `${poiLabel(item.poiKind)} · ${item.top} m`}
      </p>
      <button type="button" className="min-h-11 w-full rounded-full bg-sun text-sm font-semibold text-ink" onClick={() => onGo(arrival.lon, arrival.lat, arrival.label)}>
        {item.kind === "piste" ? "Itinéraire jusqu'au haut" : item.kind === "lift" ? "Itinéraire jusqu'au départ" : "Y aller"}
      </button>
      {point && item.kind !== "poi" && (
        <button type="button" className="min-h-11 w-full rounded-full bg-ink text-sm font-semibold text-snow" onClick={() => onGo(point.lon, point.lat, item.name)}>
          Jusqu'au point touché
        </button>
      )}
      <p className="text-xs text-muted">L'itinéraire enchaîne les remontées et les pistes par leur nom. Un second chemin est proposé quand un autre jeu de remontées existe.</p>
    </div>
  );
}

function RouteBody({
  route,
  showAlt,
  onToggleAlt,
}: {
  route: RoutePlan | null;
  showAlt: boolean;
  onToggleAlt: () => void;
}) {
  if (!route) return <p className="text-sm text-muted">Lance le GPS ou la démo pour calculer depuis ta position.</p>;
  if (!route.ok) return <p className="text-sm">{route.reason}</p>;
  if (route.steps.length === 0) return <p className="text-sm">Tu y es déjà.</p>;
  const shown = showAlt && route.alt ? route.alt : route;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {formatKm(shown.distanceM)} · environ {formatDuration(shown.seconds)}
        {showAlt ? " · autre chemin" : ""}
      </p>
      <ol className="space-y-2">
        {shown.steps.map((step, index) => (
          <li key={`${step.segId}-${index}`} className="flex gap-3 rounded-2xl bg-paper px-3 py-2">
            <span className="font-display text-2xl leading-none text-glacier">{index + 1}</span>
            <span>
              <span className="block font-semibold">
                {step.kind === "lift" ? `${liftLabel(step.aerialway)} ${step.name}` : step.kind === "link" ? "Liaison" : `Piste ${diffLabel(step.difficulty).toLowerCase()} ${step.name}`}
              </span>
              <span className="text-sm text-muted">
                {formatKm(step.lengthM)} · {step.kind === "lift" ? "montée" : "descente"}
              </span>
            </span>
          </li>
        ))}
      </ol>
      {route.alt && (
        <button type="button" className="min-h-11 w-full rounded-full bg-ink text-sm font-semibold text-snow" onClick={onToggleAlt}>
          {showAlt ? "Chemin principal" : "Autre combinaison de remontées"}
        </button>
      )}
    </div>
  );
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
