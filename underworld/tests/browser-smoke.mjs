import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    await page.goto(process.env.UNDERWORLD_BASE_URL || "http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
    await page.locator("#underworld-chat-readability").waitFor({ state: "attached", timeout: 15000 });
    await page.evaluate(() => document.querySelector(".uw-auth-gate")?.remove());
    const map = page.locator(".city-map-art");
    await map.waitFor({ state: "visible", timeout: 5000 });
    assert.match(await map.getAttribute("aria-label"), /Izometrická ilustrácia/);
    assert.equal(await page.locator(".city-map-canvas .map-pin").count(), 6);
    const mapBox = await map.boundingBox();
    assert.ok(mapBox && mapBox.width <= viewport.width, "isometric map must fit the viewport");
    const input = page.locator("#chatInput");
    await input.waitFor({ state: "visible", timeout: 15000 });
    const typed = "Skúšobná správa Underworld";
    await input.fill(typed);
    const style = await input.evaluate((el) => {
      const css = getComputedStyle(el);
      return { color: css.color, fill: css.webkitTextFillColor, visibility: css.visibility, opacity: css.opacity };
    });
    assert.equal(style.visibility, "visible");
    assert.equal(style.opacity, "1");
    assert.ok(
      style.color === "rgb(255, 255, 255)" || style.fill === "rgb(255, 255, 255)",
      "typed chat text must have a readable foreground",
    );
    await page.locator('#chatForm button[type="submit"]').click();
    const message = page.locator("#chatFeed .chat-msg p").filter({ hasText: typed });
    await message.waitFor({ state: "visible", timeout: 5000 });
    assert.equal((await message.textContent())?.trim(), typed);
    await page.close();
  }
} finally {
  await browser.close();
}
