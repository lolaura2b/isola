import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db.ts";
import {
  MAX_SESSION_MEMBERS,
  SessionError,
  createSession,
  deletePing,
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
    const schema3 = readFileSync(new URL("../../migrations/0003_private_messages.sql", import.meta.url), "utf8");
    await pg.exec(schema1);
    await pg.exec(schema2);
    await pg.exec(schema3);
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

  it("supports optional avatar on create/join and live profile rename + legacy avatar mapping", async () => {
    // Legacy avatar id ("fox") maps cleanly to illustrated head ("beanie-orange")
    const admin = await createSession(sql, { name: "JR", avatar: "fox" });
    assert.equal(admin.avatar, "beanie-orange");

    // Backward-compatible join without avatar
    const friend = await joinSession(sql, { code: admin.code, name: "Skieur" });
    assert.equal(friend.avatar, null);

    // Friend renames self & picks new illustrated avatar live
    const updated = await updateMemberProfile(sql, {
      code: admin.code,
      memberId: friend.memberId,
      token: friend.token,
      name: "Laura",
      avatar: "ponytail-pink",
    });
    assert.equal(updated.name, "Laura");
    assert.equal(updated.avatar, "ponytail-pink");

    // Admin sees updated name & avatar immediately on next sync
    const s = await syncSession(sql, {
      code: admin.code,
      memberId: admin.memberId,
      token: admin.token,
      gpsActive: false,
    });
    const laura = s.members.find((m) => m.id === friend.memberId)!;
    assert.equal(laura.name, "Laura");
    assert.equal(laura.avatar, "ponytail-pink");
  });

  it("keeps 1-to-1 private messages strictly between sender and recipient while sharing group chat", async () => {
    const jr = await createSession(sql, { name: "JR" });
    const laura = await joinSession(sql, { code: jr.code, name: "Laura" });
    const tibo = await joinSession(sql, { code: jr.code, name: "Tibo" });

    // Group message visible to all 3
    const grp = await sendMessage(sql, {
      code: jr.code,
      memberId: jr.memberId,
      token: jr.token,
      body: "On se retrouve au Front de Neige",
    });
    assert.equal(grp.recipientId, null);

    // Private DM from JR to Laura
    const dm = await sendMessage(sql, {
      code: jr.code,
      memberId: jr.memberId,
      token: jr.token,
      recipientId: laura.memberId,
      body: "Coucou choup, tu es où ?",
    });
    assert.equal(dm.recipientId, laura.memberId);

    const [syncJr, syncLaura, syncTibo] = await Promise.all([
      syncSession(sql, { code: jr.code, memberId: jr.memberId, token: jr.token, gpsActive: false }),
      syncSession(sql, { code: jr.code, memberId: laura.memberId, token: laura.token, gpsActive: false }),
      syncSession(sql, { code: jr.code, memberId: tibo.memberId, token: tibo.token, gpsActive: false }),
    ]);

    assert.equal(syncJr.messages.length, 2);
    assert.equal(syncLaura.messages.length, 2);
    // Strict privacy: Tibo only sees the group message, NEVER the DM between JR and Laura!
    assert.equal(syncTibo.messages.length, 1);
    assert.equal(syncTibo.messages[0].id, grp.id);
  });

  it("allows ping author or session admin to delete a map pin, and blocks unrelated members", async () => {
    const jr = await createSession(sql, { name: "JR" });
    const laura = await joinSession(sql, { code: jr.code, name: "Laura" });
    const tibo = await joinSession(sql, { code: jr.code, name: "Tibo" });

    const pingByLaura = await sendPing(sql, {
      code: jr.code,
      memberId: laura.memberId,
      token: laura.token,
      kind: "meet",
      label: "Pause café ici",
      lon: 7.155,
      lat: 44.186,
    });

    // Tibo (neither author nor admin) cannot delete Laura's ping
    await assert.rejects(
      () =>
        deletePing(sql, {
          code: jr.code,
          memberId: tibo.memberId,
          token: tibo.token,
          pingId: pingByLaura.id,
        }),
      (err: unknown) => err instanceof SessionError && err.code === "FORBIDDEN",
    );

    // Laura (author) deletes her own ping
    const delRes = await deletePing(sql, {
      code: jr.code,
      memberId: laura.memberId,
      token: laura.token,
      pingId: pingByLaura.id,
    });
    assert.equal(delRes.ok, true);

    const synced = await syncSession(sql, {
      code: jr.code,
      memberId: jr.memberId,
      token: jr.token,
      gpsActive: false,
    });
    assert.equal(synced.pings.find((p) => p.id === pingByLaura.id), undefined);

    // Admin (JR) can also delete another member's ping
    const pingByTibo = await sendPing(sql, {
      code: jr.code,
      memberId: tibo.memberId,
      token: tibo.token,
      kind: "pause",
      label: "Je vous attends",
    });
    await deletePing(sql, {
      code: jr.code,
      memberId: jr.memberId,
      token: jr.token,
      pingId: pingByTibo.id,
    });
    const synced2 = await syncSession(sql, {
      code: jr.code,
      memberId: tibo.memberId,
      token: tibo.token,
      gpsActive: false,
    });
    assert.equal(synced2.pings.find((p) => p.id === pingByTibo.id), undefined);
  });
});
