import { getPool, DatabaseSetupError } from '@/lib/database';
import { handleRoom } from '@/lib/room-service';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  // Next.js may normalize request.url to localhost behind its server.
  // Host preserves the visitor-facing deployment host, including preview URLs.
  if (origin) {
    try {
      const expectedHost = request.headers.get('host') || new URL(request.url).host;
      if (new URL(origin).host !== expectedHost) return json({ error: 'Origem inválida.' }, 403);
    } catch { return json({ error: 'Origem inválida.' }, 403); }
  }
  const text = await request.text();
  if (text.length > 70_000) return json({ error: 'Solicitação muito grande.' }, 413);
  let input;
  try { input = JSON.parse(text); } catch { return json({ error: 'JSON inválido.' }, 400); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return json({ error: 'Solicitação inválida.' }, 400);
  let client;
  try {
    client = await getPool().connect();
    await client.query('BEGIN');
    const response = await handleRoom(client, input);
    await client.query('COMMIT');
    return json(response.body, response.status);
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (error instanceof DatabaseSetupError) return json({ error: 'Configuração pendente: conecte o banco de dados do site.', code: 'DATABASE_NOT_CONFIGURED' }, 503);
    if ((error as { code?: string }).code === '42P01') return json({ error: 'Configuração pendente: inicialize as tabelas do banco de dados.', code: 'DATABASE_NOT_MIGRATED' }, 503);
    console.error('Room request failed:', (error as { code?: string }).code || 'database_error');
    return json({ error: 'Não foi possível conectar à sala. Tente novamente.' }, 503);
  } finally { client?.release(); }
}
