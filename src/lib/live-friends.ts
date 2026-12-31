import { locateSkierOnDomain, type SkierLocation } from "./friend-status.ts";
import { project } from "./geo.ts";
import { LiveSegmentTracker } from "./live-segment.ts";
import { projectLiveSegment } from "./map-matcher.ts";
import { resort, segmentById } from "./network.ts";
import type { SessionMember } from "./sessions-types.ts";

/** Resolve the segment shared by any client version: segName/segKind, or a legacy segId. */
export function reportedMemberSegment(
  m: Pick<SessionMember, "lon" | "lat" | "segName" | "segKind"> & { segId?: string | null },
): string | null {
  if (m.lon == null || m.lat == null) return null;
  if (m.segId && segmentById(m.segId)) return m.segId;
  if (!m.segName) return null;
  const p = project(m.lon, m.lat);
  let best: { id: string; dist: number } | null = null;
  for (const seg of resort.segments) {
    const legacyKind = m.segKind === "piste" && seg.kind === "link" ? "piste" : seg.kind;
    if (m.segKind && m.segKind !== seg.kind && m.segKind !== legacyKind) continue;
    if (seg.name !== m.segName) continue;
    const h = projectLiveSegment(seg.id, p.x, p.y);
    if (h && (!best || h.dist < best.dist)) best = { id: seg.id, dist: h.dist };
  }
  return best && best.dist <= 90 ? best.id : null;
}

type Entry = {
  tracker: LiveSegmentTracker;
  lastFixAt: string | null;
  lon: number;
  lat: number;
  speed: number | null;
  processedAt: number;
};

/** Keeps each friend's live-status history across syncs, even when their card is closed. */
export class FriendSegmentTracker {
  private entries = new Map<string, Entry>();
  private sessionCode: string | null = null;

  clear(): void {
    this.entries.clear();
    this.sessionCode = null;
  }

  update(members: SessionMember[], sessionCode: string, nowMs = Date.now()): SessionMember[] {
    if (this.sessionCode !== sessionCode) {
      this.clear();
      this.sessionCode = sessionCode;
    }
    const present = new Set(members.map((m) => m.id));
    for (const id of this.entries.keys()) {
      if (!present.has(id)) this.entries.delete(id);
    }

    return members.map((m) => {
      if (m.lon == null || m.lat == null || !Number.isFinite(m.lon) || !Number.isFinite(m.lat)) {
        this.entries.delete(m.id);
        return { ...m, liveSegment: { segId: null } };
      }

      const reported = reportedMemberSegment(m);
      let entry = this.entries.get(m.id);
      if (!entry) {
        entry = {
          tracker: new LiveSegmentTracker(),
          lastFixAt: null,
          lon: m.lon,
          lat: m.lat,
          speed: m.speed,
          processedAt: Number.NEGATIVE_INFINITY,
        };
        this.entries.set(m.id, entry);
      }

      const parsed = m.lastFixAt ? Date.parse(m.lastFixAt) : NaN;
      const t = Number.isFinite(parsed) ? parsed : nowMs;
      const first = !Number.isFinite(entry.processedAt);
      const sameRecord = !first && m.lastFixAt != null && m.lastFixAt === entry.lastFixAt;
      const resent =
        !first &&
        entry.lon === m.lon &&
        entry.lat === m.lat &&
        entry.speed === m.speed &&
        t - entry.processedAt < 10_000;

      if (!sameRecord && !resent) {
        // Server timestamps should increase; keep a monotonic local view if they do not.
        const nextT =
          !first && t <= entry.processedAt && t > entry.processedAt - 5000
            ? entry.processedAt + 1
            : t;
        entry.tracker.update(
          {
            lon: m.lon,
            lat: m.lat,
            t: nextT,
            speed: m.speed,
            accuracy: m.accuracy,
          },
          { reportedSegId: reported },
        );
        entry.lon = m.lon;
        entry.lat = m.lat;
        entry.speed = m.speed;
        entry.processedAt = nextT;
      }
      entry.lastFixAt = m.lastFixAt;
      return { ...m, liveSegment: { segId: entry.tracker.segId } };
    });
  }
}

export function locateMemberOnDomain(
  m: SessionMember & { segId?: string | null },
): SkierLocation | null {
  if (m.lon == null || m.lat == null) return null;
  if (m.liveSegment) {
    return locateSkierOnDomain({
      lat: m.lat,
      lon: m.lon,
      speed: m.speed,
      liveSegment: m.liveSegment,
    });
  }
  return locateSkierOnDomain({
    lat: m.lat,
    lon: m.lon,
    speed: m.speed,
    liveSegment: { segId: reportedMemberSegment(m) },
  });
}
