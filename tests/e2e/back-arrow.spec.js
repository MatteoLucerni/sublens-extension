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

test("B09: seeking right after Left cancels the replay pause", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "youtube", [
    ...BACK_TO_BACK,
    { start: 20, end: 21.5, text: "later line" },
    { start: 21.5, end: 24, text: "last line" }
  ]);
  for (const presses of [1, 2]) {
    await player.seek(0.6);
    await player.playUntil(2.8);
    for (let i = 0; i < presses; i++) await pressLeft(player);
    await player.seek(20.2);
    await player.page.waitForTimeout(2200);
    expect(await player.paused(), `${presses} presses`).toBe(false);
  }
});

test("B18: a long line replayed slowly is not cut", async ({ openPlayer }) => {
  test.setTimeout(60000);
  const player = await startCues(openPlayer, "netflix", [
    { start: 0.5, end: 9.5, text: "long line" },
    { start: 9.5, end: 14, text: "next line" }
  ]);
  await player.playUntil(1);
  await player.page.evaluate(() => { fake.video().playbackRate = 4; });
  await player.playUntil(10);
  await player.page.evaluate(() => { fake.video().playbackRate = 0.5; });
  await pressLeft(player);
  await pressLeft(player);
  await expect.poll(player.paused, { timeout: 25000 }).toBe(true);
  expect(await player.time()).toBeGreaterThan(9.2);
});

test("B20: a failed Netflix seek never moves the video, then Left is native again", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "netflix", BACK_TO_BACK);
  await player.playUntil(2.8);
  await player.page.evaluate(() => {
    delete window.netflix;
    window.seekCount = 0;
    window.reached = 0;
    fake.video().addEventListener("seeking", () => window.seekCount++);
    document.addEventListener("keydown", () => window.reached++);
  });
  await player.page.keyboard.press("ArrowLeft");
  await expect(player.backButton).toBeHidden();
  await player.page.keyboard.press("ArrowLeft");
  expect(await player.page.evaluate(() => [window.seekCount, window.reached])).toEqual([0, 1]);
  expect(await player.paused()).toBe(false);
});

test("B20: Left is native on Netflix after the extension reloads", async ({ openPlayer, worker }) => {
  const player = await startCues(openPlayer, "netflix", [{ start: 0.5, end: 30, text: "first line" }]);
  await expect(player.backButton).toBeVisible();
  await worker.evaluate(() => chrome.runtime.reload()).catch(() => {});
  await player.page.waitForTimeout(1500);
  await player.page.evaluate(() => {
    window.seekCount = 0;
    window.reached = 0;
    fake.video().addEventListener("seeking", () => window.seekCount++);
    document.addEventListener("keydown", () => window.reached++);
  });
  await player.page.keyboard.press("ArrowLeft");
  await player.page.waitForTimeout(300);
  expect(await player.page.evaluate(() => [window.seekCount, window.reached])).toEqual([0, 1]);
});

test("B28: a slider focused from the keyboard keeps Left, one clicked with the mouse does not", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "youtube", [{ start: 0.5, end: 30, text: "first line" }]);
  await expect(player.backButton).toBeVisible();
  await player.page.evaluate(() => {
    const slider = document.createElement("div");
    slider.id = "volume";
    slider.tabIndex = 0;
    slider.setAttribute("role", "slider");
    slider.textContent = "volume";
    document.getElementById("search").after(slider);
    window.reached = 0;
    slider.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") window.reached++; });
  });
  const reached = () => player.page.evaluate(() => window.reached);
  await player.page.locator("#search").focus();
  await player.page.keyboard.press("Tab");
  await player.page.keyboard.press("ArrowLeft");
  expect(await reached()).toBe(1);
  await player.page.evaluate(() => document.activeElement.blur());
  await player.page.locator("#volume").click();
  await player.playUntil(1.5);
  await pressLeft(player);
  expect(await reached()).toBe(1);
});

