const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  timeout: 30000,
  expect: { timeout: 5000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"]],
  projects: [
    { name: "unit", testDir: "unit" },
    { name: "e2e", testDir: "e2e" }
  ]
});
