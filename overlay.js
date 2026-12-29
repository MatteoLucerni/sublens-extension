function revealAllOverlays() {
  for (const line of activeLines) line.overlay.classList.add("revealed");
  syncBackButtonReveal();
}

function blurUnheldOverlays() {
  if (isBackButtonHovered()) {
    syncBackButtonReveal();
    return;
  }
  for (const line of activeLines) {
    if (line.overlay.dataset.hovered === "true") continue;
    if (isPopupOpen()) continue;
    line.overlay.classList.remove("revealed");
  }
  syncBackButtonReveal();
}

function syncBackButtonReveal() {
  if (!backButton) return;
  const revealed = activeLines.some((line) => line.overlay.classList.contains("revealed"));
  backButton.classList.toggle("revealed", revealed);
}

function onVideoPause(e) {
  const video = e?.target;
  if (extensionPaused) {
    clearPauseSchedule();
  } else if (isPauseScheduled()) {
    setTimeout(() => {
      if (video?.paused && !video.seeking) clearPauseSchedule();
    }, PAUSE_CONFIRM_USER_MS);
  } else {
    clearPauseSchedule();
  }
  if (settings.autoRemoveBlurOnPause) revealAllOverlays();
}

function onVideoPlay(e) {
  const video = e.target;
  releaseHeldReplay();
  if (extensionPaused) {
    setTimeout(() => {
      if (!video.paused) extensionPaused = false;
    }, PAUSE_CONFIRM_USER_MS);
  }
  blurUnheldOverlays();
}

function attachVideoListeners(video) {
  if (video.dataset.nseListenersAttached) return;
  video.dataset.nseListenersAttached = "true";
  video.addEventListener("pause", onVideoPause);
  video.addEventListener("play", onVideoPlay);
  video.addEventListener("seeking", onVideoSeeking);
  video.addEventListener("timeupdate", onVideoTimeUpdate);
}

function detachVideoListeners(video) {
  if (!video.dataset.nseListenersAttached) return;
  delete video.dataset.nseListenersAttached;
  video.removeEventListener("pause", onVideoPause);
  video.removeEventListener("play", onVideoPlay);
  video.removeEventListener("seeking", onVideoSeeking);
  video.removeEventListener("timeupdate", onVideoTimeUpdate);
}

function findStyleSource(lineEl) {
  const walker = document.createTreeWalker(lineEl, NodeFilter.SHOW_TEXT);
  const textNode = walker.nextNode();
  return textNode?.parentElement ?? lineEl;
}

function isVerticalLine(lineEl) {
  return getComputedStyle(findStyleSource(lineEl)).writingMode !== "horizontal-tb";
}

