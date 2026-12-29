const { test, expect } = require("../helpers/fixtures");

async function placed(player) {
  await expect(player.overlays.first()).toBeVisible();
}

function overlayBox(player) {
  return player.overlays.first().evaluate((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return { top, bottom };
  });
}

function setPlayerSize(player, width, height) {
  return player.page.evaluate(
    (size) => {
      for (const el of [document.querySelector(".player"), fake.video()]) {
        el.style.width = `${size.width}px`;
        el.style.height = `${size.height}px`;
      }
    },
    { width, height }
  );
}

test("netflix: a title over a browse page trailer is never turned into subtitles", async ({ openPlayer, setSettings }) => {
  await setSettings({ netflixEnabled: false });
  const player = await openPlayer("netflix");
  await player.page.evaluate(() => {
    document.querySelector(".player-timedtext").remove();
    const billboard = document.createElement("div");
    billboard.innerHTML =
      '<div class="billboard" style="position: absolute; left: 20px; top: 100px">Show title<button>Play</button></div>';
    document.querySelector(".player").append(billboard);
  });
  await player.page.waitForTimeout(400);
  await player.page.evaluate(() => {
    window.overlaySeen = false;
    new MutationObserver(() => {
      if (document.querySelector(".nse-overlay")) window.overlaySeen = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await setSettings({ netflixEnabled: true });
  await player.page.waitForTimeout(500);
  expect(await player.page.evaluate(() => window.overlaySeen)).toBe(false);
  await expect(player.page.locator(".billboard")).toHaveCSS("visibility", "visible");
});

test("netflix: the line on screen does not jump when the controls first appear", async ({ openPlayer }) => {
  const player = await openPlayer("netflix");
  const setControls = (height) =>
    player.page.evaluate((value) => { document.querySelector(".controls").style.height = value; }, height);
  await setControls("0");
  await player.show("Hello there");
  await placed(player);
  const before = await overlayBox(player);
  await setControls("155px");
  await player.page.waitForTimeout(700);
  expect((await overlayBox(player)).bottom).toBeCloseTo(before.bottom, 0);
  await player.show("Next line");
  await expect(player.words).toHaveText(["Next", "line"]);
  await expect.poll(async () => (await overlayBox(player)).bottom).toBeLessThanOrEqual(540 - 155);
});

test("netflix: the controls height is remembered after a resize", async ({ openPlayer }) => {
  const player = await openPlayer("netflix");
  const setControls = (height) =>
    player.page.evaluate((value) => { document.querySelector(".controls").style.height = value; }, height);
  await setControls("155px");
  await player.page.waitForTimeout(600);
  await setControls("0");
  await setPlayerSize(player, 1000, 560);
  await player.show("Hello there");
  await placed(player);
  expect((await overlayBox(player)).bottom).toBeLessThanOrEqual(560 - 155 + 1);
});

for (const platform of ["youtube", "netflix", "primevideo"]) {
  test(`${platform}: the subtitle and the popup follow the player while the popup is open`, async ({ openPlayer }) => {
    const player = await openPlayer(platform);
    await player.show("Hello there");
    await placed(player);
    await player.words.first().click();
    await expect(player.popup.locator(".nse-translation")).toBeVisible();
    const popupTop = (await player.popup.boundingBox()).y;
    await setPlayerSize(player, 640, 360);
    await expect.poll(async () => (await overlayBox(player)).bottom).toBeLessThanOrEqual(360);
    await expect.poll(async () => (await player.popup.boundingBox()).y).toBeLessThan(popupTop);
    const popup = await player.popup.boundingBox();
    const overlay = await overlayBox(player);
    expect(popup.y + popup.height <= overlay.top || popup.y >= overlay.bottom).toBe(true);
    await expect(player.popup).toBeVisible();
  });
}

test("youtube: subtitles scroll under the page header", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.page.evaluate(() => {
    document.body.style.height = "3000px";
    const header = document.createElement("div");
    header.id = "masthead-container";
    header.style.cssText = "position: fixed; top: 0; left: 0; right: 0; height: 56px; z-index: 2020; background: #000";
    document.body.append(header);
  });
  await player.show("Hello there");
  await placed(player);
  const topmost = (y) =>
    player.page.evaluate((value) => {
      const box = document.querySelector(".nse-word").getBoundingClientRect();
      const el = document.elementFromPoint(box.left + box.width / 2, value ?? box.top + box.height / 2);
      return el.closest("#masthead-container, .nse-overlay")?.id || "overlay";
    }, y);
  expect(await topmost()).toBe("overlay");
  const { top } = await overlayBox(player);
  await player.page.evaluate((y) => window.scrollTo(0, y), top - 10);
  await expect.poll(() => topmost(25)).toBe("masthead-container");
  await player.page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => topmost()).toBe("overlay");
  await expect(player.overlays.first()).toHaveCSS("clip-path", "none");
});

for (const fullscreen of [false, true]) {
  test(`netflix: subtitles stay under an open player panel${fullscreen ? " in fullscreen" : ""}`, async ({ openPlayer }) => {
    const player = await openPlayer("netflix");
    if (fullscreen) await player.page.evaluate(() => document.querySelector(".player").requestFullscreen());
    await player.show("Hello my dear old friend");
    await placed(player);
    await player.page.waitForTimeout(400);
    const topmost = (index) =>
      player.words.nth(index).evaluate((word) => {
        const box = word.getBoundingClientRect();
        const el = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return el.closest(".panel, .nse-overlay")?.className.split(" ")[0];
      });
    expect(await topmost(4)).toBe("nse-overlay");
    await player.page.evaluate(() => {
      const word = document.querySelectorAll(".nse-word")[3].getBoundingClientRect();
      const panel = document.createElement("div");
      panel.className = "panel";
      panel.dataset.uia = "watch-video-episode-preview";
      panel.style.cssText = `position: absolute; left: ${word.left}px; top: 100px; right: 0; bottom: 50px; background: #333`;
      document.querySelector(".player").append(panel);
    });
    await expect.poll(() => topmost(4)).toBe("panel");
    expect(await topmost(0)).toBe("nse-overlay");
    await player.page.evaluate(() => document.querySelector(".panel").remove());
    await expect.poll(() => topmost(4)).toBe("nse-overlay");
  });
}

const SEEK_PREVIEWS = {
  netflix: '<div data-uia="trick-play" class="image"></div><div data-uia="trick-play+time" class="time"></div>',
  primevideo:
    '<div class="atvwebplayersdk-trickplay-image image"></div><div class="atvwebplayersdk-trickplay-time time"></div>',
  youtube: '<div class="ytp-tooltip-bg image"></div><div class="ytp-tooltip-progress-bar-pill time"></div>'
};

for (const [platform, markup] of Object.entries(SEEK_PREVIEWS)) {
  test(`${platform}: subtitles stay under the progress bar preview while it moves`, async ({ openPlayer }) => {
    const player = await openPlayer(platform);
    await player.show("Hello my dear old friend");
    await placed(player);
    const topmost = (index) =>
      player.words.nth(index).evaluate((word) => {
        const box = word.getBoundingClientRect();
        const el = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return el.closest(".image, .time, .nse-overlay")?.classList.contains("nse-overlay") ? "subtitle" : "preview";
      });
    await player.page.evaluate((html) => {
      const preview = document.createElement("div");
      preview.id = "preview";
      preview.innerHTML = html;
      document.querySelector(".player").append(preview);
      window.movePreview = (index) => {
        const word = document.querySelectorAll(".nse-word")[index].getBoundingClientRect();
        const box = `position: absolute; background: #333; left: ${word.left}px; width: ${word.width}px;`;
        preview.children[0].style.cssText = `${box} top: ${word.top - 80}px; height: ${word.height + 80}px`;
        preview.children[1].style.cssText = `${box} top: ${word.top}px; height: ${word.height}px`;
      };
      movePreview(4);
    }, markup);
    await expect.poll(() => topmost(4)).toBe("preview");
    expect(await topmost(0)).toBe("subtitle");

    const framesToFollow = await player.page.evaluate(async () => {
      const clip = () => document.querySelector(".nse-overlay").style.clipPath;
      const before = clip();
      movePreview(0);
      document.dispatchEvent(new MouseEvent("mousemove", { clientX: 5, clientY: 5 }));
      let frames = 0;
      while (clip() === before) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        frames++;
      }
      return frames;
    });
    expect(framesToFollow).toBeLessThanOrEqual(2);
    expect(await topmost(0)).toBe("preview");
    expect(await topmost(4)).toBe("subtitle");

    await player.page.evaluate(() => { document.getElementById("preview").style.opacity = "0"; });
    await expect(player.overlays.first()).toHaveCSS("clip-path", "none");
  });
}

test("the first-run screen is visible in fullscreen and its clicks do not reach the player", async ({ openPlayer, setSettings }) => {
  await setSettings({ onboardingCompleted: false, youtubeEnabled: false });
  const { page } = await openPlayer("youtube");
  await page.evaluate(() => {
    window.playerClicks = 0;
    const player = document.querySelector(".player");
    player.addEventListener("click", () => window.playerClicks++);
    return player.requestFullscreen();
  });
  await setSettings({ youtubeEnabled: true });
  const insidePlayer = page.locator(".player #nse-onboard");
  await expect(insidePlayer).toHaveCount(1);
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.locator("body > #nse-onboard")).toHaveCount(1);
  await page.evaluate(() => document.querySelector(".player").requestFullscreen());
  await expect(insidePlayer).toHaveCount(1);
  await page.locator(".nse-onboard-btn").click();
  await expect(page.locator("#nse-onboard")).toHaveCount(0);
  expect(await page.evaluate(() => window.playerClicks)).toBe(0);
});

