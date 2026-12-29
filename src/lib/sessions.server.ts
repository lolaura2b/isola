import { sanitizeAvatarId } from "./avatars.ts";
import type { Sql } from "./db.ts";
import type {
  QuickPingKind,
  SessionFixInput,
  SessionMember,
  SessionMessage,
  SessionPing,
  SessionRole,
  SessionSyncPayload,
} from "./sessions-types.ts";

export const MAX_SESSION_MEMBERS = 8;
export const SESSION_TTL_HOURS = 24;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class SessionError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function normalizeSessionCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
}

export function sanitizeSkierName(raw: string): string {
  const cleaned = raw.replace(/[\r\n\t]+/g, " ").trim().slice(0, 22);
  return cleaned || "Skieur";
}

function randomCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return out;
}

function randomId(prefix: string): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return `${prefix}_${hex}`;
}

function randomToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return hex;
}

function isoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function maybeIsoString(val: unknown): string | null {
  if (val == null) return null;
  return isoString(val);
}

type MemberRow = {
  id: string;
  session_code: string;
  token: string;
  name: string;
  avatar?: string | null;
  color_index: number;
  role: string;
  lon: number | null;
  lat: number | null;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  seg_name: string | null;
  seg_kind: string | null;
  gps_active: boolean;
  last_fix_at: string | Date | null;
  last_seen_at: string | Date;
  kicked: boolean;
};

type PingRow = {
  id: string;
  member_id: string;
  member_name: string;
  color_index: number;
  kind: string;
  label: string;
  lon: number | null;
  lat: number | null;
  seg_name: string | null;
  created_at: string | Date;
};

type MessageRow = {
  id: string;
  member_id: string;
  member_name: string;
  color_index: number;
  recipient_id?: string | null;
  body: string;
  created_at: string | Date;
};

type SessionRow = {
  code: string;
  admin_member_id: string;
  expires_at: string | Date;
};

function mapMember(row: MemberRow): SessionMember {
  return {
    id: row.id,
    name: row.name,
    avatar: sanitizeAvatarId(row.avatar ?? null),
    colorIndex: Number(row.color_index) || 0,
    role: row.role === "admin" ? "admin" : "member",
    lon: row.lon == null ? null : Number(row.lon),
    lat: row.lat == null ? null : Number(row.lat),
    speed: row.speed == null ? null : Number(row.speed),
    heading: row.heading == null ? null : Number(row.heading),
    accuracy: row.accuracy == null ? null : Number(row.accuracy),
    segName: row.seg_name ?? null,
    segKind: row.seg_kind ?? null,
    gpsActive: Boolean(row.gps_active),
    lastFixAt: maybeIsoString(row.last_fix_at),
    lastSeenAt: isoString(row.last_seen_at),
  };
}

function mapPing(row: PingRow): SessionPing {
  return {
    id: row.id,
    memberId: row.member_id,
    memberName: row.member_name,
    colorIndex: Number(row.color_index) || 0,
    kind: row.kind as QuickPingKind,
    label: row.label,
    lon: row.lon == null ? null : Number(row.lon),
    lat: row.lat == null ? null : Number(row.lat),
    segName: row.seg_name ?? null,
    createdAt: isoString(row.created_at),
  };
}

function mapMessage(row: MessageRow): SessionMessage {
  return {
    id: row.id,
    memberId: row.member_id,
    memberName: row.member_name,
    colorIndex: Number(row.color_index) || 0,
    recipientId: row.recipient_id ?? null,
    body: row.body,
    createdAt: isoString(row.created_at),
  };
}

function isMissingRecipientColumnError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  return e?.code === "42703" || Boolean(e?.message && e.message.includes("recipient_id"));
}

async function pruneExpiredSessions(sql: Sql) {
  await sql`DELETE FROM ski_sessions WHERE expires_at < NOW()`;
}