function getLineText(lineEl) {
  const walker = document.createTreeWalker(lineEl, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let text = "";
  let node = walker.currentNode;
  while ((node = walker.nextNode())) {
    if (node.nodeType === Node.TEXT_NODE) text += node.nodeValue;
    else if (node.nodeName === "BR") text += "\n";
  }
  return PLATFORM.cleanLineText(text);
}

function copyComputedStyles(target, source) {
  const computed = getComputedStyle(source);
  for (const prop of STYLE_PROPS) {
    target.style.setProperty(prop, computed.getPropertyValue(prop));
  }

  const fontSize = parseFloat(computed.getPropertyValue("font-size"));
  if (!Number.isNaN(fontSize)) {
    const blur = Math.min(MAX_BLUR_PX, Math.max(MIN_BLUR_PX, fontSize * BLUR_RATIO));
    target.style.setProperty("--nse-blur", `${blur}px`);
  }
}

function toDocumentRect(rect) {
  const offsetX = document.fullscreenElement ? 0 : window.scrollX;
  const offsetY = document.fullscreenElement ? 0 : window.scrollY;
  return {
    top: rect.top + offsetY,
    left: rect.left + offsetX,
    right: rect.left + offsetX + rect.width,
    bottom: rect.bottom + offsetY,
    width: rect.width,
    height: rect.height
  };
}

function findControlsElement() {
  const root = getActivePlayer() ?? document;
  for (const selector of CONTROLS_SELECTOR_CHAIN) {
    const el = root.querySelector(selector);
    if (el) return el;
  }
  return null;
}

function measureControls(frame) {
  const height = findControlsElement()?.getBoundingClientRect().height ?? 0;
  if (height <= 0 || height > frame.height * MAX_CONTROLS_RESERVED_RATIO) return;
  maxControlsHeight = Math.max(maxControlsHeight, height);
  lastControlsHeight = maxControlsHeight;
}

function getControlsReservedHeight(frame) {
  const maxReserved = frame.height * MAX_CONTROLS_RESERVED_RATIO;
  measureControls(frame);
  let reserved = FALLBACK_CONTROLS_HEIGHT;
  if (maxControlsHeight > 0) {
    reserved = maxControlsHeight;
  } else if (lastControlsHeight > 0) {
    reserved = lastControlsHeight;
  } else if (PLATFORM.controlsReservedHeightRatio) {
    reserved = Math.max(FALLBACK_CONTROLS_HEIGHT, frame.height * PLATFORM.controlsReservedHeightRatio);
  }
  reserved += frame.height * (PLATFORM.controlsGapRatio ?? 0);
  return Math.min(reserved, maxReserved);
}

function measureNativeLine(lineEl) {
  const boxRect = lineEl.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(lineEl);
  const textRect = range.getBoundingClientRect();
  const hasText = textRect.width > 0 && textRect.height > 0;
  const hasBox = boxRect.width > 0 && boxRect.height > 0;
  if (!hasText && !hasBox) return null;
  const rect = hasText ? textRect : boxRect;
  return { rect, align: hasText && hasBox ? getNativeAlignment(textRect, boxRect) : "center" };
}

function getNativeAlignment(textRect, boxRect) {
  if (boxRect.width - textRect.width <= NATIVE_ALIGN_TOLERANCE_PX) return "center";
  const leftGap = Math.abs(textRect.left - boxRect.left);
  const rightGap = Math.abs(boxRect.right - textRect.right);
  if (leftGap <= NATIVE_ALIGN_TOLERANCE_PX && rightGap > NATIVE_ALIGN_TOLERANCE_PX) return "left";
  if (rightGap <= NATIVE_ALIGN_TOLERANCE_PX && leftGap > NATIVE_ALIGN_TOLERANCE_PX) return "right";
  return "center";
}

function getVisibleVideoRect(video) {
  const rect = video.getBoundingClientRect();
  let { top, left, right, bottom } = rect;
  const clipX = (clip) => {
    left = Math.max(left, clip.left);
    right = Math.min(right, clip.right);
  };
  const clipY = (clip) => {
    top = Math.max(top, clip.top);
    bottom = Math.min(bottom, clip.bottom);
  };

  let el = video.parentElement;
  for (let depth = 0; el && el !== document.body && depth < FRAME_CLIP_MAX_DEPTH; depth++) {
    const style = getComputedStyle(el);
    const clipsX = style.overflowX !== "visible";
    const clipsY = style.overflowY !== "visible";
    if (clipsX || clipsY) {
      const clip = el.getBoundingClientRect();
      if (clipsX) clipX(clip);
      if (clipsY) clipY(clip);
    }
    el = el.parentElement;
  }

  const player = PLATFORM.playerFrameSelector ? video.closest(PLATFORM.playerFrameSelector) : null;
  if (player) {
    const clip = player.getBoundingClientRect();
    clipX(clip);
    clipY(clip);
  }

  return { top, left, bottom, width: right - left, height: bottom - top };
}

function getLayoutFrame() {
  const video = getVideo();
  if (!video) return null;
  const rect = getVisibleVideoRect(video);
  if (rect.width < MIN_VIDEO_SIZE_PX || rect.height < MIN_VIDEO_SIZE_PX) return null;
  return toDocumentRect(rect);
}

function isOverlayPinned() {
  if (!PLATFORM.pinOnlyWhenRevealed || !settings.subtitleBlurEnabled || replayHeld) return true;
  return activeLines.some((line) => line.overlay.classList.contains("revealed"));
}

function getNativeSignature(lineEl, measured, pinned) {
  const fontSize = getComputedStyle(findStyleSource(lineEl)).getPropertyValue("font-size");
  const { rect, align } = measured;
  const anchor = align === "left" ? rect.left : align === "right" ? rect.right : rect.left + rect.width / 2;
  const vertical = pinned ? "pinned" : Math.round(rect.bottom);
  return `${fontSize}|${align}|${Math.round(anchor)}|${vertical}`;
}

function hasNativeGeometryChanged() {
  const pinned = isOverlayPinned();
  for (const line of activeLines) {
    if (line.overlay.classList.contains("nse-unplaced")) continue;
    if (line.placedPinned !== pinned) return true;
    if (replayHeld || !line.lineEl.isConnected) continue;
    const measured = measureNativeLine(line.lineEl);
    if (measured && getNativeSignature(line.lineEl, measured, pinned) !== line.nativeSignature) return true;
  }
  return false;
}

function getLayoutKey(frame) {
  const box = [frame.left, frame.top, frame.width, frame.height].map(Math.round).join(",");
  return document.fullscreenElement ? `${box}:fs` : box;
}

function isLayoutFrozen() {
  if (isInteractionLocked() || dragActive || isBackButtonHovered()) return true;
  return activeLines.some((line) => line.overlay.matches(":hover"));
}

function applyOverlayFont(overlay, lineEl, maxWidth) {
  if (lineEl.isConnected) copyComputedStyles(overlay, findStyleSource(lineEl));
  const width = overlay.offsetWidth;
  if (width === 0 || width <= maxWidth) return width;
  const fontSize = parseFloat(overlay.style.getPropertyValue("font-size"));
  if (Number.isNaN(fontSize)) return width;
  overlay.style.setProperty("font-size", `${(fontSize * maxWidth) / width}px`);
  return overlay.offsetWidth;
}

function syncNativeVisibility(line) {
  const placed = !line.overlay.classList.contains("nse-unplaced");
  line.lineEl.style.visibility = placed ? "hidden" : "";
}

function updateNativeCaptions() {
  if (!PLATFORM.playerFrameSelector) return;
  const active = findCanonicalContainer();
  const unplaced =
    activeLines.length > 0 && activeLines.every((line) => line.overlay.classList.contains("nse-unplaced"));
  for (const container of document.querySelectorAll(SELECTOR_CHAIN.join(","))) {
    container.toggleAttribute("data-nse-native", container !== active || unplaced);
  }
}

function getBottomGroupStart(entries, bandTop) {
  let start = entries.length;
  while (start > 0) {
    const entry = entries[start - 1];
    const below = entries[start];
    const attached = below && below.rect.top - entry.rect.bottom <= entry.rect.height;
    if (entry.rect.bottom < bandTop && !attached) break;
    start--;
  }
  return start;
}

function getLayoutEntry(line, frame, pinned) {
  const measured = !replayHeld && line.lineEl.isConnected ? measureNativeLine(line.lineEl) : null;
  if (measured) {
    const rect = toDocumentRect(measured.rect);
    line.lastNative = { rect, frame, align: measured.align };
    return { line, rect, align: measured.align, signature: getNativeSignature(line.lineEl, measured, pinned) };
  }
  if (!line.lastNative) return null;
  const { rect, frame: oldFrame, align } = line.lastNative;
  const scaleX = frame.width / oldFrame.width;
  const scaleY = frame.height / oldFrame.height;
  const left = frame.left + (rect.left - oldFrame.left) * scaleX;
  const right = frame.left + (rect.right - oldFrame.left) * scaleX;
  const top = frame.top + (rect.top - oldFrame.top) * scaleY;
  const bottom = frame.top + (rect.bottom - oldFrame.top) * scaleY;
  const scaled = { top, left, right, bottom, width: right - left, height: bottom - top };
  return { line, rect: scaled, align, signature: line.nativeSignature };
}

function layoutOverlays() {
  if (activeLines.length === 0) {
    layoutPending = false;
    return;
  }
  const frame = getLayoutFrame();
  if (!frame) {
    layoutPending = true;
    return;
  }
  const key = getLayoutKey(frame);
  const keyChanged = key !== lastLayoutKey;
  if (keyChanged) {
    maxControlsHeight = 0;
    layoutSettleUntil = performance.now() + LAYOUT_SETTLE_MS;
    if (lastLayoutKey !== "") frameMovedUntil = layoutSettleUntil;
    lastLayoutKey = key;
  }

  const allUnplaced = activeLines.every((line) => line.overlay.classList.contains("nse-unplaced"));
  if (keyChanged || allUnplaced) reservedControlsHeight = getControlsReservedHeight(frame);

  const followsFrame = performance.now() < frameMovedUntil;
  const frozen = !followsFrame && isLayoutFrozen();
  const pinned = isOverlayPinned();
  const entries = [];
  for (const line of activeLines) {
    if (frozen && !line.overlay.classList.contains("nse-unplaced")) continue;
    const entry = getLayoutEntry(line, frame, pinned);
    if (entry) entries.push(entry);
  }
  layoutPending = frozen || entries.length < activeLines.length;
  if (entries.length === 0) return;

  entries.sort((a, b) => a.rect.top - b.rect.top);
  const sidePadding = Math.max(OVERLAY_MIN_SIDE_PADDING_PX, frame.width * OVERLAY_SIDE_PADDING_RATIO);
  const maxWidth = Math.max(0, frame.width - sidePadding * 2);
  for (const entry of entries) {
    entry.width = applyOverlayFont(entry.line.overlay, entry.line.lineEl, maxWidth);
    entry.height = entry.line.overlay.offsetHeight;
  }

  const nativeBottom = Math.max(...entries.map((entry) => entry.rect.bottom));
  const pinnedBottom = frame.bottom - reservedControlsHeight;
  const bandTop = frame.top + frame.height * BOTTOM_BAND_RATIO;
  const inBottomBand = nativeBottom >= bandTop;
  const bottomGroupStart = getBottomGroupStart(entries, bandTop);
  let anchorBottom = Math.min(nativeBottom, pinnedBottom);
  if (!pinned) anchorBottom = Math.min(nativeBottom, frame.bottom);
  else if (PLATFORM.snapToBottomBand && inBottomBand) anchorBottom = pinnedBottom;

  let upperLimit = Infinity;
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    const below = entries[i + 1];
    const adjacent = below && below.rect.top - entry.rect.bottom <= LINE_ADJACENT_GAP_PX;
    const shift = i >= bottomGroupStart ? nativeBottom - anchorBottom : 0;
    entry.bottom = adjacent ? upperLimit : Math.min(entry.rect.bottom - shift, upperLimit);
    upperLimit = entry.bottom - entry.height;
  }

  let lowerLimit = frame.top;
  for (const entry of entries) {
    const bottom = Math.max(entry.bottom, lowerLimit + entry.height);
    lowerLimit = bottom;
    let preferredLeft = entry.rect.left + entry.rect.width / 2 - entry.width / 2;
    if (entry.align === "left") preferredLeft = entry.rect.left;
    else if (entry.align === "right") preferredLeft = entry.rect.right - entry.width;
    const minLeft = frame.left + sidePadding;
    const maxLeft = frame.right - sidePadding - entry.width;
    const left = Math.max(minLeft, Math.min(preferredLeft, maxLeft));

    const overlay = entry.line.overlay;
    overlay.style.top = `${bottom}px`;
    overlay.style.left = `${left}px`;
    overlay.style.width = "auto";
    overlay.style.height = "auto";
    overlay.style.transform = "translateY(-100%)";
    overlay.classList.remove("nse-unplaced");
    entry.line.nativeSignature = entry.signature;
    entry.line.placedPinned = pinned;
    syncNativeVisibility(entry.line);
  }
  clipCoveredOverlays();
  if (followsFrame) repositionOpenPopup();
}

