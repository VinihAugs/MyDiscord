import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const js = ts.transpileModule(
  await readFile(new URL("../lib/request-guards.ts", import.meta.url), "utf8"),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ES2022,
    },
  },
).outputText;
const { readInput } = await import(
  "data:text/javascript;base64," + Buffer.from(js).toString("base64")
);
const request = (body, headers = {}) =>
  new Request("https://example.com/api/room", {
    method: "POST",
    body,
    headers,
  });
test("request guard rejects invalid JSON, arrays and cross-origin requests", async () => {
  for (const body of ["null", "[]", "{"])
    await assert.rejects(readInput(request(body)), { status: 400 });
  await assert.rejects(
    readInput(request("{}", { origin: "https://other.example" })),
    { status: 403 },
  );
  assert.deepEqual(
    await readInput(
      request('{"action":"poll"}', { origin: "https://example.com" }),
    ),
    { action: "poll" },
  );
});
test("request guard bounds bytes, not UTF-16 characters, without Content-Length", async () => {
  await assert.rejects(readInput(request('"' + "é".repeat(10) + '"'), 15), {
    status: 413,
  });
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) {
      controller.enqueue(new Uint8Array(100));
    },
    cancel() {
      cancelled = true;
    },
  });
  await assert.rejects(
    readInput(
      new Request("https://example.com", {
        method: "POST",
        body: stream,
        duplex: "half",
      }),
      50,
    ),
    { status: 413 },
  );
  assert.equal(cancelled, true);
});
