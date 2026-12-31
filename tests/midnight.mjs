import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const output = fileURLToPath(new URL("../docs/redesign/", import.meta.url));

export async function inspect(page, screen) {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const overflow = await page.evaluate(() => {
      const selectors = [
        "html",
        ".lobby-card",
        ".settings-modal",
        ".room-header",
        ".control-dock",
        ".chat-panel",
        ".landing",
      ];
      return selectors.filter((selector) => {
        const element = document.querySelector(selector);
        return element && element.scrollWidth > element.clientWidth + 1;
      });
    });
    assert.deepEqual(overflow, [], screen + " overflow at " + width);
    if (width === 1440 || width === 390) {
      await page.screenshot({
        path: output + screen + (width === 390 ? "-mobile" : "-desktop") + ".png",
        fullPage: screen === "landing",
        animations: "disabled",
      });
    }
  }
}

export async function checkLanguage(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const language = page.getByRole("button", { name: "EN · English" });
  await language.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Enter room" }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: "I have an invite" }).click();
  await page
    .getByRole("textbox", { name: "Paste invitation link" })
    .fill("https://example.invalid/?room=fake");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Invalid invitation.").waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  await page.getByRole("button", { name: "Português brasileiro" }).click();
  await page.getByRole("button", { name: "Tenho um convite" }).click();
  await inspect(page, "landing");
}

export async function checkConnected(page) {
  const control = page.getByRole("button", { name: "Desligar microfone", exact: true });
  assert.equal(await control.getAttribute("aria-pressed"), "true");
  await page.evaluate(() => {
    window.connectedPeer = window.testPeers.find((pc) => pc.connectionState === "connected");
  });
  await page.getByRole("button", { name: "Silenciar todo áudio recebido" }).click();
  await page.getByRole("button", { name: "Ativar áudio recebido", exact: true }).first().click();
  await page.getByRole("button", { name: "EN · English", exact: true }).click();
  await page.getByRole("button", { name: "Turn off microphone" }).waitFor();
  await page.getByRole("button", { name: "Português brasileiro" }).click();
  await inspect(page, "room");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Abrir chat" }).click();
  await page.locator(".messages").getByText("Browser smoke test").waitFor();
  await inspect(page, "chat");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Fechar chat" }).click();
  assert.equal(await page.evaluate(() => document.activeElement.matches(".mobile-chat")), true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  assert.equal(
    await page.evaluate(
      () =>
        window.connectedPeer?.connectionState === "connected" &&
        window.connectedPeer
          .getSenders()
          .some((s) => s.track?.kind === "audio" && s.track.readyState === "live"),
    ),
    true,
  );
}
export async function checkShare(page) {
  // Cover the browser cancellation path and a successful video-only share.
  await page.evaluate(() => {
    let cancelled = true;
    navigator.mediaDevices.getDisplayMedia = async () => {
      if (cancelled) {
        cancelled = false;
        throw new DOMException("cancelled", "NotAllowedError");
      }
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext("2d");
      const stream = canvas.captureStream(10);
      ctx.fillStyle = "#45346c";
      ctx.fillRect(0, 0, 640, 360);
      window.testStreams.push(stream);
      return stream;
    };
  });
  const share = page.getByRole("button", { name: "Compartilhar tela", exact: true });
  await share.click();
  await page
    .getByRole("alert")
    .getByText(/Compartilhamento cancelado/)
    .waitFor();
  await page.getByRole("button", { name: "Fechar aviso" }).click();
  await share.click();
  await page.locator(".participants-grid.compact").waitFor();
  await page.getByRole("button", { name: "Parar compartilhamento" }).click();
  await page.locator(".participants-grid.compact").waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => window.testStreams.at(-1).getVideoTracks()[0].readyState), "ended");
}
