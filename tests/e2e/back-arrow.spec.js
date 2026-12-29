const { test, expect, PLATFORMS } = require("../helpers/fixtures");

const FIRST = { start: 0.5, end: 2, text: "first line" };
const SECOND = { start: 2, end: 3.5, text: "second line" };
const THIRD = { start: 3.5, end: 6, text: "third line" };
const BACK_TO_BACK = [FIRST, SECOND, THIRD];

async function startCues(openPlayer, platform, cues) {
  const player = await openPlayer(platform);
  await player.page.mouse.move(1200, 700);
  await player.playCues(cues);
  await player.play();
  return player;
}

async function pressLeft(player) {
  const before = await player.time();
  await player.page.keyboard.press("ArrowLeft");
  await expect.poll(player.time).toBeLessThan(before);
}

async function waitForPause(player) {
  await expect.poll(player.paused).toBe(true);
}

async function resume(player) {
  await player.page.waitForTimeout(700);
  await player.play();
}

for (const platform of PLATFORMS) {
  test.describe(platform, () => {
    test("B04: a line rendered later after a replay is not stored twice", async ({ openPlayer }) => {
      const player = await startCues(openPlayer, platform, BACK_TO_BACK);
      await player.playUntil(2.8);
      await pressLeft(player);
      await pressLeft(player);
      await player.setCaptionDelay(0.12);
      await waitForPause(player);
      await resume(player);
      await player.playUntil(3);
      await pressLeft(player);
      expect(await player.time()).toBeGreaterThan(1.9);
      await pressLeft(player);
      expect(await player.time()).toBeLessThan(1.5);
      await player.page.waitForTimeout(300);
      expect(await player.paused()).toBe(false);
    });

    test("B06: the line after a short replayed one is recorded", async ({ openPlayer }) => {
      const player = await startCues(openPlayer, platform, BACK_TO_BACK);
      await player.playUntil(2.7);
      await pressLeft(player);
      await waitForPause(player);
      await resume(player);
      await player.playUntil(4.5);
      await pressLeft(player);
      expect(await player.time()).toBeGreaterThan(3.4);
      await pressLeft(player);
      expect(await player.time()).toBeGreaterThan(1.9);
      expect(await player.time()).toBeLessThan(3);
    });
  });
}

test("B05: a replayed YouTube line starts at its beginning and is still visible at the pause", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "youtube", BACK_TO_BACK);
  await player.playUntil(2.8);
  await player.page.evaluate(() => {
    window.seekTargets = [];
    fake.video().addEventListener("seeking", () => seekTargets.push(fake.video().currentTime));
  });
  const firstSeek = () => player.page.evaluate(() => seekTargets[0] ?? Infinity);
  await pressLeft(player);
  await expect.poll(firstSeek).toBeLessThan(2.1);
  await waitForPause(player);
  await player.page.waitForTimeout(500);
  await expect(player.words).toHaveText(["second", "line"]);
  expect(await player.time()).toBeGreaterThan(3.1);

  await player.page.evaluate(() => { seekTargets = []; });
  await pressLeft(player);
  await expect.poll(firstSeek).toBeLessThan(0.65);
  await waitForPause(player);
  await player.page.waitForTimeout(500);
  await expect(player.words).toHaveText(["first", "line"]);
  expect(await player.time()).toBeGreaterThan(1.6);
});

test("B10: turning the platform off cancels the pause of a replayed line", async ({ openPlayer, setSettings }) => {
  const player = await startCues(openPlayer, "netflix", BACK_TO_BACK);
  await player.playUntil(2.8);
  await pressLeft(player);
  await pressLeft(player);
  await setSettings({ netflixEnabled: false });
  await player.playUntil(2.6);
  expect(await player.paused()).toBe(false);
});

test("B19: Left restarts the line on screen when an overlapping one ends", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "youtube", [
    { start: 0.5, end: 2.5, text: "speaker one" },
    { start: 1.5, end: 5, text: "speaker two" }
  ]);
  await player.playUntil(3.2);
  await pressLeft(player);
  expect(await player.time()).toBeGreaterThan(1.4);
  await player.page.waitForTimeout(300);
  expect(await player.paused()).toBe(false);
});

test("B32: a previous line still on screen is replayed until it ends", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "youtube", [
    { start: 0.5, end: 4, text: "speaker one" },
    { start: 1.5, end: 5, text: "speaker two" }
  ]);
  await player.playUntil(2.3);
  await pressLeft(player);
  await pressLeft(player);
  await player.page.waitForTimeout(300);
  expect(await player.paused()).toBe(false);
});

for (const redrawDelay of [0.3, 0.6, 1.1]) {
  test(`netflix: a restarted line drawn again ${redrawDelay} s after the seek still pauses at its end`, async ({ openPlayer }) => {
    const player = await startCues(openPlayer, "netflix", [
      FIRST,
      { start: 2, end: 4, text: "second line" },
      { start: 4, end: 7, text: "third line" }
    ]);
    await player.setRedrawDelay(redrawDelay);
    await player.playUntil(3);
    await pressLeft(player);
    await player.playUntil(3.9);
    await waitForPause(player);
    expect(await player.time()).toBeLessThan(4.5);
    await resume(player);
    await player.playUntil(5);
    await pressLeft(player);
    expect(await player.time()).toBeGreaterThan(3.9);
    await pressLeft(player);
    expect(await player.time()).toBeGreaterThan(1.9);
    expect(await player.time()).toBeLessThan(2.5);
  });
}
