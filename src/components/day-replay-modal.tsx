import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CableCar,
  Flag,
  Gauge,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Utensils,
  X,
} from "lucide-react";
import { AvatarFaceSvg } from "@/components/avatar-face";
import { skierBadgeGlyph } from "@/lib/avatars";
import {
  buildDayReplay,
  computeFollowViewBox,
  computeOverviewViewBox,
  easeInOutCubic,
  formatPauseMinutes,
  fullTracePath,
  REPLAY_SPEED_BASE,
  REPLAY_SPEED_DEFAULT_INDEX,
  REPLAY_SPEED_STEPS,
  sampleDayReplay,
  sliceTraceToFraction,
  type DayReplayTimeline,
  type FollowZoomMode,
  type ReplayPauseStep,
  type ReplaySample,
  type ReplayViewBox,
} from "@/lib/day-replay";
import { formatKm, formatKmh } from "@/lib/geo";
import type { Difficulty } from "@/lib/network";
import {
  OFFICIAL_MAP_HEIGHT,
  OFFICIAL_MAP_IMAGE_URL,
  OFFICIAL_MAP_WIDTH,
} from "@/lib/official-map-warp";
import { formatClock, formatDayLabel, recapOf, type OutingDay } from "@/lib/outings";
import type { SelfProfile } from "@/lib/self-profile";

const PISTE_COLOR: Record<string, string> = {
  novice: "#16a34a",
  easy: "#1d6fbf",
  intermediate: "#dc2626",
  advanced: "#0f172a",
  freeride: "#d97706",
  park: "#7c3aed",
};

const LIFT_COLOR = "#334155";
const PAUSE_COLOR = "#f59e0b";

function visitColor(kind: "piste" | "lift", difficulty: Difficulty | null): string {
  if (kind === "lift") return LIFT_COLOR;
  return (difficulty && PISTE_COLOR[difficulty]) || "#0ea5e9";
}

function formatSpeed(s: number): string {
  return "×" + String(s);
}

type HudState = {
  clockText: string;
  chipKind: "start" | "piste" | "lift" | "pause" | "glide" | "end";
  chipLabel: string;
  chipColor: string;
  completedVisitCount: number;
  completedLongPauseCount: number;
  activePause: ReplayPauseStep | null;
  showEndCard: boolean;
  finished: boolean;
};

function hudFromSample(sample: ReplaySample): HudState {
  const clockText = formatClock(sample.clockMs);
  if (sample.phase === "intro") {
    return {
      clockText,
      chipKind: "start",
      chipLabel: "Départ · " + (sample.activeVisit?.visit.name ?? ""),
      chipColor: "#16a34a",
      completedVisitCount: 0,
      completedLongPauseCount: 0,
      activePause: null,
      showEndCard: false,
      finished: false,
    };
  }
  if (sample.phase === "outro") {
    return {
      clockText,
      chipKind: "end",
      chipLabel: "Fin de journée",
      chipColor: "#0ea5e9",
      completedVisitCount: sample.completedVisitCount,
      completedLongPauseCount: sample.completedLongPauseCount,
      activePause: null,
      showEndCard: sample.phaseProgress >= 0.52,
      finished: sample.finished,
    };
  }
  if (sample.activePause?.isLong) {
    return {
      clockText,
      chipKind: "pause",
      chipLabel: "Pause · " + formatPauseMinutes(sample.activePause.realGapMs),
      chipColor: PAUSE_COLOR,
      completedVisitCount: sample.completedVisitCount,
      completedLongPauseCount: sample.completedLongPauseCount,
      activePause: sample.activePause,
      showEndCard: false,
      finished: false,
    };
  }
  if (sample.activeVisit) {
    const v = sample.activeVisit.visit;
    return {
      clockText,
      chipKind: v.kind,
      chipLabel: v.name,
      chipColor: visitColor(v.kind, v.difficulty),
      completedVisitCount: sample.completedVisitCount,
      completedLongPauseCount: sample.completedLongPauseCount,
      activePause: null,
      showEndCard: false,
      finished: false,
    };
  }
  return {
    clockText,
    chipKind: "glide",
    chipLabel: "Liaison",
    chipColor: "#64748b",
    completedVisitCount: sample.completedVisitCount,
    completedLongPauseCount: sample.completedLongPauseCount,
    activePause: null,
    showEndCard: false,
    finished: false,
  };
}

