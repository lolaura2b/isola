import resortFile from "../data/resort.json" with { type: "json" };

/**
 * Live open/closed status of Isola 2000 lifts & pistes, parsed from the official
 * Lumiplan bulletin embedded by isola2000.com (server-rendered HTML).
 *
 * The status of each item is read ONLY from its `image/etats/lp_runway_trail_*.svg`
 * icon — never inferred from opening hours (closed items often still list hours).
 */

export const LUMIPLAN_SOURCE_URL =
  "https://bulletinv3.lumiplan.pro/bulletin.php?station=isola-2000&lang=fr&isSoir=false";

export const RESORT_STATUS_TTL_MS = 30 * 60 * 1000;
export const LUMIPLAN_FETCH_TIMEOUT_MS = 7000;
/** Minimum age of the cached bulletin before a manual (forced) refresh refetches Lumiplan. */
export const RESORT_STATUS_FORCE_MIN_AGE_MS = 60 * 1000;

export type LiveStatus = "open" | "closed" | "scheduled" | "delayed";
export type LiveStatusOrUnknown = LiveStatus | "unknown";

export type SegmentLiveStatus = {
  status: LiveStatus;
  officialName: string;
  hours?: string;
  message?: string;
  grooming?: string;
  sector?: string;
};

export type OpenCount = { open: number; total: number };
export type PisteColor = "green" | "blue" | "red" | "black";

export type SnowConditions = {
  altitudeM: number | null;
  quality: string | null;
  lastSnowfallCm: number | null;
  lastSnowfallDate: string | null;
};

export type ResortConditions = {
  base: SnowConditions;
  summit: SnowConditions;
  weather: {
    altitudeM: number | null;
    morningC: number | null;
    afternoonC: number | null;
    feelsLikeC: number | null;
    windKmh: number | null;
    windDirection: string | null;
  };
};

export type ResortStatusSummary = {
  conditions?: ResortConditions;
  /** Official per-color counts; a missing color lets the client fall back independently. */
  pistesByDifficulty?: Partial<Record<PisteColor, OpenCount>>;
  liftsOpen: number | null;
  liftsTotal: number | null;
  pistesOpen: number | null;
  pistesTotal: number | null;
  snowBaseCm: number | null;
  snowSummitCm: number | null;
  avalancheRisk: string | null;
};

export type ResortStatus = {
  fetchedAt: string;
  updatedAtLabel: string | null;
  stale?: boolean;
  sourceUrl: string;
  summary: ResortStatusSummary;
  segments: Record<string, SegmentLiveStatus>;
};

export type BulletinItem = {
  sector: string | null;
  category: string | null;
  name: string;
  type: string | null;
  /** Raw icon suffix, e.g. "opened", "closed", "scheduled" (null when no status icon). */
  icon: string | null;
  status: LiveStatusOrUnknown;
  grooming: string | null;
  hours: string | null;
  message: string | null;
};

type ResortSegmentLite = { id: string; name: string; kind: string };

const resortSegments = (resortFile as unknown as { segments: ResortSegmentLite[] }).segments;

/** Verified aliases: resort.json segment id -> official Lumiplan lift name. */
export const LIFT_ID_ALIASES: Record<string, string> = {
  w23079738: "TK FRONT DE NEIGE", // Téléski Front de Neige 1
  w1288861170: "TAPIS FRONT DE NEIGE", // Tapis Front de neige 2
  w1288861171: "TAPIS FRONT DE NEIGE", // Tapis Front de neige 1
};

/** Verified aliases: resort.json piste name -> official Lumiplan piste name. */
export const PISTE_NAME_ALIASES: Record<string, string> = {
  "Access Geniserie": "ACCES GENISSERIE",
  "Accès Génisserie": "ACCES GENISSERIE",
  Boulevarde: "BOULEVARD",
  Grizli: "GRIZZLI",
  Cabane: "BAISSE CABANE",
  "Bartavelle Haut": "BARTAVELLE",
  "Bartavelle Bas": "BARTAVELLE",
  SuperVallon: "SUPER VALLON",
  Cuggia: "COLONEL CUGGIA",
  Géant: "PISTE A GEANTS",
  Parkmedium: "MEDIUM PARK",
};

