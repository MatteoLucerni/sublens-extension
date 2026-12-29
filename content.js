let nseStarted = false;
let subtitleObserver = null;
let containerWatchdog = null;
let videoResizeObserver = null;
let observedVideo = null;

async function seekPlayer(timeMs) {
  if (!PLATFORM.usesBackgroundSeek) {
    const video = getVideo();
    if (!video) return false;
    video.currentTime = timeMs / 1000;
    log("seekPlayer: direct video seek", video.currentTime);
    return true;
  }
  try {
    const result = await chrome.runtime.sendMessage({ type: "seekNetflixPlayer", timeMs });
    log("seekPlayer: result", result);
    return !!result?.ok;
  } catch (err) {
    log("seekPlayer: message failed", err);
    return false;
  }
}

function findCanonicalContainer() {
  for (const selector of SELECTOR_CHAIN) {
    const el = document.querySelector(selector);
    if (el) return el;
  }
  return null;
}

function findSubtitleContainer() {
  const canonical = findCanonicalContainer();
  if (canonical) {
    log("container found via selector", canonical);
    return canonical;
  }
  if (PLATFORM.allowStructuralFallback === false) return null;
  const fallback = findStructuralFallback();
  if (fallback) log("container found via structural fallback", fallback);
  return fallback;
}

function findStructuralFallback() {
  const video = getVideo();
  if (!video) {
    log("structural fallback: no video element found");
    return null;
  }
  const videoRect = video.getBoundingClientRect();

  for (const div of document.querySelectorAll("div")) {
    if (getComputedStyle(div).position !== "absolute") continue;
    if (!div.textContent.trim()) continue;

    const rect = div.getBoundingClientRect();
    const insideVideo =
      rect.left >= videoRect.left &&
      rect.right <= videoRect.right &&
      rect.top >= videoRect.top &&
      rect.bottom <= videoRect.bottom;

    if (insideVideo) return div.parentElement ?? div;
  }
  return null;
}

function hasImageSubtitles(container) {
  return !!container.querySelector("svg, img");
}

function filterIgnoredLines(lines) {
  if (!PLATFORM.isIgnoredLine) return lines;
  return lines.filter((lineEl) => !PLATFORM.isIgnoredLine(lineEl));
}

function getLineContainers(container) {
  const matches = filterIgnoredLines(Array.from(container.querySelectorAll(PLATFORM.lineContainerSelector)));
  if (matches.length > 0) return matches;
  if (PLATFORM.lineContainerFallbackSelector) {
    const fallback = filterIgnoredLines(Array.from(container.querySelectorAll(PLATFORM.lineContainerFallbackSelector)));
    if (fallback.length > 0) return fallback;
  }
  if (PLATFORM.allowContainerTextFallback === false) return [];
  return container.textContent.trim() ? [container] : [];
}

function logDomSnapshot(container) {
  if (!DEBUG) return;
  log("container.outerHTML", container.outerHTML);
  log("container.textContent", JSON.stringify(container.textContent));
}

function isInteractionLocked() {
  return isPopupOpen() || selectionStart !== null;
}

function resyncSubtitles() {
  if (currentContainer) processSubtitle(currentContainer);
}

function processSubtitle(container) {
  log("processSubtitle fired");
  observeVideoResize();
  logDomSnapshot(container);

  if (PLATFORM.usesImageSubtitleGuard !== false && hasImageSubtitles(container)) {
    log("image subtitles detected, skipping");
    if (!isInteractionLocked()) removeAllOverlays();
    return;
  }

  const lineContainers = getLineContainers(container);
  log("lineContainers found", lineContainers.length, lineContainers);
  if (lineContainers.length === 0) {
    if (!isInteractionLocked()) removeAllOverlays();
    return;
  }

  reconcileLines(lineContainers);
}

function watchContainer(container) {
  log("watchContainer started", container);
  currentContainer = container;

  const debounceMs = PLATFORM.processDebounceMs;
  let processTimer = null;
  const scheduleProcess = () => {
    if (debounceMs <= 0) {
      processSubtitle(container);
      return;
    }
    clearTimeout(processTimer);
    processTimer = setTimeout(() => processSubtitle(container), debounceMs);
  };

  subtitleObserver = new MutationObserver((records) => {
    if (debounceMs > 0) noteCaptionChange(container, records);
    scheduleProcess();
  });
  subtitleObserver.observe(container, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["style"]
  });
  processSubtitle(container);
  observeVideoResize();
}

function observeVideoResize() {
  const video = getVideo();
  if (!video || video === observedVideo) return;
  if (observedVideo) detachVideoListeners(observedVideo);
  if (videoResizeObserver) videoResizeObserver.disconnect();
  observedVideo = video;
  attachVideoListeners(video);
  videoResizeObserver = new ResizeObserver(() => repositionAllOverlays());
  videoResizeObserver.observe(video);
}

function teardownVideo() {
  if (videoResizeObserver) {
    videoResizeObserver.disconnect();
    videoResizeObserver = null;
  }
  if (observedVideo) {
    detachVideoListeners(observedVideo);
    observedVideo = null;
  }
}

