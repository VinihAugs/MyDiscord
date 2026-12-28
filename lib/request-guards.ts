export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Bound bytes before decoding, including requests without Content-Length. */
export async function readInput(
  request: Request,
  limit = 70_000,
): Promise<Record<string, unknown>> {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      // Next.js may normalize request.url behind a proxy; Host keeps the public deployment host.
      if (
        new URL(origin).host !==
        (request.headers.get("host") || new URL(request.url).host)
      )
        throw new Error();
    } catch {
      throw new RequestError("Origem inválida.", 403);
    }
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError("JSON inválido.", 400);
  let size = 0,
    text = "";
  const decoder = new TextDecoder();
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new RequestError("Solicitação muito grande.", 413);
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new RequestError("JSON inválido.", 400);
  }
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new RequestError("Solicitação inválida.", 400);
  return input as Record<string, unknown>;
}
