importScripts("env.js");

const DEBUG = self.DEV_MODE ?? false;
function log(...args) {
  if (DEBUG) console.log(...args);
}

const CACHE_STORAGE_KEY = "translationCache";
const MAX_CACHED_TRANSLATIONS = 300;
const MAX_CACHED_AUDIO = 30;
const REQUEST_TIMEOUT_MS = 8000;
const RETRY_DELAY_MS = 400;
const MAX_TERMS_PER_ENTRY = 5;
const MAX_EXAMPLES = 3;

const audioCache = new Map();
const pendingRequests = new Map();
let translationCachePromise = null;

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.tabs.create({ url: "https://getsublens.com/welcome.html" });
  }
});

log("[NSE] background service worker loaded");

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  log("[NSE] background received message", msg);

  if (msg?.type === "seekNetflixPlayer") {
    seekNetflixPlayer(sender.tab?.id, msg.timeMs)
      .then((result) => sendResponse(result))
      .catch((err) => {
        log("[NSE] seekNetflixPlayer failed", err);
        sendResponse({ ok: false, error: String(err) });
      });
    return true;
  }

  if (msg?.type === "tts") {
    if (typeof msg.text !== "string" || !msg.text.trim()) {
      sendResponse({ error: true });
      return;
    }
    getTts(msg.text, normalizeLang(msg.lang))
      .then((audio) => sendResponse({ audio }))
      .catch((err) => {
        log("[NSE] tts failed", err);
        sendResponse({ error: true });
      });
    return true;
  }

  if (msg?.type !== "translate") return;
  if (typeof msg.word !== "string" || !msg.word.trim()) {
    log("[NSE] invalid word, rejecting");
    sendResponse({ error: true });
    return;
  }
  resolveSourceLang(sender.tab, msg.sourceLang)
    .then((sl) => getTranslation(msg.word, sl, normalizeLang(msg.targetLang) || "en"))
    .then((result) => {
      log("[NSE] translate succeeded", result);
      sendResponse(result);
    })
    .catch((err) => {
      log("[NSE] translate failed", err);
      sendResponse({ error: true });
    });
  return true;
});

function normalizeLang(code) {
  if (typeof code !== "string") return null;
  const primary = code.trim().toLowerCase().split("-")[0];
  return primary || null;
}

function platformFromUrl(url) {
  if (typeof url !== "string") return null;
  try {
    const host = new URL(url).hostname;
    if (/(^|\.)youtube\.com$/.test(host)) return "youtube";
    if (/(^|\.)netflix\.com$/.test(host)) return "netflix";
    if (/(^|\.)primevideo\.com$/.test(host)) return "primevideo";
  } catch (err) {
    return null;
  }
  return null;
}

async function resolveSourceLang(tab, sourceSetting) {
  if (sourceSetting && sourceSetting !== "auto") return normalizeLang(sourceSetting) ?? "auto";

  const tabId = tab?.id;
  const platform = platformFromUrl(tab?.url);

  if (platform === "primevideo") return "auto";

  if (platform === "youtube") {
    const lang = normalizeLang(await getYouTubeSubtitleLang(tabId));
    if (lang) return lang;
    return "auto";
  }

  const track = await getNetflixSubtitleLang(tabId);
  if (track && !track.isNoneTrack && track.bcp47) {
    const lang = normalizeLang(track.bcp47);
    if (lang) return lang;
  }
  return "auto";
}

async function getYouTubeSubtitleLang(tabId) {
  if (!tabId) return null;

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: () => {
        try {
          const player = document.getElementById("movie_player");
          const track = player?.getOption?.("captions", "track");
          if (track) {
            const translated = track.translationLanguage?.languageCode;
            if (translated) return translated;
            if (track.languageCode) return track.languageCode;
          }
          const tracks = window.ytInitialPlayerResponse?.captions
            ?.playerCaptionsTracklistRenderer?.captionTracks;
          if (Array.isArray(tracks) && tracks[0]?.languageCode) return tracks[0].languageCode;
          return null;
        } catch (err) {
          return null;
        }
      }
    });
    return results?.[0]?.result ?? null;
  } catch (err) {
    log("[NSE] getYouTubeSubtitleLang failed", err);
    return null;
  }
}

