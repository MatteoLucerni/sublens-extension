const PLAYER_SCRIPT = `
  function buildSilentVideoUrl(seconds) {
    const rate = 8000;
    const samples = rate * seconds;
    const buffer = new ArrayBuffer(44 + samples);
    const view = new DataView(buffer);
    const writeText = (offset, text) => [...text].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
    writeText(0, "RIFF");
    view.setUint32(4, 36 + samples, true);
    writeText(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    writeText(36, "data");
    view.setUint32(40, samples, true);
    new Uint8Array(buffer, 44).fill(128);
    return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
  }

  window.fake = {
    video: () => document.querySelector("video.main"),
    async loadMedia() {
      const video = this.video();
      video.muted = true;
      video.src = buildSilentVideoUrl(120);
      await new Promise((resolve) => video.addEventListener("loadeddata", resolve, { once: true }));
    },
    show(lines) {
      this.render(lines);
    },
    clear() {
      this.render([]);
    },
    captionDelay: 0,
    redrawDelay: 0,
    rewriteLines: false,
    playCues(cues) {
      let shown = "";
      let redrawFrom = 0;
      this.video().addEventListener("seeking", () => {
        if (this.redrawDelay === 0) return;
        redrawFrom = this.video().currentTime + this.redrawDelay;
        shown = "";
        this.clear();
      });
      const update = () => {
        const time = this.video().currentTime - this.captionDelay;
        const lines = cues.filter((cue) => time >= redrawFrom && time >= cue.start && time < cue.end).map((cue) => cue.text);
        if (lines.join("|") !== shown) {
          shown = lines.join("|");
          this.render(lines);
        }
        requestAnimationFrame(update);
      };
      update();
    }
  };
`;

const STYLE = `
  body { margin: 0; background: #222; }
  .player { position: relative; width: 960px; height: 540px; overflow: hidden; }
  video.main { position: absolute; inset: 0; width: 960px; height: 540px; }
  .captions { position: absolute; left: 0; right: 0; bottom: 60px; text-align: center; color: #fff; font: 28px Arial; }
  .controls { position: absolute; left: 0; right: 0; bottom: 0; height: 50px; }
`;

function page(body, script) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>player</title><style>${STYLE}</style></head>
    <body>${body}<input id="search"><script>${PLAYER_SCRIPT}${script}</script></body></html>`;
}

const PLATFORM_PAGES = {
  youtube: {
    url: "https://www.youtube.com/watch?v=test",
    setting: "youtubeEnabled",
    nativeLine: ".caption-visual-line",
    html: page(
      `<div id="movie_player" class="player"><video class="main"></video>
        <div id="ytp-caption-window-container"></div>
        <div class="controls ytp-chrome-bottom"><button class="ytp-subtitles-button" aria-pressed="true"></button></div>
      </div>`,
      `
      document.getElementById("movie_player").getOption = () => ({ languageCode: "en" });
      fake.render = (lines) => {
        const root = fake.video().closest(".player").querySelector("#ytp-caption-window-container");
        const reused = fake.rewriteLines && lines.length > 0 ? root.querySelector(".caption-window") : null;
        if (!reused) root.replaceChildren();
        if (lines.length === 0) return;
        const win = reused ?? document.createElement("div");
        win.className = "caption-window captions";
        while (win.children.length > lines.length) win.lastElementChild.remove();
        for (const [i, text] of lines.entries()) {
          const oldSegment = win.children[i]?.querySelector(".ytp-caption-segment");
          if (oldSegment) {
            if (oldSegment.textContent !== text) oldSegment.textContent = text;
            continue;
          }
          const row = document.createElement("div");
          const line = document.createElement("span");
          line.className = "caption-visual-line";
          const segment = document.createElement("span");
          segment.className = "ytp-caption-segment";
          segment.textContent = text;
          line.append(segment);
          row.append(line);
          win.append(row);
        }
        if (!reused) root.append(win);
      };
      fake.setCaptions = (on) => document.querySelector(".ytp-subtitles-button").setAttribute("aria-pressed", String(on));
      `
    )
  },
  netflix: {
    url: "https://www.netflix.com/watch/1",
    setting: "netflixEnabled",
    nativeLine: ".player-timedtext-text-container",
    html: page(
      `<div class="player"><video class="main"></video><div class="player-timedtext"></div>
        <div class="controls" data-uia="controls-standard"></div></div>`,
      `
      let captionsOn = true;
      window.fakeSeeks = [];
      const session = {
        getTimedTextTrack: () => ({ bcp47: "en", isNoneTrack: !captionsOn, isForcedNarrative: false }),
        seek: (timeMs) => { fakeSeeks.push(timeMs); fake.video().currentTime = timeMs / 1000; }
      };
      window.netflix = { appContext: { state: { playerApp: { getAPI: () => ({ videoPlayer: {
        getAllPlayerSessionIds: () => ["s1"],
        getVideoPlayerBySessionId: () => session
      } }) } } } };
      fake.render = (lines) => {
        const root = document.querySelector(".player-timedtext");
        root.replaceChildren();
        if (lines.length === 0) return;
        const container = document.createElement("div");
        container.className = "player-timedtext-text-container captions";
        lines.forEach((text, i) => {
          if (i > 0) container.append(document.createElement("br"));
          const span = document.createElement("span");
          span.textContent = text;
          container.append(span);
        });
        root.append(container);
      };
      fake.setCaptions = (on) => { captionsOn = on; };
      `
    )
  },
  primevideo: {
    url: "https://www.primevideo.com/detail/test",
    setting: "primeVideoEnabled",
    nativeLine: ".atvwebplayersdk-captions-text",
    html: page(
      `<video class="preview" style="width:80px;height:45px"></video>
      <div class="player atvwebplayersdk-player-container"><video class="main"></video>
        <svg width="10" height="10"></svg><div class="title">Episode title 12:34</div>
        <div class="slot captions"></div></div>`,
      `
      const key = "atvwebplayersdk_html5_previous_captions";
      localStorage.setItem(key, "en");
      fake.render = (lines) => {
        const slot = document.querySelector(".slot");
        if (lines.length === 0) { slot.replaceChildren(); return; }
        let line = slot.querySelector(".atvwebplayersdk-captions-text");
        if (!line) {
          line = document.createElement("span");
          line.className = "atvwebplayersdk-captions-text";
          slot.append(line);
        }
        line.replaceChildren(...lines.flatMap((text, i) => (i > 0 ? [document.createElement("br"), text] : [text])));
      };
      fake.setCaptions = (on) => (on ? localStorage.setItem(key, "en") : localStorage.removeItem(key));
      `
    )
  }
};

module.exports = { PLATFORM_PAGES };
