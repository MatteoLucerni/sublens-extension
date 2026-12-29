const { test, expect, PLATFORMS } = require("../helpers/fixtures");

async function placed(player) {
  await expect(player.overlays.first()).toBeVisible();
}

async function movePointerAway(player) {
  await player.page.mouse.move(1200, 700);
}

for (const platform of PLATFORMS) {
  test.describe(platform, () => {
    test("replaces the native subtitle and splits it into words", async ({ openPlayer }) => {
      const player = await openPlayer(platform);
      await player.show("Hello there", "my friend");
      await expect(player.words).toHaveText(["Hello", "there", "my", "friend"]);
      await placed(player);
      await expect(player.page.locator(player.config.nativeLine).first()).toHaveCSS("visibility", "hidden");
      await player.clear();
      await expect(player.overlays).toHaveCount(0);
    });

    test("keeps the overlay inside the video after resize and fullscreen", async ({ openPlayer }) => {
      const player = await openPlayer(platform);
      await player.show("Hello there");
      await placed(player);
      const insideVideo = () =>
        player.page.evaluate(() => {
          const overlay = document.querySelector(".nse-overlay").getBoundingClientRect();
          const video = fake.video().getBoundingClientRect();
          return overlay.width > 0 && overlay.left >= video.left && overlay.right <= video.right &&
            overlay.top >= video.top && overlay.bottom <= video.bottom;
        });
      await expect.poll(insideVideo).toBe(true);
      await player.page.evaluate(() => {
        for (const el of [document.querySelector(".player"), fake.video()]) {
          el.style.width = "480px";
          el.style.height = "270px";
        }
      });
      await expect.poll(insideVideo).toBe(true);
      await player.page.evaluate(() => document.querySelector(".player").requestFullscreen());
      await expect
        .poll(() => player.page.evaluate(() => !!document.fullscreenElement?.querySelector(".nse-overlay")))
        .toBe(true);
      await expect.poll(insideVideo).toBe(true);
    });

    test("click translates a word, pauses, and closing resumes", async ({ openPlayer, translate }) => {
      const player = await openPlayer(platform);
      await player.play();
      await player.show("Hello there");
      await placed(player);
      await player.words.first().click();
      await expect(player.popup.locator(".nse-translation")).toHaveText("translated Hello");
      expect(await player.paused()).toBe(true);
      expect(translate.calls[0].searchParams.get("tl")).toBe("en");
      expect(translate.calls[0].searchParams.get("sl")).toBe(platform === "primevideo" ? "auto" : "en");
      await expect.poll(() => translate.ttsCalls.length).toBe(1);
      await movePointerAway(player);
      await player.page.keyboard.press("Escape");
      await expect(player.popup).toHaveCount(0);
      await expect.poll(player.paused).toBe(false);
    });

    test("Ctrl+click and drag translate a phrase", async ({ openPlayer, translate }) => {
      const player = await openPlayer(platform);
      await player.show("one two three four");
      await placed(player);
      await player.words.nth(0).click({ modifiers: ["Control"] });
      await player.words.nth(2).click({ modifiers: ["Control"] });
      await expect(player.popup.locator(".nse-translation")).toHaveText("translated one two three");
      await player.page.keyboard.press("Escape");
      await expect(player.popup).toHaveCount(0);

      await player.words.nth(1).hover();
      await player.page.mouse.down();
      await player.words.nth(3).hover();
      await player.page.mouse.up();
      await expect(player.popup.locator(".nse-translation")).toHaveText("translated two three four");
      expect(translate.calls).toHaveLength(2);
    });

    test("hover pauses and leaving resumes", async ({ openPlayer }) => {
      const player = await openPlayer(platform);
      await player.play();
      await player.show("Hello there");
      await placed(player);
      await player.words.first().hover();
      await expect.poll(player.paused).toBe(true);
      await movePointerAway(player);
      await expect.poll(player.paused).toBe(false);
    });

    test("blur hides subtitles until pause", async ({ openPlayer, setSettings }) => {
      await setSettings({ subtitleBlurEnabled: true });
      const player = await openPlayer(platform);
      await movePointerAway(player);
      await player.play();
      await player.show("Hello there");
      await placed(player);
      await expect(player.overlays.first()).not.toHaveClass(/revealed/);
      await expect(player.overlays.first()).not.toHaveCSS("filter", "none");
      await player.pause();
      await expect(player.overlays.first()).toHaveClass(/revealed/);
      await player.play();
      await expect(player.overlays.first()).not.toHaveClass(/revealed/);
    });

    test("Left Arrow restarts the line, then goes to the previous one", async ({ openPlayer }) => {
      const player = await openPlayer(platform);
      await player.play();
      await player.playUntil(0.5);
      await player.show("first line");
      await placed(player);
      const firstStart = await player.time();
      await player.playUntil(firstStart + 1);
      await player.clear();
      await expect(player.overlays).toHaveCount(0);
      await player.playUntil(firstStart + 1.5);
      await player.show("second line");
      await placed(player);
      const secondStart = await player.time();
      await player.playUntil(secondStart + 0.8);

      await player.page.keyboard.press("ArrowLeft");
      await expect.poll(player.time).toBeLessThan(secondStart + 0.5);
      expect(await player.time()).toBeGreaterThan(firstStart + 1);
      await player.page.keyboard.press("ArrowLeft");
      await expect.poll(player.time).toBeLessThan(firstStart + 0.9);
      if (platform === "netflix") {
        expect(await player.page.evaluate(() => fakeSeeks.length)).toBe(2);
      }
      await expect.poll(player.paused).toBe(true);
      expect(await player.time()).toBeLessThan(secondStart);
    });

    test("an external seek clears the previous subtitle target", async ({ openPlayer }) => {
      const player = await openPlayer(platform);
      await player.play();
      await player.playUntil(0.3);
      await player.show("first line");
      await expect(player.backButton).toBeVisible();
      await player.seek(60);
      await expect(player.backButton).toBeHidden();
    });

    test("Left Arrow keeps the native rewind once captions are off", async ({ openPlayer }) => {
      const player = await openPlayer(platform);
      await player.play();
      for (const line of ["first line", "second line"]) {
        await player.show(line);
        await placed(player);
        await player.playUntil((await player.time()) + 0.6);
        await player.clear();
        await expect(player.overlays).toHaveCount(0);
      }
      await player.page.evaluate(() => {
        window.reached = 0;
        document.addEventListener("keydown", () => window.reached++);
      });
      const reached = () => player.page.evaluate(() => window.reached);
      await player.setCaptions(false);
      await player.page.keyboard.press("ArrowLeft");
      expect(await reached()).toBe(1);
      await player.setCaptions(true);
      await player.page.keyboard.press("ArrowLeft");
      expect(await reached()).toBe(1);
    });

    test("Left Arrow is left alone in text fields, with modifiers and when disabled", async ({ openPlayer, setSettings }) => {
      const player = await openPlayer(platform);
      await player.play();
      await player.playUntil(0.3);
      await player.show("first line");
      await expect(player.backButton).toBeVisible();
      await player.page.evaluate(() => {
        window.reached = 0;
        document.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") window.reached++; });
      });
      const reached = () => player.page.evaluate(() => window.reached);
      await player.page.locator("#search").focus();
      await player.page.keyboard.press("ArrowLeft");
      expect(await reached()).toBe(1);
      await player.page.locator("#search").blur();
      await player.page.keyboard.press("Shift+ArrowLeft");
      expect(await reached()).toBe(2);
      await setSettings({ jumpToPreviousSubtitleOnBack: false, showPreviousSubtitleButton: false });
      await expect(player.backButton).toBeHidden();
      await player.page.keyboard.press("ArrowLeft");
      expect(await reached()).toBe(3);
    });

    test("turning the platform off restores native subtitles, on brings the overlay back", async ({ openPlayer, setSettings }) => {
      const player = await openPlayer(platform);
      await player.show("Hello there");
      await placed(player);
      await player.page.waitForTimeout(500);
      await setSettings({ [player.config.setting]: false });
      await expect(player.overlays).toHaveCount(0);
      await expect(player.page.locator(player.config.nativeLine).first()).toHaveCSS("visibility", "visible");
      await setSettings({ [player.config.setting]: true });
      await expect(player.words).toHaveText(["Hello", "there"]);
    });
  });
}

