const { test, expect } = require("@playwright/test");
const { loadCues } = require("../helpers/sandbox");

function words(text) {
  const { api } = loadCues();
  return (text.match(api.TOKEN_REGEX) ?? []).filter((part) => api.LETTER_REGEX.test(part));
}

const CASES = [
  ["apostrophes", "Don't, l\u2019amico!", ["Don't", "l\u2019amico"]],
  ["numbers and symbols", "At 10:30, $5 (ok)", ["At", "ok"]],
  ["combining accents", "cafe\u0301 noir", ["cafe\u0301", "noir"]],
  ["Cyrillic", "Привет, мир", ["Привет", "мир"]],
  ["Arabic", "مرحبا بالعالم", ["مرحبا", "بالعالم"]],
  ["hyphens", "well-known", ["well", "known"]]
];

for (const [name, input, expected] of CASES) {
  test(`splits words: ${name}`, () => {
    expect(words(input)).toEqual(expected);
  });
}

test("tokenizing never loses text", () => {
  const { api } = loadCues();
  for (const [, input] of CASES) expect(input.match(api.TOKEN_REGEX).join("")).toBe(input);
});

test("removes YouTube speaker markers", () => {
  const { api } = loadCues();
  expect(api.NSE_PLATFORMS.youtube.cleanLineText(">> Hello  there\n>>> Hi")).toBe("Hello there\nHi");
});

test("matches only the supported hostnames", () => {
  const { api } = loadCues();
  expect(api.NSE_PLATFORMS.youtube.hostMatch("www.youtube.com")).toBe(true);
  expect(api.NSE_PLATFORMS.youtube.hostMatch("notyoutube.com")).toBe(false);
  expect(api.NSE_PLATFORMS.primevideo.hostMatch("www.primevideo.com.evil.test")).toBe(false);
});
