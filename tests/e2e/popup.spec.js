const { test, expect } = require("../helpers/fixtures");

test("settings popup shows the defaults and saves every control", async ({ context, worker }) => {
  const page = await context.newPage();
  await page.goto(new URL("popup.html", worker.url()).href);
  await page.locator("#nse-advanced-toggle").click();
  const before = await worker.evaluate(() => chrome.storage.sync.get());
  expect(Object.keys(before)).toEqual(["onboardingCompleted"]);

  const toggles = page.locator('[data-setting]:has(input[type="checkbox"])');
  await expect(toggles).toHaveCount(9);
  for (const toggle of await toggles.all()) {
    const key = await toggle.getAttribute("data-setting");
    const input = toggle.locator("input");
    const initial = await input.isChecked();
    expect(initial, key).toBe(key !== "subtitleBlurEnabled");
    await input.evaluate((element) => element.click());
    await expect.poll(() => worker.evaluate(async (name) => (await chrome.storage.sync.get(name))[name], key)).toBe(!initial);
  }

  await page.locator('[data-setting="translationTargetLang"] select').selectOption("it");
  await page.locator('[data-setting="subtitleSourceLang"] select').selectOption("es");
  await expect
    .poll(() => worker.evaluate(() => chrome.storage.sync.get(["translationTargetLang", "subtitleSourceLang"])))
    .toEqual({ translationTargetLang: "it", subtitleSourceLang: "es" });
});

test("onboarding saves the language and never comes back", async ({ openPlayer, setSettings, worker }) => {
  await setSettings({ onboardingCompleted: false });
  const { page } = await openPlayer("primevideo");
  await page.locator(".nse-onboard-select").selectOption("fr");
  await page.locator(".nse-onboard-btn").click();
  await expect(page.locator("#nse-onboard")).toHaveCount(0);
  expect(await worker.evaluate(() => chrome.storage.sync.get())).toEqual({
    onboardingCompleted: true,
    translationTargetLang: "fr"
  });
  await page.reload();
  await page.evaluate(() => fake.show(["Hello"]));
  await expect(page.locator(".nse-word")).toHaveText(["Hello"]);
  await expect(page.locator("#nse-onboard")).toHaveCount(0);
});
