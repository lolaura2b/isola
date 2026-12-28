import { haversine } from "./geo.ts";
import {
  arrivalOf,
  catalog,
  planRoute,
  resort,
  type RouteLeg,
  type RouteOptions,
  type SkierLevel,
} from "./network.ts";

export type MeetupSpotKind = "food" | "station" | "lift";

export type MeetupCandidate = {
  id: string;
  name: string;
  kind: MeetupSpotKind;
  subtitle: string;
  lon: number;
  lat: number;
};

export type MeetupRecommendation = MeetupCandidate & {
  userSeconds: number;
  friendSeconds: number;
  maxSeconds: number;
  diffSeconds: number;
  userLeg: RouteLeg;
  friendLeg: RouteLeg;
};

const MAJOR_LIFT_NAMES = new Set([
  "Mercantour",
  "Pélevos",
  "Valette",
  "Méné",
  "Saint-Sauveur",
  "Combe Grosse",
  "Génisserie",
]);

let cachedCandidates: MeetupCandidate[] | null = null;

/**
 * Builds the curated list of candidate meeting spots across Isola 2000:
 * restaurants, cafés, snacks, Front de Neige station, and major lift bases.
 * Deduplicates spots within 65m of an already included food/station spot.
 */
export function meetupCandidates(): MeetupCandidate[] {
  if (cachedCandidates) return cachedCandidates;
  const spots: MeetupCandidate[] = [];

  // 1. Restaurants, cafés, snacks & Front de Neige station
  for (const poi of resort.pois) {
    if (poi.kind === "restaurant" || poi.kind === "cafe" || poi.kind === "food" || poi.kind === "bar") {
      const subtitle =
        poi.kind === "restaurant"
          ? "Restaurant"
          : poi.kind === "cafe"
            ? "Café"
            : poi.kind === "bar"
              ? "Bar"
              : "Snack";
      spots.push({
        id: poi.id,
        name: poi.name,
        kind: "food",
        subtitle,
        lon: poi.lon,
        lat: poi.lat,
      });
    } else if (poi.kind === "station") {
      spots.push({
        id: poi.id,
        name: "Front de Neige",
        kind: "station",
        subtitle: "Station Isola 2000",
        lon: poi.lon,
        lat: poi.lat,
      });
    }
  }

  // 2. Key lift base stations (when not right next to an existing spot)
  for (const item of catalog) {
    if (item.kind !== "lift" || !MAJOR_LIFT_NAMES.has(item.name)) continue;
    const base = arrivalOf(item);
    const tooClose = spots.some((s) => haversine(s.lon, s.lat, base.lon, base.lat) < 65);
    if (tooClose) continue;
    spots.push({
      id: `lift-base:${item.id}`,
      name: `Pied ${item.name}`,
      kind: "lift",
      subtitle: "Pied de remontée",
      lon: base.lon,
      lat: base.lat,
    });
  }

  cachedCandidates = spots;
  return spots;
}

/**
 * Evaluates candidate meeting spots between User and Friend using the ski routing graph
 * (respecting the chosen skier level), and ranks them by fairest midpoint:
 * minimizes max(timeA, timeB), tie-breaking on |timeA - timeB|, then timeA + timeB.
 */
export function findMidpointMeetups(
  userPos: { lon: number; lat: number },
  friendPos: { lon: number; lat: number },
  level: SkierLevel = "all",
  limit = 3,
  routeOptions?: Pick<RouteOptions, "closedSegmentIds" | "avoidClosed">,
): MeetupRecommendation[] {
  const candidates = meetupCandidates();
  const scored: MeetupRecommendation[] = [];

  for (const spot of candidates) {
    const userPlan = planRoute(userPos.lon, userPos.lat, spot.lon, spot.lat, { ...routeOptions, level });
    if (!userPlan.ok) continue;
    const friendPlan = planRoute(friendPos.lon, friendPos.lat, spot.lon, spot.lat, { ...routeOptions, level });
    if (!friendPlan.ok) continue;

    const userSeconds = Math.round(userPlan.seconds);
    const friendSeconds = Math.round(friendPlan.seconds);
    const maxSeconds = Math.max(userSeconds, friendSeconds);
    const diffSeconds = Math.abs(userSeconds - friendSeconds);

    scored.push({
      ...spot,
      userSeconds,
      friendSeconds,
      maxSeconds,
      diffSeconds,
      userLeg: {
        steps: userPlan.steps,
        distanceM: userPlan.distanceM,
        seconds: userPlan.seconds,
        line: userPlan.line,
      },
      friendLeg: {
        steps: friendPlan.steps,
        distanceM: friendPlan.distanceM,
        seconds: friendPlan.seconds,
        line: friendPlan.line,
      },
    });
  }

  scored.sort((a, b) => {
    if (a.maxSeconds !== b.maxSeconds) return a.maxSeconds - b.maxSeconds;
    if (a.diffSeconds !== b.diffSeconds) return a.diffSeconds - b.diffSeconds;
    return a.userSeconds + a.friendSeconds - (b.userSeconds + b.friendSeconds);
  });

  return scored.slice(0, limit);
}
