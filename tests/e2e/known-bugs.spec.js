const { test, expect } = require("../helpers/fixtures");

const AWAY = [1200, 700];

function knownBug(title, body) {
  test(title, async ({ openPlayer, setSettings, translate }) => {
    test.fail(!process.env.SHOW_KNOWN_BUGS);
    await body({ openPlayer, setSettings, translate });
  });
}

async function playLine(openPlayer, platform = "youtube", ...lines) {
  const player = await openPlayer(platform);
  await player.play();
  await player.playUntil(0.3);
  await player.show(...(lines.length > 0 ? lines : ["Hello there"]));
  await expect(player.overlays.first()).toBeVisible();
  return player;
}
