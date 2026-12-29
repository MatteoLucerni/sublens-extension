const { test, expect, PLATFORMS } = require("../helpers/fixtures");

const LONG_RESULT = [
  [["translated", "Hello"]],
  Array.from({ length: 12 }, (_, i) => [`type ${i}`, ["first meaning", "second meaning", "third meaning", "fourth meaning"]]),
  "en"
];

async function showLine(player, ...lines) {
  await player.show(...lines);
  await expect(player.overlays.first()).toBeVisible();
}

test("a long popup fits a small window and scrolls to its end", async ({ openPlayer, translate }) => {
  translate.respond = (route) => route.fulfill({ json: LONG_RESULT });
  const player = await openPlayer("youtube");
  await player.page.setViewportSize({ width: 1280, height: 400 });
  await player.page.evaluate(() => {
    for (const el of [document.querySelector(".player"), fake.video()]) {
      el.style.width = "640px";
      el.style.height = "360px";
    }
  });
  await showLine(player, "Hello there");
  await player.words.first().click();
  await expect(player.popup.locator(".nse-entry")).toHaveCount(12);
  const box = await player.popup.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(8);
  expect(box.y + box.height).toBeLessThanOrEqual(392);
  await player.popup.hover();
  await player.page.mouse.wheel(0, 2000);
  await expect(player.popup.locator(".nse-entry").last()).toBeInViewport({ ratio: 1 });
});

async function trackAudio(player) {
  const session = await player.page.context().newCDPSession(player.page);
  const contexts = [];
  session.on("Runtime.executionContextCreated", ({ context }) => contexts.push(context));
  await session.send("Runtime.enable");
  const isolated = contexts.find((context) => context.origin.startsWith("chrome-extension://"));
  const run = async (expression) => {
    const { result } = await session.send("Runtime.evaluate", { expression, contextId: isolated.id, returnByValue: true });
    return result.value;
  };
  await run(`
    globalThis.audioLog = [];
    globalThis.Audio = class {
      play() { audioLog.push("play"); return Promise.resolve(); }
      pause() { audioLog.push("pause"); }
    };
  `);
  return () => run("audioLog");
}

test("the pronunciation is dropped when the popup closes before the audio arrives", async ({ openPlayer, context }) => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  let requested = false;
  await context.route(/translate\.google\.com/, async (route) => {
    requested = true;
    await held;
    await route.fulfill({ contentType: "audio/mpeg", body: "audio" });
  });
  const player = await openPlayer("youtube");
  const audioLog = await trackAudio(player);
  await showLine(player, "Hello there");
  await player.words.first().click();
  await expect.poll(() => requested).toBe(true);
  await player.page.keyboard.press("Escape");
  await expect(player.popup).toHaveCount(0);
  release();
  await player.page.waitForTimeout(500);
  expect(await audioLog()).toEqual([]);
});

test("closing the popup stops the pronunciation that is playing", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  const audioLog = await trackAudio(player);
  await showLine(player, "Hello there");
  await player.words.first().click();
  await expect.poll(audioLog).toEqual(["play"]);
  await player.page.keyboard.press("Escape");
  await expect.poll(audioLog).toEqual(["play", "pause"]);
});

const QUOTES = [
  ["'Hello'", ["Hello"]],
  ["He said 'good morning.' Then left", ["He", "said", "good", "morning", "Then", "left"]],
  ["\u2018Hello there\u2019", ["Hello", "there"]],
  ["'...wait here'", ["wait", "here"]],
  ["Don't, un po' goin' l\u2019amico", ["Don't", "un", "po'", "goin'", "l\u2019amico"]],
  ["Tell 'em", ["Tell", "'em"]]
];

test("quotes around words are not part of the lookup, apostrophes are", async ({ openPlayer, translate }) => {
  const player = await openPlayer("netflix");
  for (const [text, expected] of QUOTES) {
    await showLine(player, text);
    await expect(player.overlays).toHaveText([text]);
    expect(await player.words.evaluateAll((words) => words.map((word) => word.dataset.word))).toEqual(expected);
  }
  await showLine(player, "'Hello'");
  await player.words.first().click();
  await expect(player.popup.locator(".nse-translation")).toHaveText("translated Hello");
  expect(translate.calls[0].searchParams.get("q")).toBe("Hello");
});

for (const platform of PLATFORMS) {
  test(`${platform}: right-to-left subtitles keep the native direction`, async ({ openPlayer }) => {
    const player = await openPlayer(platform);
    await player.page.addStyleTag({ content: ".captions { direction: rtl; }" });
    await showLine(player, "- مرحبا بالعالم");
    await expect(player.overlays).toHaveCSS("direction", "rtl");
    const sides = await player.page.evaluate(() => {
      const overlay = document.querySelector(".nse-overlay");
      const range = document.createRange();
      range.setStart(overlay.firstChild, 0);
      range.setEnd(overlay.firstChild, 1);
      return { dash: range.getBoundingClientRect().left, word: overlay.querySelector(".nse-word").getBoundingClientRect().right };
    });
    expect(sides.dash).toBeGreaterThanOrEqual(sides.word);
    await player.clear();
    await expect(player.overlays).toHaveCount(0);
  });

  test(`${platform}: vertical subtitles stay native`, async ({ openPlayer }) => {
    const player = await openPlayer(platform);
    const native = player.page.locator(`${player.config.nativeLine}, .ytp-caption-segment`).last();
    await showLine(player, "Hello there");
    await expect(native).toHaveCSS("visibility", "hidden");
    const style = await player.page.addStyleTag({ content: ".captions { writing-mode: vertical-rl; }" });
    await player.show("こんにちは世界");
    await expect(player.overlays).toHaveCount(0);
    await expect(native).toHaveCSS("visibility", "visible");
    await style.evaluate((el) => el.remove());
    await player.show("Hello again");
    await expect(player.words).toHaveText(["Hello", "again"]);
    await expect(native).toHaveCSS("visibility", "hidden");
  });
}
