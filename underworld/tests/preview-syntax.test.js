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