function getCoveringRects() {
  const root = document.fullscreenElement ?? document;
  return Array.from(root.querySelectorAll(PLATFORM.coveringSelectors.join(",")))
    .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    .map((el) => el.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0);
}

function subtractRect(rect, other) {
  if (!rectsOverlap(rect, other)) return [rect];
  const top = Math.max(rect.top, other.top);
  const bottom = Math.min(rect.bottom, other.bottom);
  return [
    { ...rect, bottom: top },
    { ...rect, top: bottom },
    { left: rect.left, right: other.left, top, bottom },
    { left: other.right, right: rect.right, top, bottom }
  ].filter((piece) => piece.right > piece.left && piece.bottom > piece.top);
}

function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function getUncoveredClipPath(rect, coveringRects) {
  const holes = [];
  for (const { left, top, right, bottom } of coveringRects.filter((cover) => rectsOverlap(cover, rect))) {
    const pieces = holes.reduce((rest, hole) => rest.flatMap((piece) => subtractRect(piece, hole)), [
      { left, top, right, bottom }
    ]);
    holes.push(...pieces);
  }
  if (holes.length === 0) return "";
  const box = (left, top, right, bottom) => `M${left} ${top}H${right}V${bottom}H${left}Z`;
  const spread = CLIP_SPREAD_PX;
  const outer = box(-spread, -spread, rect.width + spread, rect.height + spread);
  const inner = holes.map((cover) =>
    box(cover.left - rect.left, cover.top - rect.top, cover.right - rect.left, cover.bottom - rect.top)
  );
  return `path(evenodd, "${outer}${inner.join("")}")`;
}

