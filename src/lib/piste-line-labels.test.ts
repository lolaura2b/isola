import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { layoutLineLabels, makeClearancePenalty, type XY } from "./piste-line-labels.ts";

describe("piste-line-labels clearance", () => {
  // A vertical lift whose lower half runs between two pistes.
  const lift: XY[] = [
    { x: 200, y: 0 },
    { x: 200, y: 600 },
  ];
  const toScreen = (x: number, y: number) => ({ x, y: y + 700 });
  const screen = (pts: XY[]) => pts.map((p) => toScreen(p.x, -p.y));
  const side = (x: number): XY[] => [
    { x, y: 0 },
    { x, y: 300 },
  ];
  const lines = [
    { owner: "lift:a", pts: screen(lift) },
    { owner: "Left", pts: screen(side(188)) },
    { owner: "Right", pts: screen(side(212)) },
  ];

  it("ignores the label's own line and penalises nearby other lines", () => {
    const penalty = makeClearancePenalty(lines, 400, 800, 12);
    assert.equal(penalty([{ x: 200, y: 200 }], "lift:a"), 0);
    assert.ok(penalty([{ x: 200, y: 600 }], "lift:a") > 3);
  });

  it("places the name on the clear stretch", () => {
    const placed = layoutLineLabels(
      [
        {
          name: "lift:a",
          selected: false,
          lengthM: 600,
          textPx: 120,
          fontPx: 11,
          parts: [{ item: "a", pts: lift }],
        },
      ],
      {
        scale: 1,
        toScreen,
        bounds: { left: 0, top: 0, right: 400, bottom: 800 },
        boxes: [],
        arrows: [],
        penalty: makeClearancePenalty(lines, 400, 800, 12),
      },
    );
    assert.equal(placed.length, 1);
    assert.ok(placed[0].screen.every((p) => p.y < 400));
  });
});
