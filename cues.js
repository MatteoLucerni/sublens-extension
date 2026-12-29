function getCueMediaKey(video) {
  return `${location.pathname}|${video.currentSrc}`;
}

function resetCueHistory() {
  cueHistory = [];
  cueIndex = -1;
  cueHistoryMediaKey = null;
  cueRestartable = false;
  replayedCue = null;
  clearPauseSchedule();
}

function getCueLastSeenTime(entry) {
  return entry.endTime ?? entry.time;
}

function pruneStaleCues(now) {
  let stale = 0;
  while (stale < cueIndex && now - getCueLastSeenTime(cueHistory[stale]) > CUE_HISTORY_MAX_AGE_SEC) {
    stale++;
  }
  if (stale === 0) return;
  cueHistory.splice(0, stale);
  cueIndex -= stale;
  log("pruneStaleCues: dropped", stale, "stale cues");
}

function isAwaitingJumpLanding(video) {
  if (!replayedCue || replayLanded) return false;
  if (video.currentTime < replayFromTime) replayLanded = true;
  return !replayLanded && performance.now() < cueJumpSeekUntil;
}

function noteCaptionChange(container, records) {
  if (records.every((record) => record.type === "attributes")) return;
  const video = getVideo();
  if (!video) return;
  const time = video.currentTime;
  const lineContainers = getLineContainers(container);
  const texts = new Set(lineContainers.map(getLineText));
  for (const lineEl of lineContainers) {
    if (!captionSeenTimes.has(lineEl)) captionSeenTimes.set(lineEl, time);
  }
  for (const line of activeLines) {
    if (line.lineEl.isConnected || texts.has(line.lastText)) line.goneTime = null;
    else line.goneTime ??= time;
  }
  if (!cueToPauseAtEnd) return;
  const pauseLines = activeLines.filter((line) => line.cue === cueToPauseAtEnd);
  if (pauseLines.length > 0 && pauseLines.every((line) => line.goneTime != null)) {
    markCueEnded(cueToPauseAtEnd, time);
  }
}

function getCaptionSeenTime(lineEls, fallbackTime) {
  return Math.min(...lineEls.map((lineEl) => captionSeenTimes.get(lineEl) ?? fallbackTime));
}

function endCuesOfLines(endedLines, time) {
  const endTimes = new Map();
  for (const { cue, goneTime } of endedLines) {
    if (!cue || activeLines.some((line) => line.cue === cue)) continue;
    endTimes.set(cue, Math.max(endTimes.get(cue) ?? 0, goneTime ?? time));
  }
  for (const [cue, endTime] of endTimes) markCueEnded(cue, endTime);
}

function markCueEnded(entry = cueHistory[cueIndex], time = getVideo()?.currentTime) {
  const video = getVideo();
  if (!video || !entry || !cueHistory.includes(entry)) return;
  if (entry.endTime != null && entry !== cueToPauseAtEnd) return;
  if (video.seeking || isAwaitingJumpLanding(video)) return;
  if (time > video.currentTime + CUE_HISTORY_EPSILON_SEC || time - entry.time < CUE_MIN_DURATION_SEC) return;
  entry.endTime = time;
  log("markCueEnded: endTime", entry.endTime, "for cue started at", entry.time);
  if (entry !== cueToPauseAtEnd) return;
  clearPauseSchedule();
  video.pause();
  if (PLATFORM.rewindToCueEnd) video.currentTime = Math.max(entry.time, time - getPauseMargin());
  log("markCueEnded: paused at end of replayed cue");
}

function areCueTextsRelated(texts, otherTexts) {
  return texts.some((text) =>
    otherTexts.some((other) => text && other && (text.startsWith(other) || other.startsWith(text)))
  );
}

