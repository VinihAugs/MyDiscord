import { getPool } from "@/lib/database";
import { issueIceServers } from "@/lib/ice-service";
import { readInput, RequestError } from "@/lib/request-guards";
import { consumeLimit, requestKey } from "@/lib/rate-limit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  let client;
  try {
    const input = await readInput(request, 1024);
    const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
    if (
      ![input.room, input.id, input.token].every(
        (value) => typeof value === "string" && uuid.test(value),
      )
    )
      return json({ error: "Sessão inválida." }, 401);
    client = await getPool().connect();
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '8s'");
    const allowed = await consumeLimit(
      client,
      `ice:${requestKey(request)}`,
      60,
    );
    const config = allowed
      ? await issueIceServers(client, input, {
          urls: process.env.TURN_URL,
          secret: process.env.TURN_SECRET,
        })
      : null;
    await client.query("COMMIT");
    if (!allowed) return json({ error: "Muitas solicitações." }, 429);
    if (!config) return json({ error: "Sessão expirada." }, 401);
    return json(config);
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    if (error instanceof RequestError)
      return json({ error: error.message }, error.status);
    return json(
      { error: "Não foi possível obter a configuração de mídia." },
      503,
    );
  } finally {
    client?.release();
  }
}
