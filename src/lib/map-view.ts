export type MapView = {
  cx: number;
  cy: number;
  scale: number;
};

export type MapBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export type ViewportSize = {
  w: number;
  h: number;
};

export type ScreenPoint = {
  x: number;
  y: number;
};

export type ViewportRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export function scaleLimits(fitScale: number): { min: number; max: number } {
  const base = Math.max(fitScale, 0.02);
  return {
    min: base * 0.65,
    max: base * 18,
  };
}

export function clampScale(scale: number, fitScale: number): number {
  const { min, max } = scaleLimits(fitScale);
  if (!Number.isFinite(scale)) return Math.max(min, fitScale);
  return Math.max(min, Math.min(max, scale));
}

/**
 * Gently clamps the camera center so the resort can never drift off into empty
 * space while keeping panning and zooming smooth with zero sudden snapping.
 */
export function clampView(
  view: MapView,
  bounds: MapBounds,
  size: ViewportSize,
  fitScale: number,
): MapView {
  const scale = clampScale(view.scale, fitScale);
  const halfViewW = size.w / (2 * scale);
  const halfViewH = size.h / (2 * scale);
  const marginX = Math.max(1800, halfViewW * 0.65);
  const marginY = Math.max(1800, halfViewH * 0.65);
  const cx = Number.isFinite(view.cx)
    ? Math.max(bounds.minX - marginX, Math.min(bounds.maxX + marginX, view.cx))
    : (bounds.minX + bounds.maxX) / 2;
  const cy = Number.isFinite(view.cy)
    ? Math.max(bounds.minY - marginY, Math.min(bounds.maxY + marginY, view.cy))
    : (bounds.minY + bounds.maxY) / 2;
  return { cx, cy, scale };
}

/** Convert a screen point (relative to the map container top-left) into world coordinates. */
export function screenToWorld(
  sx: number,
  sy: number,
  view: MapView,
  size: ViewportSize,
): { x: number; y: number } {
  return {
    x: view.cx + (sx - size.w / 2) / view.scale,
    y: view.cy - (sy - size.h / 2) / view.scale,
  };
}

/** Convert a world point into screen coordinates (relative to the map container top-left). */
export function worldToScreen(
  wx: number,
  wy: number,
  view: MapView,
  size: ViewportSize,
): ScreenPoint {
  return {
    x: size.w / 2 + (wx - view.cx) * view.scale,
    y: size.h / 2 - (wy - view.cy) * view.scale,
  };
}

/** Single-finger / mouse pan from an anchor view and pointer delta (in CSS pixels). */
export function applyPan(
  startView: MapView,
  dx: number,
  dy: number,
  bounds: MapBounds,
  size: ViewportSize,
  fitScale: number,
): MapView {
  return clampView(
    {
      cx: startView.cx - dx / startView.scale,
      cy: startView.cy + dy / startView.scale,
      scale: startView.scale,
    },
    bounds,
    size,
    fitScale,
  );
}

/**
 * Two-finger pinch zoom & simultaneous pan.
 * Locks the exact world point under `startMid` to `currentMid` at the new scale
 * so the map never jumps when zooming in or out.
 */
export function applyPinch(
  startView: MapView,
  startMid: ScreenPoint,
  currentMid: ScreenPoint,
  startDist: number,
  currentDist: number,
  rect: ViewportRect,
  bounds: MapBounds,
  fitScale: number,
): MapView {
  const safeStartDist = Math.max(10, startDist);
  const safeCurrentDist = Math.max(10, currentDist);
  const size: ViewportSize = {
    w: Math.max(1, rect.width),
    h: Math.max(1, rect.height),
  };
  const nextScale = clampScale(startView.scale * (safeCurrentDist / safeStartDist), fitScale);
  const anchorWorld = screenToWorld(
    startMid.x - rect.left,
    startMid.y - rect.top,
    startView,
    size,
  );
  const curLocalX = currentMid.x - rect.left;
  const curLocalY = currentMid.y - rect.top;
  return clampView(
    {
      scale: nextScale,
      cx: anchorWorld.x - (curLocalX - size.w / 2) / nextScale,
      cy: anchorWorld.y + (curLocalY - size.h / 2) / nextScale,
    },
    bounds,
    size,
    fitScale,
  );
}

/** Wheel zoom keeping the world point under the cursor fixed. */
export function applyWheelZoom(
  view: MapView,
  factor: number,
  clientPoint: ScreenPoint,
  rect: ViewportRect,
  bounds: MapBounds,
  fitScale: number,
): MapView {
  const size: ViewportSize = {
    w: Math.max(1, rect.width),
    h: Math.max(1, rect.height),
  };
  const nextScale = clampScale(view.scale * factor, fitScale);
  const sx = clientPoint.x - rect.left;
  const sy = clientPoint.y - rect.top;
  const anchor = screenToWorld(sx, sy, view, size);
  return clampView(
    {
      scale: nextScale,
      cx: anchor.x - (sx - size.w / 2) / nextScale,
      cy: anchor.y + (sy - size.h / 2) / nextScale,
    },
    bounds,
    size,
    fitScale,
  );
}

/** Button zoom (+ / -) around the current screen center. */
export function applyButtonZoom(
  view: MapView,
  factor: number,
  bounds: MapBounds,
  size: ViewportSize,
  fitScale: number,
): MapView {
  const nextScale = clampScale(view.scale * factor, fitScale);
  return clampView(
    {
      cx: view.cx,
      cy: view.cy,
      scale: nextScale,
    },
    bounds,
    size,
    fitScale,
  );
}

export type GestureState = {
  moved: boolean;
  wasPinching: boolean;
  startX: number;
  startY: number;
  startView: MapView;
  pinchDist: number;
  pinchMid: ScreenPoint;
};

/**
 * Re-anchors a gesture cleanly whenever the number of active pointers changes
 * (e.g. lifting 1 of 2 fingers at the end of a pinch). Prevents the classic
 * single-finger teleport back to pre-pinch view / (0, 0) anchor.
 */
export function reanchorGesture(
  activePointers: ScreenPoint[],
  currentView: MapView,
  previous?: GestureState | null,
): GestureState | null {
  if (activePointers.length === 0) return null;
  if (activePointers.length === 1) {
    const p = activePointers[0];
    return {
      moved: previous ? previous.moved || previous.wasPinching : false,
      wasPinching: previous?.wasPinching ?? false,
      startX: p.x,
      startY: p.y,
      startView: { ...currentView },
      pinchDist: 0,
      pinchMid: { x: p.x, y: p.y },
    };
  }
  const [p0, p1] = activePointers;
  const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  return {
    moved: true,
    wasPinching: true,
    startX: (p0.x + p1.x) / 2,
    startY: (p0.y + p1.y) / 2,
    startView: { ...currentView },
    pinchDist: Math.max(10, dist),
    pinchMid: { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 },
  };
}