function clipCoveredOverlays() {
  if (!PLATFORM.coveringSelectors) return;
  const coveringRects = getCoveringRects();
  const elements = activeLines.map((line) => line.overlay);
  if (backButton) elements.push(backButton);
  for (const el of elements) {
    el.style.clipPath = getUncoveredClipPath(el.getBoundingClientRect(), coveringRects);
  }
}

function scheduleCoveredClip() {
  if (coveredClipFrame !== null || activeLines.length === 0) return;
  coveredClipFrame = requestAnimationFrame(() => {
    coveredClipFrame = null;
    clipCoveredOverlays();
  });
}

function repositionAllOverlays() {
  layoutSettleUntil = performance.now() + LAYOUT_SETTLE_MS;
  layoutOverlays();
  updateBackButton();
}

function checkOverlayLayout() {
  const frame = getLayoutFrame();
  if (activeLines.length === 0) {
    if (frame) measureControls(frame);
    hideBackButton();
    return;
  }
  const keyChanged = !!frame && getLayoutKey(frame) !== lastLayoutKey;
  const settling = performance.now() < layoutSettleUntil;
  if (keyChanged || layoutPending || settling || hasNativeGeometryChanged()) layoutOverlays();
  updateBackButton();
}

function getUnquotedParts(parts) {
  const unquoted = [...parts];
  let openIndex = -1;
  parts.forEach((part, i) => {
    const isWord = LETTER_REGEX.test(part);
    const isQuote = !isWord && LEADING_QUOTES_REGEX.test(part);
    const opensQuote = LEADING_QUOTES_REGEX.test(part) || (isWord && /‘$/.test(parts[i - 1] ?? ""));
    if (opensQuote && (isWord || openIndex === -1)) {
      openIndex = i;
      if (isQuote) return;
    }
    if (openIndex === -1 || !TRAILING_QUOTES_REGEX.test(part)) return;
    unquoted[openIndex] = unquoted[openIndex].replace(LEADING_QUOTES_REGEX, "");
    unquoted[i] = unquoted[i].replace(TRAILING_QUOTES_REGEX, "");
    openIndex = -1;
  });
  return unquoted;
}

