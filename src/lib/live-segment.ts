import { project } from "./geo.ts";
import {
  liveSegmentsConnected,
  projectLiveSegment,
  projectLiveSegments,
  type LiveProjection,
} from "./map-matcher.ts";
import { effectiveSpeedMps, segmentById, type Match } from "./network.ts";

export type LiveSegmentInput = {
  lon: number;
  lat: number;
  t: number;
  /** Metres per second; null when the device does not report a speed. */
  speed?: number | null;
  accuracy?: number | null;
  ele?: number | null;
};

type Sample = {
  lon: number;
  lat: number;
  x: number;
  y: number;
  t: number;
  speed: number | null;
  acc: number;
  ele: number | null;
  hits: Map<string, LiveProjection>;
};

type Boarding = {
  since: number;
  bestAlong: number;
  lastProgressAt: number;
};

const LONG_GAP_MS = 90_000;
const HISTORY_MS = 90_000;

function finite(v: number | null | undefined): v is number {
  return v != null && Number.isFinite(v);
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function hit(s: Sample, id: string): LiveProjection {
  let h = s.hits.get(id);
  if (!h) {
    h = projectLiveSegment(id, s.x, s.y) ?? undefined;
    if (!h) throw new Error("Unknown segment " + id);
    s.hits.set(id, h);
  }
  return h;
}

export function toLiveMatch(segId: string | null | undefined, lon: number, lat: number): Match | null {
  if (!segId) return null;
  const seg = segmentById(segId);
  if (!seg) return null;
  const p = project(lon, lat);
  const h = projectLiveSegment(segId, p.x, p.y);
  if (!h) return null;
  return {
    segId: seg.id,
    name: seg.name,
    kind: seg.kind,
    difficulty: seg.difficulty,
    aerialway: seg.aerialway,
    distanceM: h.dist,
    near: h.dist > 32,
  };
}

type MotionMode = "board" | "recover";

function liftMotion(
  samples: readonly Sample[],
  liftId: string,
  mode: MotionMode,
  since: number,
): boolean {
  const cur = samples[samples.length - 1];
  const c = hit(cur, liftId);
  const carpet = c.seg.aerialway === "magic_carpet";
  const nominal = effectiveSpeedMps(c.seg);
  const maxSpeed = Math.max(8.5, nominal + 3);
  if (c.dist > 55) return false;
  if (cur.speed != null && cur.acc <= 25 && cur.speed > maxSpeed + 1.5) return false;

  // Try every recent starting point, newest first, to recognise boarding quickly.
  for (let i = samples.length - 2; i >= 0; i--) {
    const a = samples[i];
    if (a.t < since) break;
    const dt = (cur.t - a.t) / 1000;
    const maxWindow = carpet ? 40 : mode === "recover" ? 60 : 25;
    if (dt > maxWindow) break;
    const window = samples.slice(i);
    const sparse = dt >= 4;
    if (window.length < 2) continue;
    if (window.length === 2 && !sparse) continue;
    if (dt < (mode === "recover" ? 8 : 2)) continue;

    const h0 = hit(a, liftId);
    const progress = c.along - h0.along;
    const disp = distance(a, cur);
    if (disp < 1) continue;

    const zeroSpeeds = window.filter((s) => s.speed != null && s.speed < 0.5).length;
    const reportedStopped = !carpet && zeroSpeeds >= Math.ceil(window.length * 0.7);
    const unreliableSpeeds = window.filter((s) => s.speed == null || s.acc > 25).length;
    const missingSpeeds = !carpet && unreliableSpeeds >= Math.ceil(window.length * 0.7);

    let minProgress = carpet ? 7 : 8;
    if (mode === "recover") minProgress = carpet ? 10 : 30;
    if (reportedStopped) minProgress = Math.max(minProgress, 32);
    if (missingSpeeds) minProgress = Math.max(minProgress, 25);
    if (progress < minProgress) continue;

    const v = progress / dt;
    const minSpeed = carpet ? 0.35 : 0.9;
    if (v < minSpeed || v > maxSpeed) continue;

    const lx = c.x - h0.x;
    const ly = c.y - h0.y;
    const ll = Math.hypot(lx, ly);
    if (ll < 1) continue;
    const alignment = ((cur.x - a.x) * lx + (cur.y - a.y) * ly) / (disp * ll);
    if (alignment < (mode === "recover" ? 0.88 : 0.78)) continue;

    if (a.ele != null && cur.ele != null && cur.ele - a.ele < -20) continue;

    let backward = 0;
    let path = 0;
    let corridor = true;
    let forward = 0;
    let backwardSteps = 0;
    let prevAlong = h0.along;
    for (let j = 1; j < window.length; j++) {
      const w = window[j];
      const hw = hit(w, liftId);
      if (hw.dist > Math.min(60, 38 + Math.max(0, w.acc - 10) * 0.6)) {
        corridor = false;
        break;
      }
      const delta = hw.along - prevAlong;
      const stepThreshold = carpet ? 0.2 : 1;
      if (delta > stepThreshold) forward++;
      else if (delta < -stepThreshold) {
        backwardSteps++;
        backward -= delta;
      }
      path += distance(window[j - 1], w);
      prevAlong = hw.along;
    }
    if (h0.dist > Math.min(60, 42 + Math.max(0, a.acc - 10))) corridor = false;
    if (!corridor) continue;
    if (backward > Math.max(6, progress * 0.3)) continue;
    if (forward < 1 || backwardSteps > forward) continue;
    if (disp / Math.max(path, 0.001) < (mode === "recover" ? 0.75 : 0.65)) continue;

    // With no reliable speed, require a steady progression across the whole window.
    if ((missingSpeeds || reportedStopped || cur.acc > 10) && window.length >= 4) {
      const third = Math.max(1, Math.floor(window.length / 3));
      const mean = (items: Sample[]) =>
        items.reduce((sum, w) => sum + hit(w, liftId).along, 0) / items.length;
      const firstMean = mean(window.slice(0, third));
      const midMean = mean(window.slice(third, window.length - third));
      const lastMean = mean(window.slice(window.length - third));
      if (midMean - firstMean < progress * 0.2 || lastMean - midMean < progress * 0.2) continue;
    }

    // The latest fix must still be progressing, rather than returning after a jitter spike.
    if (window.length >= 3) {
      const previous = hit(window[window.length - 2], liftId);
      if (c.along < previous.along - 3) continue;
    }
    return true;
  }
  return false;
}

/** Stateful current segment for the live status bar and live-session sharing. */
export class LiveSegmentTracker {
  private samples: Sample[] = [];
  private current: string | null = null;
  private boarding = new Map<string, Boarding>();
  private unknown = true;
  private rejectedSpikes = 0;
  private awayFromLift = 0;
  private pendingGround: { id: string; count: number } | null = null;

  get segId(): string | null {
    return this.current;
  }

  reset(): void {
    this.samples = [];
    this.current = null;
    this.boarding.clear();
    this.unknown = true;
    this.rejectedSpikes = 0;
    this.awayFromLift = 0;
    this.pendingGround = null;
  }

  update(
    input: LiveSegmentInput,
    options?: {
      /** Lift already reported by the sender; only used to resume tracking mid-ride. */
      reportedSegId?: string | null;
    },
  ): Match | null {
    if (!finite(input.lon) || !finite(input.lat) || !finite(input.t)) {
      return toLiveMatch(this.current, input.lon, input.lat);
    }
    let prev = this.samples[this.samples.length - 1] as Sample | undefined;

    if (prev) {
      const dtMs = input.t - prev.t;
      if (dtMs < 0) {
        if (dtMs > -5000) return toLiveMatch(this.current, prev.lon, prev.lat);
        this.reset();
        prev = undefined;
      } else if (dtMs === 0) {
        return toLiveMatch(this.current, prev.lon, prev.lat);
      } else if (
        dtMs <= LONG_GAP_MS &&
        Math.hypot(project(input.lon, input.lat).x - prev.x, project(input.lon, input.lat).y - prev.y) >
          Math.max(100, (dtMs / 1000) * 36 + (finite(input.accuracy) ? input.accuracy : 10) * 2)
      ) {
        this.rejectedSpikes++;
        if (this.rejectedSpikes < 3) return toLiveMatch(this.current, prev.lon, prev.lat);
        this.reset();
        prev = undefined;
      }
    }
    this.rejectedSpikes = 0;

    const p = project(input.lon, input.lat);
    const nearby = projectLiveSegments(p.x, p.y, 120);
    const cur: Sample = {
      lon: input.lon,
      lat: input.lat,
      x: p.x,
      y: p.y,
      t: input.t,
      speed: finite(input.speed) && input.speed >= 0 ? input.speed : null,
      acc: finite(input.accuracy) ? Math.max(0, input.accuracy) : 10,
      ele: finite(input.ele) ? input.ele : null,
      hits: new Map(nearby.map((h) => [h.seg.id, h])),
    };

    if (prev && cur.t - prev.t > LONG_GAP_MS) {
      const old = this.current ? segmentById(this.current) : null;
      let keep = false;
      if (old && this.current) {
        const before = hit(prev, old.id);
        const now = hit(cur, old.id);
        if (old.kind === "lift") {
          const elapsed = (cur.t - prev.t) / 1000;
          keep =
            cur.t - prev.t <= 15 * 60_000 &&
            now.dist <= 55 &&
            now.along >= before.along - 20 &&
            now.along - before.along <= elapsed * 8 + 40;
        } else {
          keep = now.dist <= 60 && distance(prev, cur) <= 70;
        }
      }
      if (!keep) {
        this.current = null;
        this.unknown = true;
      } else if (old?.kind !== "lift" && distance(prev, cur) > 30) {
        this.unknown = true;
      }
      // A person last seen near a lift's bottom may have boarded during the gap.
      for (const id of this.boarding.keys()) {
        const h = cur.hits.get(id);
        if (h && h.seg.kind === "lift" && h.dist <= 45 && cur.t - prev.t <= 10 * 60_000) {
          this.unknown = true;
        }
      }
      this.boarding.clear();
      this.samples = [];
      this.pendingGround = null;
      prev = undefined;
    }

    this.samples.push(cur);
    while (
      this.samples.length > 2 &&
      (cur.t - this.samples[0].t > HISTORY_MS || this.samples.length > 100)
    ) {
      this.samples.shift();
    }

    const dtS = prev ? (cur.t - prev.t) / 1000 : 1;
    const currentSeg = this.current ? segmentById(this.current) : null;

    if (currentSeg?.kind === "lift") {
      const h = hit(cur, currentSeg.id);
      const before = prev ? hit(prev, currentSeg.id) : h;
      const remaining = h.lengthM - h.along;
      const distTop = distance(cur, h.end);
      const prevRemaining = before.lengthM - before.along;

      let exit = false;
      if (remaining <= 8 && distTop <= 60) exit = true;
      if (!exit && (remaining <= 55 || prevRemaining <= 55 || distTop <= 55)) {
        if (h.dist > 22) exit = true;
        else if (prev && this.leftLiftAtTop(currentSeg.id)) exit = true;
      }
      // Sparse update: was approaching the top, now skiing away on another line.
      if (!exit && prev && prevRemaining <= Math.max(80, dtS * (effectiveSpeedMps(currentSeg) + 2) + 30)) {
        const reachableTop = Math.max(120, dtS * (effectiveSpeedMps(currentSeg) + 3) + 30);
        if (h.dist > 25 && distTop <= reachableTop) exit = true;
      }

      if (h.dist > Math.max(60, Math.min(90, cur.acc * 1.5))) this.awayFromLift++;
      else this.awayFromLift = 0;

      if (!exit && !this.exitingBackwards(currentSeg.id) && this.awayFromLift < 2) {
        return toLiveMatch(this.current, cur.lon, cur.lat);
      }

      this.awayFromLift = 0;
      this.boarding.clear();
      const exitLift = exit ? h : null;
      this.current = this.initialGround(cur, exitLift);
      this.updateBoarding(cur);
      this.pendingGround = null;
      return toLiveMatch(this.current, cur.lon, cur.lat);
    }

    this.updateBoarding(cur);

    let boarded: { id: string; score: number } | null = null;
    for (const [id, b] of this.boarding) {
      if (!liftMotion(this.samples, id, "board", b.since)) continue;
      const h = hit(cur, id);
      const nominal = effectiveSpeedMps(h.seg);
      const speedPenalty =
        cur.speed != null && cur.speed > 0 ? Math.abs(cur.speed - nominal) * 2 : 0;
      const score = h.dist + speedPenalty;
      if (!boarded || score < boarded.score) boarded = { id, score };
    }

    // Resume an existing ride only when tracking started (or resumed) mid-lift.
    if (!boarded && this.unknown) {
      const reported = options?.reportedSegId ? segmentById(options.reportedSegId) : null;
      if (reported?.kind === "lift") {
        const h = hit(cur, reported.id);
        if (
          h.dist <= 45 &&
          h.lengthM - h.along > 8 &&
          cur.speed != null &&
          cur.speed >= 0.8 &&
          cur.speed <= Math.max(8.5, effectiveSpeedMps(reported) + 2)
        ) {
          const first = this.samples.length === 1;
          if (first || liftMotion(this.samples, reported.id, "board", this.samples[0].t)) {
            boarded = { id: reported.id, score: h.dist };
          }
        }
      }
      if (!boarded) {
        for (const h of nearby) {
          if (h.seg.kind !== "lift" || h.dist > 30) continue;
          if (h.lengthM - h.along <= 8) continue;
          if (liftMotion(this.samples, h.seg.id, "recover", this.samples[0].t)) {
            if (!boarded || h.dist < boarded.score) boarded = { id: h.seg.id, score: h.dist };
          }
        }
      }
      if (!boarded && this.definitivelyOnGround(cur)) this.unknown = false;
    }

    if (boarded) {
      this.current = boarded.id;
      this.boarding.clear();
      this.unknown = false;
      this.awayFromLift = 0;
      this.pendingGround = null;
      return toLiveMatch(this.current, cur.lon, cur.lat);
    }

    const reported = options?.reportedSegId ? segmentById(options.reportedSegId) : null;
    const initialReport =
      !prev && !this.current && reported && reported.kind !== "lift" ? hit(cur, reported.id) : null;
    if (initialReport && initialReport.dist <= 72) {
      this.current = initialReport.seg.id;
      this.pendingGround = null;
    } else {
      this.current = this.nextGround(cur, prev, dtS);
    }
    return toLiveMatch(this.current, cur.lon, cur.lat);
  }

  private updateBoarding(cur: Sample): void {
    for (const h of cur.hits.values()) {
      if (h.seg.kind !== "lift") continue;
      const radius = Math.min(85, 60 + Math.max(0, cur.acc - 10));
      const nearBottom = distance(cur, h.bottom) <= radius && h.along <= Math.min(75, h.lengthM * 0.4);
      if (nearBottom && !this.boarding.has(h.seg.id)) {
        this.boarding.set(h.seg.id, {
          since: cur.t,
          bestAlong: h.along,
          lastProgressAt: cur.t,
        });
      }
    }

    for (const [id, b] of this.boarding) {
      const h = hit(cur, id);
      const nearBottom =
        distance(cur, h.bottom) <= Math.min(85, 60 + Math.max(0, cur.acc - 10)) &&
        h.along <= Math.min(75, h.lengthM * 0.4);
      if (h.dist > Math.min(85, Math.max(55, cur.acc * 1.5))) {
        // Still allow the queue beside the bottom station.
        if (!nearBottom) {
          this.boarding.delete(id);
          continue;
        }
      }
      if (nearBottom) {
        b.lastProgressAt = cur.t;
        b.bestAlong = Math.min(b.bestAlong, h.along);
      } else if (h.along > b.bestAlong + 3) {
        b.bestAlong = h.along;
        b.lastProgressAt = cur.t;
      }
      if (!nearBottom && (b.bestAlong - h.along > 35 || cur.t - b.lastProgressAt > 60_000)) {
        this.boarding.delete(id);
        continue;
      }
      // If the person came back down to the bottom, start a fresh observation there.
      const samples = this.samples;
      if (nearBottom && samples.length >= 2) {
        const recent = samples.find((s) => s.t >= b.since && cur.t - s.t <= 10_000);
        if (recent && recent !== cur) {
          const back = hit(recent, id).along - h.along;
          if (back > 25) {
            b.since = cur.t;
            b.bestAlong = h.along;
          }
        }
      }
    }
  }

  private leftLiftAtTop(id: string): boolean {
    const cur = this.samples[this.samples.length - 1];
    const c = hit(cur, id);
    // Look back a few seconds for movement that no longer follows the lift upwards.
    for (let i = this.samples.length - 2; i >= 0; i--) {
      const a = this.samples[i];
      if (cur.t - a.t > 12_000) break;
      const d = distance(a, cur);
      if (d < 10) continue;
      const h = hit(a, id);
      const progress = c.along - h.along;
      if (progress < d * 0.3) return true;
    }
    if (cur.speed != null && cur.speed > Math.max(9, effectiveSpeedMps(c.seg) + 3)) return true;
    return false;
  }

  private exitingBackwards(id: string): boolean {
    const cur = this.samples[this.samples.length - 1];
    const a = this.samples.find((s) => cur.t - s.t <= 20_000);
    if (!a || a === cur) return false;
    return hit(a, id).along - hit(cur, id).along > 45;
  }

  private movement(cur: Sample): { x: number; y: number; speed: number | null } {
    let ref: Sample | null = null;
    for (let i = this.samples.length - 2; i >= 0; i--) {
      ref = this.samples[i];
      if (cur.t - ref.t >= 3000) break;
    }
    if (!ref) return { x: 0, y: 0, speed: cur.speed };
    const dt = Math.max(0.2, (cur.t - ref.t) / 1000);
    const d = distance(cur, ref);
    let speed: number | null = cur.speed;
    if (speed == null || cur.acc > 25) {
      speed = d >= 12 ? d / dt : 0;
    } else if (speed < 1.2 && d > Math.max(30, cur.acc * 3) && d / dt >= 1.5) {
      // Some devices omit the speed and send zero.
      speed = d / dt;
    }
    return { x: d > 0 ? (cur.x - ref.x) / d : 0, y: d > 0 ? (cur.y - ref.y) / d : 0, speed };
  }

  private definitivelyOnGround(cur: Sample): boolean {
    const lifts = [...cur.hits.values()].filter((h) => h.seg.kind === "lift");
    if (!lifts.some((h) => h.dist <= 45)) {
      // No lift nearby: any later lift must be boarded at its bottom.
      return this.samples.length > 1;
    }
    if (cur.speed != null && cur.acc <= 25 && cur.speed > 9) return true;
    const first = this.samples[0];
    const dt = (cur.t - first.t) / 1000;
    if (dt < 8) return false;
    // Sustained downhill travel identifies a skier on a piste.
    if (first.ele != null && cur.ele != null && first.ele - cur.ele > 20) return true;

    // If, over a longer period, the person has moved clearly against or across every nearby lift.
    const recent = this.samples.filter((s) => cur.t - s.t <= 30_000);
    const a = recent[0];
    const d = distance(a, cur);
    if (cur.t - a.t >= 10 && d > 35) {
      const compatible = lifts
        .filter((h) => h.dist <= 45)
        .some((h) => {
          const before = hit(a, h.seg.id);
          return h.along - before.along > d * 0.65 && before.dist <= 55;
        });
      if (!compatible) return true;
    }
    return false;
  }

  private groundCandidates(cur: Sample, radius: number): { h: LiveProjection; score: number }[] {
    const move = this.movement(cur);
    const out: { h: LiveProjection; score: number }[] = [];
    for (const h of cur.hits.values()) {
      if (h.seg.kind === "lift" || h.dist > radius) continue;
      let score = h.dist + (h.seg.kind === "link" ? 12 : 0);
      if (move.speed != null && move.speed >= 1.5 && h.seg.dir !== "both") {
        const cos = move.x * h.tx + move.y * h.ty;
        if (cos < -0.4) score += 12;
      }
      out.push({ h, score });
    }
    return out.sort((a, b) => a.score - b.score);
  }

  private initialGround(cur: Sample, exitedLift: LiveProjection | null = null): string | null {
    const candidates = this.groundCandidates(cur, exitedLift ? 80 : 58);
    if (exitedLift) {
      const connected = candidates.filter(({ h }) => {
        const top = exitedLift.end;
        const atTop = projectLiveSegment(h.seg.id, top.x, top.y);
        return atTop != null && atTop.dist <= 80;
      });
      if (connected.length) return connected[0].h.seg.id;
      return this.groundCandidates(cur, 58)[0]?.h.seg.id ?? null;
    }
    return candidates[0]?.h.seg.id ?? null;
  }

  private nextGround(cur: Sample, prev: Sample | undefined, dtS: number): string | null {
    if (!this.current) {
      this.pendingGround = null;
      return this.initialGround(cur);
    }
    const old = hit(cur, this.current);
    const move = this.movement(cur);
    const moving = move.speed != null && move.speed >= 1.2;
    const holdRadius = Math.max(72, Math.min(90, 60 + cur.acc * 0.5));

    if (!moving && old.dist <= holdRadius) {
      this.pendingGround = null;
      return this.current;
    }

    if (old.dist > holdRadius) {
      this.pendingGround = null;
      const candidates = this.groundCandidates(cur, 58);
      const before = prev ? hit(prev, this.current) : old;
      const connected = candidates.find(({ h }) =>
        liveSegmentsConnected(before, h, Math.max(1, dtS), cur.acc),
      );
      if (connected && connected.h.dist <= (candidates[0]?.h.dist ?? Infinity) + 20)
        return connected.h.seg.id;
      return candidates[0]?.h.seg.id ?? null;
    }

    const candidates = this.groundCandidates(cur, 58);
    const before = prev ? hit(prev, this.current) : old;
    let oldScore = old.dist + (old.seg.kind === "link" ? 12 : 0);
    if (move.speed != null && move.speed >= 1.5 && old.seg.dir !== "both") {
      if (move.x * old.tx + move.y * old.ty < -0.4) oldScore += 12;
    }
    const endOfPiste = old.lengthM - old.along <= 15;

    for (const cand of candidates) {
      if (cand.h.seg.id === this.current) continue;
      if (!liveSegmentsConnected(before, cand.h, Math.max(1, dtS), cur.acc)) continue;
      const same =
        cand.h.seg.kind === old.seg.kind &&
        cand.h.seg.name === old.seg.name &&
        old.seg.kind !== "link";
      const advantage = same ? 2 : endOfPiste ? 4 : 12;
      if (cand.score + advantage < oldScore) {
        if (this.pendingGround?.id === cand.h.seg.id) this.pendingGround.count++;
        else this.pendingGround = { id: cand.h.seg.id, count: 1 };
        if (this.pendingGround.count >= 2 || dtS >= 4 || same || (endOfPiste && old.dist > 20)) {
          this.pendingGround = null;
          return cand.h.seg.id;
        }
        return this.current;
      }
      // Only consider the best connected candidate.
      break;
    }
    this.pendingGround = null;
    return this.current;
  }
}
