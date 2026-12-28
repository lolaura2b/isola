import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SKIER_AVATARS,
  getAvatarMeta,
  sanitizeAvatarId,
  skierBadgeGlyph,
} from "./avatars.ts";
import {
  aliasKey,
  resolveDisplayName,
  sanitizeAlias,
} from "./friend-aliases.ts";

describe("avatars.ts: illustrated skier head catalog & backward-compatible fallbacks", () => {
  it("exposes 10 unique illustrated head avatars with French labels and pastel backgrounds", () => {
    assert.equal(SKIER_AVATARS.length, 10);
    const ids = new Set(SKIER_AVATARS.map((a) => a.id));
    assert.equal(ids.size, 10);
    for (const av of SKIER_AVATARS) {
      assert.ok(av.label.length > 0);
      assert.ok(av.bg.startsWith("#"));
      assert.equal(sanitizeAvatarId(av.id), av.id);
      assert.deepEqual(getAvatarMeta(av.id), av);
    }
  });

  it("maps legacy emoji avatar IDs cleanly to new illustrated heads for live sessions", () => {
    assert.equal(sanitizeAvatarId("skier"), "helmet-cyan");
    assert.equal(sanitizeAvatarId("  FOX "), "beanie-orange");
    assert.equal(sanitizeAvatarId("penguin"), "junior-yellow");
    assert.equal(sanitizeAvatarId("snowboard"), "freestyle-dark");
  });

  it("sanitizes unknown or missing avatar values safely to null", () => {
    assert.equal(sanitizeAvatarId(null), null);
    assert.equal(sanitizeAvatarId(undefined), null);
    assert.equal(sanitizeAvatarId(""), null);
    assert.equal(sanitizeAvatarId("invalid-avatar"), null);
  });

  it("falls back to uppercase initial when an active session member has no avatar", () => {
    assert.deepEqual(skierBadgeGlyph("Laura", "ponytail-pink"), {
      text: "L",
      avatarId: "ponytail-pink",
    });
    assert.deepEqual(skierBadgeGlyph("Laura", "fox"), {
      text: "L",
      avatarId: "beanie-orange",
    });
    assert.deepEqual(skierBadgeGlyph("Laura", null), { text: "L", avatarId: null });
    assert.deepEqual(skierBadgeGlyph("laura", undefined), { text: "L", avatarId: null });
    assert.deepEqual(skierBadgeGlyph("  ", "unknown"), { text: "S", avatarId: null });
  });
});

describe("friend-aliases.ts: local friend nicknames", () => {
  it("resolves session-scoped alias first, then bare id, then server name", () => {
    const member = { id: "sk_123", name: "Skieur" };
    const aliases = {
      [aliasKey("ABCD", "sk_123")]: "Laura",
      sk_456: "Tibo",
    };
    assert.equal(resolveDisplayName(member, "abcd", aliases), "Laura");
    assert.equal(resolveDisplayName(member, "WXYZ", aliases), "Skieur");
    assert.equal(resolveDisplayName({ id: "sk_456", name: "Invite" }, "WXYZ", aliases), "Tibo");
  });

  it("sanitizes aliases by trimming control chars and capping length", () => {
    assert.equal(sanitizeAlias("  Laura\n\tFiorini  "), "Laura Fiorini");
    assert.equal(sanitizeAlias("A".repeat(40)).length, 22);
  });
});