test("primevideo: Left plays the line again when the video was paused", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "primevideo", BACK_TO_BACK);
  await player.playUntil(2.8);
  await player.pause();
  await player.page.waitForTimeout(700);
  await player.page.evaluate(() => {
    fake.video().addEventListener("seeking", () => fake.video().pause(), { once: true });
  });
  await pressLeft(player);
  await player.playUntil(2.4);
  await waitForPause(player);
  expect(await player.time()).toBeGreaterThan(3.3);
});

for (const platform of ["netflix", "primevideo"]) {
  for (const [name, gap] of [["followed by silence", 0.4], ["followed by another line", 0]]) {
    test(`B39: ${platform} keeps a replayed line ${name} on screen at the pause`, async ({ openPlayer }) => {
      const player = await startCues(openPlayer, platform, [
        FIRST,
        SECOND,
        { ...THIRD, start: SECOND.end + gap }
      ]);
      await player.playUntil(2.8);
      await pressLeft(player);
      await waitForPause(player);
      await player.page.waitForTimeout(500);
      await expect(player.words).toHaveText(["second", "line"]);
      await expect(player.overlays.first()).toBeVisible();
      await expect(player.backButton).toBeVisible();
      await player.play();
      await expect(player.words).toHaveText(["third", "line"]);
      await player.playUntil(4.5);
      await pressLeft(player);
      expect(await player.time()).toBeGreaterThan(3.4);
    });
  }
}

test("B39: Left from a held line replays the previous one", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "netflix", [FIRST, { ...SECOND, start: 2.2 }, { ...THIRD, start: 4 }]);
  await player.playUntil(2.9);
  await pressLeft(player);
  await waitForPause(player);
  await pressLeft(player);
  await expect(player.words).toHaveText(["first", "line"]);
  await waitForPause(player);
  await player.page.waitForTimeout(400);
  await expect(player.words).toHaveText(["first", "line"]);
  expect(await player.time()).toBeLessThan(2.2);
});

test("B29: two identical Netflix lines with a short gap are separate subtitles", async ({ openPlayer }) => {
  const player = await startCues(openPlayer, "netflix", [
    { start: 0.5, end: 1.8, text: "Yes." },
    { start: 1.95, end: 4, text: "Yes." }
  ]);
  await player.playUntil(2.8);
  await pressLeft(player);
  expect(await player.time()).toBeGreaterThan(1.9);
  await pressLeft(player);
  expect(await player.time()).toBeLessThan(1.2);
});

for (const platform of PLATFORMS) {
  test(`${platform}: a replayed line drawn late, after the previous one, plays to its end`, async ({ openPlayer }) => {
    const player = await startCues(openPlayer, platform, BACK_TO_BACK);
    await player.playUntil(2.8);
    await player.setCaptionDelay(0.3);
    await pressLeft(player);
    await player.page.waitForTimeout(1000);
    expect(await player.paused()).toBe(false);
    await waitForPause(player);
    expect(await player.time()).toBeGreaterThan(3.3);
    await resume(player);
    await player.playUntil(4.8);
    await pressLeft(player);
    expect(await player.time()).toBeGreaterThan(3.4);
    await pressLeft(player);
    expect(await player.time()).toBeGreaterThan(1.9);
    expect(await player.time()).toBeLessThan(2.5);
  });
}

for (const [name, nextStart, pauses] of [["soon", 4.1, true], ["much later", 8, false]]) {
  test(`netflix: a restarted line never drawn again ${pauses ? "pauses" : "does not pause"} when the next one comes ${name}`, async ({ openPlayer }) => {
    const player = await startCues(openPlayer, "netflix", [
      FIRST,
      { start: 2.2, end: 3.5, text: "second line" },
      { start: nextStart, end: nextStart + 3, text: "third line" }
    ]);
    await player.setRedrawDelay(1.6);
    await player.playUntil(3);
    await pressLeft(player);
    await expect(player.words).toHaveText(["third", "line"], { timeout: 10000 });
    await player.page.waitForTimeout(500);
    expect(await player.paused()).toBe(pauses);
    if (!pauses) return;
    expect(await player.time()).toBeLessThan(4.5);
    await player.setRedrawDelay(0);
    await resume(player);
    await player.playUntil(5);
    await pressLeft(player);
    expect(await player.time()).toBeGreaterThan(4);
    await pressLeft(player);
    expect(await player.time()).toBeLessThan(2.8);
  });
}