function buildOnboarding() {
  const backdrop = document.createElement("div");
  backdrop.id = "nse-onboard";
  backdrop.className = "nse-onboard-backdrop";

  const card = document.createElement("div");
  card.className = "nse-onboard-card";

  const title = document.createElement("h1");
  title.className = "nse-onboard-title";
  title.appendChild(document.createTextNode("Sub"));
  const accent = document.createElement("span");
  accent.className = "nse-onboard-accent";
  accent.textContent = "lens";
  title.appendChild(accent);
  card.appendChild(title);

  const desc = document.createElement("p");
  desc.className = "nse-onboard-desc";
  desc.textContent =
    "Choose the language you want subtitles translated into. The subtitle language is detected automatically, and you can change everything later from the toolbar icon.";
  card.appendChild(desc);

  const label = document.createElement("label");
  label.className = "nse-onboard-label";
  label.textContent = "Translate to";
  card.appendChild(label);

  const select = document.createElement("select");
  select.className = "nse-onboard-select";
  for (const [code, name] of NSE_LANGUAGES) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = name;
    select.appendChild(option);
  }
  select.value = settings.translationTargetLang;
  card.appendChild(select);

  const button = document.createElement("button");
  button.className = "nse-onboard-btn";
  button.textContent = "Get started";
  button.addEventListener("click", async () => {
    const lang = select.value;
    settings.translationTargetLang = lang;
    await nseSetSetting("translationTargetLang", lang);
    await nseSetOnboarded(true);
    backdrop.remove();
  });
  card.appendChild(button);

  backdrop.appendChild(card);
  return backdrop;
}

async function showOnboardingIfFirstRun() {
  if (document.getElementById("nse-onboard")) return;
  if (await nseGetOnboarded()) return;
  if (document.getElementById("nse-onboard")) return;
  document.body.appendChild(buildOnboarding());
}

function syncSubtitleContainer() {
  const found = findCanonicalContainer();
  if (!found) {
    if (subtitleObserver) {
      subtitleObserver.disconnect();
      subtitleObserver = null;
    }
    if (currentContainer || activeLines.length > 0) {
      removeAllOverlays();
      currentContainer = null;
      resetCueHistory();
    }
    return;
  }
  if (found === currentContainer && subtitleObserver) return;

  log("syncSubtitleContainer: (re)attaching to current container", found);
  if (subtitleObserver) {
    subtitleObserver.disconnect();
    subtitleObserver = null;
  }
  if (currentContainer && currentContainer !== found) {
    removeAllOverlays();
    resetCueHistory();
  }
  watchContainer(found);
}

function init() {
  log("init() called");
  const existing = findSubtitleContainer();
  if (existing) watchContainer(existing);

  if (!containerWatchdog) {
    let syncTimer = null;
    containerWatchdog = new MutationObserver(() => {
      if (syncTimer) return;
      syncTimer = setTimeout(() => {
        syncTimer = null;
        syncSubtitleContainer();
      }, 200);
    });
    containerWatchdog.observe(document.body, { childList: true, subtree: true });
  }
}

function isCurrentPlatformEnabled() {
  if (PLATFORM.name === "youtube") return settings.youtubeEnabled;
  if (PLATFORM.name === "primevideo") return settings.primeVideoEnabled;
  return settings.netflixEnabled;
}

function startExtension() {
  if (nseStarted) return;
  nseStarted = true;
  log("startExtension");
  if (!layoutWatchTimer) layoutWatchTimer = setInterval(checkOverlayLayout, LAYOUT_CHECK_INTERVAL_MS);
  init();
  showOnboardingIfFirstRun();
}

function stopExtension() {
  if (!nseStarted) return;
  nseStarted = false;
  log("stopExtension");
  if (subtitleObserver) {
    subtitleObserver.disconnect();
    subtitleObserver = null;
  }
  if (containerWatchdog) {
    containerWatchdog.disconnect();
    containerWatchdog = null;
  }
  teardownVideo();
  clearInterval(layoutWatchTimer);
  layoutWatchTimer = null;
  cancelSelection();
  removePopup();
  removeAllOverlays();
  document.getElementById("nse-onboard")?.remove();
  currentContainer = null;
  resetCueHistory();
}

function applyEnabledState() {
  const enabled = isCurrentPlatformEnabled();
  document.documentElement.classList.toggle(`nse-platform-${PLATFORM.name}`, enabled);
  if (enabled) startExtension();
  else stopExtension();
}

function isEditableTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function onGlobalKeydown(e) {
  if (e.key !== "ArrowLeft") return;
  if (!nseStarted) return;
  log("onGlobalKeydown: ArrowLeft detected", "repeat", e.repeat, "target", e.target);
  if (!settings.jumpToPreviousSubtitleOnBack) return;
  if (e.repeat) return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (isEditableTarget(e.target)) return;
  if (!getVideo()) return;
  if (!hasBackTarget()) return;

  e.preventDefault();
  e.stopPropagation();
  jumpToPreviousCue();
}

log("content script loaded", location.href);

document.documentElement.classList.add(`nse-platform-${PLATFORM.name}`);

nseGetSettings().then((loaded) => {
  settings = loaded;
  applyBlurSettingToAllOverlays();
  applyEnabledState();
});

nseOnSettingsChanged((changed) => {
  Object.assign(settings, changed);
  if ("subtitleBlurEnabled" in changed) applyBlurSettingToAllOverlays();
  if ("showPreviousSubtitleButton" in changed) updateBackButton();
  if ("netflixEnabled" in changed || "youtubeEnabled" in changed || "primeVideoEnabled" in changed) applyEnabledState();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.onboardingCompleted?.newValue) {
    document.getElementById("nse-onboard")?.remove();
  }
});

document.addEventListener("keydown", onGlobalKeydown, { capture: true });

window.addEventListener("resize", repositionAllOverlays);

document.addEventListener("fullscreenchange", () => {
  log("fullscreenchange", document.fullscreenElement);
  maxControlsHeight = 0;
  for (const line of activeLines) reparentToCurrentTarget(line.overlay);
  removePopup();
  repositionAllOverlays();
});

window.addEventListener("yt-navigate-finish", () => {
  log("yt-navigate-finish", location.href);
  if (!nseStarted) return;
  removeAllOverlays();
  resetCueHistory();
  syncSubtitleContainer();
});
