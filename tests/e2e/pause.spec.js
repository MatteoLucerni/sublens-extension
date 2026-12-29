const { test, expect, PLATFORMS } = require("../helpers/fixtures");

const AWAY = [1200, 700];

async function playLine(openPlayer, platform = "youtube") {
  const player = await openPlayer(platform);
  await player.page.mouse.move(...AWAY);
  await player.play();
  await player.playUntil(0.3);
  await player.show("Hello there");
  await expect(player.overlays.first()).toBeVisible();
  return player;
}

async function hoverLine(player) {
  await player.words.first().hover();
  await expect.poll(player.paused).toBe(true);
}

for (const platform of PLATFORMS) {
  test.describe(platform, () => {
    test("the video resumes when the subtitle disappears under the pointer", async ({ openPlayer }) => {
      const player = await playLine(openPlayer, platform);
      await hoverLine(player);
      await player.clear();
      await expect(player.overlays).toHaveCount(0);
      await expect.poll(player.paused).toBe(false);
      await player.page.mouse.move(...AWAY);
      await player.page.waitForTimeout(300);
      expect(await player.paused()).toBe(false);
    });

    test("the video resumes after seeking to a point without subtitles while hovering", async ({ openPlayer }) => {
      const player = await playLine(openPlayer, platform);
      await hoverLine(player);
      await player.seek(20);
      await player.clear();
      await expect.poll(player.paused).toBe(false);
      expect(await player.time()).toBeGreaterThanOrEqual(20);
    });

    test("pressing on a word and releasing elsewhere resumes the video", async ({ openPlayer, setSettings }) => {
      const player = await playLine(openPlayer, platform);
      await hoverLine(player);
      await player.page.mouse.down();
      await player.page.mouse.move(...AWAY);
      await player.page.mouse.up();
      await expect.poll(player.paused).toBe(false);

      await setSettings({ autoPauseOnHover: false });
      await player.words.first().hover();
      await player.page.waitForTimeout(300);
      expect(await player.paused()).toBe(false);
      await player.page.mouse.down();
      await expect.poll(player.paused).toBe(true);
      await player.page.mouse.move(...AWAY);
      await player.page.mouse.up();
      await expect.poll(player.paused).toBe(false);
    });

    test("a video resumed then paused by the user while hovering stays paused", async ({ openPlayer }) => {
      const player = await playLine(openPlayer, platform);
      await hoverLine(player);
      await player.play();
      await player.page.waitForTimeout(900);
      await player.pause();
      await player.page.mouse.move(...AWAY);
      await player.page.waitForTimeout(500);
      expect(await player.paused()).toBe(true);
      await player.words.first().hover();
      await player.page.mouse.move(...AWAY);
      await player.page.waitForTimeout(500);
      expect(await player.paused()).toBe(true);
    });
  });
}

test("the video resumes when the previous subtitle button disappears under the pointer", async ({ openPlayer }) => {
  const player = await playLine(openPlayer);
  await expect(player.backButton).toBeVisible();
  await player.backButton.hover();
  await expect.poll(player.paused).toBe(true);
  await player.clear();
  await expect(player.backButton).toBeHidden();
  await expect.poll(player.paused).toBe(false);
});

test("a video the user paused stays paused when the hovered subtitle disappears", async ({ openPlayer }) => {
  const player = await playLine(openPlayer);
  await player.pause();
  await player.words.first().hover();
  await player.clear();
  await expect(player.overlays).toHaveCount(0);
  await player.page.mouse.move(...AWAY);
  await player.page.waitForTimeout(500);
  expect(await player.paused()).toBe(true);
});

test("an open popup keeps the video paused when its subtitle is replaced", async ({ openPlayer }) => {
  const player = await playLine(openPlayer, "netflix");
  await player.words.first().click();
  await expect(player.popup.locator(".nse-translation")).toBeVisible();
  await player.show("Another line");
  await expect(player.words.first()).toHaveText("Another");
  await player.page.waitForTimeout(500);
  expect(await player.paused()).toBe(true);
  await player.page.mouse.move(...AWAY);
  await player.page.keyboard.press("Escape");
  await expect.poll(player.paused).toBe(false);
});

test("a subtitle that replaces the hovered one keeps the video paused until the pointer leaves", async ({ openPlayer }) => {
  const player = await playLine(openPlayer, "netflix");
  await hoverLine(player);
  await player.show("Hello again");
  await expect(player.words.nth(1)).toHaveText("again");
  await player.page.waitForTimeout(500);
  expect(await player.paused()).toBe(true);
  await player.page.mouse.move(...AWAY);
  await expect.poll(player.paused).toBe(false);
});

test("a page change under a hovered subtitle does not start playback", async ({ openPlayer }) => {
  const player = await playLine(openPlayer);
  await hoverLine(player);
  await player.page.evaluate(() => {
    history.pushState({}, "", "/");
    window.dispatchEvent(new Event("yt-navigate-finish"));
    fake.clear();
  });
  await expect(player.overlays).toHaveCount(0);
  await player.page.waitForTimeout(500);
  expect(await player.paused()).toBe(true);
});

test("a video paused by the user after the hovered subtitle ended is not resumed by the next hover", async ({ openPlayer }) => {
  const player = await playLine(openPlayer);
  await hoverLine(player);
  await player.play();
  await player.clear();
  await expect(player.overlays).toHaveCount(0);
  await player.page.mouse.move(...AWAY);
  await player.page.waitForTimeout(300);
  await player.pause();
  await player.show("Second line");
  await expect(player.overlays.first()).toBeVisible();
  await player.words.first().hover();
  await player.page.mouse.move(...AWAY);
  await player.page.waitForTimeout(500);
  expect(await player.paused()).toBe(true);
});

test("closing the popup before the reply does not block the next resume", async ({ openPlayer, translate }) => {
  const player = await playLine(openPlayer);
  translate.respond = () => new Promise(() => {});
  await player.words.first().click();
  await expect(player.popup).toBeVisible();
  await player.page.mouse.move(...AWAY);
  await player.page.keyboard.press("Escape");
  await expect.poll(player.paused).toBe(false);
  await hoverLine(player);
  await player.page.mouse.move(...AWAY);
  await expect.poll(player.paused).toBe(false);
});
