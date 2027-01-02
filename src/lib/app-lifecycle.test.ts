import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  APP_OFF_STORAGE_KEY,
  executeAppQuit,
  loadAppOff,
  readNativeStoppedAt,
  readNativeTracking,
  saveAppOff,
  shouldAutoStopGps,
  type SimpleStorage,
} from "./app-lifecycle.ts";

function memStorage(): SimpleStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe("shouldAutoStopGps", () => {
  it("stops when no outing is running, no session is active, and no SOS is active", () => {
    assert.equal(
      shouldAutoStopGps({ hasRunningOuting: false, inSession: false, hasActiveSos: false }),
      true,
    );
  });

  it("keeps GPS on when still in a live session (even with no outing)", () => {
    assert.equal(
      shouldAutoStopGps({ hasRunningOuting: false, inSession: true, hasActiveSos: false }),
      false,
    );
  });

  it("keeps GPS on when an outing is still running (even after leaving session)", () => {
    assert.equal(
      shouldAutoStopGps({ hasRunningOuting: true, inSession: false, hasActiveSos: false }),
      false,
    );
  });

  it("keeps GPS on when an SOS is active", () => {
    assert.equal(
      shouldAutoStopGps({ hasRunningOuting: false, inSession: false, hasActiveSos: true }),
      false,
    );
  });
});

describe("app-off persistence", () => {
  it("round-trips off state in storage", () => {
    const store = memStorage();
    assert.equal(loadAppOff(store), false);
    saveAppOff(store, true);
    assert.equal(store.map.get(APP_OFF_STORAGE_KEY), "1");
    assert.equal(loadAppOff(store), true);
    saveAppOff(store, false);
    assert.equal(store.map.has(APP_OFF_STORAGE_KEY), false);
    assert.equal(loadAppOff(store), false);
  });
});

describe("native helpers", () => {
  it("reads tracking state safely", () => {
    assert.equal(readNativeTracking(null), null);
    assert.equal(readNativeTracking({}), null);
    assert.equal(readNativeTracking({ isTrackingEnabled: () => true }), true);
    assert.equal(readNativeTracking({ isTrackingEnabled: () => false }), false);
    assert.equal(
      readNativeTracking({
        isTrackingEnabled: () => {
          throw new Error("boom");
        },
      }),
      null,
    );
  });

  it("reads valid stoppedAt timestamps and ignores invalid ones", () => {
    const now = 1_700_000_000_000;
    assert.equal(readNativeStoppedAt(null, now), null);
    assert.equal(readNativeStoppedAt({ takeStoppedAt: () => 0 }, now), null);
    assert.equal(readNativeStoppedAt({ takeStoppedAt: () => now + 120_000 }, now), null);
    assert.equal(readNativeStoppedAt({ takeStoppedAt: () => now - 5_000 }, now), now - 5_000);
  });
});

describe("executeAppQuit", () => {
  it("runs pause, stopGps, native tracking off, session shutdown, then exitApp on APK 1.7", async () => {
    const order: string[] = [];
    const store = memStorage();
    saveAppOff(store, true);

    const outcome = await executeAppQuit({
      native: {
        setTrackingEnabled: (v) => order.push(`native:${v}`),
        exitApp: () => order.push("exitApp"),
      },
      storage: store,
      pauseOuting: () => order.push("pause"),
      stopGps: () => order.push("stopGps"),
      shutdownSession: async () => {
        order.push("shutdown");
      },
      enterOffScreen: () => order.push("offScreen"),
    });

    assert.equal(outcome, "exited");
    assert.deepEqual(order, ["pause", "stopGps", "native:false", "shutdown", "exitApp"]);
    assert.equal(loadAppOff(store), false);
  });

  it("shows persisted off screen on APK 1.6 / web and never blocks if shutdown fails", async () => {
    const order: string[] = [];
    const store = memStorage();

    const outcome = await executeAppQuit({
      native: {
        setTrackingEnabled: (v) => order.push(`native:${v}`),
      },
      storage: store,
      pauseOuting: () => order.push("pause"),
      stopGps: () => order.push("stopGps"),
      shutdownSession: async () => {
        order.push("shutdown");
        throw new Error("offline");
      },
      enterOffScreen: () => order.push("offScreen"),
    });

    assert.equal(outcome, "off-screen");
    assert.deepEqual(order, ["pause", "stopGps", "native:false", "shutdown", "offScreen"]);
    assert.equal(loadAppOff(store), true);
  });
});
