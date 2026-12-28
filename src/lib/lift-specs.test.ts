import { describe, it } from "node:test";
import assert from "node:assert/strict";
import resort from "../data/resort.json" with { type: "json" };
import { LIFT_SPECS, formatRideDuration, liftSpecFor } from "./lift-specs.ts";

describe("LIFT_SPECS data integrity", () => {
  const lifts = resort.segments.filter((s) => s.kind === "lift");

  it("covers all 19 lifts in resort.json", () => {
    assert.equal(lifts.length, 19);
    for (const lift of lifts) {
      const spec = LIFT_SPECS[lift.id];
      assert.ok(spec, `Missing verified spec for lift ${lift.id} (${lift.name})`);
      assert.ok(spec.shortCode.length > 0);
      assert.ok(spec.typeLabel.length > 0);
      assert.ok(spec.sector.length > 0);
      assert.ok(spec.source.length > 0);
      if (spec.speedMps !== null) {
        assert.ok(spec.speedMps > 0 && spec.speedMps <= 10, `Invalid speed for ${lift.name}`);
      }
      if (spec.verticalM !== null) {
        assert.ok(spec.verticalM > 0 && spec.verticalM < 1500, `Invalid vertical drop for ${lift.name}`);
      }
      if (spec.seats !== null) {
        assert.ok(spec.seats >= 1 && spec.seats <= 20, `Invalid seats for ${lift.name}`);
      }
    }
  });

  it("resolves specs via liftSpecFor and formats ride durations cleanly", () => {
    const valette = liftSpecFor(["w23079742"]);
    assert.equal(valette?.shortCode, "TSD6");
    assert.equal(valette?.seats, 6);
    assert.equal(valette?.speedMps, 6.0);
    assert.equal(formatRideDuration(330), "5 min 30");
    assert.equal(formatRideDuration(300), "5 min");
  });
});
