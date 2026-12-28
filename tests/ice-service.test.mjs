import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { handleRoom, ROOM_LEASE_MS } from "../lib/room-service.ts";
import { issueIceServers } from "../lib/ice-service.ts";

test("TURN issuance requires the active token and room, and expires after one hour", async () => {
  const db = new PGlite();
  const turn = {
    urls: "turn:relay.example:3478, https://invalid.example",
    secret: "test-only-secret",
  };
  try {
    await db.exec(
      await readFile(
        new URL("../db/migrations/001_rooms.sql", import.meta.url),
        "utf8",
      ),
    );
    const a = (
      await db.transaction((tx) => handleRoom(tx, { action: "create" }, 100000))
    ).body;
    const b = (
      await db.transaction((tx) => handleRoom(tx, { action: "create" }, 100000))
    ).body;
    assert.equal(await issueIceServers(db, {}, turn, 100000), null);
    assert.equal(
      await issueIceServers(db, { ...a, token: b.token }, turn, 100000),
      null,
    );
    assert.equal(
      await issueIceServers(db, { ...a, room: b.room }, turn, 100000),
      null,
    );
    assert.equal(
      await issueIceServers(db, a, turn, 100000 + ROOM_LEASE_MS + 1),
      null,
    );
    const config = await issueIceServers(db, a, turn, 100000);
    assert.equal(config.expiresAt, 3700000);
    assert.deepEqual(config.iceServers[1].urls, ["turn:relay.example:3478"]);
    assert.equal(config.iceServers[1].username, `3700:${a.id}`);
    assert.equal(typeof config.iceServers[1].credential, "string");
    assert.equal(JSON.stringify(config).includes(turn.secret), false);
    assert.equal(
      (await issueIceServers(db, a, {}, 100000)).iceServers.length,
      1,
    );
    await db.transaction((tx) =>
      handleRoom(tx, { ...a, action: "leave" }, 100000),
    );
    assert.equal(await issueIceServers(db, a, turn, 100000), null);
  } finally {
    await db.close();
  }
});
