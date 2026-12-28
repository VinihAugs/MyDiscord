import { createHash } from "node:crypto";
import type { QueryClient } from "./room-service";

/** Atomic across function instances. Call in the request transaction and commit denials. */
export async function consumeLimit(
  db: QueryClient,
  key: string,
  limit: number,
  now = Date.now(),
) {
  const bucket = Math.floor(now / 60_000);
  const result = await db.query<{ hits: number }>(
    `INSERT INTO yoda_rate_limits(key,bucket,hits) VALUES($1,$2,1)
    ON CONFLICT(key) DO UPDATE SET bucket=EXCLUDED.bucket,
      hits=CASE WHEN yoda_rate_limits.bucket=EXCLUDED.bucket THEN yoda_rate_limits.hits+1 ELSE 1 END
    RETURNING hits`,
    [key, bucket],
  );
  return result.rows[0].hits <= limit;
}

export function requestKey(request: Request) {
  // Only a platform-owned header is trusted. Other deployments share a global bucket.
  const address = process.env.VERCEL
    ? request.headers.get("x-vercel-forwarded-for")
    : null;
  return createHash("sha256")
    .update(address || "shared-deployment")
    .digest("hex");
}
