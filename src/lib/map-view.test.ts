import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyButtonZoom,
  applyPan,
  applyPinch,
  applyWheelZoom,
  reanchorGesture,
  screenToWorld,
  worldToScreen,
  type MapBounds,
  type MapView,
  type ViewportRect,
} from "./map-view.ts";

const BOUNDS: MapBounds = { minX: -2000, maxX: 2000, minY: -1500, maxY: 1500 };
const RECT: ViewportRect = { left: 0, top: 0, width: 390, height: 780 };
const SIZE = { w: RECT.width, h: RECT.height };
const FIT_SCALE = 0.09;

describe("map-view.ts: pinch-zoom, wheel-zoom & finger-lift stability", () => {
  it("keeps the exact world point locked under the pinch midpoint when zooming IN", () => {
    const startView: MapView = { cx: 120, cy: -80, scale: 0.25 };
    const startMid = { x: 280, y: 210 };
    const anchorBefore = screenToWorld(startMid.x, startMid.y, startView, SIZE);

    const nextView = applyPinch(startView, startMid, startMid, 100, 220, RECT, BOUNDS, FIT_SCALE);
    assert.ok(nextView.scale > startView.scale * 2);

    const screenAfter = worldToScreen(anchorBefore.x, anchorBefore.y, nextView, SIZE);
    assert.ok(Math.abs(screenAfter.x - startMid.x) < 1e-6);
    assert.ok(Math.abs(screenAfter.y - startMid.y) < 1e-6);
  });

  it("keeps the exact world point locked under the pinch midpoint when zooming OUT without jumping", () => {
    const startView: MapView = { cx: 450, cy: 320, scale: 0.6 };
    const startMid = { x: 110, y: 540 };
    const anchorBefore = screenToWorld(startMid.x, startMid.y, startView, SIZE);

    const nextView = applyPinch(startView, startMid, startMid, 240, 120, RECT, BOUNDS, FIT_SCALE);
    assert.ok(nextView.scale < startView.scale);

    const screenAfter = worldToScreen(anchorBefore.x, anchorBefore.y, nextView, SIZE);
    assert.ok(Math.abs(screenAfter.x - startMid.x) < 1e-6);
    assert.ok(Math.abs(screenAfter.y - startMid.y) < 1e-6);
  });

  it("tracks simultaneous pinch + two-finger drag accurately", () => {
    const startView: MapView = { cx: 0, cy: 0, scale: 0.2 };
    const startMid = { x: 150, y: 300 };
    const currentMid = { x: 210, y: 360 };
    const anchorWorld = screenToWorld(startMid.x, startMid.y, startView, SIZE);

    const nextView = applyPinch(startView, startMid, currentMid, 100, 180, RECT, BOUNDS, FIT_SCALE);
    const screenAfter = worldToScreen(anchorWorld.x, anchorWorld.y, nextView, SIZE);
    assert.ok(Math.abs(screenAfter.x - currentMid.x) < 1e-6);
    assert.ok(Math.abs(screenAfter.y - currentMid.y) < 1e-6);
  });

  it("does NOT teleport or revert zoom when lifting 1 of 2 fingers after a pinch", () => {
    const startView: MapView = { cx: 50, cy: 40, scale: 0.18 };
    const p0 = { x: 120, y: 320 };
    const p1 = { x: 260, y: 420 };
    const gPinch = reanchorGesture([p0, p1], startView);
    assert.ok(gPinch && gPinch.wasPinching);

    // Zoom in ~2.2x
    const p0Zoomed = { x: 60, y: 270 };
    const p1Zoomed = { x: 320, y: 470 };
    const curMid = { x: (p0Zoomed.x + p1Zoomed.x) / 2, y: (p0Zoomed.y + p1Zoomed.y) / 2 };
    const curDist = Math.hypot(p1Zoomed.x - p0Zoomed.x, p1Zoomed.y - p0Zoomed.y);
    const zoomedView = applyPinch(
      gPinch.startView,
      gPinch.pinchMid,
      curMid,
      gPinch.pinchDist,
      curDist,
      RECT,
      BOUNDS,
      FIT_SCALE,
    );

    // Now lift finger 2 (p1Zoomed), leaving only p0Zoomed -> reanchor cleanly!
    const gAfterLift = reanchorGesture([p0Zoomed], zoomedView, gPinch);
    assert.ok(gAfterLift);
    assert.equal(gAfterLift.startX, p0Zoomed.x);
    assert.equal(gAfterLift.startY, p0Zoomed.y);
    assert.equal(gAfterLift.startView.scale, zoomedView.scale);
    assert.equal(gAfterLift.wasPinching, true);

    // Small 2px residual movement of remaining finger must NOT jump or revert scale
    const afterMicroMove = applyPan(gAfterLift.startView, 2, -2, BOUNDS, SIZE, FIT_SCALE);
    assert.equal(afterMicroMove.scale, zoomedView.scale);
    assert.ok(Math.abs(afterMicroMove.cx - zoomedView.cx) < 10);
    assert.ok(Math.abs(afterMicroMove.cy - zoomedView.cy) < 10);
  });

  it("keeps wheel zoom focal point fixed and button zoom smooth at minScale", () => {
    const startView: MapView = { cx: 100, cy: 100, scale: 0.3 };
    const cursor = { x: 310, y: 180 };
    const worldBefore = screenToWorld(cursor.x, cursor.y, startView, SIZE);

    const afterWheel = applyWheelZoom(startView, 1 / 1.18, cursor, RECT, BOUNDS, FIT_SCALE);
    const screenAfter = worldToScreen(worldBefore.x, worldBefore.y, afterWheel, SIZE);
    assert.ok(Math.abs(screenAfter.x - cursor.x) < 1e-6);
    assert.ok(Math.abs(screenAfter.y - cursor.y) < 1e-6);

    // Zooming out repeatedly with - button clamps scale smoothly without snapping center
    let v = startView;
    for (let i = 0; i < 12; i++) {
      v = applyButtonZoom(v, 1 / 1.45, BOUNDS, SIZE, FIT_SCALE);
    }
    assert.equal(v.cx, startView.cx);
    assert.equal(v.cy, startView.cy);
    assert.ok(v.scale >= FIT_SCALE * 0.65 - 1e-9);
  });
});
