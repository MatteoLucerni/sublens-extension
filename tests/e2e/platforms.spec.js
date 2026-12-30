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

for (const delay of [0, 100, 200]) {
  test(`youtube: turning the platform off ${delay} ms after a line change leaves nothing behind`, async ({ openPlayer, setSettings }) => {
    const player = await openPlayer("youtube");
    await player.show("Hello there");
    await placed(player);
    await player.page.waitForTimeout(500);
    await player.show("Another line");
    await player.page.waitForTimeout(delay);
    await setSettings({ youtubeEnabled: false });
    await player.page.waitForTimeout(600);
    await expect(player.overlays).toHaveCount(0);
    await player.show("Third line");
    await player.page.waitForTimeout(600);
    await expect(player.overlays).toHaveCount(0);
    await expect(player.page.locator(".ytp-caption-segment")).toHaveCSS("visibility", "visible");
  });
}

async function addHiddenPlayerBefore(player, id) {
  await player.page.evaluate((playerId) => {
    const other = document.createElement("div");
    other.id = playerId;
    other.className = "html5-video-player";
    other.style.cssText = "position: relative; width: 0; height: 0; overflow: hidden";
    const video = document.createElement("video");
    video.style.cssText = "width: 0; height: 0";
    const captions = document.createElement("div");
    captions.id = "ytp-caption-window-container";
    other.append(video, captions);
    document.body.prepend(other);
  }, id);
}

test("youtube: subtitles work when a channel trailer player comes first", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await addHiddenPlayerBefore(player, "c4-player");
  await player.show("Hello there");
  await placed(player);
  await expect(player.words).toHaveText(["Hello", "there"]);
});

test("youtube: subtitles follow the player from the channel trailer to the video", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.page.evaluate(() => {
    const main = document.getElementById("movie_player");
    const trailer = document.createElement("div");
    trailer.id = "c4-player";
    trailer.className = "html5-video-player player";
    trailer.innerHTML = '<video style="width: 640px; height: 360px"></video>';
    document.body.prepend(trailer);
    main.style.display = "none";
  });
  await player.page.waitForTimeout(600);
  await player.page.evaluate(() => {
    const trailer = document.getElementById("c4-player");
    trailer.style.width = "0";
    trailer.querySelector("video").style.width = "0";
    document.getElementById("movie_player").style.display = "";
    window.dispatchEvent(new Event("yt-navigate-finish"));
  });
  await player.show("Hello there");
  await placed(player);
  await expect(player.words).toHaveText(["Hello", "there"]);
});

async function addHoverPreview(player, width) {
  await player.page.evaluate((size) => {
    const preview = document.createElement("ytd-video-preview");
    preview.innerHTML = '<div id="inline-preview-player" class="html5-video-player" style="position: relative">' +
      `<video style="width: ${size}px; height: ${size / 2}px"></video><div id="ytp-caption-window-container">` +
      '<div class="caption-window"><span class="caption-visual-line"><span class="ytp-caption-segment preview">Preview line</span></span></div></div></div>';
    document.body.append(preview);
  }, width);
}

for (const mainPlayer of ["missing", "hidden"]) {
  test(`youtube: a hover preview keeps its own subtitles while the main player is ${mainPlayer}`, async ({ openPlayer }) => {
    const player = await openPlayer("youtube");
    await player.page.evaluate(() => document.getElementById("movie_player").remove());
    if (mainPlayer === "hidden") await addHiddenPlayerBefore(player, "movie_player");
    await addHoverPreview(player, 700);
    const segment = player.page.locator(".ytp-caption-segment.preview");
    await expect(segment).toHaveCSS("visibility", "visible", { timeout: 100 });
    await player.page.waitForTimeout(800);
    await expect(segment).toHaveCSS("visibility", "visible");
    await expect(player.overlays).toHaveCount(0);
  });
}

test("youtube: a hover preview larger than the player does not take its subtitles over", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.show("Hello there");
  await placed(player);
  await addHoverPreview(player, 1200);
  await player.page.waitForTimeout(800);
  await expect(player.page.locator(".ytp-caption-segment.preview")).toHaveCSS("visibility", "visible");
  await expect(player.words).toHaveText(["Hello", "there"]);
  await player.show("Next line");
  await expect(player.words).toHaveText(["Next", "line"]);
});

