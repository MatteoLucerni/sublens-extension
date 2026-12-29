const DEBUG = self.DEV_MODE ?? false;
function log(...args) {
  if (DEBUG) console.log("[NSE]", ...args);
}

const SELECTOR_CHAIN = PLATFORM.subtitleSelectors;
const CONTROLS_SELECTOR_CHAIN = PLATFORM.controlsSelectors;
const FALLBACK_CONTROLS_HEIGHT = 110;
const MAX_CONTROLS_RESERVED_RATIO = 0.3;
const MIN_VIDEO_SIZE_PX = 40;
const BOTTOM_BAND_RATIO = 0.6;
const OVERLAY_SIDE_PADDING_RATIO = 0.02;
const OVERLAY_MIN_SIDE_PADDING_PX = 8;
const LINE_ADJACENT_GAP_PX = 2;
const LAYOUT_CHECK_INTERVAL_MS = 250;
const LAYOUT_SETTLE_MS = 1000;
const ONBOARDING_BLOCKED_EVENTS = [
  "pointerdown",
  "pointerup",
  "mousedown",
  "mouseup",
  "click",
  "dblclick",
  "keydown",
  "keyup"
];
const CLIP_SPREAD_PX = 5000;
const FRAME_CLIP_MAX_DEPTH = 12;
const NATIVE_ALIGN_TOLERANCE_PX = 4;
const BLUR_RATIO = 0.24;
const MIN_BLUR_PX = 6;
const MAX_BLUR_PX = 22;
const STYLE_PROPS = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "color",
  "text-shadow",
  "line-height",
  "text-align",
  "direction",
  "letter-spacing"
];
const TOKEN_REGEX = /[\p{L}\p{M}'’]+|[^\p{L}\p{M}'’]+/gu;
const NON_WORD_CHAR_REGEX = /[^\p{L}\p{M}'’]/gu;
const LETTER_REGEX = /\p{L}/u;
const LEADING_QUOTES_REGEX = /^['’]+/;
const TRAILING_QUOTES_REGEX = /['’]+$/;

const SELECTION_DEBOUNCE_MS = 1200;
const CUE_HISTORY_EPSILON_SEC = 0.05;
const CUE_MATCH_WINDOW_SEC = 0.5;
const CAPTION_GROWTH_MIN_RATIO = 0.7;
const UNDRAWN_REPLAY_MAX_GAP_SEC = 3;
const PAUSE_BEFORE_NEXT_CUE_SEC = 0.05;
const PAUSE_RECHECK_MIN_MS = 250;
const PAUSE_CONFIRM_USER_MS = 600;
const IDLE_RELEASE_DELAY_MS = 150;
const HOVER_MOVE_MIN_PX = 4;
const CUE_HISTORY_MAX_AGE_SEC = 30;
const CUE_JUMP_SEEK_GRACE_MS = 3000;
const USER_SEEK_MIN_SEC = 1;
const CUE_MIN_DURATION_SEC = 0.3;
const BACK_BUTTON_GAP_PX = 10;
const BACK_BUTTON_MIN_SIZE_PX = 24;
const BACK_BUTTON_MAX_SIZE_PX = 40;
const BACK_BUTTON_SIZE_RATIO = 0.8;

let activeLines = [];
let currentContainer = null;
let maxControlsHeight = 0;
let lastControlsHeight = 0;
let reservedControlsHeight = 0;
let frameMovedUntil = 0;
let lastLayoutKey = "";
let layoutPending = false;
let layoutSettleUntil = 0;
let layoutWatchTimer = null;
let videoCache = null;

let extensionPaused = false;
let wasPlayingBeforePause = false;
let interactionMediaKey = null;
let idleReleaseTimer = null;
let lastPointer = null;
let coveredClipFrame = null;
let stillHoverOrigin = null;
let overlayPress = false;
let selectionStart = null;
let selectionEnd = null;
let selectionTimer = null;

let dragAnchor = null;
let dragActive = false;
let suppressClickAfterDrag = false;
let currentTtsAudio = null;
let ttsRequestId = 0;

let cueHistory = [];
let cueIndex = -1;
let cueHistoryMediaKey = null;
let cueJumpSeekUntil = 0;
let cueJumpSeeks = [];
let backgroundSeekFailed = false;
let lastKnownVideoTime = 0;
let captionSeenTimes = new WeakMap();
let replayedCue = null;
let replayFromTime = 0;
let replayLanded = false;
let pauseScheduleCleanup = null;
let pauseScheduleTimer = null;
let cueToPauseAtEnd = null;
let replayHeld = false;
let cueRestartable = false;
let backButton = null;

let settings = { ...NSE_SETTINGS_DEFAULTS };

function applyBlurSettingToAllOverlays() {
  document.documentElement.classList.toggle("nse-blur-disabled", !settings.subtitleBlurEnabled);
}

function getVideo() {
  if (!PLATFORM.selectVideo) return document.querySelector("video");
  if (videoCache && videoCache.isConnected) return videoCache;
  videoCache = PLATFORM.selectVideo();
  if (videoCache) queueMicrotask(() => { videoCache = null; });
  return videoCache;
}

function getActivePlayer() {
  if (!PLATFORM.playerFrameSelector) return null;
  return getVideo()?.closest(PLATFORM.playerFrameSelector) ?? null;
}

function isExtensionContextValid() {
  return !!chrome.runtime?.id;
}

function getAppendTarget() {
  return document.fullscreenElement ?? document.body;
}

function reparentToCurrentTarget(el) {
  const target = getAppendTarget();
  if (el.parentElement !== target) target.appendChild(el);
}

function isPopupOpen() {
  return !!document.getElementById("nse-popup");
}