async function requireActiveSession(sql: Sql, rawCode: string): Promise<SessionRow> {
  const code = normalizeSessionCode(rawCode);
  if (code.length !== 4) {
    throw new SessionError(400, "INVALID_CODE", "Le code de groupe doit contenir 4 caractères.");
  }
  const rows = await sql<SessionRow>`
    SELECT code, admin_member_id, expires_at
    FROM ski_sessions
    WHERE code = ${code} AND expires_at > NOW()
  `;
  if (rows.length === 0) {
    throw new SessionError(404, "SESSION_NOT_FOUND", "Aucun groupe actif avec ce code.");
  }
  return rows[0];
}

async function requireAuthMember(
  sql: Sql,
  code: string,
  memberId: string,
  token: string,
): Promise<MemberRow> {
  const rows = await sql<MemberRow>`
    SELECT * FROM ski_members
    WHERE id = ${memberId} AND session_code = ${code} AND token = ${token}
  `;
  if (rows.length === 0) {
    throw new SessionError(401, "UNAUTHORIZED", "Session expirée ou accès invalide.");
  }
  if (rows[0].kicked) {
    throw new SessionError(403, "KICKED", "Tu as été retiré de ce groupe.");
  }
  return rows[0];
}

export async function getSessionPreview(sql: Sql, rawCode: string) {
  await pruneExpiredSessions(sql);
  const session = await requireActiveSession(sql, rawCode);
  const rows = await sql<{ count: string | number }>`
    SELECT COUNT(*)::int AS count
    FROM ski_members
    WHERE session_code = ${session.code} AND kicked = FALSE
  `;
  const memberCount = Number(rows[0]?.count ?? 0);
  return {
    code: session.code,
    memberCount,
    maxMembers: MAX_SESSION_MEMBERS,
    full: memberCount >= MAX_SESSION_MEMBERS,
    expiresAt: isoString(session.expires_at),
  };
}

export async function createSession(sql: Sql, input: { name: string; avatar?: string | null }) {
  await pruneExpiredSessions(sql);
  const name = sanitizeSkierName(input.name);
  const avatar = sanitizeAvatarId(input.avatar ?? null);
  const memberId = randomId("sk");
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000).toISOString();

  let code = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = randomCode();
    const existing = await sql<{ code: string }>`SELECT code FROM ski_sessions WHERE code = ${candidate}`;
    if (existing.length === 0) {
      code = candidate;
      break;
    }
  }
  if (!code) {
    throw new SessionError(500, "CODE_GEN_FAILED", "Impossible de créer un code de groupe.");
  }

  await sql`
    INSERT INTO ski_sessions (code, admin_member_id, expires_at)
    VALUES (${code}, ${memberId}, ${expiresAt}::timestamptz)
  `;

  await sql`
    INSERT INTO ski_members (id, session_code, token, name, avatar, color_index, role)
    VALUES (${memberId}, ${code}, ${token}, ${name}, ${avatar}, 0, 'admin')
  `;

  return {
    code,
    memberId,
    token,
    name,
    avatar,
    role: "admin" as SessionRole,
    colorIndex: 0,
    expiresAt,
  };
}

export async function joinSession(sql: Sql, input: { code: string; name: string; avatar?: string | null }) {
  await pruneExpiredSessions(sql);
  const session = await requireActiveSession(sql, input.code);
  const name = sanitizeSkierName(input.name);
  const avatar = sanitizeAvatarId(input.avatar ?? null);

  const active = await sql<{ id: string; color_index: number }>`
    SELECT id, color_index
    FROM ski_members
    WHERE session_code = ${session.code} AND kicked = FALSE
  `;
  if (active.length >= MAX_SESSION_MEMBERS) {
    throw new SessionError(
      409,
      "SESSION_FULL",
      `Ce groupe est complet (maximum ${MAX_SESSION_MEMBERS} skieurs).`,
    );
  }

  const usedColors = new Set(active.map((m) => Number(m.color_index)));
  let colorIndex = 0;
  for (let i = 0; i < MAX_SESSION_MEMBERS; i++) {
    if (!usedColors.has(i)) {
      colorIndex = i;
      break;
    }
  }

  const memberId = randomId("sk");
  const token = randomToken();

  await sql`
    INSERT INTO ski_members (id, session_code, token, name, avatar, color_index, role)
    VALUES (${memberId}, ${session.code}, ${token}, ${name}, ${avatar}, ${colorIndex}, 'member')
  `;

  return {
    code: session.code,
    memberId,
    token,
    name,
    avatar,
    role: "member" as SessionRole,
    colorIndex,
    expiresAt: isoString(session.expires_at),
  };
}