function findKnownCueIndex(texts, time) {
  let best = -1;
  let bestDistance = Infinity;
  cueHistory.forEach((entry, i) => {
    const end = entry.endTime ?? cueHistory[i + 1]?.time ?? entry.time + CUE_MATCH_WINDOW_SEC;
    if (time < entry.time - CUE_MATCH_WINDOW_SEC || time >= end - CUE_HISTORY_EPSILON_SEC) return;
    const distance = Math.abs(entry.time - time);
    if (distance >= bestDistance || !areCueTextsRelated(texts, entry.texts)) return;
    best = i;
    bestDistance = distance;
  });
  if (best !== -1) return best;
  return cueHistory.findIndex((entry) => Math.abs(entry.time - time) < CUE_HISTORY_EPSILON_SEC);
}

function isLateReplayRedraw(texts) {
  if (replayedCue.endTime != null) return false;
  if (activeLines.some((line) => line.cue === replayedCue)) return false;
  return areCueTextsRelated(texts, replayedCue.texts);
}

function recordCueStart(texts = [], time = getVideo()?.currentTime) {
  const video = getVideo();
  if (!video) return null;

  const mediaKey = getCueMediaKey(video);
  if (cueHistoryMediaKey !== mediaKey) {
    if (cueHistory.length > 0) log("recordCueStart: media changed, resetting history");
    resetCueHistory();
    cueHistoryMediaKey = mediaKey;
  }

  if (isAwaitingJumpLanding(video) || time > video.currentTime + CUE_HISTORY_EPSILON_SEC) {
    log("recordCueStart: ignored, rendered before the last seek", time);
    return null;
  }

  const knownIndex = findKnownCueIndex(texts, time);
  if (replayedCue) {
    const replayedIndex = cueHistory.indexOf(replayedCue);
    if (knownIndex !== -1 && knownIndex <= replayedIndex) {
      log("recordCueStart: replayed cue rendered again", time);
      return cueHistory[knownIndex];
    }
    if (isLateReplayRedraw(texts)) {
      log("recordCueStart: replayed cue rendered late", time);
      return replayedCue;
    }
    if (knownIndex === -1 && time < (replayedCue.endTime ?? replayedCue.time) - CUE_HISTORY_EPSILON_SEC) {
      log("recordCueStart: rendered during the replay", time);
      return replayedCue;
    }
    replayedCue = null;
  }

  cueRestartable = true;
  if (knownIndex !== -1) {
    cueIndex = knownIndex;
    cueHistory[knownIndex].endTime = null;
    log("recordCueStart: replaying known cue", time, "cueIndex", cueIndex);
    return cueHistory[knownIndex];
  }

  const entry = { time, endTime: null, texts };
  cueHistory = cueHistory.slice(0, cueIndex + 1).filter((known) => known.time < time);
  cueHistory.push(entry);
  cueIndex = cueHistory.length - 1;
  pruneStaleCues(time);
  log("recordCueStart: pushed", time, "cueIndex", cueIndex, "historyLength", cueHistory.length);
  return entry;
}

function onVideoTimeUpdate(e) {
  lastKnownVideoTime = e.target.currentTime;
  isAwaitingJumpLanding(e.target);
}

function onVideoSeeking(e) {
  const video = e.target;
  const previousTime = lastKnownVideoTime;
  lastKnownVideoTime = video.currentTime;
  isAwaitingJumpLanding(video);
  if (performance.now() < cueJumpSeekUntil) return;
  if (Math.abs(video.currentTime - previousTime) < USER_SEEK_MIN_SEC) return;
  log("onVideoSeeking: external seek from", previousTime, "to", video.currentTime, "resetting history");
  resetCueHistory();
}

function isPauseScheduled() {
  return pauseScheduleTimer !== null || pauseScheduleCleanup !== null || cueToPauseAtEnd !== null;
}

function getPauseMargin() {
  return PLATFORM.pauseBeforeCueSec ?? PAUSE_BEFORE_NEXT_CUE_SEC;
}

function clearPauseSchedule() {
  cueToPauseAtEnd = null;
  if (pauseScheduleCleanup) {
    pauseScheduleCleanup();
    pauseScheduleCleanup = null;
  }
  clearTimeout(pauseScheduleTimer);
  pauseScheduleTimer = null;
}

