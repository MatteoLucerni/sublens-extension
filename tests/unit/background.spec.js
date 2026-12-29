const { test, expect } = require("@playwright/test");
const { loadBackground } = require("../helpers/sandbox");

const json = (data) => new Response(JSON.stringify(data), { status: 200 });
const request = (word, extra = {}) => ({ type: "translate", word, sourceLang: "en", targetLang: "it", ...extra });

function definitionsResponse(definitions) {
  const data = [[["ciao", "hello"]], null, "en"];
  data[12] = [["noun", definitions.map((text) => [text])]];
  return data;
}

test("caches complete translations and shares identical requests", async () => {
  let calls = 0;
  const { send } = loadBackground({
    fetch: async () => {
      calls++;
      return json([[["ciao", "hello"]], null, "en"]);
    }
  });
  await Promise.all([send(request("hello")), send(request("hello"))]);
  expect((await send(request("hello"))).translation).toBe("ciao");
  expect(calls).toBe(1);
});

test("restores the cache after a service worker restart", async () => {
  const session = {};
  const fetch = async () => json([[["ciao", "hello"]], null, "en"]);
  await loadBackground({ fetch, session }).send(request("hello"));
  const restarted = loadBackground({
    fetch: async () => {
      throw new Error("must not be called");
    },
    session
  });
  expect((await restarted.send(request("hello"))).translation).toBe("ciao");
});

for (const [name, first, expectedCalls, ok] of [
  ["retries once after a 503", () => new Response("", { status: 503 }), 2, true],
  ["retries once after a network error", () => { throw new TypeError("Failed to fetch"); }, 2, true],
  ["never retries a 429", () => new Response("", { status: 429 }), 1, false]
]) {
  test(name, async () => {
    let calls = 0;
    const { send } = loadBackground({
      fetch: async () => (++calls === 1 ? first() : json([[["ciao", "hello"]], null, "en"]))
    });
    const result = await send(request("hello"));
    expect(calls).toBe(expectedCalls);
    expect(!result.error).toBe(ok);
  });
}

test("translates definitions one by one when the line count differs", async () => {
  const queries = [];
  const { send } = loadBackground({
    fetch: async (input) => {
      const query = new URL(input).searchParams.get("q");
      queries.push(query);
      if (queries.length === 1) return json(definitionsResponse(["one", "two"]));
      if (query.includes("\n")) return json([[["merged", query]], null, "en"]);
      return json([[[`it:${query}`, query]], null, "en"]);
    }
  });
  const result = await send(request("hello"));
  expect(result.definitions[0][1].map((definition) => definition[0])).toEqual(["it:one", "it:two"]);
});

test("does not cache a result whose definitions failed", async () => {
  let calls = 0;
  const { send } = loadBackground({
    fetch: async () => {
      calls++;
      return calls % 2 === 1 ? json(definitionsResponse(["one"])) : new Response("", { status: 429 });
    }
  });
  await send(request("hello"));
  await send(request("hello"));
  expect(calls).toBe(4);
});

test("rejects empty words and unavailable pronunciation languages", async () => {
  const { send } = loadBackground({ fetch: async () => json([]) });
  expect(await send(request("  "))).toEqual({ error: true });
  expect(await send({ type: "tts", text: "hello", lang: "auto" })).toEqual({ error: true });
});
