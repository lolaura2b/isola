import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { haversine } from "./geo.ts";
import { resort } from "./network.ts";
import { locateSkierOnDomain } from "./friend-status.ts";
import {
  LEGACY_AVATAR_STORAGE_KEY,
  LEGACY_NAME_STORAGE_KEY,
  SELF_PROFILE_STORAGE_KEY,
  SESSION_CREDS_STORAGE_KEY,
  loadSelfProfile,
  sanitizeSelfName,
  saveSelfProfile,
  selfMarkerLabel,
  type ProfileStorage,
} from "./self-profile.ts";

function memoryStorage(initial: Record<string, string> = {}): ProfileStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

describe("self-profile: persistent personal skier profile", () => {
  it("returns an empty profile when nothing is stored (standalone, no session)", () => {
    const s = memoryStorage();
    assert.deepEqual(loadSelfProfile(s), { name: "", avatar: null });
    assert.equal(s.data[SELF_PROFILE_STORAGE_KEY], undefined);
  });

  it("returns an empty profile when storage is unavailable (SSR)", () => {
    assert.deepEqual(loadSelfProfile(null), { name: "", avatar: null });
    assert.deepEqual(saveSelfProfile({ name: "JR", avatar: "helmet-cyan" }, null), {
      name: "JR",
      avatar: "helmet-cyan",
    });
  });

  it("migrates the legacy saved name and avatar keys seamlessly", () => {
    const s = memoryStorage({
      [LEGACY_NAME_STORAGE_KEY]: "Jean-Romain",
      [LEGACY_AVATAR_STORAGE_KEY]: "beard-navy",
    });
    assert.deepEqual(loadSelfProfile(s), { name: "Jean-Romain", avatar: "beard-navy" });
    assert.deepEqual(JSON.parse(s.data[SELF_PROFILE_STORAGE_KEY]), {
      name: "Jean-Romain",
      avatar: "beard-navy",
    });
    // Legacy keys are left untouched by the migration.
    assert.equal(s.data[LEGACY_NAME_STORAGE_KEY], "Jean-Romain");
  });

  it("maps legacy emoji avatar ids during migration", () => {
    const s = memoryStorage({ [LEGACY_AVATAR_STORAGE_KEY]: "fox" });
    assert.deepEqual(loadSelfProfile(s), { name: "", avatar: "beanie-orange" });
  });

  it("falls back to active session credentials when no local name/avatar exists", () => {
    const s = memoryStorage({
      [SESSION_CREDS_STORAGE_KEY]: JSON.stringify({
        code: "ABCD",
        memberId: "m1",
        name: "Laura",
        avatar: "ponytail-pink",
      }),
    });
    assert.deepEqual(loadSelfProfile(s), { name: "Laura", avatar: "ponytail-pink" });
  });

  it("prefers the new profile key over legacy keys", () => {
    const s = memoryStorage({
      [SELF_PROFILE_STORAGE_KEY]: JSON.stringify({ name: "JR", avatar: "retro-red" }),
      [LEGACY_NAME_STORAGE_KEY]: "Ancien",
      [LEGACY_AVATAR_STORAGE_KEY]: "helmet-cyan",
    });
    assert.deepEqual(loadSelfProfile(s), { name: "JR", avatar: "retro-red" });
  });

  it("keeps an explicitly cleared profile cleared (no re-migration)", () => {
    const s = memoryStorage({
      [SELF_PROFILE_STORAGE_KEY]: JSON.stringify({ name: "", avatar: null }),
      [LEGACY_NAME_STORAGE_KEY]: "Ancien",
    });
    assert.deepEqual(loadSelfProfile(s), { name: "", avatar: null });
  });

  it("recovers from a corrupted new key by migrating legacy values", () => {
    const s = memoryStorage({
      [SELF_PROFILE_STORAGE_KEY]: "{not json",
      [LEGACY_NAME_STORAGE_KEY]: "JR",
    });
    assert.deepEqual(loadSelfProfile(s), { name: "JR", avatar: null });
  });

  it("saves the profile and mirrors it to the legacy keys", () => {
    const s = memoryStorage();
    const saved = saveSelfProfile({ name: "  JR   SkuLL ", avatar: "shades-gold" }, s);
    assert.deepEqual(saved, { name: "JR SkuLL", avatar: "shades-gold" });
    assert.deepEqual(loadSelfProfile(s), saved);
    assert.equal(s.data[LEGACY_NAME_STORAGE_KEY], "JR SkuLL");
    assert.equal(s.data[LEGACY_AVATAR_STORAGE_KEY], "shades-gold");
  });

  it("clears legacy avatar when the avatar is removed", () => {
    const s = memoryStorage({ [LEGACY_AVATAR_STORAGE_KEY]: "helmet-cyan" });
    saveSelfProfile({ name: "JR", avatar: null }, s);
    assert.equal(s.data[LEGACY_AVATAR_STORAGE_KEY], undefined);
    assert.deepEqual(loadSelfProfile(s), { name: "JR", avatar: null });
  });

  it("sanitizes names and builds the Moi pill label", () => {
    assert.equal(sanitizeSelfName(42), "");
    assert.equal(sanitizeSelfName("a".repeat(40)).length, 22);
    assert.equal(selfMarkerLabel(""), "Moi");
    assert.equal(selfMarkerLabel(null), "Moi");
    assert.equal(selfMarkerLabel("Jean Romain"), "Moi · Jean");
  });
});

describe("locateSkierOnDomain for the user's own GPS fix", () => {
  it("locates the user on a piste exactly like a friend fix", () => {
    const seg = resort.segments.find((s) => s.kind === "piste" && s.name && s.name !== "Liaison");
    assert.ok(seg);
    const mid = Math.floor(seg.coords.length / 2);
    const [lon, lat] = seg.coords[mid];
    const selfFix = { lon, lat, ele: 2200, speed: 6, ts: Date.now(), accuracy: 5 };
    const loc = locateSkierOnDomain({ lat: selfFix.lat, lon: selfFix.lon, ele: selfFix.ele, speed: selfFix.speed });
    assert.ok(loc);
    assert.ok(loc.kind === "piste" || loc.kind === "lift" || loc.kind === "poi");
    assert.equal(loc.ele, 2200);
    assert.equal(loc.eleSource, "gps");
  });

  it("locates the user at a restaurant POI when standing still", () => {
    const poi = resort.pois.find((p) => p.kind === "restaurant") ?? resort.pois[0];
    assert.ok(poi);
    const loc = locateSkierOnDomain({ lat: poi.lat, lon: poi.lon, speed: 0 });
    assert.ok(loc);
    assert.equal(loc.kind, "poi");
    assert.ok(loc.target);
    assert.ok(haversine(poi.lon, poi.lat, poi.lon, poi.lat) === 0);
  });

  it("returns null when the user has no GPS fix yet", () => {
    assert.equal(locateSkierOnDomain({ lat: undefined, lon: undefined }), null);
  });
});