export async function syncSession(
  sql: Sql,
  input: {
    code: string;
    memberId: string;
    token: string;
    gpsActive: boolean;
    fix?: SessionFixInput | null;
  },
): Promise<SessionSyncPayload> {
  const session = await requireActiveSession(sql, input.code);
  const member = await requireAuthMember(sql, session.code, input.memberId, input.token);

  const fix = input.fix;
  if (
    input.gpsActive &&
    fix &&
    Number.isFinite(fix.lon) &&
    Number.isFinite(fix.lat)
  ) {
    await sql`
      UPDATE ski_members
      SET lon = ${fix.lon},
          lat = ${fix.lat},
          speed = ${fix.speed ?? null},
          heading = ${fix.heading ?? null},
          accuracy = ${fix.accuracy ?? null},
          seg_name = ${fix.segName ?? null},
          seg_kind = ${fix.segKind ?? null},
          gps_active = TRUE,
          last_fix_at = NOW(),
          last_seen_at = NOW()
      WHERE id = ${member.id}
    `;
  } else {
    // Keep last known lon/lat/last_fix_at intact so friends still see last known position!
    await sql`
      UPDATE ski_members
      SET gps_active = ${Boolean(input.gpsActive)},
          last_seen_at = NOW()
      WHERE id = ${member.id}
    `;
  }

  const loadMessages = async (): Promise<MessageRow[]> => {
    try {
      return await sql<MessageRow>`
        SELECT id, member_id, member_name, color_index, recipient_id, body, created_at
        FROM ski_messages
        WHERE session_code = ${session.code}
          AND (recipient_id IS NULL OR member_id = ${member.id} OR recipient_id = ${member.id})
        ORDER BY created_at DESC
        LIMIT 80
      `;
    } catch (err) {
      if (!isMissingRecipientColumnError(err)) throw err;
      return await sql<MessageRow>`
        SELECT id, member_id, member_name, color_index, body, created_at
        FROM ski_messages
        WHERE session_code = ${session.code}
        ORDER BY created_at DESC
        LIMIT 60
      `;
    }
  };

  const [members, pings, messages] = await Promise.all([
    sql<MemberRow>`
      SELECT * FROM ski_members
      WHERE session_code = ${session.code} AND kicked = FALSE
      ORDER BY role DESC, color_index ASC, name ASC
    `,
    sql<PingRow>`
      SELECT id, member_id, member_name, color_index, kind, label, lon, lat, seg_name, created_at
      FROM ski_pings
      WHERE session_code = ${session.code}
        AND created_at > NOW() - INTERVAL '30 minutes'
      ORDER BY (kind = 'help') DESC, created_at DESC
      LIMIT 25
    `,
    loadMessages(),
  ]);

  return {
    code: session.code,
    expiresAt: isoString(session.expires_at),
    serverTime: new Date().toISOString(),
    me: {
      id: member.id,
      name: member.name,
      avatar: sanitizeAvatarId(member.avatar ?? null),
      role: member.role === "admin" ? "admin" : "member",
      colorIndex: Number(member.color_index) || 0,
    },
    members: members.map(mapMember),
    pings: pings
      .map(mapPing)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    messages: messages.reverse().map(mapMessage),
  };
}

const VALID_PING_KINDS = new Set<QuickPingKind>(["meet", "resto", "pause", "lift", "help"]);

