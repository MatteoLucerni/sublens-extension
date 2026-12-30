# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [1.6.25]

### Fixed
- YouTube and Netflix: videos that play as a preview, for example when hovering a thumbnail on the home page or in the Netflix catalog, keep the site's own subtitles. Sublens works only in the real player.

## [1.6.24]

### Fixed
- Prime Video: with blur on, a line kept on screen at the end of a replay moves above the controls, instead of covering the progress bar and the buttons.
- A line kept on screen at the end of a replay follows the player when it changes size.

## [1.6.23]

### Fixed
- YouTube: when a caption follows another without a gap, as in many videos and in live streams, Left Arrow and the previous-subtitle button restart the caption on screen instead of going back several captions, and the replay pauses at its end. YouTube writes each new caption over the previous one, which was mistaken for the same caption growing.

## [1.6.22]

### Fixed
- Netflix: replaying a short line with Left Arrow now pauses when the next line appears if Netflix does not draw the replayed one again, instead of playing on.

## [1.6.21]

### Fixed
- Subtitles no longer cover the preview shown while hovering the progress bar on Netflix, Prime Video and YouTube. The part under the image and its time label is hidden, and follows the preview as it moves.

## [1.6.20]

### Fixed
- Seeking right after Left Arrow, for example with Right Arrow, no longer pauses the video by itself.
- Long lines, and lines replayed at a slow speed, are no longer cut after 15 seconds.
- Netflix and Prime Video: when a replayed line ends, it stays on screen while the video is paused instead of leaving an empty picture.
- Prime Video: Left Arrow on a paused video plays the line again instead of leaving the video paused.
- Netflix: if the player cannot be controlled, the video is no longer moved directly, which Netflix can answer with a playback error. The next Left Arrow press goes to the player's own rewind.
- After an extension update, tabs left open show a message asking to reload the page instead of "Translation unavailable".
- Left Arrow reaches a slider, such as the volume, when it was focused from the keyboard.
- Netflix: two identical lines in a row are separate subtitles when the screen is empty between them.
- A replayed line no longer pauses at its start, at random, when the player still draws the previous subtitle for a moment after the jump.

## [1.6.19]

### Fixed
- Netflix: subtitles are no longer drawn over the player's own panels (next episode, episode list, audio and subtitles, speed). The covered part is hidden while the panel is open.

## [1.6.18]

### Fixed
- A pointer resting where subtitles appear no longer pauses the video at every new line, and no longer stops a replay as soon as it starts. The video pauses only when the pointer really moves onto a subtitle.
- YouTube: clicking a word while an automatic caption is still growing opens the popup.
- YouTube: the popup closes when another page opens, and no longer leaves the video paused.
- In fullscreen, clicks, double clicks and drags that start on a subtitle no longer reach the player.
- With "Remove blur when paused" off, subtitles shown or left with the pointer while the video is paused stay blurred.

## [1.6.17]

### Changed
- Prime Video: with blur off, subtitles keep a fixed position above the controls instead of moving when the controls appear or hide. Blurred subtitles still follow the player's own caption until they are revealed.

### Fixed
- Netflix: the title and buttons over a trailer on a browse page are no longer hidden and turned into clickable subtitles.
- Netflix: the subtitle on screen no longer jumps when the player controls first appear, and the controls height is remembered after a resize.
- Subtitles and the open translation popup follow the player when it changes size or enters another layout, instead of staying where they were until the popup is closed.
- YouTube: subtitles no longer cover the page header while scrolling.
- YouTube: the "click the gear for settings" captions hint is readable again.
- The first-run screen is visible when the player is already in fullscreen, and its clicks and keys no longer reach the player.

## [1.6.16]

### Fixed
- A long translation popup no longer runs past the end of a small window: it is never taller than the window and its content scrolls.
- The pronunciation no longer plays after the popup is closed, and it stops when the popup closes while it is playing.
- Clicking a word inside single quotes looks up and pronounces the word without the quotes. Apostrophes that belong to a word, such as `goin'` or `po'`, are kept.
- Right-to-left subtitles, such as Arabic, keep the direction of the player's own subtitles, so dashes and punctuation stay on the correct side.
- Vertical subtitles, such as Japanese ones, are left as the player draws them instead of being redrawn horizontally as one clickable block.

## [1.6.12]

### Fixed
- Netflix: a line restarted with Left Arrow or the previous-subtitle button now always pauses at its end. When Netflix drew the subtitle again more than about 0.45 seconds after the jump, the video played on into the next lines and the line was stored twice.

## [1.6.11]