test("youtube: the captions hint with an icon is never tokenized", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.show("Real caption");
  await player.page.evaluate(() => {
    const hint = document.createElement("div");
    hint.className = "caption-window";
    hint.innerHTML = '<span class="caption-visual-line">Click <svg></svg> for settings</span>';
    document.getElementById("ytp-caption-window-container").append(hint);
  });
  await expect(player.words).toHaveText(["Real", "caption"]);
});

test("youtube: automatic captions grow without duplicating lines", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  for (const text of ["so", "so today", "so today we", "so today we start"]) {
    await player.show(text);
    await player.page.waitForTimeout(80);
  }
  await expect(player.words).toHaveText(["so", "today", "we", "start"]);
  await expect(player.overlays).toHaveCount(1);
});

test("primevideo: a line rewritten in place counts as a new subtitle", async ({ openPlayer }) => {
  const player = await openPlayer("primevideo");
  await player.play();
  await player.playUntil(0.3);
  await player.show("first line");
  await placed(player);
  const firstStart = await player.time();
  await player.playUntil(firstStart + 1);
  await player.show("second line");
  await expect(player.words).toHaveText(["second", "line"]);
  const secondStart = await player.time();
  await player.playUntil(secondStart + 0.8);
  await player.page.keyboard.press("ArrowLeft");
  await expect.poll(player.time).toBeLessThan(secondStart + 0.5);
  expect(await player.time()).toBeGreaterThan(firstStart + 0.7);
});

test("the previous subtitle button works in fullscreen", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.play();
  await player.playUntil(0.3);
  await player.show("first line");
  await expect(player.backButton).toBeVisible();
  const start = await player.time();
  await player.page.evaluate(() => document.querySelector(".player").requestFullscreen());
  await expect
    .poll(() => player.page.evaluate(() => !!document.fullscreenElement?.querySelector(".nse-back-btn")))
    .toBe(true);
  await player.playUntil(start + 1.5);
  await player.backButton.click();
  await expect.poll(player.time).toBeLessThan(start + 1);
});

test("primevideo: player title and timer are never tokenized", async ({ openPlayer }) => {
  const player = await openPlayer("primevideo");
  await player.show("Hello");
  await expect(player.words).toHaveText(["Hello"]);
  await player.clear();
  await expect(player.overlays).toHaveCount(0);
});