export async function sendPing(
  sql: Sql,
  input: {
    code: string;
    memberId: string;
    token: string;
    kind: QuickPingKind;
    label: string;
    lon?: number | null;
    lat?: number | null;
    segName?: string | null;
  },
): Promise<SessionPing> {
  const session = await requireActiveSession(sql, input.code);
  const member = await requireAuthMember(sql, session.code, input.memberId, input.token);

  const kind: QuickPingKind = VALID_PING_KINDS.has(input.kind) ? input.kind : "meet";
  const label = input.label.replace(/[\r\n\t]+/g, " ").trim().slice(0, 80) || "Rejoins-moi ici";
  const id = randomId("pg");
  const lon = input.lon != null && Number.isFinite(input.lon) ? input.lon : member.lon;
  const lat = input.lat != null && Number.isFinite(input.lat) ? input.lat : member.lat;
  const segName = input.segName ?? member.seg_name ?? null;

  // One live SOS per skier.
  if (kind === "help") {
    await sql`
      DELETE FROM ski_pings
      WHERE session_code = ${session.code} AND member_id = ${member.id} AND kind = 'help'
    `;
  }

  const rows = await sql<PingRow>`
    INSERT INTO ski_pings (id, session_code, member_id, member_name, color_index, kind, label, lon, lat, seg_name)
    VALUES (${id}, ${session.code}, ${member.id}, ${member.name}, ${member.color_index}, ${kind}, ${label}, ${lon}, ${lat}, ${segName})
    RETURNING id, member_id, member_name, color_index, kind, label, lon, lat, seg_name, created_at
  `;
  return mapPing(rows[0]);
}

export async function deletePing(
  sql: Sql,
  input: {
    code: string;
    memberId: string;
    token: string;
    pingId: string;
  },
): Promise<{ ok: true; deletedId: string }> {
  const session = await requireActiveSession(sql, input.code);
  const member = await requireAuthMember(sql, session.code, input.memberId, input.token);
  const pingId = input.pingId.trim();
  if (!pingId) {
    throw new SessionError(400, "INVALID_PING", "Épingle introuvable.");
  }

  const rows = await sql<{ id: string; member_id: string; kind: string }>`
    SELECT id, member_id, kind
    FROM ski_pings
    WHERE id = ${pingId} AND session_code = ${session.code}
  `;
  if (rows.length === 0) {
    return { ok: true, deletedId: pingId };
  }
  if (rows[0].member_id !== member.id && member.role !== "admin") {
    throw new SessionError(
      403,
      "FORBIDDEN",
      "Seul l'auteur ou l'organisateur peut supprimer cette épingle.",
    );
  }

  if (rows[0].kind === "help") {
    // Cancelling an SOS also clears any older duplicate from the same skier.
    await sql`
      DELETE FROM ski_pings
      WHERE session_code = ${session.code} AND member_id = ${rows[0].member_id} AND kind = 'help'
    `;
    return { ok: true, deletedId: pingId };
  }

  await sql`
    DELETE FROM ski_pings
    WHERE id = ${pingId} AND session_code = ${session.code}
  `;
  return { ok: true, deletedId: pingId };
}