test("netflix: catalog previews keep their own subtitles, the player does not", async ({ openPlayer }) => {
  const player = await openPlayer("netflix", "https://www.netflix.com/browse");
  await player.show("Preview line");
  await player.page.waitForTimeout(800);
  await expect(player.overlays).toHaveCount(0);
  await expect(player.page.locator(player.config.nativeLine)).toHaveCSS("visibility", "visible");
  await player.page.evaluate(() => history.pushState({}, "", "/watch/1"));
  await player.show("Hello there");
  await placed(player);
  await expect(player.words).toHaveText(["Hello", "there"]);
  await player.page.evaluate(() => history.pushState({}, "", "/browse"));
  await player.show("Preview again");
  await expect(player.overlays).toHaveCount(0);
  await expect(player.page.locator(player.config.nativeLine)).toHaveCSS("visibility", "visible");
});

test("youtube: native captions stay visible in a player the overlay does not cover", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  await player.show("Hello there");
  await placed(player);
  await player.page.evaluate(() => {
    const other = document.createElement("div");
    other.className = "html5-video-player";
    other.innerHTML = '<video style="width: 200px; height: 100px"></video><div id="ytp-caption-window-container">' +
      '<div class="caption-window"><span class="caption-visual-line"><span class="ytp-caption-segment other">Other</span></span></div></div>';
    document.body.append(other);
  });
  await expect(player.page.locator(".ytp-caption-segment.other")).toHaveCSS("visibility", "visible");
  await expect(player.page.locator("#movie_player .ytp-caption-segment")).toHaveCSS("visibility", "hidden");
  await expect(player.words).toHaveText(["Hello", "there"]);
});

test("youtube: native captions come back while the overlay cannot be placed", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  const resize = (width) =>
    player.page.evaluate((value) => { fake.video().style.width = value; }, width);
  await resize("0");
  await player.show("Hello there");
  await expect(player.overlays).toHaveCount(1);
  await expect(player.overlays).toHaveClass(/nse-unplaced/);
  await expect(player.page.locator(".ytp-caption-segment")).toHaveCSS("visibility", "visible");
  await resize("960px");
  await placed(player);
  await expect(player.page.locator(".ytp-caption-segment")).toHaveCSS("visibility", "hidden");
});

test("youtube: automatic captions keep up while words arrive quickly", async ({ openPlayer }) => {
  const player = await openPlayer("youtube");
  const longestLag = await player.page.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    let shown = 0;
    let longest = 0;
    const shownAt = [];
    const check = setInterval(() => {
      const count = document.querySelectorAll(".nse-overlay:not(.nse-unplaced) .nse-word").length;
      for (; shown < count; shown++) longest = Math.max(longest, performance.now() - shownAt[shown]);
      if (shown < shownAt.length) longest = Math.max(longest, performance.now() - shownAt[shown]);
    }, 10);
    const words = [];
    for (let i = 0; i < 20; i++) {
      words.push("word");
      shownAt.push(performance.now());
      fake.show([words.join(" ")]);
      await wait(120);
    }
    clearInterval(check);
    return longest;
  });
  expect(longestLag).toBeLessThan(600);
});

for (const platform of ["youtube", "netflix"]) {
  test(`${platform}: a top caption stays in place when a bottom caption is on screen`, async ({ openPlayer }) => {
    const player = await openPlayer(platform);
    const positions = await player.page.evaluate(() => {
      fake.show(["Sign on the wall"]);
      const top = document.querySelector(".captions");
      const bottom = top.cloneNode(true);
      top.style.bottom = "auto";
      top.style.top = "12px";
      bottom.style.bottom = "10px";
      const walker = document.createTreeWalker(bottom, NodeFilter.SHOW_TEXT);
      walker.nextNode().nodeValue = "Spoken line";
      top.after(bottom);
      return { topLine: top.getBoundingClientRect().bottom, bottomLine: bottom.getBoundingClientRect().bottom };
    });
    await expect(player.overlays).toHaveCount(2);
    await placed(player);
    const top = await player.overlays.filter({ hasText: "Sign" }).boundingBox();
    const bottom = await player.overlays.filter({ hasText: "Spoken" }).boundingBox();
    expect(top.y).toBeGreaterThanOrEqual(0);
    expect(Math.abs(top.y + top.height - positions.topLine)).toBeLessThan(3);
    expect(bottom.y + bottom.height).toBeLessThanOrEqual(positions.bottomLine - 30);
  });
}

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
