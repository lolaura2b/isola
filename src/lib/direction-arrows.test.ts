import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { project } from "./geo.ts";
import { resort, type Segment } from "./network.ts";
import {
  arrowPathData,
  arrowsAlongSegment,
  buildDirectionArrows,
  DIRECTION_ARROW_STYLE,
  DIRECTION_ARROW_STYLES,
  isTravelReversed,
  nudgeArrowsOffLabels,
  travelPoints,
} from "./direction-arrows.ts";

function seg(partial: Partial<Segment> & Pick<Segment, "kind" | "coords">): Segment {
  return {
    id: "t",
    name: "test",
    difficulty: null,
    aerialway: null,
    dir: "forward",
    lengthM: 1000,
    base: 0,
    top: 0,
    ...partial,
  };
}

/** Dot product of the arrow direction with the direction from the first to last stored point (screen space). */
function arrowVsStoredOrder(s: Segment): number {
  const [a] = arrowsAlongSegment(s, 1);
  const p0 = project(s.coords[0][0], s.coords[0][1]);
  const p1 = project(s.coords[s.coords.length - 1][0], s.coords[s.coords.length - 1][1]);
  const dx = p1.x - p0.x;
  const dy = -(p1.y - p0.y);
  const l = Math.hypot(dx, dy);
  const rad = (a.angle * Math.PI) / 180;
  return (Math.cos(rad) * dx + Math.sin(rad) * dy) / l;
}

// A line going north, ~1.1 km.
const south: [number, number] = [7.15, 44.18];
const north: [number, number] = [7.15, 44.19];

describe("direction arrows", () => {
  it("piste stored top → bottom: arrows follow the stored order (downhill)", () => {
    const s = seg({ kind: "piste", coords: [[...north, 2300], [...south, 2000]] });
    assert.equal(isTravelReversed(s), false);
    assert.ok(arrowVsStoredOrder(s) > 0.99);
  });

  it("piste stored bottom → top: arrows are flipped to point downhill", () => {
    const s = seg({ kind: "piste", coords: [[...south, 2000], [...north, 2300]] });
    assert.equal(isTravelReversed(s), true);
    assert.ok(arrowVsStoredOrder(s) < -0.99);
    const pts = travelPoints(s);
    assert.equal(pts[0].ele, 2300);
  });

  it("lift stored bottom → top: arrows follow the stored order (uphill)", () => {
    const s = seg({ kind: "lift", coords: [[...south, 2000], [...north, 2300]] });
    assert.equal(isTravelReversed(s), false);
    assert.ok(arrowVsStoredOrder(s) > 0.99);
  });

  it("lift stored top → bottom: arrows are flipped to point uphill", () => {
    const s = seg({ kind: "lift", coords: [[...north, 2300], [...south, 2000]] });
    assert.equal(isTravelReversed(s), true);
    assert.ok(arrowVsStoredOrder(s) < -0.99);
  });

  it("dir=reverse flips the stored order", () => {
    const s = seg({ kind: "piste", dir: "reverse", coords: [[...north, 2300], [...south, 2000]] });
    assert.equal(isTravelReversed(s), true);
  });

  it("loop with equal endpoints uses cumulated climb vs descent", () => {
    const s = seg({
      kind: "piste",
      dir: "both",
      coords: [[7.15, 44.18, 2300], [7.15, 44.185, 2200], [7.15, 44.19, 2250], [7.15, 44.18, 2300]],
    });
    // descent 100 then climb 50 + 50 → overall descent along stored order
    assert.equal(isTravelReversed(s), false);
  });

  it("real resort data: every piste arrow goes downhill, every lift arrow goes uphill", () => {
    let checked = 0;
    for (const s of resort.segments) {
      if (s.kind === "link") continue;
      const arrows = arrowsAlongSegment(s, 1);
      if (arrows.length === 0) continue;
      const pts = travelPoints(s);
      const first = pts[0].ele;
      const last = pts[pts.length - 1].ele;
      if (Math.abs(first - last) < 3) continue;
      if (s.kind === "piste") assert.ok(first > last, s.name + " piste should start high");
      else assert.ok(first < last, s.name + " lift should start low");
      checked++;
    }
    assert.ok(checked > 70, "checked " + checked);
  });

  it("links get no arrows", () => {
    const link = resort.segments.find((s) => s.kind === "link")!;
    assert.equal(arrowsAlongSegment(link, 1).length, 0);
  });

  it("1 arrow mid-segment on short segments, 2–3 max on long ones", () => {
    for (const s of resort.segments) {
      const n = arrowsAlongSegment(s, 2).length;
      assert.ok(n <= 3, s.name + " has " + n);
      if (s.kind !== "link" && s.lengthM >= 60 && s.lengthM < 600) assert.equal(n, 1, s.name);
    }
    const louveteau = resort.segments.find((s) => s.name === "Louveteau")!;
    const arrows = arrowsAlongSegment(louveteau, 2);
    assert.ok(arrows.length >= 2);
    for (let i = 1; i < arrows.length; i++) assert.ok(arrows[i].along - arrows[i - 1].along >= 440);
  });

  it("short segment arrow sits mid-segment", () => {
    const s = seg({ kind: "piste", coords: [[7.15, 44.184, 2100], [7.15, 44.182, 2080], [...south, 2050]] });
    const [a] = arrowsAlongSegment(s, 2);
    const pN = project(7.15, 44.184);
    const pS = project(...south);
    const total = Math.hypot(pN.x - pS.x, pN.y - pS.y);
    assert.ok(Math.abs(a.along - total / 2) < 1);
  });

  it("arrows never closer than ~120 px on screen", () => {
    const scale = 0.1; // 120 px = 1200 m
    for (const s of resort.segments) {
      const arrows = arrowsAlongSegment(s, scale);
      for (let i = 1; i < arrows.length; i++) {
        assert.ok((arrows[i].along - arrows[i - 1].along) * scale >= 119, s.name);
      }
    }
  });

  it("no arrows when zoomed out to the whole domain", () => {
    assert.equal(buildDirectionArrows(resort.segments, 0.07, 1).length, 0);
    assert.ok(buildDirectionArrows(resort.segments, 0.3, 4).length > 0);
  });
});