### Fixed
- The video no longer stays paused when a subtitle, or the previous-subtitle button, disappears under the pointer, for example when the line ends or after seeking with Right Arrow. It resumes as it does when the pointer leaves the subtitle.
- Pressing the mouse on a word and releasing it elsewhere no longer leaves the video paused.
- A video resumed by hand while the pointer is on a subtitle, then paused by hand, no longer starts again when the pointer leaves a subtitle.
- Closing the popup before the translation arrives no longer blocks the next resume or freezes the subtitle position.

## [1.6.10]

### Fixed
- Left Arrow and the previous-subtitle button no longer get stuck on the same line after a replay: a line shown again at a slightly different time is recognized instead of being stored twice.
- Left Arrow no longer skips back two lines after replaying a short line, because the line that follows a replay is always recorded.
- YouTube: a replayed line starts at its beginning, and the video pauses with that line on screen instead of the next one.
- Left Arrow replays the previous line even when its end is not known yet, instead of pausing at once, and restarts the line on screen when two lines overlap.
- The pause at the end of a replayed line is cancelled when another video opens or the platform is turned off.

## [1.6.9]

### Fixed
- YouTube: subtitles no longer vanish when the page holds more than one player, for example after opening a video from a channel page while its trailer plays, or in the video previews on the home page. The extension now takes the video and its captions from the same player, and native captions stay visible wherever the overlay cannot be shown.
- YouTube: automatic captions no longer fall behind or disappear while words arrive quickly.
- Turning a platform off right after a subtitle change no longer leaves a frozen subtitle on screen with the native one hidden.
- A caption at the top of the video no longer moves off screen when another caption is shown at the bottom.

## [1.6.8]

### Added
- Automated tests in `tests/` (Playwright and fast-check). They load the real extension in Chromium on simulated Netflix, YouTube and Prime Video pages with simulated Google Translate responses, and also cover the cue history, word splitting and translation cache on their own. Known bugs that are not fixed yet are recorded as expected failures. The packaged extension does not include them, and its behavior does not change.

## [1.6.7]

### Changed
- Documentation: the README and the project instructions now match the code. Subtitle blur is documented as off by default and shown outside the advanced options, onboarding as appearing on the first supported site opened (not only Netflix), and the README project structure lists the missing website files. Smaller inaccuracies about popup placement, overlay alignment, the language list and the build script are corrected too. The website's landing and getting-started pages now say that Left Arrow restarts the current subtitle first, then steps back. No change to the extension's behavior.

## [1.6.6]

### Changed
- Translation: repeated lookups are answered from a temporary cache (up to 300 translations, kept in `chrome.storage.session` and cleared when the browser closes; up to 30 pronunciations, kept in memory), so they are instant and send nothing to Google Translate.
- Translation: all the definitions of a word are translated with one request instead of up to four, and none when the subtitles are already in the translation language.

### Fixed
- Translation: a request that never completes now fails after 8 seconds instead of leaving the popup loading, and a temporary network or server error is retried once. Rate-limit responses are never retried.

## [1.6.5]

### Fixed
- Performance: the subtitle container's HTML and text are no longer read on every subtitle update when logging is off. The cost was highest on Prime Video, where that container is the whole player.

## [1.6.4]

### Fixed
- Left Arrow no longer jumps to a subtitle while the cursor is in an editable field such as the YouTube comment box, or while a dropdown is focused.
- Left Arrow combined with Alt, Ctrl, Cmd or Shift is no longer intercepted, so browser shortcuts such as Alt+Left (page back) work while a subtitle can be replayed.

## [1.6.3]

### Added
- A small previous-subtitle button on the left of the subtitle, on Netflix, YouTube and Prime Video. It does the same as the Left Arrow key, is semi-transparent until hovered, is blurred together with the subtitles (and revealed with them), behaves like the subtitle on hover (hovering it reveals the subtitle and, with auto-pause on hover, pauses the video; moving between the button and the subtitle keeps the video paused), and only appears when a replay is possible. It can be turned off with the new **Previous subtitle button** toggle in the popup's advanced options (`showPreviousSubtitleButton`, default on).

### Changed
- Left Arrow: when a subtitle is on screen, the first press now restarts that line from its beginning (pausing at its end) instead of jumping to the previous line. Pressing again steps back to the previous line, and further presses keep stepping back as before.
- Prime Video: blurred subtitles no longer stay pinned above the player controls during playback. While blurred they follow Prime Video's own caption position (lower when the controls are hidden, moving up when the controls appear); once revealed (on pause or hover, or while the translation popup is open) they are pinned to the fixed baseline above the controls, so the clickable words do not move, until they are blurred again (new `pinOnlyWhenRevealed` platform flag).

## [1.6.2]