function buildTokens(text) {
  const parts = text.match(TOKEN_REGEX) ?? [];
  const unquoted = getUnquotedParts(parts);
  return parts.map((part, i) => {
    if (!LETTER_REGEX.test(part)) return document.createTextNode(part);

    const span = document.createElement("span");
    span.className = "nse-word";
    span.dataset.word = unquoted[i];
    span.textContent = part;
    return span;
  });
}

function updateOverlayText(overlay, text) {
  const tokens = buildTokens(text);
  const nodes = [...overlay.childNodes];
  let kept = 0;
  while (kept < tokens.length && nodes[kept]?.textContent === tokens[kept].textContent) {
    if (tokens[kept] instanceof Element) nodes[kept].dataset.word = tokens[kept].dataset.word;
    kept++;
  }
  for (const node of nodes.slice(kept)) node.remove();
  overlay.append(...tokens.slice(kept));
}

function isRevealedByPause() {
  return settings.autoRemoveBlurOnPause && !!getVideo()?.paused;
}

function pauseForHover() {
  stillHoverOrigin = null;
  if (settings.autoPauseOnHover) pauseForInteraction();
}

function onSubtitlePointerEnter(e) {
  stillHoverOrigin = null;
  if (lastPointer && (lastPointer.x !== e.clientX || lastPointer.y !== e.clientY)) {
    pauseForHover();
    return;
  }
  stillHoverOrigin = { x: e.clientX, y: e.clientY };
}

