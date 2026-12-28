import { createHmac } from "node:crypto";
import { ROOM_LEASE_MS, type QueryClient } from "./room-service.ts";

/** Authorize before issuing relay credentials; never return the shared secret. */
export async function issueIceServers(
  db: QueryClient,
  input: Record<string, unknown>,
  turn: { urls?: string; secret?: string },
  now = Date.now(),
) {
  const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (
    ![input.room, input.id, input.token].every(
      (value) => typeof value === "string" && uuid.test(value),
    )
  )
    return null;
  const member = await db.query(
    "SELECT id FROM yoda_members WHERE room=$1 AND id=$2 AND token=$3 AND seen>=$4",
    [input.room, input.id, input.token, now - ROOM_LEASE_MS],
  );
  if (!member.rows.length) return null;
  const iceServers: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
  const expiresAt = now + 3600_000;
  const urls = turn.urls
    ?.split(",")
    .map((url) => url.trim())
    .filter((url) => /^turns?:/.test(url));
  if (urls?.length && turn.secret) {
    const username = `${Math.floor(expiresAt / 1000)}:${input.id}`;
    const credential = createHmac("sha1", turn.secret)
      .update(username)
      .digest("base64");
    iceServers.push({ urls, username, credential });
  }
  return { iceServers, expiresAt };
}