### Fixed
- YouTube: on some pages the whole player (video, controls and progress bar) was hidden and replaced by a blurred strip. When the captions container did not exist yet at startup, the structural fallback picked the player itself as the subtitle container and the whole player was treated as one subtitle line. YouTube and Prime Video no longer use the structural fallback or the container text fallback (`allowStructuralFallback: false`, `allowContainerTextFallback: false`); the extension attaches as soon as the real captions container appears.
- The container watchdog now runs at most every 200 ms even while the page mutates continuously (it was a pure debounce, so on YouTube it could never fire during playback).

## [1.6.1]

### Changed
- Website: getsublens.com has been reworked with a dark theme that matches the extension popup (same greys and `#38bdf8` accent), a new landing layout (hero with an illustrated subtitle and translation popup, feature grid, steps, collapsible FAQ, call to action) and a Features / How it works / FAQ navigation.
- Website: the site is now simpler to maintain. All styles live in one stylesheet (`docs/assets/css/site.css`, replacing `welcome.css` and every per-page `<style>` block), every external link lives in `docs/assets/js/config.js`, and the navigation bar and footer are rendered on every page by `docs/assets/js/layout.js`. Bootstrap is no longer loaded, and `store-link.js` was removed (store links now use `data-link="store"`). The support dialog and the feedback widget no longer embed their own CSS.

## [1.6.0]

### Added
- Popup: a **Support** button in the header opens a support dialog with three ways to help the project: buy a coffee on Ko-fi, contribute on GitHub, or leave a review on the Chrome Web Store. The dialog closes with the close button, a click on the backdrop, the Escape key, or after picking an option.

### Changed
- Popup: the version badge moved from the header to the footer, next to the footer links. The header logo, title and Support button are now vertically centered on the same line.
- Website: the same support dialog is available on getsublens.com, from a **Support** button in the navigation bar and a **Support this project** button in the footer of the landing, getting-started, privacy and 404 pages (`docs/assets/js/support-modal.js`).

## [1.5.0]

### Changed
- Prime Video: subtitles shown in the lower part of the video are now pinned to a fixed baseline above the controls area (as on YouTube), so their height no longer changes between lines depending on whether the controls were visible when the line appeared (previously 165 to 200 px from the bottom at a 911 px tall player). The reserved controls area grows from 18% to 21% of the video height (minimum 110 px), which keeps the baseline at or above the position Prime itself uses for captions while the controls are visible.

## [1.4.3]

### Fixed
- After a subtitle hover had auto-paused the video and a word was clicked, clicking the player to close the popup made the video start and immediately pause again: the extension resumed playback in its capture-phase outside-click handler, then the player's own click handler toggled it back to paused. When the popup (or a pending multi-word selection) is closed by a click on the video area, that click is now consumed (it only closes the popup and never reaches the player) and playback resumes immediately, independently of when or how each player handles its own click-to-toggle. Clicks outside the video still pass through as before. As a side effect, while the popup is open a click on a player control only closes the popup; click again to use the control.

## [1.4.2]

### Changed
- `CLAUDE.md` (project instructions for Claude Code) is now tracked in the repository instead of being ignored, so contributors share the same architecture notes and conventions.

## [1.4.1]

### Fixed
- YouTube: overlays were placed over the controls or below the player in theater mode and after a window resize, because YouTube can leave the `<video>` element larger than the visible player. The layout now uses the visible part of the video (the `<video>` box clipped by its overflow-hidden ancestors and by `#movie_player`).
- YouTube: after entering fullscreen, overlays could keep their old position and font size for a couple of seconds, since YouTube re-lays out its captions after the settle window. The layout watcher now also re-lays out when the native caption font size or horizontal anchor changes (vertical-only shifts caused by the controls are still ignored).
- YouTube: auto-generated (word-by-word) captions jumped sideways while growing, because overlays were centered on native text that updates before the overlay text. Overlays now keep the native alignment: left-aligned captions stay anchored to their left edge, centered captions stay centered.
- YouTube: after turning captions back on, the current subtitle was missing for a couple of seconds. YouTube shows a "click the gear for settings" hint window with an icon next to the captions, and the image-subtitle guard treated the whole caption container as image-based, removing every overlay while the hint was visible. On YouTube the guard is now disabled and caption windows containing an icon are skipped, so the real captions render immediately and the hint is never tokenized.

## [1.4.0]

### Changed
- Subtitle overlay positioning rewritten for robustness on all platforms:
  - Each line is centered on the real text of the native caption (measured with a DOM `Range`) instead of the left edge of its container. On YouTube, where the caption line box is wider than the text, overlays were shifted to the left.
  - Overlays stay inside the video: a line wider than the video is shrunk to fit and clamped between the video edges.
  - Multi-line subtitles are stacked from their own measured heights, so lines no longer overlap or leave gaps.
  - The overlay position never changes while you hover a subtitle, drag a selection or have the translation popup open; any pending update is applied once the interaction ends.
  - YouTube: subtitles shown in the lower part of the video are pinned to a fixed baseline above the controls, so their height no longer depends on whether the controls were visible when the line appeared.

