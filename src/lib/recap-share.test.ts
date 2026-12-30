import assert from "node:assert/strict";
import { test } from "node:test";
import type { IsolaNativeApi } from "./native-bridge.ts";
import { formatMeters, type OutingRecap } from "./outings.ts";
import { recapShareLabel, recapShareMode, recapText, shareRecap } from "./recap-share.ts";

const recap: OutingRecap = {
  day: "2026-12-29",
  distanceM: 7680,
  downM: 1072,
  upM: 1357,
  maxMps: 13.3,
  movingMs: 46 * 60_000,
  totalMs: 102 * 60_000,
  descents: 6,
  pistes: [
    {
      key: "p",
      segId: "p",
      name: "Grizli",
      difficulty: "easy",
      aerialway: null,
      count: 3,
      distanceM: 2420,
    },
  ],
  lifts: [],
  pisteRuns: 3,
  liftRides: 0,
};
const image = () => ({
  base64: "AAAA",
  file: new File(["x"], "isola-piste-2026-12-29.png", { type: "image/png" }),
});
const none = () => assert.fail("unexpected download");

test("recap text lists stats and pistes", () => {
  const t = recapText(recap);
  assert.match(t, /Grizli/);
  assert.doesNotMatch(t, /^Remontées :$/m);
});

test("recap text shares lift rides instead of ascent", () => {
  for (const [liftRides, line] of [
    [0, "Remontées : 0"],
    [1, "Remontée : 1"],
    [7, "Remontées : 7"],
  ] as const) {
    const t = recapText({ ...recap, liftRides });
    assert.ok(t.split("\n").includes(line), t);
    assert.ok(t.includes("Dénivelé descendu : " + formatMeters(recap.downM)));
    assert.doesNotMatch(t, /Monté en remontée|D\+/);
  }
});

test("Android 1.5 shares the image", async () => {
  const calls: string[] = [];
  const native: IsolaNativeApi = {
    share: () => calls.push("text"),
    shareImage: (_t, name, b64) => (calls.push(name + b64), true),
  };
  assert.equal(recapShareMode(native, {}), "native-image");
  assert.equal(await shareRecap(recap, { native, nav: {}, image, download: none }), "shared");
  assert.deepEqual(calls, ["isola-piste-2026-12-29.pngAAAA"]);
});

test("older Android apps share the text", async () => {
  let body = "";
  const native: IsolaNativeApi = { share: (_t, text) => (body = text) };
  const nav = { share: async () => assert.fail("polyfill") };
  assert.equal(recapShareMode(native, nav), "native-text");
  assert.equal(await shareRecap(recap, { native, nav, image, download: none }), "shared");
  assert.match(body, /Distance skiée/);
});

test("a failed image share falls back to text", async () => {
  let text = false;
  const native: IsolaNativeApi = { share: () => (text = true), shareImage: () => false };
  assert.equal(await shareRecap(recap, { native, nav: {}, image, download: none }), "shared");
  assert.ok(text);
});

test("browsers share the file when they can", async () => {
  let shared: ShareData | null = null;
  const nav = { canShare: () => true, share: async (d: ShareData) => void (shared = d) };
  assert.equal(recapShareLabel(recapShareMode(null, nav)), "Partager mon récap");
  assert.equal(await shareRecap(recap, { native: null, nav, image, download: none }), "shared");
  assert.equal((shared as ShareData | null)?.files?.[0].type, "image/png");
});

test("cancelling the share sheet does not download", async () => {
  const nav = {
    canShare: () => true,
    share: async () => {
      throw Object.assign(new Error("x"), { name: "AbortError" });
    },
  };
  assert.equal(await shareRecap(recap, { native: null, nav, image, download: none }), "cancelled");
});

test("other browsers download the image, or the text without an image", async () => {
  const files: File[] = [];
  assert.equal(recapShareLabel(recapShareMode(null, {})), "Enregistrer l'image");
  assert.equal(
    await shareRecap(recap, { native: null, nav: {}, image, download: (f) => files.push(f) }),
    "downloaded",
  );
  await shareRecap(recap, {
    native: null,
    nav: {},
    image: () => null,
    download: (f) => files.push(f),
  });
  assert.deepEqual(
    files.map((f) => f.name),
    ["isola-piste-2026-12-29.png", "isola-piste-2026-12-29.txt"],
  );
});
