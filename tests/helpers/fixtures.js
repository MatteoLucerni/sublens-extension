const fs = require("fs");
const os = require("os");
const path = require("path");
const { test: base, chromium, expect } = require("@playwright/test");
const { PLATFORM_PAGES } = require("./pages");

const EXTENSION_PATH = path.resolve(__dirname, "../..");

function translateBody(url) {
  const word = url.searchParams.get("q");
  return [[[`translated ${word}`, word]], [["noun", ["first", "second"]]], "en"];
}

const test = base.extend({
  translate: async ({}, use) => {
    await use({ calls: [], ttsCalls: [], respond: null });
  },
  context: async ({ translate }, use) => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "sublens-test-"));
    const context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      viewport: { width: 1280, height: 720 },
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
        "--autoplay-policy=no-user-gesture-required",
        "--host-resolver-rules=MAP * ~NOTFOUND",
        "--mute-audio"
      ]
    });
    await context.route(/^https?:/, async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === "translate.googleapis.com") {
        translate.calls.push(url);
        if (translate.respond) return translate.respond(route, url);
        return route.fulfill({ json: translateBody(url) });
      }
      if (url.hostname === "translate.google.com") {
        translate.ttsCalls.push(url);
        return route.fulfill({ contentType: "audio/mpeg", body: "audio" });
      }
      const match = Object.values(PLATFORM_PAGES).find((entry) => new URL(entry.url).hostname === url.hostname);
      if (match && route.request().resourceType() === "document") {
        return route.fulfill({ contentType: "text/html", body: match.html });
      }
      return route.abort();
    });
    await use(context);
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  },
  worker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await worker.evaluate(() => chrome.storage.sync.set({ onboardingCompleted: true }));
    await use(worker);
  },
  setSettings: async ({ worker }, use) => {
    await use((values) => worker.evaluate((settings) => chrome.storage.sync.set(settings), values));
  },
  openPlayer: async ({ context, worker }, use) => {
    await use(async (platform, url) => {
      const config = PLATFORM_PAGES[platform];
      const page = await context.newPage();
      await page.goto(url ?? config.url);
      await page.evaluate(() => fake.loadMedia());
      return createPlayer(page, config);
    });
  }
});

function createPlayer(page, config) {
  return {
    page,
    config,
    words: page.locator(".nse-overlay .nse-word"),
    overlays: page.locator(".nse-overlay"),
    popup: page.locator("#nse-popup"),
    backButton: page.locator(".nse-back-btn"),
    show: (...lines) => page.evaluate((value) => fake.show(value), lines),
    clear: () => page.evaluate(() => fake.clear()),
    playCues: (cues) => page.evaluate((value) => fake.playCues(value), cues),
    rewriteLines: () => page.evaluate(() => { fake.rewriteLines = true; }),
    setRedrawDelay: (seconds) => page.evaluate((value) => { fake.redrawDelay = value; }, seconds),
    setCaptionDelay: (seconds) => page.evaluate((value) => { fake.captionDelay = value; }, seconds),
    play: () => page.evaluate(() => fake.video().play()),
    pause: () => page.evaluate(() => fake.video().pause()),
    seek: (time) => page.evaluate((value) => { fake.video().currentTime = value; }, time),
    time: () => page.evaluate(() => fake.video().currentTime),
    paused: () => page.evaluate(() => fake.video().paused),
    setCaptions: (on) => page.evaluate((value) => fake.setCaptions(value), on),
    async playUntil(time) {
      await page.waitForFunction((value) => fake.video().currentTime >= value, time);
    }
  };
}

module.exports = { test, expect, PLATFORMS: Object.keys(PLATFORM_PAGES), PLATFORM_PAGES };