function onPointerMove(e) {
  const isFirstMove = !lastPointer;
  lastPointer = { x: e.clientX, y: e.clientY };
  if (!stillHoverOrigin) return;
  const distance = Math.hypot(e.clientX - stillHoverOrigin.x, e.clientY - stillHoverOrigin.y);
  if (isFirstMove && isSubtitleHoverTarget(e.target)) pauseForHover();
  else if (!isInsideOverlay(e.target)) stillHoverOrigin = null;
  else if (distance >= HOVER_MOVE_MIN_PX) pauseForHover();
}

function createOverlay(lineEl) {
  log("creating overlay for line", lineEl);
  const overlay = document.createElement("div");
  overlay.className = "nse-overlay nse-unplaced";
  copyComputedStyles(overlay, findStyleSource(lineEl));

  overlay.addEventListener("mouseenter", (e) => {
    overlay.dataset.hovered = "true";
    overlay.classList.add("revealed");
    syncBackButtonReveal();
    onSubtitlePointerEnter(e);
  });

  overlay.addEventListener("mouseleave", (e) => {
    delete overlay.dataset.hovered;
    endSubtitleHover(e);
  });

  overlay.addEventListener("mousedown", onWordMouseDown);
  overlay.addEventListener("click", onWordClick);
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"]) {
    overlay.addEventListener(type, stopOverlayPress);
  }

  if (isPopupOpen() || isBackButtonHovered() || isRevealedByPause()) overlay.classList.add("revealed");

  getAppendTarget().appendChild(overlay);
  return overlay;
}

function removeOverlay(overlay) {
  overlay.remove();
  if (overlay.dataset.hovered === "true") releaseInteractionWhenIdle();
}

