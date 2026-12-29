import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db.ts";
import type { IsolaNativeApi } from "./native-bridge.ts";
import { markNativeSosSeen, nativeSos, pageSosAlarmIds, takeNativeSosOpen } from "./sos-native.ts";
import {
  createSession,
  deletePing,
  joinSession,
  sendPing,
  syncSession,
} from "./sessions.server.ts";
import { QUICK_PINGS, type QuickPingKind, type SessionPing } from "./sessions-types.ts";
import {
  PingOverrides,
  SOS_KIND,
  SOS_LABEL,
  SOS_TTL_MS,
  activeSos,
  isSos,
  pingGlyph,
  sosDistanceLabel,
  sosFirstName,
  sosPayload,
} from "./sos.ts";

let sql: Sql;

function makePgliteSql(pg: PGlite): Sql {
  const fn = async <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]> => {
    let text = strings[0];
    for (let i = 0; i < values.length; i++) text += `$${i + 1}${strings[i + 1]}`;
    return (await pg.query<T>(text, values)).rows;
  };
  fn.query = async <T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]> =>
    (await pg.query<T>(text, params)).rows;
  return fn as Sql;
}

type Creds = { code: string; memberId: string; token: string };
const auth = (c: Creds) => ({ code: c.code, memberId: c.memberId, token: c.token });
const sync = (c: Creds) => syncSession(sql, { ...auth(c), gpsActive: false });

const ping = (over: Partial<SessionPing> = {}): SessionPing => ({
  id: "p1",
  memberId: "choup",
  memberName: "Choup",
  colorIndex: 1,
  kind: "help",
  label: SOS_LABEL,
  lon: 7.155,
  lat: 44.185,
  segName: null,
  createdAt: new Date().toISOString(),
  ...over,
});

describe("SOS on the server", () => {
  before(async () => {
    const pg = new PGlite();
    for (const f of [
      "0001_ski_sessions.sql",
      "0002_member_avatar.sql",
      "0003_private_messages.sql",
    ]) {
      await pg.exec(readFileSync(new URL(`../../migrations/${f}`, import.meta.url), "utf8"));
    }
    sql = makePgliteSql(pg);
  });

  it("reaches every member with the sender's position, and cancelling clears it for all", async () => {
    const a = await createSession(sql, { name: "Jr" });
    const b = await joinSession(sql, { code: a.code, name: "Choup" });
    const c = await joinSession(sql, { code: a.code, name: "Tom" });
    const sent = await sendPing(sql, {
      ...auth(b),
      ...sosPayload({ lon: 7.151, lat: 44.187, segName: "Grizli" }),
    });
    for (const m of [a, c]) {
      const s = await sync(m);
      const [sos] = activeSos(s.pings, s.members);
      assert.equal(sos.id, sent.id);
      assert.equal(sos.memberId, b.memberId);
      assert.equal(sos.lon, 7.151);
      assert.equal(sos.lat, 44.187);
      assert.equal(sos.segName, "Grizli");
    }
    await assert.rejects(deletePing(sql, { ...auth(c), pingId: sent.id }));
    await deletePing(sql, { ...auth(b), pingId: sent.id });
    for (const m of [a, b, c]) assert.equal(activeSos((await sync(m)).pings).length, 0);
  });

  it("keeps a single SOS per skier and falls back to the last known position", async () => {
    const a = await createSession(sql, { name: "Jr" });
    const b = await joinSession(sql, { code: a.code, name: "Choup" });
    await syncSession(sql, { ...auth(b), gpsActive: true, fix: { lon: 7.15, lat: 44.18 } });
    await sendPing(sql, { ...auth(b), kind: "help", label: "Besoin d'aide" });
    const second = await sendPing(sql, { ...auth(b), ...sosPayload(null) });
    const s = await sync(a);
    assert.equal(s.pings.length, 1);
    assert.equal(s.pings[0].id, second.id);
    assert.equal(s.pings[0].lon, 7.15);
  });

  it("cancelling also clears older duplicate SOS alerts", async () => {
    const a = await createSession(sql, { name: "Jr" });
    const sent = await sendPing(sql, { ...auth(a), ...sosPayload({ lon: 7.15, lat: 44.18 }) });
    await sql`INSERT INTO ski_pings (id, session_code, member_id, member_name, kind, label)
      VALUES ('legacy-dup', ${a.code}, ${a.memberId}, 'Jr', 'help', 'Besoin d''aide')`;
    await deletePing(sql, { ...auth(a), pingId: sent.id });
    assert.equal((await sync(a)).pings.length, 0);
  });

  it("expires after 30 minutes", async () => {
    const a = await createSession(sql, { name: "Jr" });
    const sent = await sendPing(sql, { ...auth(a), ...sosPayload({ lon: 7.15, lat: 44.18 }) });
    await sql`UPDATE ski_pings SET created_at = NOW() - INTERVAL '31 minutes' WHERE id = ${sent.id}`;
    assert.equal((await sync(a)).pings.length, 0);
  });

  it("is never crowded out by other pins", async () => {
    const a = await createSession(sql, { name: "Jr" });
    const sent = await sendPing(sql, { ...auth(a), ...sosPayload({ lon: 7.15, lat: 44.18 }) });
    await sql`UPDATE ski_pings SET created_at = NOW() - INTERVAL '10 minutes' WHERE id = ${sent.id}`;
    for (let i = 0; i < 26; i++)
      await sendPing(sql, { ...auth(a), kind: "meet", label: `Pin ${i}` });
    const s = await sync(a);
    assert.ok(s.pings.some((p) => p.id === sent.id));
    assert.equal(s.pings.at(-1)?.id, sent.id);
  });

  it("still accepts every retired quick ping kind from older apps", async () => {
    const a = await createSession(sql, { name: "Jr" });
    for (const kind of ["meet", "resto", "pause", "lift"] as QuickPingKind[]) {
      const p = await sendPing(sql, { ...auth(a), kind, label: kind });
      assert.equal(p.kind, kind);
    }
    const s = await sync(a);
    assert.equal(s.pings.length, 4);
    assert.equal(activeSos(s.pings).length, 0);
  });
});

