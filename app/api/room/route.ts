import { getPool, DatabaseSetupError } from '@/lib/database';
import { handleRoom } from '@/lib/room-service';
import { readInput, RequestError } from '@/lib/request-guards';
import { consumeLimit, requestKey } from '@/lib/rate-limit';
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
  let client;
  try {
    const input = await readInput(request);
    client = await getPool().connect();
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '8s'");
    const admission = input.action === 'create' || input.action === 'join';
    if (!await consumeLimit(client, `${admission ? 'admission' : 'room'}:${requestKey(request)}`, admission ? 30 : 1200)) {
      await client.query('COMMIT');
      return Response.json({ error: 'Muitas solicitações. Aguarde um minuto.', code: 'RATE_LIMITED' }, { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' } });
    }
    if (input.action === 'create') await client.query('DELETE FROM yoda_rate_limits WHERE bucket<$1', [Math.floor(Date.now() / 60_000) - 60]);
    const response = await handleRoom(client, input);
    await client.query('COMMIT');
    return json(response.body, response.status);
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (error instanceof RequestError) return json({ error: error.message }, error.status);
    if (error instanceof DatabaseSetupError) return json({ error: 'Configuração pendente: conecte o banco de dados do site.', code: 'DATABASE_NOT_CONFIGURED' }, 503);
    if ((error as { code?: string }).code === '42P01') return json({ error: 'Configuração pendente: inicialize as tabelas do banco de dados.', code: 'DATABASE_NOT_MIGRATED' }, 503);
    console.error('Room request failed:', (error as { code?: string }).code || 'database_error');
    return json({ error: 'Não foi possível conectar à sala. Tente novamente.' }, 503);
  } finally { client?.release(); }
}