export function statusFromIcon(icon: string | null | undefined): LiveStatusOrUnknown {
  switch ((icon ?? "").toLowerCase()) {
    case "opened":
    case "open":
      return "open";
    case "closed":
    case "out_period":
      return "closed";
    case "scheduled":
      return "scheduled";
    case "delayed":
    case "on_hold":
      return "delayed";
    default:
      return "unknown";
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  agrave: "à",
  ccedil: "ç",
};

export function decodeEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function clean(fragment: string | undefined | null): string {
  if (!fragment) return "";
  return decodeEntities(fragment.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeName(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Lift names carry a type prefix in the bulletin (TSD, TSF, TK, TC, TAPIS…). */
export function normalizeLiftName(value: string | null | undefined): string {
  return normalizeName(value).replace(/^(tsd|tsf|ts|tk|tc|tcd|tp|tapis)\s+/, "");
}

function isLiftCategory(category: string | null): boolean {
  return normalizeName(category).startsWith("remontees mecaniques");
}

/** Parses every POI row of the "Pistes et remontées" block. */
export function parseBulletinItems(html: string): BulletinItem[] {
  const startIdx = html.indexOf('class="bloc_pistes_remontees"');
  const from = startIdx >= 0 ? startIdx : 0;
  const legendIdx = html.indexOf("Légende", from);
  const chunk = html.slice(from, legendIdx > from ? legendIdx : undefined);

  const token =
    /<h2 class="bloc_title_text">([\s\S]*?)<\/h2>|<div class="POI_title">\s*<div class="title">([\s\S]*?)<\/div>|(<div class="POI_info">)/g;
  const matches = [...chunk.matchAll(token)];
  const items: BulletinItem[] = [];
  let sector: string | null = null;
  let category: string | null = null;

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    if (m[1] !== undefined) {
      sector = clean(m[1]);
      continue;
    }
    if (m[2] !== undefined) {
      category = clean(m[2]);
      continue;
    }
    const end = i + 1 < matches.length ? matches[i + 1].index! : chunk.length;
    const block = chunk.slice(m.index!, end);
    const name = clean(/<span class="nom">([\s\S]*?)<\/span>/.exec(block)?.[1]);
    if (!name) continue;
    const type =
      /class="poi_type_picto">\s*<img src="image\/type\/([^"]+)\.svg/.exec(block)?.[1] ?? null;
    const icon =
      /image\/etats\/lp_runway_trail_([a-z_]+)\.svg/.exec(block)?.[1]?.toLowerCase() ?? null;
    const groomRaw = /image\/(?:damage|grooming)\/([^"]+)\.svg/.exec(block)?.[1] ?? null;
    const grooming = groomRaw && !/transparent/i.test(groomRaw) ? groomRaw.toLowerCase() : null;
    const hoursRaw = clean(/<div class="heure">([\s\S]*?)<\/div>/.exec(block)?.[1]);
    const hours = hoursRaw ? hoursRaw.replace(/\s*-\s*/, " - ") : null;
    const message = clean(/<span class="message">([\s\S]*?)<\/span>/.exec(block)?.[1]) || null;
    items.push({
      sector,
      category,
      name,
      type,
      icon,
      status: statusFromIcon(icon),
      grooming,
      hours,
      message,
    });
  }
  return items;
}

function countPair(html: string, typeIcon: string): [number | null, number | null] {
  const re = new RegExp(
    `image/type/${typeIcon}\\.svg"[\\s\\S]*?<span class="strong">\\s*(\\d+)\\s*</span>\\s*/\\s*(\\d+)`,
  );
  const m = re.exec(html);
  return m ? [Number(m[1]), Number(m[2])] : [null, null];
}

function parseConditions(html: string): ResortConditions | undefined {
  const start = html.indexOf('class="bloc_meteo"');
  if (start < 0) return undefined;
  const end = html.indexOf('class="bloc_pistes_remontees"', start);
  const block = html.slice(start, end > start ? end : undefined);
  const cards = block.split('<div class="meteo_card"').slice(1);

  const num = (value: string | undefined | null): number | null => {
    if (!value) return null;
    const m = /[-−]?\d+(?:[.,]\d+)?/.exec(value);
    if (!m) return null;
    const n = Number(m[0].replace("−", "-").replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };
  const altitude = (card: string | undefined): number | null => {
    if (!card) return null;
    const m = /<h2>\s*-\s*(\d+)\s*m\s*<\/h2>/.exec(card);
    return m ? Number(m[1]) : null;
  };
  const entries = (card: string | undefined): string[] =>
    card
      ? card
          .split('<div class="meteo_matin">')
          .slice(1)
          .map((e) => e.split('<div class="avalanche">')[0])
      : [];
  const span = (entry: string | undefined, cls: string): string => {
    if (!entry) return "";
    for (const m of entry.matchAll(/<span class="([^"]*)">([^<]*)<\/span>/g)) {
      if (m[1] === cls) return clean(m[2]);
    }
    return "";
  };
  const snow = (title: string): SnowConditions => {
    const card = cards.find((c) => c.includes('<h2 class="bloc_title_text">' + title + "</h2>"));
    const es = entries(card);
    const depth = es.find((e) => e.includes("image/meteo/image_neige.svg"));
    const last = es.find((e) => e.includes("image/meteo/calendrier_neige.svg"));
    return {
      altitudeM: altitude(card),
      quality: span(depth, "subtext") || null,
      lastSnowfallCm: num(span(last, "text")),
      lastSnowfallDate: span(last, "text_italic") || null,
    };
  };

  const weatherCard = cards.find((c) =>
    /image\/meteo\/(?:skyStatus\/|wind\.svg|ressenti\.svg)/.test(c),
  );
  const we = entries(weatherCard);
  const byLabel = (label: string) =>
    we.find((e) => normalizeName(span(e, "subtext")) === normalizeName(label));
  const wind = we.find((e) => e.includes("image/meteo/wind.svg"));
  const direction = we.find((e) => e.includes("image/meteo/windDirection/"));

  return {
    base: snow("STATION"),
    summit: snow("ALTITUDE"),
    weather: {
      altitudeM: altitude(weatherCard),
      morningC: num(span(byLabel("Matin"), "text")),
      afternoonC: num(span(byLabel("Après-midi"), "text")),
      feelsLikeC: num(span(byLabel("Ressentie") ?? byLabel("Ressenti"), "text")),
      windKmh: num(span(wind, "subtext") || span(wind, "text")),
      windDirection: span(direction, "subtext") || null,
    },
  };
}

export function parseBulletinSummary(html: string): ResortStatusSummary {
  const [liftsOpen, liftsTotal] = countPair(html, "LIFTS");
  const [pistesOpen, pistesTotal] = countPair(html, "DOWNHILL_SKIING");

  const snowIn = (title: string): number | null => {
    const idx = html.indexOf(`<h2 class="bloc_title_text">${title}</h2>`);
    if (idx < 0) return null;
    const slice = html.slice(idx, idx + 2500);
    const m = /image\/meteo\/image_neige\.svg"[^>]*>\s*<span class="text">\s*(\d+)\s*cm/.exec(
      slice,
    );
    return m ? Number(m[1]) : null;
  };

  // Restrict to the summary block: individual piste rows reuse the same color icons.
  const detailsIdx = html.indexOf('class="bloc_pistes_remontees"');
  const summaryHtml = detailsIdx >= 0 ? html.slice(0, detailsIdx) : html;
  const pistesByDifficulty: Partial<Record<PisteColor, OpenCount>> = {};
  for (const color of ["green", "blue", "red", "black"] as const) {
    const re = new RegExp(
      `image/type/DOWNHILL_SKIING_${color.toUpperCase()}\\.svg"[^>]*>\\s*<div[^>]*>\\s*<span class="strong">\\s*(\\d+)\\s*</span>\\s*/\\s*(\\d+)`,
    );
    const m = re.exec(summaryHtml);
    if (m) pistesByDifficulty[color] = { open: Number(m[1]), total: Number(m[2]) };
  }

  const conditions = parseConditions(html);
  const av = /class="avalanche_score">\s*<span class="bold">\s*(\d)\s*<\/span>\s*\/\s*(\d)/.exec(
    html,
  );

  return {
    ...(conditions ? { conditions } : {}),
    ...(Object.keys(pistesByDifficulty).length > 0 ? { pistesByDifficulty } : {}),
    liftsOpen,
    liftsTotal,
    pistesOpen,
    pistesTotal,
    snowBaseCm: snowIn("STATION"),
    snowSummitCm: snowIn("ALTITUDE"),
    avalancheRisk: av ? `${av[1]}/${av[2]}` : null,
  };
}

export function parseUpdatedAtLabel(html: string): string | null {
  const m = /class="intro_maj">([\s\S]*?)<\/span>/.exec(html);
  const label = clean(m?.[1]);
  return label || null;
}

export type SegmentMatch = {
  id: string;
  kind: "lift" | "piste";
  name: string;
  item: BulletinItem | null;
  method: "normalized" | "alias" | "unmatched";
};

/** Maps resort.json lift/piste segments to bulletin rows (category-aware). */
export function matchSegmentsToBulletin(
  items: BulletinItem[],
  segments: ResortSegmentLite[] = resortSegments,
): SegmentMatch[] {
  const liftPool = items.filter((it) => isLiftCategory(it.category));
  const pistePool = items.filter((it) => !isLiftCategory(it.category));
  const out: SegmentMatch[] = [];

  for (const seg of segments) {
    if (seg.kind !== "lift" && seg.kind !== "piste") continue;
    const kind = seg.kind;
    const pool = kind === "lift" ? liftPool : pistePool;
    const norm = kind === "lift" ? normalizeLiftName : normalizeName;
    let item: BulletinItem | null = null;
    let method: SegmentMatch["method"] = "unmatched";

    const alias = kind === "lift" ? LIFT_ID_ALIASES[seg.id] : PISTE_NAME_ALIASES[seg.name];
    if (alias) {
      item = pool.find((it) => normalizeName(it.name) === normalizeName(alias)) ?? null;
      if (item) method = "alias";
    }
    if (!item) {
      const key = norm(seg.name);
      item = pool.find((it) => norm(it.name) === key) ?? null;
      if (item) method = "normalized";
    }
    out.push({ id: seg.id, kind, name: seg.name, item, method });
  }
  return out;
}

export function buildResortStatus(html: string, fetchedAt = new Date()): ResortStatus {
  const items = parseBulletinItems(html);
  if (items.length === 0) throw new Error("Bulletin Lumiplan illisible (aucune piste/remontée)");
  const segments: Record<string, SegmentLiveStatus> = {};
  for (const match of matchSegmentsToBulletin(items)) {
    const it = match.item;
    if (!it || it.status === "unknown") continue;
    const entry: SegmentLiveStatus = { status: it.status, officialName: it.name };
    if (it.hours) entry.hours = it.hours;
    if (it.message) entry.message = it.message;
    if (it.grooming) entry.grooming = it.grooming;
    if (it.sector) entry.sector = it.sector;
    segments[match.id] = entry;
  }
  return {
    fetchedAt: fetchedAt.toISOString(),
    updatedAtLabel: parseUpdatedAtLabel(html),
    sourceUrl: LUMIPLAN_SOURCE_URL,
    summary: parseBulletinSummary(html),
    segments,
  };
}

type CacheEntry = { status: ResortStatus; at: number };
let cache: CacheEntry | null = null;
let inflight: Promise<ResortStatus> | null = null;

export function resetResortStatusCache() {
  cache = null;
  inflight = null;
}

async function fetchBulletin(fetchImpl: typeof fetch): Promise<string> {
  const res = await fetchImpl(LUMIPLAN_SOURCE_URL, {
    signal: AbortSignal.timeout(LUMIPLAN_FETCH_TIMEOUT_MS),
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "IsolaPisteApp/1.0 (+https://isola2000.com)",
    },
  });
  if (!res.ok) throw new Error(`Lumiplan HTTP ${res.status}`);
  return res.text();
}

const EMPTY_SUMMARY: ResortStatusSummary = {
  liftsOpen: null,
  liftsTotal: null,
  pistesOpen: null,
  pistesTotal: null,
  snowBaseCm: null,
  snowSummitCm: null,
  avalancheRisk: null,
};

/**
 * Returns the live status with a 30-minute in-memory cache. On Lumiplan errors the
 * last good bulletin is served with `stale: true`; if nothing was ever fetched,
 * an empty (all "unknown") payload is returned so the app never breaks.
 */
export async function getResortStatus(
  opts: {
    fetchImpl?: typeof fetch;
    now?: () => number;
    force?: boolean;
    /** With `force`, a cached bulletin younger than this is still returned. */
    forceMaxAgeMs?: number;
  } = {},
): Promise<ResortStatus> {
  const now = opts.now ?? Date.now;
  const fetchImpl = opts.fetchImpl ?? fetch;
  // A forced refresh still reuses a very recent bulletin, so repeated taps can't hammer Lumiplan.
  const maxAge = opts.force ? Math.max(0, opts.forceMaxAgeMs ?? 0) : RESORT_STATUS_TTL_MS;
  if (cache && now() - cache.at < maxAge) return cache.status;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const html = await fetchBulletin(fetchImpl);
      const status = buildResortStatus(html, new Date(now()));
      cache = { status, at: now() };
      return status;
    } catch {
      if (cache) return { ...cache.status, stale: true };
      return {
        fetchedAt: new Date(now()).toISOString(),
        updatedAtLabel: null,
        stale: true,
        sourceUrl: LUMIPLAN_SOURCE_URL,
        summary: EMPTY_SUMMARY,
        segments: {},
      };
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