export async function sendMessage(
  sql: Sql,
  input: {
    code: string;
    memberId: string;
    token: string;
    body: string;
    recipientId?: string | null;
  },
): Promise<SessionMessage> {
  const session = await requireActiveSession(sql, input.code);
  const member = await requireAuthMember(sql, session.code, input.memberId, input.token);

  const body = input.body.replace(/\r\n/g, "\n").trim().slice(0, 400);
  if (!body) {
    throw new SessionError(400, "EMPTY_MESSAGE", "Le message est vide.");
  }

  const rawRecipient = typeof input.recipientId === "string" ? input.recipientId.trim() : "";
  let recipientId: string | null = null;
  if (rawRecipient) {
    if (rawRecipient === member.id) {
      throw new SessionError(400, "INVALID_RECIPIENT", "Impossible de t'envoyer un message privé.");
    }
    const target = await sql<{ id: string }>`
      SELECT id FROM ski_members
      WHERE id = ${rawRecipient} AND session_code = ${session.code} AND kicked = FALSE
    `;
    if (target.length === 0) {
      throw new SessionError(404, "RECIPIENT_NOT_FOUND", "Ce skieur n'est plus dans le groupe.");
    }
    recipientId = rawRecipient;
  }

  const id = randomId("msg");
  try {
    const rows = await sql<MessageRow>`
      INSERT INTO ski_messages (id, session_code, member_id, member_name, color_index, recipient_id, body)
      VALUES (${id}, ${session.code}, ${member.id}, ${member.name}, ${member.color_index}, ${recipientId}, ${body})
      RETURNING id, member_id, member_name, color_index, recipient_id, body, created_at
    `;
    return mapMessage(rows[0]);
  } catch (err) {
    if (!isMissingRecipientColumnError(err) || recipientId != null) throw err;
    const rows = await sql<MessageRow>`
      INSERT INTO ski_messages (id, session_code, member_id, member_name, color_index, body)
      VALUES (${id}, ${session.code}, ${member.id}, ${member.name}, ${member.color_index}, ${body})
      RETURNING id, member_id, member_name, color_index, body, created_at
    `;
    return mapMessage(rows[0]);
  }
}

export async function updateMemberProfile(
  sql: Sql,
  input: {
    code: string;
    memberId: string;
    token: string;
    name?: string;
    avatar?: string | null;
  },
) {
  const session = await requireActiveSession(sql, input.code);
  const member = await requireAuthMember(sql, session.code, input.memberId, input.token);

  const nextName = input.name !== undefined ? sanitizeSkierName(input.name) : member.name;
  const nextAvatar =
    input.avatar !== undefined
      ? sanitizeAvatarId(input.avatar)
      : sanitizeAvatarId(member.avatar ?? null);

  await sql`
    UPDATE ski_members
    SET name = ${nextName},
        avatar = ${nextAvatar},
        last_seen_at = NOW()
    WHERE id = ${member.id}
  `;

  return {
    id: member.id,
    name: nextName,
    avatar: nextAvatar,
    role: (member.role === "admin" ? "admin" : "member") as SessionRole,
    colorIndex: Number(member.color_index) || 0,
  };
}

export async function kickMember(
  sql: Sql,
  input: {
    code: string;
    memberId: string;
    token: string;
    targetId: string;
  },
) {
  const session = await requireActiveSession(sql, input.code);
  const admin = await requireAuthMember(sql, session.code, input.memberId, input.token);
  if (admin.role !== "admin") {
    throw new SessionError(403, "FORBIDDEN", "Seul l'organisateur peut retirer un skieur.");
  }
  if (input.targetId === admin.id) {
    throw new SessionError(400, "INVALID_TARGET", "Impossible de te retirer toi-même.");
  }
  await sql`
    UPDATE ski_members
    SET kicked = TRUE, gps_active = FALSE
    WHERE id = ${input.targetId} AND session_code = ${session.code}
  `;
  return { ok: true };
}