async function getNetflixSubtitleLang(tabId) {
  if (!tabId) return null;

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: () => {
        try {
          const videoPlayer = window.netflix?.appContext?.state?.playerApp?.getAPI()?.videoPlayer;
          const sessionId = videoPlayer?.getAllPlayerSessionIds()?.[0];
          const player = sessionId !== undefined ? videoPlayer.getVideoPlayerBySessionId(sessionId) : null;
          const track = player?.getTimedTextTrack?.();
          if (!track) return null;
          return { bcp47: track.bcp47 ?? null, isNoneTrack: !!track.isNoneTrack };
        } catch (err) {
          return null;
        }
      }
    });
    return results?.[0]?.result ?? null;
  } catch (err) {
    log("[NSE] getNetflixSubtitleLang failed", err);
    return null;
  }
}

async function seekNetflixPlayer(tabId, timeMs) {
  if (!tabId) return { ok: false, error: "no tabId" };

  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: (timeMsArg) => {
      try {
        const videoPlayer = window.netflix?.appContext?.state?.playerApp?.getAPI()?.videoPlayer;
        const sessionId = videoPlayer?.getAllPlayerSessionIds()?.[0];
        const player = sessionId !== undefined ? videoPlayer.getVideoPlayerBySessionId(sessionId) : null;
        if (!player) return { ok: false, error: "player not found" };
        player.seek(timeMsArg);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: String(err) };
      }
    },
    args: [timeMs]
  });

  return results?.[0]?.result ?? { ok: false, error: "no result" };
}

function getTranslationCache() {
  translationCachePromise ??= chrome.storage.session
    .get(CACHE_STORAGE_KEY)
    .then((stored) => new Map(stored[CACHE_STORAGE_KEY] ?? []))
    .catch((err) => {
      log("[NSE] translation cache read failed", err);
      return new Map();
    });
  return translationCachePromise;
}

function readCache(cache, key) {
  if (!cache.has(key)) return null;
  const value = cache.get(key);
  cache.delete(key);
  cache.set(key, value);
  return value;
}

function writeCache(cache, key, value, maxEntries) {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > maxEntries) cache.delete(cache.keys().next().value);
}

function shareRequest(key, run) {
  const pending = pendingRequests.get(key);
  if (pending) return pending;

  const request = run().finally(() => pendingRequests.delete(key));
  pendingRequests.set(key, request);
  return request;
}

function getTranslation(word, sl, tl) {
  const key = JSON.stringify([sl, tl, word]);
  return shareRequest(`translate:${key}`, async () => {
    const cache = await getTranslationCache();
    const cached = readCache(cache, key);
    if (cached) return cached;

    const { result, complete } = await translate(word, sl, tl);
    if (complete) {
      writeCache(cache, key, result, MAX_CACHED_TRANSLATIONS);
      chrome.storage.session
        .set({ [CACHE_STORAGE_KEY]: [...cache] })
        .catch((err) => log("[NSE] translation cache write failed", err));
    }
    return result;
  });
}

function getTts(text, lang) {
  const key = JSON.stringify([lang, text]);
  return shareRequest(`tts:${key}`, async () => {
    const cached = readCache(audioCache, key);
    if (cached) return cached;

    const audio = await fetchTts(text, lang);
    writeCache(audioCache, key, audio, MAX_CACHED_AUDIO);
    return audio;
  });
}

function buildTranslateUrl(text, sl, tl, dataTypes) {
  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.searchParams.set("client", "gtx");
  url.searchParams.set("sl", sl);
  url.searchParams.set("tl", tl);
  for (const dataType of dataTypes) url.searchParams.append("dt", dataType);
  url.searchParams.set("q", text);
  return url.toString();
}

async function requestTranslateData(url) {
  const res = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (!res.ok) {
    const err = new Error(`translate request failed: ${res.type === "opaqueredirect" ? "redirected" : res.status}`);
    err.retryable = res.status >= 500;
    throw err;
  }

  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("unexpected translate response");
  return data;
}

