const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { webcrypto } = require("crypto");

const ROOT = path.resolve(__dirname, "../..");

function readSources(files) {
  return files.map((file) => fs.readFileSync(path.join(ROOT, file), "utf8")).join("\n");
}

function loadCues() {
  const video = {
    currentTime: 0,
    currentSrc: "blob:episode-1",
    seeking: false,
    paused: false,
    isConnected: true,
    play() {
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
    }
  };
  const clock = { now: 0 };
  const context = vm.createContext({
    console,
    URL,
    location: { hostname: "www.youtube.com", pathname: "/watch" },
    document: {
      querySelector: (selector) => (selector === "video" ? video : null),
      querySelectorAll: (selector) => (selector === "video" ? [video] : [])
    },
    performance: { now: () => clock.now },
    setTimeout: () => 1,
    clearTimeout: () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    queueMicrotask,
    updateBackButton: () => {},
    cancelSelection: () => {},
    removePopup: () => {},
    seekPlayer: async (timeMs) => {
      video.currentTime = timeMs / 1000;
      return true;
    }
  });
  context.self = context;
  const source = readSources(["env.js", "settings.js", "platforms.js", "core.js", "cues.js"]);
  const bridge = `
    self.DEV_MODE = false;
    globalThis.api = {
      recordCueStart, markCueEnded, onVideoSeeking, onVideoTimeUpdate, jumpToPreviousCue, getBackTarget, resetCueHistory,
      isPauseScheduled, NSE_PLATFORMS, nseDetectPlatform, TOKEN_REGEX, LETTER_REGEX,
      CUE_HISTORY_MAX_AGE_SEC,
      setOnScreen(value) { activeLines = value ? [{}] : []; },
      releaseSuppression() { suppressHistoryCapture = false; },
      state() { return { history: cueHistory.map((entry) => ({ ...entry })), index: cueIndex }; }
    };`;
  vm.runInContext(source.replace(/self\.DEV_MODE = true;?/, "self.DEV_MODE = false;") + bridge, context);
  return { api: context.api, video, clock, context };
}

function loadBackground({ fetch, session = {} }) {
  let onMessage = null;
  const context = vm.createContext({
    console,
    URL,
    AbortSignal,
    TypeError,
    crypto: webcrypto,
    btoa,
    fetch,
    setTimeout: (callback) => setTimeout(callback, 0),
    importScripts: () => {},
    chrome: {
      runtime: {
        onInstalled: { addListener: () => {} },
        onMessage: { addListener: (listener) => (onMessage = listener) }
      },
      tabs: { create: () => {} },
      scripting: { executeScript: async () => [{ result: null }] },
      storage: {
        session: {
          get: async (key) => (key in session ? { [key]: structuredClone(session[key]) } : {}),
          set: async (values) => Object.assign(session, structuredClone(values))
        }
      }
    }
  });
  context.self = context;
  vm.runInContext(readSources(["background.js"]), context);
  const send = (message, url = "https://www.primevideo.com/detail/x") =>
    new Promise((resolve) => onMessage(message, { tab: { id: 1, url } }, resolve));
  return { send, session };
}

module.exports = { loadCues, loadBackground };
