import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { consumeLimit, requestKey } from "../lib/rate-limit.ts";

test("shared SQL limits deny excess requests and reset the next minute", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      await readFile(
        new URL("../db/migrations/001_rooms.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL("../db/migrations/002_rate_limits.sql", import.meta.url),
        "utf8",
      ),
    );
    const results = await Promise.all(
      Array.from({ length: 5 }, () => consumeLimit(db, "test", 3, 100_000)),
    );
    assert.equal(results.filter(Boolean).length, 3);
    assert.equal(await consumeLimit(db, "other", 3, 100_000), true);
    assert.equal(await consumeLimit(db, "test", 3, 180_000), true);
  } finally {
    await db.close();
  }
});
test("untrusted forwarding headers cannot select a fresh rate bucket", () => {
  const previous = process.env.VERCEL;
  delete process.env.VERCEL;
  try {
    assert.equal(
      requestKey(
        new Request("https://example.com", {
          headers: { "x-forwarded-for": "1.2.3.4" },
        }),
      ),
      requestKey(new Request("https://example.com")),
    );
  } finally {
    if (previous !== undefined) process.env.VERCEL = previous;
  }
});