describe("SOS helpers", () => {
  it("uses the historical help kind so older apps still show it", () => {
    const payload = sosPayload({ lon: 7.15, lat: 44.18 });
    assert.equal(payload.kind, "help");
    const legacy = QUICK_PINGS.find((q) => q.kind === SOS_KIND);
    assert.ok(legacy?.urgent);
    assert.ok(payload.label.includes("SOS") && payload.label.length <= 80);
  });

  it("decodes an SOS sent by an older app", () => {
    const old = ping({ label: "Besoin d'aide" });
    assert.ok(isSos(old));
    assert.deepEqual(activeSos([old]), [old]);
  });

  it("tolerates retired and unknown ping kinds", () => {
    for (const q of QUICK_PINGS) assert.equal(pingGlyph(q.kind), q.emoji);
    assert.equal(pingGlyph("mystery"), "📍");
    const odd = ping({ kind: "mystery" as QuickPingKind });
    assert.equal(isSos(odd), false);
    assert.deepEqual(activeSos([odd, ping({ kind: "pause", id: "p2" })]), []);
  });

  it("expires on the phone after 30 minutes", () => {
    const t0 = Date.parse("2026-12-29T10:00:00Z");
    const p = ping({ createdAt: new Date(t0).toISOString() });
    assert.equal(activeSos([p], [], t0 + SOS_TTL_MS - 1).length, 1);
    assert.equal(activeSos([p], [], t0 + SOS_TTL_MS + 1).length, 0);
  });

  it("keeps only the newest SOS of each skier and fills a missing position", () => {
    const now = Date.now();
    const older = ping({ id: "o", createdAt: new Date(now - 60_000).toISOString() });
    const newer = ping({ id: "n", lon: null, lat: null, createdAt: new Date(now).toISOString() });
    const out = activeSos(
      [older, newer],
      [{ id: "choup", lon: 7.1, lat: 44.1, segName: "Avenue" }],
      now,
    );
    assert.equal(out.length, 1);
    assert.equal(out[0].id, "n");
    assert.equal(out[0].lon, 7.1);
    assert.equal(out[0].segName, "Avenue");
  });

  it("formats distance and first name", () => {
    assert.equal(sosDistanceLabel(null, ping()), null);
    assert.equal(sosDistanceLabel({ lon: 7.155, lat: 44.185 }, ping()), "Tout près de toi");
    assert.match(sosDistanceLabel({ lon: 7.155, lat: 44.19 }, ping()) ?? "", /^À \d+ m$/);
    assert.equal(sosFirstName("Choup Martin"), "Choup");
  });

  it("is not undone by an update that was already on its way", () => {
    const o = new PingOverrides();
    const p = ping();
    o.add(p, 100);
    assert.deepEqual(o.apply([], 90), [p]);
    assert.deepEqual(o.apply([p], 110), [p]);
    o.remove(p.id, 200);
    assert.deepEqual(o.apply([p], 190), []);
    assert.deepEqual(o.apply([], 210), []);
  });
});

describe("SOS on the Android app", () => {
  const fake = (over: Partial<IsolaNativeApi> = {}): IsolaNativeApi => ({
    sosAlarmSupported: () => true,
    isForeground: () => true,
    isTrackingEnabled: () => true,
    sosWasAlarmed: () => false,
    ...over,
  });

  it("keeps the page alarm on browsers and older apps", () => {
    assert.equal(nativeSos(null), null);
    assert.equal(nativeSos({ getPlatform: () => "android" }), null);
    assert.deepEqual(pageSosAlarmIds(["a"], null), ["a"]);
  });

  it("leaves the alarm to the app in the background", () => {
    const bg = nativeSos(fake({ isForeground: () => false }));
    assert.ok(bg);
    assert.deepEqual(pageSosAlarmIds(["a"], bg), []);
    const off = fake({ isForeground: () => false, isTrackingEnabled: () => false });
    assert.deepEqual(pageSosAlarmIds(["a"], off), ["a"]);
  });

  it("does not ring again for an SOS the app already rang", () => {
    const api = fake({ sosWasAlarmed: (id) => id === "a" });
    assert.deepEqual(pageSosAlarmIds(["a", "b"], api), ["b"]);
  });

  it("tells the app which SOS were shown and reads the tapped one", () => {
    const seen: string[] = [];
    markNativeSosSeen(["a"], fake({ markSosSeen: (id) => seen.push(id) }));
    markNativeSosSeen(
      ["b"],
      fake({ isForeground: () => false, markSosSeen: (id) => seen.push(id) }),
    );
    assert.deepEqual(seen, ["a"]);
    assert.equal(takeNativeSosOpen(fake({ takeSosOpen: () => "a" })), "a");
    assert.equal(takeNativeSosOpen(fake({ takeSosOpen: () => "" })), null);
  });
});
