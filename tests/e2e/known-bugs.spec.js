const { test, expect } = require("../helpers/fixtures");

const AWAY = [1200, 700];

function knownBug(title, body) {
  test(title, async ({ openPlayer, setSettings, translate }) => {
    test.fail(!process.env.SHOW_KNOWN_BUGS);
    await body({ openPlayer, setSettings, translate });
  });
}

async function playLine(openPlayer, platform = "youtube", ...lines) {
  const player = await openPlayer(platform);
  await player.play();
  await player.playUntil(0.3);
  await player.show(...(lines.length > 0 ? lines : ["Hello there"]));
  await expect(player.overlays.first()).toBeVisible();
  return player;
}

knownBug("B01: turning the platform off during a line change leaves no overlay", async ({ openPlayer, setSettings }) => {
  const player = await playLine(openPlayer);
  await player.page.waitForTimeout(500);
  await player.show("Another line");
  await setSettings({ youtubeEnabled: false });
  await player.page.waitForTimeout(600);
  expect(await player.overlays.count()).toBe(0);
});

knownBug("B07: the video resumes when the subtitle disappears under the pointer", async ({ openPlayer }) => {
  const player = await playLine(openPlayer, "netflix");
  await player.words.first().hover();
  await expect.poll(player.paused).toBe(true);
  await player.clear();
  await expect(player.overlays).toHaveCount(0);
  await player.page.mouse.move(...AWAY);
  await player.page.waitForTimeout(500);
  expect(await player.paused()).toBe(false);
});

knownBug("B10: turning the platform off cancels the pause of a replayed line", async ({ openPlayer, setSettings }) => {
  const player = await playLine(openPlayer, "netflix");
  const start = await player.time();
  await player.playUntil(start + 1);
  await player.clear();
  await expect(player.overlays).toHaveCount(0);
  await player.playUntil(start + 1.3);
  await player.show("Second line");
  await expect(player.overlays.first()).toBeVisible();
  await player.page.keyboard.press("ArrowLeft");
  await player.page.keyboard.press("ArrowLeft");
  await expect.poll(player.time).toBeLessThan(start + 0.8);
  await setSettings({ netflixEnabled: false });
  await player.page.waitForTimeout(2500);
  expect(await player.paused()).toBe(false);
});

knownBug("B11: pressing on a word and releasing elsewhere resumes the video", async ({ openPlayer }) => {
  const player = await playLine(openPlayer);
  await player.words.first().hover();
  await player.page.mouse.down();
  await player.page.mouse.move(...AWAY);
  await player.page.mouse.up();
  await player.page.waitForTimeout(500);
  expect(await player.paused()).toBe(false);
});

knownBug("B12: closing the popup before the reply does not block the next resume", async ({ openPlayer, translate }) => {
  const player = await playLine(openPlayer);
  translate.respond = () => new Promise(() => {});
  await player.words.first().click();
  await expect(player.popup).toBeVisible();
  await player.page.mouse.move(...AWAY);
  await player.page.keyboard.press("Escape");
  await expect.poll(player.paused).toBe(false);
  await player.words.first().hover();
  await expect.poll(player.paused).toBe(true);
  await player.page.mouse.move(...AWAY);
  await player.page.waitForTimeout(500);
  expect(await player.paused()).toBe(false);
});

knownBug("B21: a new line stays blurred while paused when reveal on pause is off", async ({ openPlayer, setSettings }) => {
  await setSettings({ subtitleBlurEnabled: true, autoRemoveBlurOnPause: false });
  const player = await openPlayer("youtube");
  await player.page.mouse.move(...AWAY);
  await player.show("Hello there");
  await expect(player.overlays.first()).toBeVisible();
  expect(await player.overlays.first().getAttribute("class")).not.toContain("revealed");
});
