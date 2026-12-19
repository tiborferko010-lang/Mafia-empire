import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("city map initializes current district from persistent server state", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../preview/index.html", import.meta.url), "utf8");
  assert.match(backend, /energy_updated_at,district/);
  assert.match(backend, /window\.underworldCurrentDistrict = currentDistrict/);
  assert.match(backend, /pin\.classList\.toggle\("active", pin\.dataset\.action === currentDistrict\)/);
  assert.match(html, /underworldDistrictInfluenceAction\("travel",\{district\}\)/);
  assert.match(backend, /window\.underworldCurrentDistrict=district/);
  assert.match(backend, /pin\.classList\.toggle\("active",pin\.dataset\.action===district\)/);
  assert.match(backend, /const contestEnabled=!!board\?\.enabled/);
  assert.match(backend, /cestovanie medzi štvrťami zostáva dostupné/);
  assert.match(backend, /const entries=contestEnabled\?scores\.filter/);
});