async function requestTranslateDataWithRetry(url) {
  try {
    return await requestTranslateData(url);
  } catch (err) {
    const isNetworkError = err instanceof TypeError;
    if (!err.retryable && !isNetworkError) throw err;
    log("[NSE] translate request failed, retrying", err);
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return requestTranslateData(url);
  }
}

function joinSegments(data) {
  if (!Array.isArray(data[0])) return null;
  return data[0].map((segment) => segment?.[0] ?? "").join("") || null;
}

function trimEntries(raw) {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((entry) => Array.isArray(entry) && Array.isArray(entry[1]))
    .map(([partOfSpeech, terms]) => [partOfSpeech, terms.slice(0, MAX_TERMS_PER_ENTRY)]);
}

async function translate(word, sl, tl) {
  const url = buildTranslateUrl(word, sl, tl, ["t", "bd", "md", "ex"]);
  log("[NSE] fetching", url);
  const data = await requestTranslateDataWithRetry(url);

  const translation = joinSegments(data);
  const detectedSl = data[2] ?? sl;
  let definitions = extractDefinitionGroups(data[12]);
  let complete = translation !== null;

  if (definitions && normalizeLang(detectedSl) !== tl) {
    try {
      definitions = await translateDefinitionGroups(definitions, detectedSl, tl);
    } catch (err) {
      log("[NSE] definitions translation failed", err);
      complete = false;
    }
  }

  return {
    result: {
      word,
      translation,
      entries: trimEntries(data[1]),
      definitions,
      examples: data[13]?.[0]?.slice(0, MAX_EXAMPLES) ?? null,
      sourceLang: detectedSl
    },
    complete
  };
}

async function fetchTts(text, lang) {
  if (!lang || lang === "auto") throw new Error("tts language unavailable");

  const url = new URL("https://translate.google.com/translate_tts");
  url.searchParams.set("ie", "UTF-8");
  url.searchParams.set("client", "tw-ob");
  url.searchParams.set("tl", lang);
  url.searchParams.set("q", text);

  log("[NSE] fetching tts", url.toString());
  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`tts request failed: ${res.status}`);

  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `data:audio/mpeg;base64,${btoa(binary)}`;
}

function extractDefinitionGroups(raw, maxGroups = 2, maxPerGroup = 2) {
  if (!Array.isArray(raw)) return null;

  const groups = [];
  for (const [partOfSpeech, defs] of raw.slice(0, maxGroups)) {
    if (!partOfSpeech || !Array.isArray(defs)) continue;
    groups.push([partOfSpeech, defs.slice(0, maxPerGroup)]);
  }
  return groups.length > 0 ? groups : null;
}

async function translateText(text, sl, tl) {
  const data = await requestTranslateData(buildTranslateUrl(text, sl, tl, ["t"]));
  const translation = joinSegments(data);
  if (translation === null) throw new Error("empty translate response");
  return translation;
}

async function translateLines(lines, sl, tl) {
  const translated = (await translateText(lines.join("\n"), sl, tl)).split("\n").map((line) => line.trim());
  if (translated.length === lines.length && translated.every(Boolean)) return translated;

  log("[NSE] definition line count mismatch, translating one by one");
  return Promise.all(lines.map((line) => translateText(line, sl, tl)));
}

async function translateDefinitionGroups(groups, sl, tl) {
  const lines = groups
    .flatMap(([, defs]) => defs.map((def) => normalizeDefinitionText(def[0])))
    .filter(Boolean);
  if (lines.length === 0) return groups;

  const translatedLines = await translateLines(lines, sl, tl);

  let i = 0;
  return groups.map(([partOfSpeech, defs]) => [
    partOfSpeech,
    defs.map((def) => {
      if (!normalizeDefinitionText(def[0])) return def;
      const translated = translatedLines[i];
      i += 1;
      return [translated, def[1], def[2], def[3]];
    })
  ]);
}

function normalizeDefinitionText(text) {
  return typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
}