export async function leaveSession(
  sql: Sql,
  input: {
    code: string;
    memberId: string;
    token: string;
  },
) {
  const code = normalizeSessionCode(input.code);
  if (code.length !== 4) return { ok: true };
  const rows = await sql<MemberRow>`
    SELECT * FROM ski_members
    WHERE id = ${input.memberId} AND session_code = ${code} AND token = ${input.token}
  `;
  if (rows.length === 0) return { ok: true };
  const leaving = rows[0];

  await sql`DELETE FROM ski_members WHERE id = ${leaving.id}`;

  const remaining = await sql<{ id: string }>`
    SELECT id FROM ski_members
    WHERE session_code = ${code} AND kicked = FALSE
    ORDER BY color_index ASC
  `;
  if (remaining.length === 0) {
    await sql`DELETE FROM ski_sessions WHERE code = ${code}`;
  } else if (leaving.role === "admin") {
    const nextAdminId = remaining[0].id;
    await sql`UPDATE ski_members SET role = 'admin' WHERE id = ${nextAdminId}`;
    await sql`UPDATE ski_sessions SET admin_member_id = ${nextAdminId} WHERE code = ${code}`;
  }
  return { ok: true };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export async function handleSessionsRequest(request: Request, getSqlFn: () => Promise<Sql>): Promise<Response> {
  try {
    const sql = await getSqlFn();
    if (request.method === "GET") {
      const url = new URL(request.url);
      const code = url.searchParams.get("code") ?? "";
      const preview = await getSessionPreview(sql, code);
      return json(preview);
    }

    if (request.method !== "POST") {
      return json({ error: "Méthode non autorisée." }, 405);
    }

    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!payload || typeof payload.action !== "string") {
      return json({ error: "Requête invalide." }, 400);
    }

    switch (payload.action) {
      case "create": {
        const res = await createSession(sql, {
          name: String(payload.name ?? ""),
          avatar: typeof payload.avatar === "string" ? payload.avatar : null,
        });
        return json(res, 201);
      }
      case "join": {
        const res = await joinSession(sql, {
          code: String(payload.code ?? ""),
          name: String(payload.name ?? ""),
          avatar: typeof payload.avatar === "string" ? payload.avatar : null,
        });
        return json(res);
      }
      case "profile": {
        const res = await updateMemberProfile(sql, {
          code: String(payload.code ?? ""),
          memberId: String(payload.memberId ?? ""),
          token: String(payload.token ?? ""),
          name: typeof payload.name === "string" ? payload.name : undefined,
          avatar:
            payload.avatar === null
              ? null
              : typeof payload.avatar === "string"
                ? payload.avatar
                : undefined,
        });
        return json(res);
      }
      case "sync": {
        const res = await syncSession(sql, {
          code: String(payload.code ?? ""),
          memberId: String(payload.memberId ?? ""),
          token: String(payload.token ?? ""),
          gpsActive: Boolean(payload.gpsActive),
          fix: (payload.fix as SessionFixInput | null | undefined) ?? null,
        });
        return json(res);
      }
      case "ping": {
        const res = await sendPing(sql, {
          code: String(payload.code ?? ""),
          memberId: String(payload.memberId ?? ""),
          token: String(payload.token ?? ""),
          kind: String(payload.kind ?? "meet") as QuickPingKind,
          label: String(payload.label ?? ""),
          lon: typeof payload.lon === "number" ? payload.lon : null,
          lat: typeof payload.lat === "number" ? payload.lat : null,
          segName: typeof payload.segName === "string" ? payload.segName : null,
        });
        return json(res, 201);
      }
      case "delete_ping": {
        const res = await deletePing(sql, {
          code: String(payload.code ?? ""),
          memberId: String(payload.memberId ?? ""),
          token: String(payload.token ?? ""),
          pingId: String(payload.pingId ?? ""),
        });
        return json(res);
      }
      case "message": {
        const res = await sendMessage(sql, {
          code: String(payload.code ?? ""),
          memberId: String(payload.memberId ?? ""),
          token: String(payload.token ?? ""),
          body: String(payload.body ?? ""),
          recipientId:
            typeof payload.recipientId === "string" ? payload.recipientId : null,
        });
        return json(res, 201);
      }
      case "kick": {
        const res = await kickMember(sql, {
          code: String(payload.code ?? ""),
          memberId: String(payload.memberId ?? ""),
          token: String(payload.token ?? ""),
          targetId: String(payload.targetId ?? ""),
        });
        return json(res);
      }
      case "leave": {
        const res = await leaveSession(sql, {
          code: String(payload.code ?? ""),
          memberId: String(payload.memberId ?? ""),
          token: String(payload.token ?? ""),
        });
        return json(res);
      }
      default:
        return json({ error: "Action inconnue." }, 400);
    }
  } catch (err) {
    if (err instanceof SessionError) {
      return json({ error: err.message, code: err.code }, err.status);
    }
    console.error("[api/sessions]", err);
    return json({ error: "Erreur serveur temporaire. Réessaie dans un instant." }, 500);
  }
}
