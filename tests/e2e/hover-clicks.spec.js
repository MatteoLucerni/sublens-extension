const { test, expect, PLATFORMS } = require("../helpers/fixtures");

const AWAY = [1200, 700];
const PRESS_EVENTS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"];

async function playLine(openPlayer, platform = "youtube", text = "Hello there") {
  const player = await openPlayer(platform);
  await player.page.mouse.move(...AWAY);
  await player.play();
  await player.playUntil(0.3);
  await player.show(text);
  await expect(player.overlays.first()).toBeVisible();
  return player;
}

async function wordCenter(player, index = 0) {
  const box = await player.words.nth(index).boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
}

async function isHovered(player) {
  return player.overlays.first().evaluate((overlay) => overlay.dataset.hovered === "true");
}

for (const platform of PLATFORMS) {
  test.describe(platform, () => {
    test("a new line under a resting pointer does not pause until the pointer moves", async ({ openPlayer }) => {
      const player = await playLine(openPlayer, platform);
      const [x, y] = await wordCenter(player);
      await player.clear();
      await expect(player.overlays).toHaveCount(0);
      await player.page.mouse.move(x, y);
      await player.show("Hello again");
      await expect.poll(() => isHovered(player)).toBe(true);
      await player.page.waitForTimeout(500);
      expect(await player.paused()).toBe(false);
      await player.page.mouse.move(x + 1, y);
      await player.page.waitForTimeout(200);
      expect(await player.paused()).toBe(false);
      await player.page.mouse.move(x + 8, y);
      await expect.poll(player.paused).toBe(true);
      await player.page.mouse.move(...AWAY);
      await expect.poll(player.paused).toBe(false);
    });

    test("a replay keeps playing when its line is drawn again under a resting pointer", async ({ openPlayer }) => {
      const player = await openPlayer(platform);
      await player.page.mouse.move(...AWAY);
      await player.playCues([
        { start: 0.5, end: 2, text: "first line" },
        { start: 2, end: 6, text: "second line" }
      ]);
      await player.play();
      await player.playUntil(2.8);
      await expect(player.words.first()).toHaveText("second");
      await player.words.first().hover();
      await expect.poll(player.paused).toBe(true);
      await player.setCaptionDelay(0.2);
      await player.page.keyboard.press("ArrowLeft");
      await player.page.keyboard.press("ArrowLeft");
      await expect.poll(player.time).toBeLessThan(1.4);
      await player.playUntil(1.6);
      await expect.poll(player.paused).toBe(true);
      expect(await player.time()).toBeGreaterThan(1.6);
    });

    test("a replay started from the button keeps playing under the resting pointer", async ({ openPlayer }) => {
      const player = await openPlayer(platform);
      await player.page.mouse.move(...AWAY);
      await player.playCues([
        { start: 0.5, end: 1.5, text: "first line" },
        { start: 1.5, end: 4, text: "second line" }
      ]);
      await player.play();
      await player.playUntil(2.8);
      await player.setCaptionDelay(0.3);
      await player.backButton.click();
      await expect.poll(player.time).toBeLessThan(2.4);
      await expect(player.words.first()).toHaveText("second");
      await expect(player.backButton).toBeVisible();
      await player.playUntil(3.6);
      await expect.poll(player.paused).toBe(true);
    });

    test("presses that start on a subtitle never reach the fullscreen player", async ({ openPlayer }) => {
      const player = await playLine(openPlayer, platform);
      await player.page.evaluate(async (types) => {
        const root = document.querySelector(".player");
        await root.requestFullscreen();
        window.reached = [];
        for (const type of types) root.addEventListener(type, () => reached.push(type));
      }, PRESS_EVENTS);
      const reached = () => player.page.evaluate(() => reached.splice(0));
      await expect
        .poll(() => player.page.evaluate(() => !!document.fullscreenElement?.querySelector(".nse-overlay")))
        .toBe(true);
      await player.page.waitForTimeout(1200);

      await player.words.first().dblclick();
      await expect(player.popup.locator(".nse-translation")).toBeVisible();
      expect(await reached()).toEqual([]);
      await player.page.keyboard.press("Escape");
      await expect(player.popup).toHaveCount(0);

      const first = await player.words.nth(0).boundingBox();
      const second = await player.words.nth(1).boundingBox();
      await player.page.mouse.click((first.x + first.width + second.x) / 2, first.y + first.height / 2);
      expect(await reached()).toEqual([]);

      await player.words.first().hover();
      await player.page.mouse.down();
      await player.page.mouse.move(first.x, first.y - 150);
      await player.page.mouse.up();
      expect(await reached()).toEqual([]);
      await expect.poll(player.paused).toBe(false);

      await player.page.mouse.down();
      await player.words.first().hover();
      await player.page.mouse.up();
      expect(await reached()).toEqual(expect.arrayContaining(["pointerdown", "mousedown", "pointerup", "mouseup"]));

      await player.page.mouse.click(first.x, first.y - 150);
      expect(await reached()).toEqual(["pointerdown", "mousedown", "pointerup", "mouseup", "click"]);
    });

    test("subtitles stay blurred while paused when reveal on pause is off", async ({ openPlayer, setSettings }) => {
      await setSettings({ subtitleBlurEnabled: true, autoRemoveBlurOnPause: false });
      const player = await openPlayer(platform);
      await player.page.mouse.move(...AWAY);
      await player.show("Hello there");
      await expect(player.overlays.first()).toBeVisible();
      await expect(player.overlays.first()).not.toHaveClass(/revealed/);
      await player.words.first().hover();
      await expect(player.overlays.first()).toHaveClass(/revealed/);
      await player.page.mouse.move(...AWAY);
      await expect(player.overlays.first()).not.toHaveClass(/revealed/);
      await player.words.first().click();
      await expect(player.popup).toBeVisible();
      await player.page.mouse.move(...AWAY);
      await expect(player.overlays.first()).toHaveClass(/revealed/);
      await player.page.keyboard.press("Escape");
      await expect(player.overlays.first()).not.toHaveClass(/revealed/);
    });
  });
}

test("youtube: a word can be clicked while its caption is growing", async ({ openPlayer, translate }) => {
  const player = await playLine(openPlayer, "youtube", "one two");
  await player.words.first().hover();
  await player.page.evaluate(() => {
    document.querySelector(".ytp-caption-segment").textContent = "one two three";
  });
  await player.page.mouse.down();
  await player.page.evaluate(() => {
    document.querySelector(".ytp-caption-segment").textContent = "one two three four";
  });
  await player.page.waitForTimeout(400);
  await player.page.mouse.up();
  await expect(player.popup.locator(".nse-translation")).toHaveText("translated one");
  await expect(player.words).toHaveText(["one", "two", "three", "four"]);
  expect(translate.calls).toHaveLength(1);
});

for (const [name, path, resumes] of [["another video", "/watch?v=other", true], ["the home page", "/", false]]) {
  test(`youtube: the popup closes when ${name} opens`, async ({ openPlayer }) => {
    const player = await playLine(openPlayer);
    await player.words.first().click();
    await expect(player.popup.locator(".nse-translation")).toBeVisible();
    await player.page.evaluate((url) => {
      history.pushState({}, "", url);
      fake.clear();
      window.dispatchEvent(new Event("yt-navigate-finish"));
    }, path);
    await expect(player.popup).toHaveCount(0);
    await expect(player.overlays).toHaveCount(0);
    await player.page.waitForTimeout(500);
    expect(await player.paused()).toBe(!resumes);
  });
}