### Fixed
- After entering or leaving fullscreen, resizing the window or switching YouTube theater mode, overlays kept their old position and font size (sometimes ending up outside the player) until the next subtitle line. A layout watcher now detects video size/position changes and re-lays out the overlays, including the copied font size, while the player settles.
- New overlays are hidden until they have a valid position, so they can no longer flash in the top-left corner when the native caption has no size yet (e.g. while its container is hidden).
- A player controls element measured taller than 30% of the video is ignored, and the reserved controls height is re-measured whenever the video layout changes.

## [1.3.13]

### Fixed
- Prime Video: the back-arrow subtitle jump is now disabled as soon as captions are turned off in the Prime Video player (the captions state is read from the player's stored caption preference).

## [1.3.12]

### Fixed
- Netflix: the back-arrow subtitle jump is now disabled as soon as captions are turned off in the Netflix player (including the "Off" option that still shows forced narrative text). A small page-context script (`netflix-bridge.js`) reports the player's captions state to the extension.

### Changed
- The back-arrow jump now remembers the previous subtitle for 30 seconds of playback (was 10), so it still works across longer pauses in the dialogue.

## [1.3.11]

### Fixed
- Back-arrow subtitle jump is now much stricter about when it overrides the player's native rewind. It no longer jumps when captions are turned off in the YouTube player, when the previous subtitle disappeared more than 10 seconds of playback ago, after you seek or scrub manually, or after the video/episode changes. In all these cases ArrowLeft falls back to the native rewind, so it never sends you back to an old subtitle (e.g. near the start of the video) or one from a different video.
- A scheduled end-of-line pause from a back-arrow replay is cancelled when you seek elsewhere, so it no longer pauses the video right after a manual seek.

## [1.3.10]

### Fixed
- YouTube: subtitle overlays now reliably start on videos where YouTube swaps the caption container during player startup. When the container was briefly removed, the subtitle observer stayed attached to the detached element and never re-bound to the new one, so no overlays appeared; the container watchdog now drops the stale observer and clears its state when the container disappears, then re-attaches cleanly once the real container is inserted.

### Changed
- Subtitle blur is now off by default. New installs start with unblurred subtitles; enable "Blur subtitles" in the popup to hide each line until you hover it.

## [1.3.9]

### Changed
- Marketing site (`docs/`): the landing page, welcome page and privacy policy now mention Prime Video alongside Netflix and YouTube, catching them up with the 1.3.0 Prime Video release. Updated meta tags, structured data, the FAQ and a new "On Prime Video" welcome card noting the image-based subtitle fallback.

## [1.3.8]

### Fixed
- Fullscreen: the translation/dictionary popup no longer overlaps the subtitle. When the page behind the player was scrolled, the popup positioning mixed viewport and document coordinates in fullscreen and pushed a tall popup down onto the subtitle; the subtitle-vs-popup layout now uses viewport coordinates consistently in fullscreen, so the popup always sits fully above the subtitle when it is low on screen and below it when it is high (never overlapping, including multi-line subtitles).

### Changed
- Internal robustness/efficiency on Prime Video: the active `<video>` selection is cached within a synchronous batch to avoid repeated layout reads, the resize/pause listeners now move cleanly to the current video instead of leaking observers across Prime's multiple video elements, and the back-arrow pause-confirm now checks the exact video that emitted the pause event.

## [1.3.7]

### Changed
- Back-arrow replay: pausing by hovering a subtitle (auto-pause on hover) now also cancels the scheduled auto-pause at the end of the replayed line, the same way an explicit pause does. Previously only an explicit player pause cancelled it, so after hovering during a replay the video still stopped again at the line end. Interaction pauses cancel the schedule immediately (no confirmation delay), since they are deliberate extension-driven pauses.

## [1.3.6]

### Fixed
- Prime Video: subtitle overlays no longer disappear in fullscreen. Overlay positions added the page scroll offset, but in fullscreen the overlay is anchored to the fullscreen element (fixed at the viewport origin), so the scroll offset pushed it off-screen when the page behind the player was scrolled. The scroll offset is now omitted while in fullscreen.
- Prime Video: widened the back-arrow replay pre-cue pause margin so playback stops more comfortably inside the replayed line rather than right at its end.

## [1.3.5]

### Fixed
- Prime Video: the back-arrow replay auto-pause no longer lands on the next subtitle. Console timing showed the recorded line end lags the on-screen transition by more than the 50 ms safety margin, so the pause fell after the next line had appeared. The Prime Video processing debounce is now 0 (the end is recorded closer to the real transition) and the pre-cue pause margin is widened to 120 ms for Prime Video, so playback stops about 100 ms before the next line shows.

## [1.3.4]

### Fixed
- Prime Video: the back-arrow replay now pauses at the right moment for closely spaced subtitles. The end of a line is detected from the caption DOM change, so a large processing debounce was recording the end too late and the pause landed after the next line had already appeared; the Prime Video debounce was lowered so the auto-pause stops on the replayed line instead of the following one.

## [1.3.3]

### Fixed
- Prime Video: the back-arrow previous-subtitle jump now works. Prime Video reuses a single caption element and rewrites its text in place for each new line (instead of creating a new element per cue), so the cue history was never advancing and the key fell back to the native 10-second rewind. Cue boundaries are now also detected when a reused line's text changes (`cueBoundaryOnTextChange`).
- Prime Video: pausing now removes the subtitle blur again (when "Remove blur when paused" is on). Prime Video exposes several `<video>` elements and the pause/play listeners were bound once at startup to whichever was largest then, which could be an idle preview video; the listeners are now kept on the active video as playback proceeds.

## [1.3.2]

### Fixed
- Prime Video: subtitle overlays are now positioned high enough to always clear the player controls, independently of whether the controls are currently visible. Because Prime Video's control bar has no stable selector, the reserved space is computed from the video height (`controlsReservedHeightRatio`) instead of the fixed fallback, so pausing and moving the pointer no longer makes the controls appear on top of the subtitle.
- Prime Video: the back-arrow (previous-subtitle) replay now stops at the end of the line again. Prime Video's player emits transient `pause`/`play` events while it re-buffers after the seek, which was cancelling the scheduled auto-pause; the schedule is now only cancelled when the video stays paused (a real user pause), not on a momentary pause that resumes on its own.

## [1.3.1]

### Fixed
- Prime Video: subtitle overlays no longer flicker between the readable native caption and the blurred overlay. Prime periodically rewrites the caption's inline style, which was wiping the JS-applied hide; the native caption (`.atvwebplayersdk-captions-text`) is now hidden with a persistent CSS rule, matching how YouTube's native captions are hidden.
- Prime Video: overlays no longer shift when the player controls appear or disappear, so the clickable words stay put under the cursor. Overlay positions are now recomputed only when the cue content changes (same behavior as YouTube); Netflix still repositions on every reconcile.

## [1.3.0]

### Added
- Amazon Prime Video support (`primevideo.com`). The same blur-until-reveal subtitles and clickable word translation/dictionary/pronunciation now run on Prime Video, driven by the existing platform adapter. A new **Enable on Prime Video** master toggle sits alongside the Netflix and YouTube toggles in the popup.

### Notes
- Prime Video's player exposes no caption-track language API, so the subtitle source language is auto-detected by Google Translate (the "Auto" default) rather than read from the player; pronunciation still uses the detected language. Prime Video renders three `<video>` elements (main plus ad/preview slots), so the extension drives the largest visible one. Titles that use image-based (bitmap) subtitles fall back to Prime Video's native rendering.

## [1.2.0]

### Changed
- The speaker (pronunciation) button in the translation popup is now always available whenever the subtitle language is pronounceable, regardless of the pronunciation setting. The setting, renamed "Auto-pronounce on selection", now only controls whether the pronunciation plays automatically when the popup opens; you can always click the speaker button to hear it on demand.

### Fixed
- Back-arrow replay: when jumping to the previous subtitle, the video plays the line and auto-pauses at its end. If you manually pause the video during that replay, the scheduled auto-pause is now cancelled, so resuming playback no longer triggers an unexpected pause at the end of the line.

## [1.1.2]

### Fixed
- YouTube: pronunciation now uses the language actually shown on screen. For auto-translated caption tracks (e.g. "English >> Italian") the source-language detection read the original track language (English) instead of the translation language (Italian), so the selected word was pronounced in the wrong language. It now prefers the track's `translationLanguage` when present.

### Changed
- YouTube: lightened the subtitle background (from 75% to 60% opacity) and removed the vertical padding that made multi-line backgrounds overlap. The background now sits on the line block with horizontal padding only, so stacked lines tile into a continuous band instead of overlapping or leaving an empty gap. Netflix is unchanged.

## [1.1.1]

### Fixed
- YouTube: subtitle overlays now have a semi-transparent black background (matching YouTube's native caption box), so white text stays readable over bright scenes. Netflix is unchanged.
- YouTube: overlays no longer drift when the player controls appear (on mouse movement or pause), which previously made words shift slightly under the cursor. Overlay positions are now recomputed only when the cue content actually changes; YouTube's transient caption-window repositioning no longer moves the clickable words. Netflix keeps recomputing position on every reconcile as before.

## [1.1.0]

### Added
- Popup footer with three compact links under the help section: **Give feedback** (Google Form), **Changelog** (GitHub `CHANGELOG.md`), and **Website** (getsublens.com), each with a small external-link icon. All open in a new tab.

## [1.0.1]

### Fixed
- macOS: Ctrl+Click multi-word selection now also responds to Cmd+Click. Previously only `ctrlKey` was checked, so on macOS the multi-select combined-lookup gesture (where Ctrl opens the context menu) was unreachable.

### Changed
- Shortened the Chrome Web Store `description` in the manifest to fit the 132-character limit (it was 186) and reframed it around the language-learning value proposition.
- Updated the "Ctrl+Click" wording to "Ctrl/Cmd + Click" in the popup help section, the welcome and landing pages, and the README, to reflect macOS support.
- Marketing site: wired the "Add to Chrome" buttons to the published Chrome Web Store listing, upgraded the Twitter card to `summary_large_image`, added a Frequently Asked Questions section with matching `FAQPage` structured data, and renamed the README title from "Subtitle Lens" to "Sublens".

## [1.0.0]

### Added
- First public release on the Chrome Web Store.

## [0.13.0]

### Added
- First-run welcome page: on install the extension opens `https://getsublens.com/welcome.html` in a new tab with a getting-started guide. The existing in-page onboarding overlay is unchanged.
- Build tooling: `build.ps1` packages the extension into a versioned `dist/Sublens-<version>-<timestamp>.zip` for the Chrome Web Store, reading the file list from `manifest.json`.
- Marketing/documentation site under `docs/` (landing page, welcome page, privacy policy), published via GitHub Pages on getsublens.com.

### Changed
- Logging is now gated behind a single `DEV_MODE` flag in a new `env.js` (`self.DEV_MODE`), shared by the content scripts and the background service worker (`importScripts("env.js")`). In development logs stay on; the production build produced by `build.ps1` forces `self.DEV_MODE = false`, so a packaged build no longer writes `[NSE]` logs to the user's console. The background service worker logs, previously printed unconditionally, are now gated as well.

## [0.12.3]

### Fixed
- Back arrow: when the current video has no subtitles available or captions are turned off, pressing the Left Arrow key now performs the player's native rewind again instead of being swallowed with no effect. The override only takes over when there is an earlier subtitle to jump back to (works the same on Netflix and YouTube). Previously the key was always intercepted, so on subtitle-less videos the back arrow did nothing.

## [0.12.2]

### Fixed
- YouTube: the `>>` speaker-change markers in captions are no longer included in the clickable overlay, so they no longer end up in the selected word/phrase that gets translated and pronounced. A new per-platform `cleanLineText` hook in `platforms.js` strips them for YouTube (no-op for Netflix).

## [0.12.1]

### Fixed
- Pronunciation: selecting words in quick succession no longer plays overlapping or stale audio. Each pronunciation request now carries a generation token and is discarded if a newer selection has started before its audio arrives (the previous request could not be cancelled mid-flight, so its audio still played for a word that was no longer selected).

## [0.12.0]

### Added
- Pronunciation: when you select a word or phrase, it is now pronounced automatically in the subtitle language as soon as the translation popup opens, and a speaker button in the popup lets you replay it. Audio is fetched through Google Translate's text-to-speech endpoint in the background service worker and played in the page. Add the **Pronounce selected word** toggle (default on) under the popup's advanced options to disable it.

## [0.11.0]

### Added
- The dictionary popup now appears immediately with a loading spinner when you select a word or phrase, then fills in with the translation when it arrives, instead of staying hidden until the request completes. This avoids the impression that nothing happened on slower lookups.

### Changed
- The dictionary popup is now placed on the side of the subtitles where there is room: below the subtitles when they sit in the upper half of the player, above them when they sit in the lower half (previously it was always pinned above, which pushed it off-screen for top-positioned subtitles).

## [0.10.2]

### Fixed
- Disabling the extension while a subtitle is on screen no longer leaves that line blank: `removeAllOverlays` now restores the native subtitle element's visibility (it was left at `visibility: hidden`, so the native subtitle stayed invisible until the next cue, up to several seconds on Netflix).
- YouTube: the native-caption hiding class is now added synchronously at content-script load (and reconciled to the real on/off state once settings load), instead of only after the async settings read, closing a window where native captions could briefly flash on first load.
- Disabling a platform now tears down the video `ResizeObserver` and the `pause`/`play` listeners instead of leaving them attached for the page's lifetime.

### Changed
- `findSubtitleContainer` now reuses `findCanonicalContainer` for the selector-chain lookup instead of duplicating the loop.

## [0.10.1]

### Fixed
- Netflix: the extension no longer fails to attach the first time you start a movie or episode (subtitles staying unblurred and unclickable until a manual page reload). Netflix mounts a placeholder subtitle container before playback and replaces it when playback starts, leaving the old MutationObserver attached to a detached node. A persistent, lightweight container watchdog now re-attaches to the current subtitle container whenever it is replaced, which also makes the extension survive Netflix's in-app (SPA) navigation from browse to watch. The one-shot body scan was replaced by this watchdog.

## [0.10.0]

### Added
- Two master toggles in the popup, shown above the advanced options: "Enable on Netflix" and "Enable on YouTube". Each turns the whole extension on or off for that platform; turning both off disables it everywhere. When a platform is disabled, its page plays with its normal subtitles and the extension does nothing (no overlay, no blur, no key handling). The toggles apply live with no page reload, default to enabled, and are stored in `chrome.storage.sync` as `netflixEnabled` / `youtubeEnabled`.

## [0.9.0]

### Added
- YouTube support (`youtube.com/watch` pages). All existing features (subtitle blur, auto-pause on hover, auto-reveal on pause, Left Arrow back-jump, and word translation/dictionary) now work on YouTube in addition to Netflix. Both manual and auto-generated (rollup) captions are supported, with progressive word-by-word caption rendering handled so the blur stays stable. The native YouTube caption text is hidden via CSS (not just JS) so it never flashes on screen before the overlay takes over.
- New `platforms.js` adapter that isolates all platform-specific details (subtitle/controls selectors, line containers, cue-boundary detection, player seek, source-language detection). Loaded between `settings.js` and `core.js`. The platform is selected automatically from the page hostname.

### Changed
- Player seek is now platform-aware: Netflix keeps the main-world player API seek, while YouTube seeks the HTML5 `<video>` element directly. Subtitle source-language auto-detection reads the active YouTube caption track via the player API, mirroring the existing Netflix detection.

## [0.8.1]

### Fixed
- Back-arrow subtitle navigation no longer skips a cue or pauses at the wrong moment after a previous back-jump. The cue history now re-syncs its position to the cue actually on screen when replaying, and a cue's end time is recorded against the correct entry instead of always the last one.
- Subtitle overlays are no longer pinned too high after returning from fullscreen to windowed playback. The reserved controls height is now reset on fullscreen change so each mode measures its own controls.
- Dictionary definitions in the translation popup are now aligned to the correct sense. Each definition is translated individually instead of as one delimiter-joined blob, which could misalign when Google Translate dropped the delimiter.

### Changed
- Split the 1,100+ line `content.js` into cohesive feature modules (`core.js`, `overlay.js`, `cues.js`, `interaction.js`, and a thin `content.js` entry), loaded in order as classic content scripts. No user-facing behavior change; improves maintainability.

## [0.8.0]

### Changed
- Extension renamed from "Subtitle Lens" to "Sublens - Translate & Learn from Subtitles" (short name "Sublens"), to better surface the translation/language-learning value proposition in the Chrome Web Store. Updated everywhere the name appears: manifest, toolbar tooltip, popup header, and onboarding overlay.
- Removed the short description text under each language/toggle row in the popup, since the existing "?" tooltip already explains each setting in detail. Reduces visual clutter and lets toggle rows center their content instead of top-aligning.
- Popup header title given a slightly larger, more decorated treatment (bigger font, subtle glow on the accent word) to better carry the new name now that it stands alone without a subtitle line nearby.

## [0.7.3]

### Changed
- Toolbar icon background darkened further to `#0790cd`, a bigger step down than the previous adjustment, since that one still read too light.

## [0.7.2]

### Changed
- Toolbar icon background adjusted to `#20b1f2`, between the app's accent blue and the previous darker shade, to compensate for the large flat fill reading lighter than the same color used as small text/UI accents.

## [0.7.1]

### Fixed
- Toolbar icon background now uses the exact same blue (`#38bdf8`) as the rest of the app, instead of a darker shade that no longer matched.

### Changed
- "Show advanced options" label and chevron are now centered and colored with the app's accent blue instead of secondary gray.

## [0.7.0]

### Added
- The four behavior toggles (back arrow rewind, auto-pause on hover, blur subtitles, remove blur on pause) are now collapsed behind a "Show advanced options" disclosure in the popup, simplifying the default view. Click it to expand and access them.

### Changed
- Loosened spacing throughout the popup (header, language rows, toggle rows, help section) for a less cramped, more relaxed read.
- "Ctrl+Click" in the help section is now written "Ctrl + Click".

## [0.6.2]

### Fixed
- The popup header logo (`.nse-logo`) no longer rounds its bottom-right corner via CSS, which was masking the icon's intentionally squared-off corner.

### Changed
- Toolbar icon (16/32/48/128): the two center bars now read like wrapped text, left-aligned with the first (top) line the longest and the second (bottom) line half its length.
- Re-added a small magnifying-glass handle in the bottom-right corner, sized to fit the space left by the squared-off background corner, without changing the ring's size.

## [0.6.1]

### Changed
- Toolbar icon background (16/32/48/128) is now a circle rounded on three corners, with the bottom-right corner squared off to meet the canvas edge instead of being rounded.
- The shorter of the two center bars (the first line) is now half the width of the second.

## [0.6.0]

### Changed
- Reworked the toolbar icon (16/32/48/128): dropped the magnifying-glass handle and enlarged the circle to fill most of the canvas, so the glyph reads more clearly at small sizes. Background darkened to `#08a5eb` to read closer to the app's accent blue at full-bleed icon size.

## [0.5.1]

### Fixed
- Restored rounded corners on the toolbar icon (16/32/48/128), which had been lost when the background was made full-bleed in 0.5.0.

## [0.5.0]

### Changed
- Switched the accent color from green to a light blue (`#38bdf8`) across the subtitle overlay, dictionary popup, onboarding overlay, and toolbar popup, so selected words, translations, and UI accents now share a single consistent color.
- Redrawn the toolbar icon (16/32/48/128) with a full-bleed light blue background and a white magnifying glass glyph, replacing the previous rounded dark icon with a green glyph.
- Widened the toolbar popup from 320px to 360px.

## [0.4.1]

### Fixed
- The previous dictionary popup now closes immediately when a new word, multi-word, or phrase selection is finalized, instead of staying open until the new translation arrives. This makes it clear the new selection was registered.

## [0.4.0]

### Added
- First-run onboarding overlay: the first time you land on Netflix after installing, a centered modal asks you to choose the translation target language. The choice is saved and the overlay never appears again (tracked by an `onboardingCompleted` flag in `chrome.storage.sync`, which also dismisses the overlay in other open tabs). Everything remains changeable later from the toolbar popup.

## [0.3.0]

### Added
- Multi-language support. The subtitle (source) language is auto-detected from the active Netflix subtitle track via the player API (`getTimedTextTrack().bcp47`), with a manual override available in the popup. The translation (target) language is selectable from a curated list of 14 Latin/Cyrillic languages. Both settings are stored in `chrome.storage.sync` and apply live without a page reload.
- Two language dropdowns in the toolbar popup: "Subtitle language" (with an "Auto (from Netflix)" option) and "Translate to".

### Changed
- Word tokenizer is now Unicode-aware (`\p{L}\p{M}`) instead of `A-Za-z`, so accented Latin and Cyrillic words become clickable.
- Google Translate requests are parameterized by source/target language instead of being hardcoded to English → Italian. When the source cannot be detected (e.g. subtitles off), it falls back to Google's automatic source detection.

## [0.2.0]

### Added
- Toolbar settings popup (`popup.html`/`popup.css`/`popup.js`) with 4 toggles: jump to previous subtitle on back arrow, auto-pause on hover, subtitle blur, and auto-remove blur on pause. Settings are stored in `chrome.storage.sync` and applied live without a page reload.
- Shared `settings.js` module exposing `chrome.storage.sync` helpers to both the content script and the popup.
- New icon set (16/32/48/128 px): a magnifying-glass "lens" mark over subtitle lines, green on dark gray.
- New extension name ("Subtitle Lens") and Chrome Web Store description, deliberately platform-agnostic so other streaming sites can be supported later without a rebrand.
- Popup redesign: layered Google-style dark gray palette instead of flat black, a bolder header with the "Lens" word picked out in green and the version badge pinned top-right, and a toned-down switch style (muted track, green knob) using the same brand green as the rest of the UI.
- `README.md`, this changelog, and a project-level `CLAUDE.md` (untracked) with the versioning policy.
- `storage` permission, required for `chrome.storage.sync`.

### Changed
- Flattened the repository: all extension files moved from `netflix-sub-ext/` to the repository root.

### Fixed
- Settings tooltips no longer get clipped by the popup's edge: they are now centered on their toggle row instead of anchored to the small "?" icon, so they always stay fully within the popup regardless of how far right the icon sits.

## [0.1.0]

### Added
- Initial release: dictionary lookup on word click, Ctrl+click multi-word selection, click-and-drag phrase selection, dynamic subtitle blur based on font size, auto-pause on subtitle hover, and jump-to-previous-subtitle on the Left Arrow key.
