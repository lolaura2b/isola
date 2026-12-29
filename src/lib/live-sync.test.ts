import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ALONE_POLL_MS,
  FixUploadGate,
  GroupMotion,
  IDLE_POLL_MS,
  LIVE_POLL_MS,
  MOVING_HOLD_MS,
  NATIVE_FIX_MAX_AGE_MS,
  PUSH_MIN_GAP_MS,
  isMovingSample,
  nextPollDelay,
  pushDelay,
} from "./live-sync.ts";

const fix = (dLat = 0, speed = 0) => ({ lon: 7.155, lat: 44.186 + dLat, speed, accuracy: 8 });

describe("live sync pacing", () => {
  it("refreshes faster while moving and slower when idle or alone", () => {
    assert.equal(nextPollDelay({ hasOthers: true, moving: true, failures: 0 }), LIVE_POLL_MS);
    assert.equal(nextPollDelay({ hasOthers: true, moving: false, failures: 0 }), IDLE_POLL_MS);
    assert.equal(nextPollDelay({ hasOthers: false, moving: true, failures: 0 }), ALONE_POLL_MS);
    assert.ok(LIVE_POLL_MS >= 1000 && PUSH_MIN_GAP_MS >= 1000);
  });

  it("backs off on failures with a cap", () => {
    assert.equal(nextPollDelay({ hasOthers: true, moving: true, failures: 1 }), 2000);
    assert.equal(nextPollDelay({ hasOthers: true, moving: true, failures: 2 }), 4000);
    assert.equal(nextPollDelay({ hasOthers: true, moving: true, failures: 9 }), 10_000);
  });

  it("uploads a moving fix immediately or after the minimum gap", () => {
    assert.equal(pushDelay(10_000, 0), 0);
    assert.equal(pushDelay(10_000, 9_500), PUSH_MIN_GAP_MS - 500);
  });

  it("detects movement from speed or displacement", () => {
    assert.equal(isMovingSample(null, fix(0, 5)), true);
    assert.equal(isMovingSample(fix(), fix(0.00001)), false);
    assert.equal(isMovingSample(fix(), fix(0.0002)), true);
  });

  it("keeps the group live for a while after a friend moved", () => {
    const motion = new GroupMotion();
    const m = { id: "a", lon: 7.155, lat: 44.186, speed: 0, accuracy: 8, gpsActive: true };
    motion.update([m], 0);
    assert.equal(motion.isMoving(0), false);
    motion.update([{ ...m, lat: 44.1865 }], 1000);
    assert.equal(motion.isMoving(1000 + MOVING_HOLD_MS), true);
    assert.equal(motion.isMoving(1001 + MOVING_HOLD_MS), false);
  });
});

describe("fix upload gate", () => {
  it("always sends the latest fix in a browser", () => {
    const g = new FixUploadGate(false);
    const f = fix();
    g.observe(f, 0);
    g.markSent(f);
    g.suspend();
    assert.equal(g.pick(60_000), f);
  });

  it("sends each new native fix and refreshes it while the server matches", () => {
    const g = new FixUploadGate(true);
    const f = fix();
    g.observe(f, 0);
    assert.equal(g.pick(100), f);
    g.markSent(f);
    g.recordServer(f);
    assert.equal(g.pick(30_000), f);
    g.recordServer(fix(0.001));
    assert.equal(g.pick(31_000), null);
  });

  it("never re-sends a fix captured before the screen was locked", () => {
    const g = new FixUploadGate(true);
    const before = fix();
    g.observe(before, 0);
    g.suspend();
    assert.equal(g.pick(10), null);
    g.resume();
    assert.equal(g.pick(20), null);
    const after = fix(0.002, 8);
    g.observe(after, 30);
    assert.equal(g.pick(40), after);
  });

  it("drops a stale unsent native fix unless the server has no position", () => {
    const g = new FixUploadGate(true);
    const f = fix();
    g.observe(f, 0);
    assert.equal(g.pick(NATIVE_FIX_MAX_AGE_MS + 1), null);
    g.recordServer({ lon: null, lat: null });
    assert.equal(g.pick(NATIVE_FIX_MAX_AGE_MS + 2), f);
  });
});
