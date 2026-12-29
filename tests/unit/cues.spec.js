const { test, expect } = require("@playwright/test");
const fc = require("fast-check");
const { loadCues } = require("../helpers/sandbox");

function startCue(env, time) {
  env.video.currentTime = time;
  env.api.setOnScreen(true);
  env.api.recordCueStart();
}

function endCue(env, time) {
  env.video.currentTime = time;
  env.api.setOnScreen(false);
  env.api.markCueEnded();
}

test("restarts the line on screen first, then steps back", async () => {
  const env = loadCues();
  startCue(env, 1);
  endCue(env, 3);
  startCue(env, 4);
  env.video.currentTime = 5;

  await env.api.jumpToPreviousCue();
  expect(env.video.currentTime).toBe(4);
  await env.api.jumpToPreviousCue();
  expect(env.video.currentTime).toBe(1);
});

test("ignores cues older than the maximum age", () => {
  const env = loadCues();
  startCue(env, 1);
  endCue(env, 2);
  startCue(env, 3 + env.api.CUE_HISTORY_MAX_AGE_SEC);
  endCue(env, 5 + env.api.CUE_HISTORY_MAX_AGE_SEC);
  expect(env.api.getBackTarget(env.video)).toBeNull();
});

test("resets the history when the media changes", () => {
  const env = loadCues();
  startCue(env, 1);
  endCue(env, 2);
  env.video.currentSrc = "blob:episode-2";
  startCue(env, 3);
  expect(env.api.state().history.map((entry) => entry.time)).toEqual([3]);
});

test("keeps the history consistent for any sequence of events", async () => {
  const command = fc.oneof(
    fc.record({ type: fc.constant("advance"), value: fc.double({ min: 0.01, max: 8, noNaN: true }) }),
    fc.record({ type: fc.constant("rewind"), value: fc.double({ min: 0.01, max: 0.99, noNaN: true }) }),
    fc.record({ type: fc.constant("seek"), value: fc.double({ min: 0, max: 200, noNaN: true }) }),
    fc.record({ type: fc.constantFrom("start", "end", "jump", "media") })
  );

  await fc.assert(
    fc.asyncProperty(fc.array(command, { maxLength: 60, size: "max" }), async (commands) => {
      const env = loadCues();
      let episode = 1;
      for (const { type, value } of commands) {
        if (type === "advance") {
          env.video.currentTime += value;
          env.clock.now += value * 1000;
          env.api.onVideoTimeUpdate({ target: env.video });
        }
        if (type === "rewind") env.video.currentTime = Math.max(0, env.video.currentTime - value);
        if (type === "seek") {
          const distance = Math.abs(env.video.currentTime - value);
          env.clock.now += 5000;
          env.api.onVideoTimeUpdate({ target: env.video });
          env.video.currentTime = value;
          env.api.onVideoSeeking({ target: env.video });
          if (distance >= 1) {
            expect(env.api.state().history).toEqual([]);
            expect(env.api.isPauseScheduled()).toBe(false);
          }
        }
        if (type === "start") startCue(env, env.video.currentTime);
        if (type === "end") endCue(env, env.video.currentTime);
        if (type === "media") env.video.currentSrc = `blob:episode-${++episode}`;
        if (type === "jump") {
          const before = env.video.currentTime;
          const hadTarget = env.api.getBackTarget(env.video) !== null;
          await env.api.jumpToPreviousCue();
          if (hadTarget) expect(env.video.currentTime).toBeLessThan(before);
          else expect(env.video.currentTime).toBe(before);
        }

        const { history, index } = env.api.state();
        expect(index).toBeGreaterThanOrEqual(-1);
        expect(index).toBeLessThan(Math.max(history.length, 1));
        for (let i = 1; i < history.length; i++) expect(history[i].time).toBeGreaterThan(history[i - 1].time);
      }
    }),
    { numRuns: 300 }
  );
});

test("matches a line rendered again at a slightly different time", async () => {
  const env = loadCues();
  const show = (text, time) => {
    env.video.currentTime = time;
    env.api.setOnScreen(true);
    env.api.recordCueStart([text]);
  };
  show("first line", 1);
  endCue(env, 4);
  show("second line", 4.51);
  env.video.currentTime = 5;
  await env.api.jumpToPreviousCue();
  await env.api.jumpToPreviousCue();
  show("first line", 1.1);
  env.video.currentTime = 4.3;
  show("second line", 4.62);
  expect(env.api.state().history.map((entry) => entry.time)).toEqual([1, 4.51]);
  expect(env.api.state().index).toBe(1);
});

test("records two identical consecutive lines as separate subtitles", () => {
  const env = loadCues();
  for (const time of [1, 2]) {
    env.video.currentTime = time;
    env.api.recordCueStart(["Yes."]);
    endCue(env, time + 0.9);
  }
  expect(env.api.state().history.map((entry) => entry.time)).toEqual([1, 2]);
});

test("a line identical to the restarted one is a new subtitle", async () => {
  const env = loadCues();
  env.video.currentTime = 1;
  env.api.setOnScreen(true);
  env.api.recordCueStart(["Yes."]);
  env.video.currentTime = 1.8;
  await env.api.jumpToPreviousCue();
  env.api.onVideoTimeUpdate({ target: env.video });
  endCue(env, 2);
  env.video.currentTime = 2.1;
  env.api.recordCueStart(["Yes."]);
  expect(env.api.state().history.map((entry) => entry.time)).toEqual([1, 2.1]);
});