function reconcileLines(lineContainers) {
  const incoming = lineContainers
    .map((lineEl) => ({ lineEl, text: getLineText(lineEl) }))
    .filter(({ text }) => !PLATFORM.rewritesCaptionLines || text.trim());
  const usedOldIndexes = new Set();
  const newActiveLines = [];
  const startedLines = [];
  const endedLines = [];
  const time = getVideo()?.currentTime;
  let hasNewCue = false;
  let hasRemovedCue = false;
  let textChanged = false;

  for (const { lineEl, text } of incoming) {
    let matchIndex = activeLines.findIndex(
      (line, idx) => !usedOldIndexes.has(idx) && line.lineEl === lineEl && isSameCaptionLine(line, text)
    );
    if (matchIndex === -1) {
      matchIndex = activeLines.findIndex(
        (line, idx) => !usedOldIndexes.has(idx) && line.lastText === text
      );
    }

    if (matchIndex !== -1) {
      usedOldIndexes.add(matchIndex);
      const line = activeLines[matchIndex];
      line.lineEl = lineEl;
      line.goneTime = null;
      if (line.lastText !== text) {
        updateOverlayText(line.overlay, text);
        line.lastText = text;
        textChanged = true;
        if (PLATFORM.cueBoundaryOnTextChange) {
          endedLines.push({ ...line });
          line.cue = null;
          startedLines.push(line);
        }
      }
      newActiveLines.push(line);
    } else {
      log("reconcileLines: new/changed text", JSON.stringify(text));
      hasNewCue = true;
      const overlay = createOverlay(lineEl);
      updateOverlayText(overlay, text);
      const line = { lineEl, overlay, lastText: text, cue: null, goneTime: null };
      newActiveLines.push(line);
      startedLines.push(line);
    }
  }

  for (let i = 0; i < activeLines.length; i++) {
    if (!usedOldIndexes.has(i)) {
      removeOverlay(activeLines[i].overlay);
      activeLines[i].lineEl.style.visibility = "";
      endedLines.push(activeLines[i]);
      hasRemovedCue = true;
    }
  }

  activeLines = newActiveLines;
  const layoutChanged = hasNewCue || hasRemovedCue || textChanged;
  const settling = performance.now() < layoutSettleUntil;
  if (!PLATFORM.repositionOnlyOnChange || layoutChanged || settling || hasNativeGeometryChanged()) layoutOverlays();
  for (const line of activeLines) syncNativeVisibility(line);

  endCuesOfLines(endedLines, time);
  if (startedLines.length > 0) {
    const startTime = getCaptionSeenTime(startedLines.map((line) => line.lineEl), time);
    const cue = recordCueStart(startedLines.map((line) => line.lastText), startTime);
    for (const line of startedLines) line.cue = cue;
  }
  updateBackButton();
}

function removeAllOverlays() {
  for (const line of activeLines) {
    removeOverlay(line.overlay);
    if (line.lineEl) line.lineEl.style.visibility = "";
  }
  const endedLines = activeLines;
  activeLines = [];
  endCuesOfLines(endedLines, getVideo()?.currentTime);
  layoutPending = false;
  updateBackButton();
}

function stopPlayerEvent(e) {
  e.preventDefault();
  e.stopPropagation();
}

function createBackButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "nse-back-btn";
  button.tabIndex = -1;
  button.hidden = true;

  const svgNs = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(svgNs, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svgNs, "path");
  path.setAttribute("d", "M6 6h2v12H6zm3.5 6 8.5 6V6z");
  icon.appendChild(path);
  const circle = document.createElement("span");
  circle.className = "nse-back-icon";
  circle.appendChild(icon);
  button.appendChild(circle);

  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "dblclick"]) {
    button.addEventListener(type, stopPlayerEvent);
  }
  button.addEventListener("click", (e) => {
    stopPlayerEvent(e);
    jumpToPreviousCue();
  });
  button.addEventListener("mouseenter", (e) => {
    button.dataset.hovered = "true";
    revealAllOverlays();
    onSubtitlePointerEnter(e);
  });
  button.addEventListener("mouseleave", (e) => {
    delete button.dataset.hovered;
    updateBackButton();
    endSubtitleHover(e);
  });
  return button;
}

function isBackButtonHovered() {
  return backButton?.dataset.hovered === "true";
}

