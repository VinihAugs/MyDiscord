import {checkLanguage, checkConnected, checkShare, inspect} from "./midnight.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { PGlite } from "@electric-sql/pglite";
import { handleRoom } from "../lib/room-service.ts";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const repo = fileURLToPath(new URL("../", import.meta.url));
const baseURL = process.env.TEST_BASE_URL || "http://localhost:3000";
const db = new PGlite();
await db.exec(await readFile(repo + "/db/migrations/001_rooms.sql", "utf8"));
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
  headless: true,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  permissions: ["microphone", "camera"],
});
const errors = [];
const results = {
  browser: browser.version(),
  backend:
    "PGlite with intercepted HTTP; ICE configuration without external servers",
  media: "Chromium synthetic devices",
};
await context.addInitScript(() => {
  window.testStreams = [];
  window.testContexts = [];
  const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async constraints => {
    const stream = await capture(constraints);
    window.testStreams.push(stream);
    return stream;
  };
  const OriginalContext = window.AudioContext;
  window.AudioContext = class extends OriginalContext {
    constructor(options) { super(options); window.testContexts.push(this); }
  };
  const Original = window.RTCPeerConnection;
  window.testPeers = [];
  window.RTCPeerConnection = class extends Original {
    constructor(config) {
      super(config);
      window.testPeers.push(this);
    }
  };
});
await context.route("**/api/room", async (route) => {
  const input = route.request().postDataJSON();
  const result = await db.transaction((tx) =>
    handleRoom({ query: (sql, values) => tx.query(sql, values) }, input),
  );
  await route.fulfill({ status: result.status, json: result.body });
});
await context.route("**/api/ice", (route) =>
  route.fulfill({ json: { iceServers: [] } }),
);
try {
  const http = context.request;
  assert.equal((await http.get(baseURL + '/api/ice')).status(), 405);
  assert.equal((await http.post(baseURL + '/api/ice', { data: {} })).status(), 401);
  assert.equal((await http.post(baseURL + '/api/room', { data: '{' })).status(), 400);
  assert.equal((await http.post(baseURL + '/api/room', { data: {}, headers: { origin: 'https://other.example' } })).status(), 403);
  assert.equal((await http.post(baseURL + '/api/room', { data: 'a'.repeat(70_001) })).status(), 413);
  assert.equal((await http.get(baseURL)).headers()['x-content-type-options'], 'nosniff');
  results.httpGuards = true;
  const a = await context.newPage();
  a.on("pageerror", (error) => errors.push(error.message));
  await a.goto(baseURL);
  await checkLanguage(a);
  await a.getByRole("button", { name: "Entrar na sala", exact: true }).click();
  await a.getByRole("textbox", { name: "Seu nome" }).fill("Alice");
  await inspect(a,"lobby");
  assert.equal(await a.evaluate(()=>window.testStreams.length),0);
  await a.keyboard.press("Escape");
  assert.equal(await a.evaluate(()=>document.activeElement.textContent.trim()),"Entrar na sala");
  results.lobbyEscape = (await a.getByRole("dialog").count()) === 0;
  await a.getByRole("button", { name: "Entrar na sala", exact: true }).click();
  await a.getByRole("textbox", { name: "Seu nome" }).fill("Alice");
  await a.getByRole("button", { name: "Criar e entrar" }).click();
  await a
    .getByRole("button", { name: "Ligar microfone", exact: true })
    .waitFor();
  const b = await context.newPage();
  b.on("pageerror", (error) => errors.push(error.message));
  await b.goto(a.url());
  await b.getByRole("textbox", { name: "Seu nome" }).fill("Bob");
  await b.getByRole("button", { name: "Entrar pelo convite" }).click();
  await b
    .getByRole("button", { name: "Ligar microfone", exact: true })
    .waitFor();
  await a
    .getByRole("textbox", { name: "Mensagem", exact: true })
    .fill("Browser smoke test");
  await a.getByRole("button", { name: "Enviar mensagem" }).click();
  await b.getByText("Browser smoke test", { exact: true }).waitFor();
  results.chat = true;
  await Promise.all([
    a.getByRole("button", { name: "Ligar microfone", exact: true }).click(),
    b.getByRole("button", { name: "Ligar microfone", exact: true }).click(),
  ]);
  await a.waitForFunction(
    () => window.testPeers.some((pc) => pc.connectionState === "connected"),
    {},
    { timeout: 20000 },
  );
  await b.waitForFunction(
    () => window.testPeers.some((pc) => pc.connectionState === "connected"),
    {},
    { timeout: 20000 },
  );
  results.mediaConnected = true;
  await b.waitForFunction(async () => {
    for (const pc of window.testPeers) {
      const stats = await pc.getStats();
      if ([...stats.values()].some(report => report.type === 'inbound-rtp' && report.kind === 'audio' && report.bytesReceived > 0)) return true;
    }
    return false;
  }, {}, { timeout: 20_000 });
  results.receivedAudio = true;
  await a.getByRole("button", { name: "Ligar webcam", exact: true }).click();
  await b
    .waitForFunction(
      () =>
        Array.from(document.querySelectorAll("video")).some(
          (v) => v.videoWidth > 0,
        ),
      {},
      { timeout: 20000 },
    )
    .catch(async (error) => {
      for (const page of [a, b])
        console.log(
          await page.evaluate(() => ({
            alerts: Array.from(document.querySelectorAll("[role=alert]")).map(
              (e) => e.textContent,
            ),
            videos: Array.from(document.querySelectorAll("video")).map((v) => ({
              width: v.videoWidth,
              tracks: v.srcObject
                ?.getTracks()
                .map((t) => ({
                  kind: t.kind,
                  muted: t.muted,
                  ready: t.readyState,
                })),
            })),
            pcs: window.testPeers.map((p) => ({
              state: p.connectionState,
              signaling: p.signalingState,
              senders: p.getSenders().map((s) => s.track?.kind),
              receivers: p
                .getReceivers()
                .map((r) => ({
                  kind: r.track.kind,
                  muted: r.track.muted,
                  ready: r.track.readyState,
                })),
            })),
          })),
        );
      throw error;
    });
  results.remoteVideo = true;
  await checkConnected(a);
  results.responsiveSession = true;
  await checkShare(a);
  results.syntheticShare = true;
  await a
    .getByRole("button", { name: "Configurações de voz e câmera" })
    .click();
  await inspect(a,"settings");
  results.settingsAxe = (
    await new AxeBuilder({ page: a }).analyze()
  ).violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.map((n) => n.target),
  }));
  await a.keyboard.press("Escape");
  assert.equal(await a.evaluate(()=>document.activeElement.matches(".settings-trigger")),true);
  results.roomAxe = (
    await new AxeBuilder({ page: a }).analyze()
  ).violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.map((n) => n.target),
  }));
  await mkdir(repo + "/docs/screenshots", { recursive: true });
  await a.getByRole("button", { name: "Desligar webcam", exact: true }).click();
  await a.screenshot({
    path: repo + "/docs/screenshots/room.png",
    fullPage: true,
  });
  await a.getByRole("button", { name: "Sair da sala", exact: true }).click();
  results.closed = await a.evaluate(() =>
    window.testPeers.every((pc) => pc.connectionState === "closed"),
  );
  await a.waitForFunction(() => window.testContexts.every(context => context.state === 'closed') && window.testStreams.every(stream => stream.getTracks().every(track => track.readyState === 'ended')));
  results.captureReleased = true;
  await b.getByRole("button", { name: "Sair da sala", exact: true }).click();
  const mobile = await context.newPage();
  await mobile.setViewportSize({ width: 360, height: 800 });
  await mobile.goto(baseURL);
  results.mobileOverflow = await mobile.evaluate(
    () => document.documentElement.scrollWidth > innerWidth,
  );
  results.landingAxe = (
    await new AxeBuilder({ page: mobile }).analyze()
  ).violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.map((n) => n.target),
  }));
  await mobile.screenshot({
    path: repo + "/docs/screenshots/landing-mobile.png",
    fullPage: true,
  });
} finally {
  results.pageErrors = errors;
  await writeFile(
    repo + "/docs/browser-validation.json",
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
  await db.close();
}

assert.equal(results.lobbyEscape, true);
assert.equal(results.chat, true);
assert.equal(results.mediaConnected, true);
assert.equal(results.remoteVideo, true);
assert.equal(results.closed, true);
assert.equal(results.receivedAudio, true);
assert.equal(results.captureReleased, true);
assert.equal(results.mobileOverflow, false);
assert.deepEqual(results.pageErrors, []);
assert.deepEqual(results.settingsAxe, []);
assert.deepEqual(results.roomAxe, []);
assert.deepEqual(results.landingAxe, []);