test("youtube: the captions hint stays readable", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.show("Real caption");
  await placed(player);
  await player.page.evaluate(() => {
    const hint = document.createElement("div");
    hint.className = "caption-window";
    hint.innerHTML =
      '<span class="caption-visual-line"><span class="ytp-caption-segment hint">Click <svg></svg> for settings</span></span>';
    document.getElementById("ytp-caption-window-container").append(hint);
  });
  await player.page.waitForTimeout(500);
  await expect(player.page.locator(".ytp-caption-segment.hint")).toHaveCSS("visibility", "visible");
  await expect(player.page.locator(".ytp-caption-segment:not(.hint)")).toHaveCSS("visibility", "hidden");
  await expect(player.words).toHaveText(["Real", "caption"]);
});

for (const blur of [false, true]) {
  test(`primevideo: with blur ${blur ? "on" : "off"} subtitles ${blur ? "follow" : "ignore"} the native caption shift`, async ({ openPlayer, setSettings }) => {
    await setSettings({ subtitleBlurEnabled: blur });
    const player = await openPlayer("primevideo");
    await player.page.mouse.move(1200, 700);
    await player.play();
    await player.show("Hello there");
    await placed(player);
    await player.page.waitForTimeout(300);
    const before = await overlayBox(player);
    await player.page.evaluate(() => { document.querySelector(".captions").style.bottom = "200px"; });
    await player.page.waitForTimeout(1500);
    const moved = before.bottom - (await overlayBox(player)).bottom;
    if (blur) expect(moved).toBeGreaterThan(100);
    else expect(Math.abs(moved)).toBeLessThan(1);
  });
}

