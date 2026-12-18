import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

test("all inline scripts in the preview parse without syntax errors", async () => {
  const html = await readFile(new URL("../preview/index.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((source) => source.trim().length > 0);

  assert.ok(scripts.length > 0, "expected at least one inline script");
  scripts.forEach((source, index) => {
    const filename = "preview-inline-" + (index + 1) + ".js";
    assert.doesNotThrow(
      () => new Script(source, { filename }),
      "inline script " + (index + 1) + " should parse",
    );
  });
});


test("server chat forces readable typed and sent message text", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  assert.match(backend, /input\.type = "text"/);
  assert.match(backend, /-webkit-text-fill-color", "#fff", "important"/);
  assert.match(backend, /id = "underworld-chat-readability"/);
  assert.match(backend, /form\.addEventListener\("submit", sendServerMessage, true\)/);
  assert.match(backend, /body\.textContent = message\.body/);
});

test("final layout rules do not pin the main navigation over the game", async () => {
  const html = await readFile(new URL("../preview/index.html", import.meta.url), "utf8");
  const layout = html.slice(html.lastIndexOf('id="persistent-game-layout-v2"'));
  assert.match(layout, /\.side\{position:static!important/);
  assert.doesNotMatch(layout, /\.side\{position:sticky!important/);
});
