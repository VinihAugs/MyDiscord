export const ROOM_LEASE_MS = 45_000;
export const ROOM_CAPACITY = 8;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type QueryClient = { query(sql: string, values?: unknown[]): Promise<{ rows: any[]; rowCount?: number | null }> };
export type RoomInput = Record<string, unknown>;
const result = (body: Record<string, unknown>, status = 200) => ({ body, status });
const invalid = () => result({ error: 'Solicitação inválida.' }, 400);
const closed = () => result({ error: 'Esta sala encerrou. Crie uma nova sala.', code: 'ROOM_CLOSED' }, 410);
const nameOf = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 28) : 'Visitante';

/** Run inside one transaction. The room row lock serializes joins, exits and heartbeats. */
export async function handleRoom(db: QueryClient, input: RoomInput, now = Date.now()) {
  const { action, room, id, token, kind, target } = input;
  if (!['create', 'join', 'poll', 'leave', 'send'].includes(String(action))) return invalid();
  if (action === 'create') {
    // Lazy cleanup also removes abandoned chats on subsequent room creation.
    // SKIP LOCKED avoids interfering with rooms currently processing a request.
    await db.query(`DELETE FROM yoda_rooms WHERE id IN (
      SELECT r.id FROM yoda_rooms r WHERE NOT EXISTS (
        SELECT 1 FROM yoda_members m WHERE m.room=r.id AND m.seen >= $1
      ) FOR UPDATE OF r SKIP LOCKED
    )`, [now - ROOM_LEASE_MS]);
    const roomId = crypto.randomUUID(), memberId = crypto.randomUUID(), memberToken = crypto.randomUUID();
    await db.query('INSERT INTO yoda_rooms(id,created) VALUES($1,$2)', [roomId, now]);
    await db.query('INSERT INTO yoda_members(id,room,name,token,seen) VALUES($1,$2,$3,$4,$5)', [memberId, roomId, nameOf(input.name), memberToken, now]);
    return result({ room: roomId, id: memberId, token: memberToken });
  }
  if (typeof room !== 'string' || !uuid.test(room)) return result({ error: 'Convite inválido.' }, 404);
  const locked = await db.query('SELECT id FROM yoda_rooms WHERE id=$1 FOR UPDATE', [room]);
  if (!locked.rows.length) return closed();
  await db.query('DELETE FROM yoda_members WHERE room=$1 AND seen<$2', [room, now - ROOM_LEASE_MS]);
  const present = await db.query('SELECT id,name,token FROM yoda_members WHERE room=$1 ORDER BY id', [room]);
  if (!present.rows.length) {
    await db.query('DELETE FROM yoda_rooms WHERE id=$1', [room]);
    return closed();
  }
  if (action === 'join') {
    if (present.rows.length >= ROOM_CAPACITY) return result({ error: 'Esta sala está cheia. Limite de 8 pessoas.', code: 'ROOM_FULL' }, 409);
    const memberId = crypto.randomUUID(), memberToken = crypto.randomUUID();
    await db.query('INSERT INTO yoda_members(id,room,name,token,seen) VALUES($1,$2,$3,$4,$5)', [memberId, room, nameOf(input.name), memberToken, now]);
    return result({ room, id: memberId, token: memberToken });
  }
  const member = present.rows.find(m => m.id === id && m.token === token);
  if (!member) return result({ error: 'Sua conexão expirou ou não pertence a esta sala.', code: 'SESSION_EXPIRED' }, 410);
  if (action === 'leave') {
    await db.query('DELETE FROM yoda_members WHERE id=$1', [id]);
    if (present.rows.length === 1) await db.query('DELETE FROM yoda_rooms WHERE id=$1', [room]);
    return result({ ok: true });
  }
  await db.query('UPDATE yoda_members SET seen=$1 WHERE id=$2', [now, id]);
  if (action === 'send') {
    const body = input.body;
    if (!['chat', 'signal', 'state'].includes(String(kind)) || typeof body !== 'string' || !body.trim() || body.length > (kind === 'chat' ? 2000 : 50000)) return invalid();
    if (kind !== 'chat') {
      try { const data = JSON.parse(body); if (!data || typeof data !== 'object' || Array.isArray(data)) return invalid(); } catch { return invalid(); }
    }
    if (kind === 'signal' && (typeof target !== 'string' || !present.rows.some(m => m.id === target))) return invalid();
    if (kind !== 'signal' && target != null) return invalid();
    await db.query('INSERT INTO yoda_events(room,sender,sender_name,target,kind,body,created) VALUES($1,$2,$3,$4,$5,$6,$7)', [room, id, member.name, target || null, kind, body, now]);
    return result({ ok: true });
  }
  const after = Number(input.after ?? 0);
  if (!Number.isSafeInteger(after) || after < 0) return invalid();
  const events = await db.query('SELECT id,sender,sender_name AS name,kind,body,created FROM yoda_events WHERE room=$1 AND id>$2 AND (target IS NULL OR target=$3) ORDER BY id LIMIT 200', [room, after, id]);
  return result({
    members: present.rows.map(m => ({ id: m.id, name: m.name })),
    events: events.rows.map(e => ({ ...e, id: Number(e.id), created: Number(e.created) }))
  });
}