function schedulePauseBeforeTime(endTime) {
  const video = getVideo();
  if (!video) return;
  clearPauseSchedule();
  const margin = getPauseMargin();

  let rafId = null;
  const check = () => {
    if (video.currentTime >= endTime - margin) {
      clearPauseSchedule();
      video.pause();
      log("schedulePauseBeforeTime: paused at end of previous cue", video.currentTime);
      return;
    }
    rafId = requestAnimationFrame(check);
  };
  rafId = requestAnimationFrame(check);
  pauseScheduleCleanup = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
  };

  pauseScheduleTimer = setTimeout(() => {
    clearPauseSchedule();
    video.pause();
    log("schedulePauseBeforeTime: safety timeout fallback pause");
  }, PAUSE_SCHEDULE_SAFETY_MS);
}

function getPreviousCue(video) {
  if (cueIndex <= 0) return null;
  if (cueHistoryMediaKey !== getCueMediaKey(video)) return null;
  if (PLATFORM.areCaptionsEnabled && !PLATFORM.areCaptionsEnabled()) return null;
  const target = cueHistory[cueIndex - 1];
  if (!target) return null;
  const now = video.currentTime;
  const lastSeen = getCueLastSeenTime(target);
  if (target.time >= now) return null;
  if (lastSeen > now + CUE_HISTORY_EPSILON_SEC) return null;
  if (now - lastSeen > CUE_HISTORY_MAX_AGE_SEC) return null;
  return target;
}

function getRestartableCue(video) {
  if (!cueRestartable || activeLines.length === 0) return null;
  if (cueHistoryMediaKey !== getCueMediaKey(video)) return null;
  const entry = cueHistory[cueIndex];
  if (!entry || entry.endTime != null) return null;
  if (video.currentTime <= entry.time + CUE_HISTORY_EPSILON_SEC) return null;
  return entry;
}

function getBackTarget(video) {
  const current = getRestartableCue(video);
  if (current) return { entry: current, restart: true };
  const previous = getPreviousCue(video);
  return previous ? { entry: previous, restart: false } : null;
}

function hasBackTarget() {
  const video = getVideo();
  return !!video && getBackTarget(video) !== null;
}

async function jumpToPreviousCue() {
  log("jumpToPreviousCue: called, cueIndex", cueIndex, "historyLength", cueHistory.length);
  const video = getVideo();
  if (!video) {
    log("jumpToPreviousCue: no video element found, aborting");
    return;
  }
  const backTarget = getBackTarget(video);
  if (!backTarget) {
    log("jumpToPreviousCue: no valid cue available, aborting");
    return;
  }

  const { entry: target, restart } = backTarget;
  if (!restart) cueIndex -= 1;
  cueRestartable = false;
  log("jumpToPreviousCue: target", target, "restart", restart, "new cueIndex", cueIndex);

  cancelSelection();
  removePopup();

  clearPauseSchedule();
  replayedCue = target;
  replayFromTime = video.currentTime;
  replayLanded = false;

  cueJumpSeekUntil = performance.now() + CUE_JUMP_SEEK_GRACE_MS;
  const timeMs = Math.max(0, Math.round(target.time * 1000));
  const seeked = await seekPlayer(timeMs);
  if (!seeked) {
    log("jumpToPreviousCue: falling back to video.currentTime");
    cueJumpSeekUntil = performance.now() + CUE_JUMP_SEEK_GRACE_MS;
    video.currentTime = target.time;
  }
  if (restart) target.endTime = null;

  extensionPaused = false;
  wasPlayingBeforePause = false;
  video.play().catch((err) => log("jumpToPreviousCue: video.play() rejected", err));
  updateBackButton();

  if (!cueHistory.includes(target)) return;
  if (target.endTime != null) {
    schedulePauseBeforeTime(target.endTime);
  } else {
    clearPauseSchedule();
    cueToPauseAtEnd = target;
  }
}
