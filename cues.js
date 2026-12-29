function getCueMediaKey(video) {
  return `${location.pathname}|${video.currentSrc}`;
}

function resetCueHistory() {
  cueHistory = [];
  cueIndex = -1;
  cueHistoryMediaKey = null;
  cueRestartable = false;
  replayedCue = null;
  backgroundSeekFailed = false;
  replayHeld = false;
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

function isCaptionGrowth(oldText, text) {
  if (!oldText.trim()) return false;
  let common = 0;
  while (common < oldText.length && oldText[common] === text[common]) common++;
  return common >= oldText.length * CAPTION_GROWTH_MIN_RATIO;
}

function isSameCaptionLine(line, text) {
  if (!PLATFORM.rewritesCaptionLines || isCaptionGrowth(line.lastText, text)) return true;
  return replayedCue !== null && line.cue === replayedCue && !!text.trim() && line.lastText.startsWith(text);
}

function noteCaptionChange(container, records) {
  if (records.every((record) => record.type === "attributes")) return;
  const video = getVideo();
  if (!video) return;
  const time = video.currentTime;
  const lineContainers = getLineContainers(container);
  const texts = new Map(lineContainers.map((lineEl) => [lineEl, getLineText(lineEl)]));
  for (const [lineEl, text] of texts) {
    const seen = captionSeenTimes.get(lineEl);
    const sameLine = seen && (!PLATFORM.rewritesCaptionLines || isCaptionGrowth(seen.text, text));
    captionSeenTimes.set(lineEl, { time: sameLine ? seen.time : time, text });
  }
  const shownTexts = new Set(texts.values());
  for (const line of activeLines) {
    const text = texts.get(line.lineEl);
    const kept = line.lineEl.isConnected && (text === undefined || isSameCaptionLine(line, text));
    if (kept || shownTexts.has(line.lastText)) line.goneTime = null;
    else line.goneTime ??= time;
  }
  if (!cueToPauseAtEnd) return;
  const pauseLines = activeLines.filter((line) => line.cue === cueToPauseAtEnd);
  if (pauseLines.length > 0 && pauseLines.every((line) => line.goneTime != null)) {
    markCueEnded(cueToPauseAtEnd, time);
  }
}

function getCaptionSeenTime(lineEls, fallbackTime) {
  return Math.min(...lineEls.map((lineEl) => captionSeenTimes.get(lineEl)?.time ?? fallbackTime));
}

function endCuesOfLines(endedLines, time) {
  const endTimes = new Map();
  for (const { cue, goneTime } of endedLines) {
    if (!cue || activeLines.some((line) => line.cue === cue)) continue;
    endTimes.set(cue, Math.max(endTimes.get(cue) ?? 0, goneTime ?? time));
  }
  for (const [cue, endTime] of endTimes) markCueEnded(cue, endTime);
}

function pauseAtReplayEnd(video, entry) {
  clearPauseSchedule();
  video.pause();
  replayHeld = !PLATFORM.rewindToCueEnd && activeLines.some((line) => line.cue === entry);
}

function holdReplayedLines(lineContainers) {
  if (!replayHeld && cueToPauseAtEnd && !PLATFORM.rewindToCueEnd) {
    const texts = new Set(lineContainers.map(getLineText));
    const pauseLines = activeLines.filter((line) => line.cue === cueToPauseAtEnd);
    if (pauseLines.length > 0 && !pauseLines.some((line) => texts.has(line.lastText))) markCueEnded(cueToPauseAtEnd);
  }
  if (!replayHeld) return false;
  if (!getVideo()?.paused) {
    replayHeld = false;
    return false;
  }
  for (const lineEl of lineContainers) lineEl.style.visibility = "hidden";
  return true;
}

function releaseHeldReplay() {
  if (!replayHeld) return;
  replayHeld = false;
  resyncSubtitles();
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
  pauseAtReplayEnd(video, entry);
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

function findPreRollCue(texts, time, replayedIndex) {
  if (time >= replayedCue.time + CUE_MATCH_WINDOW_SEC) return null;
  if (areCueTextsRelated(texts, replayedCue.texts)) return null;
  return cueHistory.slice(0, replayedIndex).reverse().find((entry) => areCueTextsRelated(texts, entry.texts)) ?? null;
}

function endUndrawnReplay(video, time) {
  if (cueToPauseAtEnd !== replayedCue) return;
  if (activeLines.some((line) => line.cue === replayedCue)) return;
  clearPauseSchedule();
  if (time - replayFromTime > UNDRAWN_REPLAY_MAX_GAP_SEC) return;
  video.pause();
  log("endUndrawnReplay: replayed cue never drawn, paused at the next one", time);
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
    const preRollCue = findPreRollCue(texts, time, replayedIndex);
    if (preRollCue) {
      log("recordCueStart: earlier cue rendered before the replayed one", time);
      return preRollCue;
    }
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
    endUndrawnReplay(video, time);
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
  if (!e.target.seeking) lastKnownVideoTime = e.target.currentTime;
  isAwaitingJumpLanding(e.target);
}

function isCueJumpSeek(time) {
  const now = performance.now();
  cueJumpSeeks = cueJumpSeeks.filter((seek) => now < seek.until);
  return cueJumpSeeks.some((seek) => Math.abs(seek.time - time) < USER_SEEK_MIN_SEC);
}

function onVideoSeeking(e) {
  const video = e.target;
  const previousTime = lastKnownVideoTime;
  lastKnownVideoTime = video.currentTime;
  isAwaitingJumpLanding(video);
  releaseHeldReplay();
  if (isCueJumpSeek(video.currentTime)) return;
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

function schedulePauseBeforeCueEnd(entry) {
  const endTime = entry.endTime;
  const video = getVideo();
  if (!video) return;
  clearPauseSchedule();
  const margin = getPauseMargin();

  const pauseIfReached = () => {
    if (video.seeking || video.currentTime < endTime - margin) return false;
    pauseAtReplayEnd(video, entry);
    log("schedulePauseBeforeCueEnd: paused at end of previous cue", video.currentTime);
    return true;
  };

  let rafId = null;
  const check = () => {
    if (pauseIfReached()) return;
    rafId = requestAnimationFrame(check);
  };
  rafId = requestAnimationFrame(check);
  pauseScheduleCleanup = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
  };

  const scheduleRecheck = () => {
    const remainingMs = ((endTime - margin - video.currentTime) / (video.playbackRate || 1)) * 1000;
    pauseScheduleTimer = setTimeout(() => {
      if (!pauseIfReached()) scheduleRecheck();
    }, Math.max(PAUSE_RECHECK_MIN_MS, remainingMs));
  };
  scheduleRecheck();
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

function canSeekToCue() {
  if (!PLATFORM.usesBackgroundSeek) return true;
  return isExtensionContextValid() && !backgroundSeekFailed;
}

function getBackTarget(video) {
  if (!canSeekToCue()) return null;
  const current = getRestartableCue(video);
  if (current) return { entry: current, restart: true };
  const previous = getPreviousCue(video);
  return previous ? { entry: previous, restart: false } : null;
}

function hasBackTarget() {
  const video = getVideo();
  return !!video && getBackTarget(video) !== null;
}

function resumeAfterJumpSeek(video, target) {
  video.addEventListener("seeked", () => {
    if (replayedCue !== target || !video.paused || extensionPaused) return;
    if (performance.now() >= cueJumpSeekUntil) return;
    log("resumeAfterJumpSeek: player restored the pause, playing again");
    video.play().catch((err) => log("resumeAfterJumpSeek: video.play() rejected", err));
  }, { once: true });
}

function cancelFailedJump(target, restart) {
  log("cancelFailedJump: seek failed, leaving the video where it is");
  if (replayedCue !== target) return;
  replayedCue = null;
  cueJumpSeekUntil = 0;
  cueIndex = cueHistory.indexOf(target) + (restart ? 0 : 1);
  cueRestartable = restart;
  backgroundSeekFailed = true;
  updateBackButton();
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
  cueJumpSeeks.push({ time: target.time, until: cueJumpSeekUntil });
  resumeAfterJumpSeek(video, target);
  const timeMs = Math.max(0, Math.round(target.time * 1000));
  const seeked = await seekPlayer(timeMs);
  if (!seeked) {
    cancelFailedJump(target, restart);
    return;
  }
  if (restart) target.endTime = null;

  extensionPaused = false;
  wasPlayingBeforePause = false;
  video.play().catch((err) => log("jumpToPreviousCue: video.play() rejected", err));
  updateBackButton();

  if (!cueHistory.includes(target)) return;
  if (target.endTime != null) {
    schedulePauseBeforeCueEnd(target);
  } else {
    clearPauseSchedule();
    cueToPauseAtEnd = target;
  }
}
