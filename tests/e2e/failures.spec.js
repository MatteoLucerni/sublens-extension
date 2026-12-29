const { test, expect } = require("../helpers/fixtures");

async function openWithLine(openPlayer) {
  const player = await openPlayer("youtube");
  await player.show("Hello there");
  await expect(player.overlays.first()).toBeVisible();
  return player;
}

for (const [name, respond] of [
  ["rate limited", (route) => route.fulfill({ status: 429 })],
  ["offline", (route) => route.abort("internetdisconnected")],
  ["answers with invalid data", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" })]
]) {
  test(`shows an error when Translate is ${name}, then recovers`, async ({ openPlayer, translate }) => {
    const player = await openWithLine(openPlayer);
    translate.respond = respond;
    await player.words.first().click();
    await expect(player.popup.locator(".nse-error")).toHaveText("Translation unavailable");
    translate.respond = null;
    await player.words.nth(1).click();
    await expect(player.popup.locator(".nse-translation")).toHaveText("translated there");
  });
}

test("times out when Translate never answers", async ({ openPlayer, translate }) => {
  const player = await openWithLine(openPlayer);
  translate.respond = () => new Promise(() => {});
  await player.words.first().click();
  await expect(player.popup.locator(".nse-loader")).toBeVisible();
  await expect(player.popup.locator(".nse-error")).toBeVisible({ timeout: 12000 });
});

test("a slow answer never replaces a newer one", async ({ openPlayer, translate }) => {
  const player = await openWithLine(openPlayer);
  translate.respond = async (route, url) => {
    const word = url.searchParams.get("q");
    if (word === "Hello") await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fulfill({ json: [[[`translated ${word}`, word]], null, "en"] });
  };
  await player.words.first().click();
  await player.words.nth(1).click();
  await expect(player.popup.locator(".nse-translation")).toHaveText("translated there");
  await player.page.waitForTimeout(1500);
  await expect(player.popup.locator(".nse-translation")).toHaveText("translated there");
});

test("keeps working after the service worker is terminated", async ({ context, openPlayer, translate, worker }) => {
  const player = await openWithLine(openPlayer);
  await player.words.first().click();
  await expect(player.popup.locator(".nse-translation")).toHaveText("translated Hello");
  await player.page.keyboard.press("Escape");

  const marker = await worker.evaluate(() => (self.testMarker = "alive"));
  expect(marker).toBe("alive");
  const admin = await context.newPage();
  const cdp = await context.newCDPSession(admin);
  await admin.goto(new URL("popup.html", worker.url()).href);
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.stopAllWorkers");
  await admin.close();

  await player.words.first().click();
  await expect(player.popup.locator(".nse-translation")).toHaveText("translated Hello");
  expect(translate.calls).toHaveLength(1);
  expect(await worker.evaluate(() => self.testMarker ?? null)).toBeNull();
  await player.words.nth(1).click();
  await expect(player.popup.locator(".nse-translation")).toHaveText("translated there");
});

test("fails cleanly in tabs left open after the extension reloads", async ({ openPlayer, worker }) => {
  const player = await openWithLine(openPlayer);
  const errors = [];
  player.page.on("pageerror", (error) => errors.push(error.message));
  await worker.evaluate(() => chrome.runtime.reload()).catch(() => {});
  await player.page.waitForTimeout(1500);
  await player.words.first().click();
  await expect(player.popup.locator(".nse-error")).toHaveText("Sublens was updated. Reload the page.");
  expect(errors).toEqual([]);
});