async function holdReplayedLine(openPlayer, platform, gap) {
  const player = await openPlayer(platform);
  await player.page.mouse.move(1200, 700);
  await player.playCues([
    { start: 0.5, end: 2.5, text: "first line" },
    { start: 2.5 + gap, end: 6, text: "second line" }
  ]);
  await player.play();
  await player.playUntil(1.3);
  await placed(player);
  const playing = await overlayBox(player);
  await player.page.keyboard.press("ArrowLeft");
  await expect.poll(player.time).toBeLessThan(1.2);
  await player.playUntil(2.2);
  await expect.poll(player.paused).toBe(true);
  await player.page.waitForTimeout(500);
  await expect(player.words).toHaveText(["first", "line"]);
  return { player, playing };
}

for (const [name, gap] of [["followed by silence", 1], ["followed by another line", 0]]) {
  for (const reveal of [true, false]) {
    test(`primevideo: a blurred replayed line ${name} moves above the controls at the pause, reveal on pause ${reveal ? "on" : "off"}`, async ({ openPlayer, setSettings }) => {
      await setSettings({ subtitleBlurEnabled: true, autoRemoveBlurOnPause: reveal });
      const { player, playing } = await holdReplayedLine(openPlayer, "primevideo", gap);
      const pinnedBottom = await player.page.evaluate(() => {
        const { bottom, height } = fake.video().getBoundingClientRect();
        return bottom - height * 0.21;
      });
      expect(playing.bottom).toBeGreaterThan(pinnedBottom + 20);
      expect((await overlayBox(player)).bottom).toBeCloseTo(pinnedBottom, 0);
      await player.play();
      await expect(player.words).toHaveText(["second", "line"]);
      await expect.poll(async () => (await overlayBox(player)).bottom).toBeCloseTo(playing.bottom, 0);
    });
  }
}

test("netflix: a replayed line does not move at the pause, and follows a resize", async ({ openPlayer }) => {
  const { player, playing } = await holdReplayedLine(openPlayer, "netflix", 1);
  expect((await overlayBox(player)).bottom).toBeCloseTo(playing.bottom, 0);
  await setPlayerSize(player, 640, 360);
  await expect.poll(async () => (await overlayBox(player)).bottom).toBeLessThanOrEqual(360);
  await expect(player.words).toHaveText(["first", "line"]);
});
