import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db.ts";
import {
  MAX_SESSION_MEMBERS,
  SessionError,
  createSession,
  getSessionPreview,
  joinSession,
  kickMember,
  leaveSession,
  sendMessage,
  sendPing,
  syncSession,
  updateMemberProfile,
} from "./sessions.server.ts";

let sql: Sql;

function makePgliteSql(pg: PGlite): Sql {
  const fn = async <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]> => {
    let text = strings[0];
    for (let i = 0; i < values.length; i++) {
      text += `$${i + 1}${strings[i + 1]}`;
    }
    const res = await pg.query<T>(text, values);
    return res.rows;
  };
  fn.query = async <T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]> => {
    const res = await pg.query<T>(text, params);
    return res.rows;
  };
  return fn as Sql;
}

describe("sessions.server (PGlite)", () => {
  before(async () => {
    const pg = new PGlite();
    const schema1 = readFileSync(new URL("../../migrations/0001_ski_sessions.sql", import.meta.url), "utf8");
    const schema2 = readFileSync(new URL("../../migrations/0002_member_avatar.sql", import.meta.url), "utf8");
    await pg.exec(schema1);
    await pg.exec(schema2);
    sql = makePgliteSql(pg);
  });

  it("creates, joins, syncs positions, preserves last known position when GPS stops, pings & chats", async () => {
    const admin = await createSession(sql, { name: "Jean-Romain" });
    assert.equal(admin.code.length, 4);
    assert.equal(admin.role, "admin");

    const preview = await getSessionPreview(sql, admin.code);
    assert.equal(preview.memberCount, 1);
    assert.equal(preview.full, false);

    const friend = await joinSession(sql, { code: admin.code, name: "Laura" });
    assert.equal(friend.role, "member");
    assert.notEqual(friend.colorIndex, admin.colorIndex);

    // Admin sends live GPS fix
    const s1 = await syncSession(sql, {
      code: admin.code,
      memberId: admin.memberId,
      token: admin.token,
      gpsActive: true,
      fix: { lon: 7.152, lat: 44.185, speed: 9.5, segName: "Avenue", segKind: "piste" },
    });
    assert.equal(s1.members.length, 2);
    const adminRow1 = s1.members.find((m) => m.id === admin.memberId)!;
    assert.equal(adminRow1.gpsActive, true);
    assert.equal(adminRow1.lon, 7.152);
    assert.equal(adminRow1.segName, "Avenue");

    // Admin turns GPS OFF -> last known position MUST remain preserved!
    const s2 = await syncSession(sql, {
      code: admin.code,
      memberId: admin.memberId,
      token: admin.token,
      gpsActive: false,
      fix: null,
    });
    const adminRow2 = s2.members.find((m) => m.id === admin.memberId)!;
    assert.equal(adminRow2.gpsActive, false);
    assert.equal(adminRow2.lon, 7.152);
    assert.equal(adminRow2.lat, 44.185);
    assert.ok(adminRow2.lastFixAt);

    // Quick ping & group chat
    await sendPing(sql, {
      code: admin.code,
      memberId: admin.memberId,
      token: admin.token,
      kind: "resto",
      label: "Je suis au resto",
      lon: 7.15538,
      lat: 44.17667,
      segName: "Le Schuss",
    });
    await sendMessage(sql, {
      code: admin.code,
      memberId: friend.memberId,
      token: friend.token,
      body: "J'arrive dans 5 minutes !",
    });

    const s3 = await syncSession(sql, {
      code: admin.code,
      memberId: friend.memberId,
      token: friend.token,
      gpsActive: false,
    });
    assert.equal(s3.pings.length, 1);
    assert.equal(s3.pings[0].segName, "Le Schuss");
    assert.equal(s3.messages.length, 1);
    assert.equal(s3.messages[0].body, "J'arrive dans 5 minutes !");

    // Non-admin cannot kick
    await assert.rejects(
      () =>
        kickMember(sql, {
          code: admin.code,
          memberId: friend.memberId,
          token: friend.token,
          targetId: admin.memberId,
        }),
      (err: unknown) => err instanceof SessionError && err.status === 403,
    );

    // Admin kicks friend
    await kickMember(sql, {
      code: admin.code,
      memberId: admin.memberId,
      token: admin.token,
      targetId: friend.memberId,
    });

    await assert.rejects(
      () =>
        syncSession(sql, {
          code: admin.code,
          memberId: friend.memberId,
          token: friend.token,
          gpsActive: false,
        }),
      (err: unknown) => err instanceof SessionError && err.code === "KICKED",
    );
  });

  it("enforces max 8 skiers per session and promotes next admin on leave", async () => {
    const admin = await createSession(sql, { name: "Chef" });
    const members = [];
    for (let i = 1; i < MAX_SESSION_MEMBERS; i++) {
      members.push(await joinSession(sql, { code: admin.code, name: `Skieur ${i}` }));
    }
    await assert.rejects(
      () => joinSession(sql, { code: admin.code, name: "Trop tard" }),
      (err: unknown) => err instanceof SessionError && err.code === "SESSION_FULL",
    );

    // Admin leaves -> next member becomes admin
    await leaveSession(sql, { code: admin.code, memberId: admin.memberId, token: admin.token });
    const synced = await syncSession(sql, {
      code: admin.code,
      memberId: members[0].memberId,
      token: members[0].token,
      gpsActive: false,
    });
    assert.equal(synced.me.role, "admin");
  });

  it("supports optional avatar on create/join and live profile rename + avatar update", async () => {
    const admin = await createSession(sql, { name: "JR", avatar: "fox" });
    assert.equal(admin.avatar, "fox");

    // Backward-compatible join without avatar
    const friend = await joinSession(sql, { code: admin.code, name: "Skieur" });
    assert.equal(friend.avatar, null);

    // Friend renames self & picks avatar live
    const updated = await updateMemberProfile(sql, {
      code: admin.code,
      memberId: friend.memberId,
      token: friend.token,
      name: "Laura",
      avatar: "penguin",
    });
    assert.equal(updated.name, "Laura");
    assert.equal(updated.avatar, "penguin");

    // Admin sees updated name & avatar immediately on next sync
    const s = await syncSession(sql, {
      code: admin.code,
      memberId: admin.memberId,
      token: admin.token,
      gpsActive: false,
    });
    const laura = s.members.find((m) => m.id === friend.memberId)!;
    assert.equal(laura.name, "Laura");
    assert.equal(laura.avatar, "penguin");
  });
});
