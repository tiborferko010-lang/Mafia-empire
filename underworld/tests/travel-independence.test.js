import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("turning off district influence does not disable city travel", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261219000108_keep_city_travel_available_without_influence.sql", import.meta.url), "utf8");
  assert.match(migration, /if p_action='travel' then/);
  assert.match(migration, /p_district not in/);
  assert.match(migration, /update public\.player_state set district=p_district/);
  assert.doesNotMatch(migration, /if not v_settings\.district_influence_enabled/);
});