function isSubtitleHoverTarget(el) {
  return el instanceof Element && !!el.closest(".nse-overlay, .nse-back-btn");
}

function endSubtitleHover(e) {
  if (isSubtitleHoverTarget(e.relatedTarget)) return;
  if (isInteractionLocked()) return;
  releaseInteraction();
  if (!isRevealedByPause()) blurUnheldOverlays();
  syncBackButtonReveal();
}

function hideBackButton() {
  if (!backButton || backButton.hidden) return;
  backButton.hidden = true;
  if (isBackButtonHovered()) releaseInteractionWhenIdle();
}

function getPlacedOverlayBounds() {
  let top = Infinity;
  let left = Infinity;
  let bottom = -Infinity;
  let lastHeight = 0;
  for (const line of activeLines) {
    const overlay = line.overlay;
    if (!overlay.isConnected || overlay.classList.contains("nse-unplaced")) continue;
    const rect = overlay.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    top = Math.min(top, rect.top);
    left = Math.min(left, rect.left);
    if (rect.bottom > bottom) lastHeight = rect.height;
    bottom = Math.max(bottom, rect.bottom);
  }
  if (bottom === -Infinity) return null;
  return { rect: toDocumentRect({ top, left, bottom, width: 0, height: bottom - top }), lineHeight: lastHeight };
}

function updateBackButton() {
  const video = getVideo();
  const target = settings.showPreviousSubtitleButton && video ? getBackTarget(video) : null;
  const bounds = target ? getPlacedOverlayBounds() : null;
  const frame = bounds ? getLayoutFrame() : null;
  if (!target || !bounds || !frame) {
    hideBackButton();
    return;
  }

  if (!backButton) backButton = createBackButton();
  reparentToCurrentTarget(backButton);
  const label = target.restart ? "Replay subtitle (Left arrow)" : "Previous subtitle (Left arrow)";
  backButton.title = label;
  backButton.setAttribute("aria-label", label);
  syncBackButtonReveal();
  const wasHidden = backButton.hidden;
  backButton.hidden = false;
  if (!wasHidden && backButton.matches(":hover")) return;

  const size = Math.round(
    Math.min(BACK_BUTTON_MAX_SIZE_PX, Math.max(BACK_BUTTON_MIN_SIZE_PX, bounds.lineHeight * BACK_BUTTON_SIZE_RATIO))
  );
  const blur = Math.min(MAX_BLUR_PX, Math.max(MIN_BLUR_PX, size * BLUR_RATIO));
  backButton.style.setProperty("--nse-blur", `${blur}px`);
  const left = Math.max(frame.left + OVERLAY_MIN_SIDE_PADDING_PX, bounds.rect.left - BACK_BUTTON_GAP_PX - size);
  const top = bounds.rect.top + bounds.rect.height / 2 - size / 2;
  backButton.style.setProperty("--nse-back-size", `${size}px`);
  backButton.style.width = `${size + BACK_BUTTON_GAP_PX}px`;
  backButton.style.height = `${size}px`;
  backButton.style.left = `${left}px`;
  backButton.style.top = `${top}px`;
}

function getOrderedOverlays() {
  return activeLines
    .map((line) => line.overlay)
    .filter((overlay) => overlay.isConnected)
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
}

function getOrderedWordSpans() {
  const spans = [];
  for (const overlay of getOrderedOverlays()) {
    spans.push(...overlay.querySelectorAll(".nse-word"));
  }
  return spans;
}

function getSubtitleBoundsRect() {
  let top = Infinity;
  let left = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  let found = false;

  for (const line of activeLines) {
    if (!line.overlay.isConnected) continue;
    const rect = line.overlay.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    found = true;
    top = Math.min(top, rect.top);
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
    bottom = Math.max(bottom, rect.bottom);
  }

  if (!found) return null;
  return toDocumentRect({ top, left, bottom, width: right - left, height: bottom - top });
}