function growingCues(text, start, end, wordSec) {
  const words = text.split(" ");
  return words.map((_, i) => ({
    start: start + i * wordSec,
    end: i === words.length - 1 ? end : start + (i + 1) * wordSec,
    text: words.slice(0, i + 1).join(" ")
  }));
}

test("youtube live: Left restarts a caption written over the previous one", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.page.mouse.move(1200, 700);
  await player.rewriteLines();
  await player.playCues([
    ...growingCues("the top of the hour", 0.5, 3, 0.25),
    ...growingCues("the US at noon today", 3, 5.5, 0.25),
    ...growingCues("on Cuba and more", 5.5, 9, 0.25)
  ]);
  await player.play();
  await player.playUntil(4.8);
  await expect(player.words).toHaveText(["the", "US", "at", "noon", "today"]);
  await pressLeft(player);
  expect(await player.time()).toBeGreaterThan(2.9);
  await waitForPause(player);
  await player.page.waitForTimeout(500);
  expect(await player.time()).toBeGreaterThan(5);
  expect(await player.time()).toBeLessThan(5.6);
  await expect(player.words).toHaveText(["the", "US", "at", "noon", "today"]);
  await pressLeft(player);
  expect(await player.time()).toBeLessThan(1.2);
  await waitForPause(player);
  expect(await player.time()).toBeGreaterThan(2.6);
  expect(await player.time()).toBeLessThan(3.1);
});

test("youtube live: a second line rewritten under an unchanged one, or moved up, is a new subtitle", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.page.mouse.move(1200, 700);
  await player.rewriteLines();
  await player.play();
  const show = async (time, ...lines) => {
    await player.playUntil(time);
    await player.show(...lines);
  };
  await show(0.5, "first line", "second words");
  await show(2, "first line", "another sentence");
  await show(3.5, "another sentence", "final remark");
  await player.playUntil(4.3);
  await expect(player.words).toHaveText(["another", "sentence", "final", "remark"]);
  await pressLeft(player);
  expect(await player.time()).toBeGreaterThan(3.3);
  await pressLeft(player);
  expect(await player.time()).toBeGreaterThan(1.8);
  expect(await player.time()).toBeLessThan(2.6);
});

test("youtube: contiguous captions with one or two reused lines are separate subtitles", async ({ openPlayer }) => {
  test.setTimeout(60000);
  const captions = [
    ["That same summer", "we made a plan"],
    ["a new game came", "out of nowhere"],
    ["closely related to it"],
    ["This game was", "a surprise"],
    ["So let us see"]
  ];
  const player = await openPlayer("youtube");
  await player.page.mouse.move(1200, 700);
  await player.rewriteLines();
  await player.playCues(
    captions.flatMap((lines, i) => lines.map((text) => ({ start: 0.5 + i * 1.5, end: 2 + i * 1.5, text })))
  );
  await player.play();
  for (let i = 0; i < captions.length; i++) {
    const start = 0.5 + i * 1.5;
    await player.playUntil(start + 0.9);
    await pressLeft(player);
    expect(await player.time()).toBeGreaterThan(start - 0.1);
    await waitForPause(player);
    await player.page.waitForTimeout(400);
    expect(await player.time()).toBeGreaterThan(start + 1.1);
    expect(await player.time()).toBeLessThan(start + 1.6);
    await expect(player.words).toHaveText(captions[i].join(" ").split(" "));
    await resume(player);
  }
});