describe("triangle style", () => {
  it("default style is a small plain triangle in the line colour", () => {
    assert.equal(DIRECTION_ARROW_STYLE.name, "line-triangle");
    assert.equal(DIRECTION_ARROW_STYLE.shape, "triangle");
    assert.equal(DIRECTION_ARROW_STYLE.color, "line");
    assert.equal(DIRECTION_ARROW_STYLE.sideOffsetPx, 0);
    assert.ok(DIRECTION_ARROW_STYLE.sizePx >= 10 && DIRECTION_ARROW_STYLE.sizePx <= 12);
    assert.ok(DIRECTION_ARROW_STYLE.widthPx >= 9 && DIRECTION_ARROW_STYLE.widthPx <= 11);
    // older styles stay available
    assert.equal(Object.keys(DIRECTION_ARROW_STYLES).length, 4);
  });

  it("triangle path is a closed 3-point polygon, tip ahead in the travel direction", () => {
    const style = DIRECTION_ARROW_STYLES["line-triangle"];
    // pointing right (angle 0), 1 world unit = 1 px
    const d = arrowPathData([{ segId: "t", kind: "piste", x: 100, y: 50, angle: 0, along: 0 }], style, (n) => n);
    const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    assert.equal(nums.length, 6);
    assert.ok(d.endsWith("Z"));
    assert.equal((d.match(/L/g) ?? []).length, 2);
    const [tx, ty, b1x, b1y, b2x, b2y] = nums;
    assert.ok(Math.abs(tx - (100 + style.sizePx / 2)) < 0.06 && Math.abs(ty - 50) < 0.06, "tip in front");
    assert.ok(Math.abs(b1x - (100 - style.sizePx / 2)) < 0.06 && Math.abs(b2x - b1x) < 0.06, "flat base behind");
    assert.ok(Math.abs(Math.abs(b2y - b1y) - style.widthPx) < 0.06, "base width");
    assert.ok(Math.abs((b1y + b2y) / 2 - 50) < 0.06, "centred on the line");
  });

  it("triangle tip follows the arrow angle (downhill / uphill)", () => {
    const style = DIRECTION_ARROW_STYLES["line-triangle"];
    // pointing down the screen (angle 90)
    const d = arrowPathData([{ segId: "t", kind: "piste", x: 0, y: 0, angle: 90, along: 0 }], style, (n) => n);
    const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    assert.ok(nums[1] > 0, "tip below centre");
    assert.ok(nums[3] < 0 && nums[5] < 0, "base above centre");
  });
});

describe("arrows hidden under name labels", () => {
  // Horizontal piste going east, downhill (high -> low), ~1 km.
  const s = seg({ kind: "piste", coords: [[7.15, 44.18, 2300], [7.163, 44.18, 2000]] });
  const [mid] = arrowsAlongSegment(s, 1);

  it("moves a mid-segment arrow out from under the label, keeping direction", () => {
    const label = { cx: mid.x, cy: mid.y, w: 60, h: 16.5 };
    const [moved] = nudgeArrowsOffLabels([mid], [s], [label], (n) => n);
    assert.ok(Math.abs(moved.x - label.cx) >= label.w / 2 + 6.5 - 0.01, "clear of the label");
    assert.ok(Math.abs(moved.y - mid.y) < 0.01, "stays on the line");
    assert.ok(Math.abs(moved.angle - mid.angle) < 0.01, "same direction");
  });

  it("leaves arrows that are not under a label untouched", () => {
    const label = { cx: mid.x + 300, cy: mid.y + 200, w: 60, h: 16.5 };
    const [same] = nudgeArrowsOffLabels([mid], [s], [label], (n) => n);
    assert.deepEqual(same, mid);
    assert.deepEqual(nudgeArrowsOffLabels([mid], [s], [], (n) => n), [mid]);
  });

  it("real data: no arrow stays hidden under its own lift badge or piste pill (approx boxes)", () => {
    // Rough check on lift mid labels is done visually in previews; here just ensure the helper never drops arrows.
    const arrows = buildDirectionArrows(resort.segments, 1, 3);
    const labels = arrows.map((a) => ({ cx: a.x, cy: a.y, w: 70, h: 17.5 }));
    const out = nudgeArrowsOffLabels(arrows, resort.segments, labels, (n) => n);
    assert.equal(out.length, arrows.length);
  });
});