function sameHud(a: HudState, b: HudState): boolean {
  return (
    a.clockText === b.clockText &&
    a.chipKind === b.chipKind &&
    a.chipLabel === b.chipLabel &&
    a.chipColor === b.chipColor &&
    a.completedVisitCount === b.completedVisitCount &&
    a.completedLongPauseCount === b.completedLongPauseCount &&
    a.activePause === b.activePause &&
    a.showEndCard === b.showEndCard &&
    a.finished === b.finished
  );
}

function lerpViewBox(a: ReplayViewBox, b: ReplayViewBox, alpha: number): ReplayViewBox {
  return {
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    w: a.w + (b.w - a.w) * alpha,
    h: a.h + (b.h - a.h) * alpha,
  };
}

export function DayReplayModal({
  day,
  now,
  profile,
  onClose,
}: {
  day: OutingDay;
  now: number;
  profile?: SelfProfile;
  onClose: () => void;
}) {
  const timeline = useMemo<DayReplayTimeline | null>(() => buildDayReplay(day), [day]);
  const recap = useMemo(() => recapOf(day, now), [day, now]);
  const glyph = useMemo(
    () => skierBadgeGlyph(profile?.name ?? "", profile?.avatar),
    [profile?.name, profile?.avatar],
  );

  // Precompute full SVG path strings for every visit once
  const fullPaths = useMemo(
    () => (timeline ? timeline.visits.map((v) => fullTracePath(v.trace)) : []),
    [timeline],
  );

  const [playing, setPlaying] = useState(true);
  const [speedIndex, setSpeedIndex] = useState<number>(REPLAY_SPEED_DEFAULT_INDEX);
  const speedLabel = REPLAY_SPEED_STEPS[speedIndex];
  const speed = speedLabel * REPLAY_SPEED_BASE;
  const [endCardDismissed, setEndCardDismissed] = useState(false);
  const [hud, setHud] = useState<HudState>(() =>
    timeline
      ? hudFromSample(sampleDayReplay(timeline, 0))
      : {
          clockText: formatClock(day.startedAt),
          chipKind: "start",
          chipLabel: "",
          chipColor: "#0ea5e9",
          completedVisitCount: 0,
          completedLongPauseCount: 0,
          activePause: null,
          showEndCard: false,
          finished: true,
        },
  );

  // Refs for zero-jank 60fps DOM updates
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const activeGlowRef = useRef<SVGPathElement>(null);
  const activeCasingRef = useRef<SVGPathElement>(null);
  const activeStrokeRef = useRef<SVGPathElement>(null);
  const activeGlideRef = useRef<SVGPathElement>(null);
  const mapReadyRef = useRef(false);
  useEffect(() => {
    let alive = true;
    const img = new window.Image();
    const ready = () => {
      if (alive) mapReadyRef.current = true;
    };
    img.onload = ready;
    // Do not block the replay if the plan cannot be loaded.
    img.onerror = ready;
    img.src = OFFICIAL_MAP_IMAGE_URL;
    if (img.complete && img.naturalWidth > 0) ready();
    const timer = window.setTimeout(ready, 8000);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
    };
  }, []);
  const avatarGroupRef = useRef<SVGGElement>(null);
  const avatarWobbleRef = useRef<SVGGElement>(null);
  const avatarRingRef = useRef<SVGCircleElement>(null);
  const avatarPulseRef = useRef<SVGCircleElement>(null);
  const pauseBubbleRef = useRef<SVGGElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const progressThumbRef = useRef<HTMLDivElement>(null);
  const progressTrackRef = useRef<HTMLDivElement>(null);

  const tSecRef = useRef(0);
  const playingRef = useRef(playing);
  const speedRef = useRef(speed);
  const camRef = useRef<ReplayViewBox | null>(null);
  const lookDirRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hudRef = useRef<HudState>(hud);
  const wobbleClockRef = useRef(0);

  playingRef.current = playing;
  speedRef.current = speed;

  const applyFrame = useCallback(
    (tSec: number, dtSec: number, snapCamera: boolean) => {
      if (!timeline) return;
      const sample = sampleDayReplay(timeline, tSec);

      // Update React HUD only when discrete fields change (minute, piste/lift, completed count, end card)
      const nextHud = hudFromSample(sample);
      if (!sameHud(hudRef.current, nextHud)) {
        hudRef.current = nextHud;
        setHud(nextHud);
      }

      // Viewport dimensions
      const rect = containerRef.current?.getBoundingClientRect();
      const cw = rect && rect.width > 0 ? rect.width : 412;
      const ch = rect && rect.height > 0 ? rect.height : 915;
      const aspect = cw / ch;

      // Smoothly damp look-ahead direction vector
      const dirAlpha = snapCamera ? 1 : 1 - Math.exp(-4.5 * dtSec);
      lookDirRef.current.x += (sample.dirX - lookDirRef.current.x) * dirAlpha;
      lookDirRef.current.y += (sample.dirY - lookDirRef.current.y) * dirAlpha;

      // Compute target camera viewBox
      const overviewStart = computeOverviewViewBox(timeline.bounds, aspect, false);
      const overviewEnd = computeOverviewViewBox(timeline.bounds, aspect, true);
      let mode: FollowZoomMode = "piste";
      if (sample.activeVisit?.visit.kind === "lift") mode = "lift";
      else if (sample.activePause) mode = "pause";
      else if (sample.activeGlide) mode = "glide";

      const followTarget = computeFollowViewBox(sample.x, sample.y, aspect, {
        mode,
        dirX: lookDirRef.current.x,
        dirY: lookDirRef.current.y,
      });

      let cam: ReplayViewBox;
      if (sample.phase === "intro") {
        const eased = easeInOutCubic(sample.phaseProgress);
        const startFollow = computeFollowViewBox(sample.x, sample.y, aspect, {
          mode: timeline.visits[0].visit.kind === "lift" ? "lift" : "piste",
        });
        cam = lerpViewBox(overviewStart, startFollow, eased);
        camRef.current = cam;
      } else if (sample.phase === "outro") {
        // Zoom out cleanly over the first 62% of outro so the end card lands on a settled overview
        const zoomF = easeInOutCubic(Math.min(1, sample.phaseProgress / 0.62));
        const base = camRef.current ?? followTarget;
        if (snapCamera) {
          cam = lerpViewBox(followTarget, overviewEnd, zoomF);
          camRef.current = cam;
        } else {
          const desired = lerpViewBox(followTarget, overviewEnd, zoomF);
          const alpha = 1 - Math.exp(-6.5 * dtSec);
          cam = lerpViewBox(base, desired, alpha);
          camRef.current = cam;
        }
      } else {
        if (snapCamera || !camRef.current) {
          cam = followTarget;
        } else {
          // Silky frame-rate-independent camera follow: responsive position, gentle zoom transition
          const posAlpha = 1 - Math.exp(-6.2 * dtSec);
          const zoomAlpha = 1 - Math.exp(-3.2 * dtSec);
          const prev = camRef.current;
          const prevCx = prev.x + prev.w / 2;
          const prevCy = prev.y + prev.h / 2;
          const tgtCx = followTarget.x + followTarget.w / 2;
          const tgtCy = followTarget.y + followTarget.h / 2;
          const w = prev.w + (followTarget.w - prev.w) * zoomAlpha;
          const h = prev.h + (followTarget.h - prev.h) * zoomAlpha;
          const cx = prevCx + (tgtCx - prevCx) * posAlpha;
          const cy = prevCy + (tgtCy - prevCy) * posAlpha;
          cam = { x: cx - w / 2, y: cy - h / 2, w, h };
        }
        camRef.current = cam;
      }

      // Apply SVG viewBox
      if (svgRef.current) {
        svgRef.current.setAttribute(
          "viewBox",
          `${cam.x.toFixed(1)} ${cam.y.toFixed(1)} ${cam.w.toFixed(1)} ${cam.h.toFixed(1)}`,
        );
      }

      // Map units per CSS pixel (for crisp screen-consistent avatar & active glow)
      const unit = cam.w / cw;
      const overviewShrink = sample.phase === "active" ? 1 : 0.84;
      const avatarScale = Math.max(0.55, Math.min(2.4, unit * overviewShrink));

      // Active visit progressive path
      if (sample.phase === "active" && sample.activeVisit) {
        const v = sample.activeVisit;
        const d = sliceTraceToFraction(v.trace, v.cumLengths, sample.activeVisitFraction);
        const col = visitColor(v.visit.kind, v.visit.difficulty);
        const isLift = v.visit.kind === "lift";
        if (activeGlowRef.current) {
          activeGlowRef.current.setAttribute("d", d);
          activeGlowRef.current.setAttribute("stroke", col);
          activeGlowRef.current.setAttribute("opacity", isLift ? "0.18" : "0.34");
        }
        if (activeCasingRef.current) {
          activeCasingRef.current.setAttribute("d", d);
          activeCasingRef.current.setAttribute("opacity", "0.95");
        }
        if (activeStrokeRef.current) {
          activeStrokeRef.current.setAttribute("d", d);
          activeStrokeRef.current.setAttribute("stroke", col);
          activeStrokeRef.current.setAttribute("stroke-dasharray", isLift ? "11 8" : "none");
          activeStrokeRef.current.setAttribute("opacity", "1");
        }
      } else {
        activeGlowRef.current?.setAttribute("opacity", "0");
        activeCasingRef.current?.setAttribute("opacity", "0");
        activeStrokeRef.current?.setAttribute("opacity", "0");
      }

      // Active glide connector
      if (sample.activeGlide && activeGlideRef.current) {
        const { step, fraction } = sample.activeGlide;
        let d =
          "M" +
          step.from.x.toFixed(1) +
          " " +
          step.from.y.toFixed(1) +
          " L" +
          sample.x.toFixed(1) +
          " " +
          sample.y.toFixed(1);
        if (step.path && step.path.length >= 2) {
          let total = 0;
          const cum = [0];
          for (let i = 1; i < step.path.length; i++) {
            total += Math.hypot(
              step.path[i][0] - step.path[i - 1][0],
              step.path[i][1] - step.path[i - 1][1],
            );
            cum.push(total);
          }
          d = sliceTraceToFraction(step.path, cum, fraction);
        }
        activeGlideRef.current.setAttribute("d", d);
        // Very long connectors hop: no line across the map, the avatar fades through.
        activeGlideRef.current.setAttribute("opacity", step.hop ? "0" : "0.75");
      } else {
        activeGlideRef.current?.setAttribute("opacity", "0");
      }

      // Avatar position + playful ski/bounce wobble
      if (avatarGroupRef.current) {
        const hopGlide = sample.activeGlide?.step.hop ? sample.activeGlide.fraction : null;
        avatarGroupRef.current.setAttribute(
          "opacity",
          hopGlide == null ? "1" : Math.max(0.08, Math.abs(hopGlide * 2 - 1)).toFixed(2),
        );
        avatarGroupRef.current.setAttribute(
          "transform",
          `translate(${sample.x.toFixed(1)}, ${sample.y.toFixed(1)}) scale(${avatarScale.toFixed(3)})`,
        );
      }

      if (avatarWobbleRef.current) {
        if (playingRef.current && sample.phase === "active") {
          wobbleClockRef.current += dtSec * (0.85 + speedRef.current * 0.35);
        }
        const wc = wobbleClockRef.current;
        let bobY = 0;
        let tiltDeg = 0;
        if (sample.phase === "active" && sample.activeVisit?.visit.kind === "piste") {
          // Energetic carving ski wobble
          bobY = -Math.abs(Math.sin(wc * 7.5)) * 3.4;
          tiltDeg = Math.sin(wc * 7.5) * 6.5;
        } else if (sample.phase === "active" && sample.activeVisit?.visit.kind === "lift") {
          // Calm gentle gondola/chair sway
          bobY = Math.sin(wc * 2.8) * 1.4 - 1.2;
          tiltDeg = Math.sin(wc * 2.2) * 2.2;
        } else if (sample.phase === "active" && sample.activeGlide) {
          bobY = -Math.abs(Math.sin(wc * 6)) * 2.2;
          tiltDeg = Math.sin(wc * 6) * 3.5;
        }
        avatarWobbleRef.current.setAttribute(
          "transform",
          `translate(0, ${bobY.toFixed(2)}) rotate(${tiltDeg.toFixed(2)})`,
        );
      }

      // Avatar halo color
      const ringColor = nextHud.chipColor;
      avatarRingRef.current?.setAttribute("stroke", ringColor);
      avatarPulseRef.current?.setAttribute("stroke", ringColor);

      // Floating long-pause bubble above avatar
      if (pauseBubbleRef.current) {
        if (sample.activePause?.isLong) {
          pauseBubbleRef.current.setAttribute(
            "transform",
            `translate(${sample.x.toFixed(1)}, ${(sample.y - 36 * avatarScale).toFixed(1)}) scale(${avatarScale.toFixed(3)})`,
          );
          pauseBubbleRef.current.setAttribute("opacity", "1");
        } else {
          pauseBubbleRef.current.setAttribute("opacity", "0");
        }
      }

      // Progress bar fill & thumb
      const pct = (sample.progress * 100).toFixed(2) + "%";
      if (progressFillRef.current) progressFillRef.current.style.width = pct;
      if (progressThumbRef.current) progressThumbRef.current.style.left = pct;
    },
    [timeline],
  );

  // Main 60fps requestAnimationFrame loop; pauses automatically when tab/app is hidden
  useEffect(() => {
    if (!timeline) return;
    let rafId = 0;
    let lastTs = performance.now();

    // Paint initial frame immediately
    applyFrame(tSecRef.current, 0.016, true);

    const tick = (nowTs: number) => {
      const rawDt = (nowTs - lastTs) / 1000;
      lastTs = nowTs;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (playingRef.current && !document.hidden && mapReadyRef.current) {
        const nextT = tSecRef.current + dt * speedRef.current;
        if (nextT >= timeline.totalDurationSec) {
          tSecRef.current = timeline.totalDurationSec;
          playingRef.current = false;
          setPlaying(false);
        } else {
          tSecRef.current = nextT;
        }
      }

      applyFrame(tSecRef.current, dt, false);
      if (!document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      window.cancelAnimationFrame(rafId);
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
      } else {
        startLoop();
      }
    };

    const onResize = () => applyFrame(tSecRef.current, 0.016, true);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    startLoop();

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
    };
  }, [timeline, applyFrame]);

  // Escape key to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleTogglePlay = () => {
    if (!timeline) return;
    if (tSecRef.current >= timeline.totalDurationSec - 0.05) {
      tSecRef.current = 0;
      setEndCardDismissed(false);
      applyFrame(0, 0.016, true);
      setPlaying(true);
    } else {
      setPlaying((p) => !p);
    }
  };

  const handleRestart = () => {
    if (!timeline) return;
    tSecRef.current = 0;
    setEndCardDismissed(false);
    applyFrame(0, 0.016, true);
    setPlaying(true);
  };

  const scrubToClientX = (clientX: number) => {
    if (!timeline || !progressTrackRef.current) return;
    const rect = progressTrackRef.current.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    tSecRef.current = frac * timeline.totalDurationSec;
    if (frac < 0.92) setEndCardDismissed(false);
    applyFrame(tSecRef.current, 0.016, true);
  };

  if (!timeline || typeof document === "undefined") return null;

  const content = (
    <div
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-gradient-to-b from-[#4c89c8] via-[#b8d5ee] to-[#edf4fa] select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Rejouer ma journée"
    >
      {/* Full-screen Official Plan SVG Canvas */}
      <div ref={containerRef} className="relative h-full w-full flex-1">
        <svg ref={svgRef} className="h-full w-full touch-none" preserveAspectRatio="xMidYMid meet">
          {/* Official Isola 2000 illustrated piste plan */}
          <image
            href={OFFICIAL_MAP_IMAGE_URL}
            x={0}
            y={0}
            width={OFFICIAL_MAP_WIDTH}
            height={OFFICIAL_MAP_HEIGHT}
          />

          {/* Completed trails with subtle glow + crisp white casing */}
          <g>
            {timeline.visits.slice(0, hud.completedVisitCount).map((v) => {
              const d = fullPaths[v.visitIndex];
              const col = visitColor(v.visit.kind, v.visit.difficulty);
              const isLift = v.visit.kind === "lift";
              return (
                <g key={v.visitIndex}>
                  {/* Subtle outer glow */}
                  <path
                    d={d}
                    fill="none"
                    stroke={col}
                    strokeWidth={isLift ? 14 : 18}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={isLift ? 0.14 : 0.24}
                  />
                  {/* White contrast casing */}
                  <path
                    d={d}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={isLift ? 9.5 : 11.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.92}
                  />
                  {/* Colored trail */}
                  <path
                    d={d}
                    fill="none"
                    stroke={col}
                    strokeWidth={isLift ? 5.5 : 7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={isLift ? "11 8" : undefined}
                  />
                </g>
              );
            })}
          </g>

          {/* Subtle dotted glide connector */}
          <path
            ref={activeGlideRef}
            fill="none"
            stroke="#64748b"
            strokeWidth={4}
            strokeDasharray="6 7"
            strokeLinecap="round"
            opacity={0}
          />

          {/* Active progressive trail (updated at 60fps via refs) */}
          <g>
            <path
              ref={activeGlowRef}
              fill="none"
              strokeWidth={22}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0}
            />
            <path
              ref={activeCasingRef}
              fill="none"
              stroke="#ffffff"
              strokeWidth={12.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0}
            />
            <path
              ref={activeStrokeRef}
              fill="none"
              strokeWidth={7.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0}
            />
          </g>

          {/* Start dot */}
          <g
            transform={`translate(${timeline.visits[0].trace[0][0]}, ${timeline.visits[0].trace[0][1]})`}
          >
            <circle r={9} fill="#ffffff" />
            <circle r={6} fill="#16a34a" />
          </g>

          {/* Passed long-pause markers (small warm amber pins) */}
          {timeline.longPauses.slice(0, hud.completedLongPauseCount).map((p, idx) => (
            <g key={idx} transform={`translate(${p.x}, ${p.y})`}>
              <circle r={11} fill="#ffffff" opacity={0.95} />
              <circle r={8} fill={PAUSE_COLOR} />
              <circle r={2.5} fill="#ffffff" />
            </g>
          ))}

          {/* Skier Avatar Marker (screen-consistent size + ski/bounce wobble + ground shadow) */}
          <g ref={avatarGroupRef}>
            {/* Soft ground shadow */}
            <ellipse cx={0} cy={22} rx={17} ry={6.5} fill="#0b1f3a" opacity={0.28} />
            {/* Pulsing outer halo */}
            <circle
              ref={avatarPulseRef}
              cx={0}
              cy={0}
              r={23}
              fill="none"
              stroke="#0ea5e9"
              strokeWidth={3}
              className="animate-map-pulse"
            />
            {/* Wobbling avatar head */}
            <g ref={avatarWobbleRef}>
              <circle
                ref={avatarRingRef}
                cx={0}
                cy={0}
                r={22}
                fill="#ffffff"
                stroke="#0ea5e9"
                strokeWidth={4}
              />
              {glyph.avatarId ? (
                <g transform="translate(-19, -19) scale(0.59375)">
                  <AvatarFaceSvg id={glyph.avatarId} />
                </g>
              ) : (
                <>
                  <circle cx={0} cy={0} r={18.5} fill="#0ea5e9" />
                  <text
                    x={0}
                    y={6.5}
                    textAnchor="middle"
                    fontSize={18}
                    fontWeight={800}
                    fill="#ffffff"
                  >
                    {glyph.text}
                  </text>
                </>
              )}
            </g>
          </g>

          {/* Floating long-pause bubble above avatar during lunch / long break */}
          <g ref={pauseBubbleRef} opacity={0} style={{ pointerEvents: "none" }}>
            <rect
              x={-68}
              y={-28}
              width={136}
              height={34}
              rx={17}
              fill="#fffbeb"
              stroke={PAUSE_COLOR}
              strokeWidth={2.5}
            />
            <polygon points="-7,6 7,6 0,14" fill={PAUSE_COLOR} />
            <text x={0} y={-6} textAnchor="middle" fontSize={13.5} fontWeight={800} fill="#92400e">
              {hud.activePause
                ? "Pause · " + formatPauseMinutes(hud.activePause.realGapMs)
                : "Pause"}
            </text>
          </g>
        </svg>

        {/* Top HUD: Live Clock, Piste/Lift Chip, Close button */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            {/* Time + Day pill */}
            <div className="flex items-baseline gap-2.5 rounded-2xl bg-[#0b1f3a]/88 px-3.5 py-2 text-white shadow-lg backdrop-blur-md">
              <span className="font-display text-2xl leading-none font-bold tabular-nums tracking-wide">
                {hud.clockText}
              </span>
              <span className="text-xs font-semibold text-[#7dd3fc]">
                {formatDayLabel(day.day, now)}
              </span>
            </div>

            {/* Current piste / lift / pause chip */}
            {hud.chipLabel && (
              <div className="inline-flex max-w-[260px] items-center gap-2 rounded-full bg-white/95 px-3.5 py-1.5 text-sm font-bold text-[#0b1f3a] shadow-md backdrop-blur-sm transition-colors">
                {hud.chipKind === "lift" ? (
                  <CableCar className="size-4 shrink-0 text-slate-600" />
                ) : hud.chipKind === "pause" ? (
                  <Utensils className="size-4 shrink-0 text-amber-500" />
                ) : hud.chipKind === "end" ? (
                  <Flag className="size-4 shrink-0 text-[#0ea5e9]" />
                ) : (
                  <span
                    className="size-3 shrink-0 rounded-full ring-2 ring-black/5"
                    style={{ backgroundColor: hud.chipColor }}
                  />
                )}
                <span className="truncate">{hud.chipLabel}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="pointer-events-auto flex size-12 shrink-0 items-center justify-center rounded-full bg-white/95 text-[#0b1f3a] shadow-lg active:scale-95"
          >
            <X className="size-6" />
          </button>
        </div>

        {/* Fun End Card ("Ta journée") after the final zoom-out */}
        {hud.showEndCard && !endCardDismissed && (
          <div className="replay-end-card pointer-events-auto absolute inset-x-3 bottom-[154px] z-20 mx-auto max-w-md rounded-3xl border border-white/20 bg-[#0b1f3a]/92 p-4 text-white shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-full bg-[#ff5a1f]/20 text-[#ff8a5c]">
                  <Sparkles className="size-4" />
                </span>
                <div>
                  <div className="font-display text-xl leading-none font-bold">Ta journée</div>
                  <div className="mt-0.5 text-xs font-semibold text-[#7dd3fc]">
                    {formatClock(timeline.startedAt)} – {formatClock(timeline.endedAt)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEndCardDismissed(true)}
                aria-label="Masquer la carte"
                className="flex size-9 items-center justify-center rounded-full bg-white/10 text-slate-200 active:scale-95"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-2xl bg-white/10 px-1.5 py-2">
                <div className="font-display text-xl leading-tight font-bold text-white">
                  {formatKm(recap.distanceM)}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#7dd3fc]">distance</div>
              </div>
              <div className="rounded-2xl bg-white/10 px-1.5 py-2">
                <div className="font-display text-xl leading-tight font-bold text-[#ff8a5c]">
                  {recap.descents}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-slate-200">
                  {recap.descents > 1 ? "descentes" : "descente"}
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 px-1.5 py-2">
                <div className="flex items-center justify-center gap-0.5 font-display text-xl leading-tight font-bold text-white">
                  <Mountain className="hidden size-3.5" />
                  {recap.liftRides}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-slate-200">
                  {recap.liftRides > 1 ? "remontées" : "remontée"}
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 px-1.5 py-2">
                <div className="flex items-center justify-center gap-0.5 font-display text-xl leading-tight font-bold text-emerald-300">
                  <Gauge className="hidden size-3.5" />
                  {formatKmh(recap.maxMps)}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-slate-200">km/h max</div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Glove-Friendly Control Dock */}
        <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-md rounded-3xl border border-white/15 bg-[#0b1f3a]/92 p-3.5 text-white shadow-2xl backdrop-blur-md">
            {/* Scrubbable progress bar */}
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold tabular-nums text-slate-300">
                {formatClock(timeline.startedAt)}
              </span>
              <div
                ref={progressTrackRef}
                role="slider"
                aria-label="Avancement du rejeu"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((tSecRef.current / timeline.totalDurationSec) * 100)}
                tabIndex={0}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  scrubToClientX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) scrubToClientX(e.clientX);
                }}
                className="relative mx-1.5 flex h-8 flex-1 cursor-pointer items-center"
              >
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    ref={progressFillRef}
                    className="h-full rounded-full bg-gradient-to-r from-[#0ea5e9] to-[#ff5a1f]"
                    style={{ width: "0%" }}
                  />
                </div>
                {/* Long-pause tick markers */}
                {timeline.longPauses.map((p, idx) => {
                  const pct = ((p.startSec + p.durationSec / 2) / timeline.totalDurationSec) * 100;
                  return (
                    <span
                      key={idx}
                      style={{ left: pct + "%" }}
                      className="pointer-events-none absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400 ring-2 ring-[#0b1f3a]"
                    />
                  );
                })}
                {/* Thumb */}
                <div
                  ref={progressThumbRef}
                  className="pointer-events-none absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-md ring-2 ring-[#ff5a1f]"
                  style={{ left: "0%" }}
                />
              </div>
              <span className="text-xs font-bold tabular-nums text-slate-300">
                {formatClock(timeline.endedAt)}
              </span>
            </div>

            {/* Playback + Speed slider row */}
            <div className="mt-2.5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleRestart}
                aria-label="Recommencer"
                className="flex size-13 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white active:scale-95"
              >
                <RotateCcw className="size-5" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                className="flex h-13 min-w-[116px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#ff5a1f] px-4 text-base font-bold text-white shadow-md active:scale-95"
              >
                {playing ? (
                  <>
                    <Pause className="size-5 fill-current" />
                    Pause
                  </>
                ) : hud.finished ? (
                  <>
                    <RotateCcw className="size-5" />
                    Rejouer
                  </>
                ) : (
                  <>
                    <Play className="size-5 fill-current" />
                    Lecture
                  </>
                )}
              </button>

              {/* Speed slider */}
              <div className="flex min-w-0 flex-1 flex-col justify-center pl-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-300">Vitesse</span>
                  <span className="rounded-full bg-white/15 px-2 py-0.5 tabular-nums text-[#7dd3fc]">
                    {formatSpeed(speedLabel)}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Vitesse"
                  min={0}
                  max={REPLAY_SPEED_STEPS.length - 1}
                  step={1}
                  value={speedIndex}
                  onChange={(e) => setSpeedIndex(Number(e.target.value))}
                  className="replay-speed-slider mt-1 w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
