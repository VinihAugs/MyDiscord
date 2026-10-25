import { env } from 'cloudflare:workers';
const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
export async function POST(req: Request) {
    if (req.headers.get('origin') && new URL(req.url).origin !== req.headers.get('origin'))
        return json({ error: 'Origem inválida' }, 403);
    const db = env.DB;
    if (!db)
        return json({ error: 'Banco indisponível' }, 503);
    const b = await req.json() as any;
    const now = Date.now();
    const room = String(b.room || '');
    if (b.action === 'create') {
        const id = crypto.randomUUID(), member = crypto.randomUUID(), token = crypto.randomUUID();
        await db.batch([db.prepare('INSERT INTO rooms VALUES (?,?)').bind(id, now), db.prepare('INSERT INTO members VALUES (?,?,?,?,?)').bind(member, id, String(b.name || 'Visitante').slice(0, 28), token, now)]);
        return json({ room: id, id: member, token });
    }
    if (!/^[a-f0-9-]{36}$/.test(room))
        return json({ error: 'Convite inválido' }, 404);
    await db.batch([db.prepare('DELETE FROM members WHERE room=? AND seen<?').bind(room, now - 45000), db.prepare('DELETE FROM rooms WHERE id=? AND NOT EXISTS (SELECT 1 FROM members WHERE room=?)').bind(room, room), db.prepare('DELETE FROM events WHERE room=? AND NOT EXISTS (SELECT 1 FROM rooms WHERE id=?)').bind(room, room)]);
    if (b.action === 'join') {
        const id = crypto.randomUUID(), token = crypto.randomUUID();
        const r = await db.prepare('INSERT INTO members SELECT ?,id,?,?,? FROM rooms WHERE id=? AND (SELECT count(*) FROM members WHERE room=?)<8').bind(id, String(b.name || 'Visitante').slice(0, 28), token, now, room, room).run();
        return r.meta.changes ? json({ room, id, token }) : json({ error: 'Esta sala encerrou ou está cheia. Crie uma nova sala.' }, 410);
    }
    const member = await db.prepare('SELECT id FROM members WHERE id=? AND room=? AND token=?').bind(b.id || '', room, b.token || '').first();
    if (!member)
        return json({ error: 'A sala encerrou ou sua conexão expirou.' }, 410);
    if (b.action === 'leave') {
        await db.batch([db.prepare('DELETE FROM members WHERE id=?').bind(b.id), db.prepare('DELETE FROM rooms WHERE id=? AND NOT EXISTS (SELECT 1 FROM members WHERE room=?)').bind(room, room), db.prepare('DELETE FROM events WHERE room=? AND NOT EXISTS (SELECT 1 FROM rooms WHERE id=?)').bind(room, room)]);
        return json({ ok: true });
    }
    await db.prepare('UPDATE members SET seen=? WHERE id=?').bind(now, b.id).run();
    if (b.action === 'send') {
        if (!['chat', 'signal', 'state'].includes(b.kind) || typeof b.body !== 'string' || b.body.length > 50000)
            return json({ error: 'Mensagem inválida' }, 400);
        await db.prepare('INSERT INTO events(room,sender,target,kind,body,created) VALUES(?,?,?,?,?,?)').bind(room, b.id, b.target || null, b.kind, b.body.slice(0, b.kind === 'chat' ? 2000 : 50000), now).run();
        return json({ ok: true });
    }
    const members = await db.prepare('SELECT id,name FROM members WHERE room=?').bind(room).all();
    const events = await db.prepare('SELECT * FROM events WHERE room=? AND id>? AND (target IS NULL OR target=?) ORDER BY id LIMIT 200').bind(room, Number(b.after) || 0, b.id).all();
    return json({ members: members.results, events: events.results });
}
