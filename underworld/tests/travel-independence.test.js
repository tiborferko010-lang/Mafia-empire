import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("turning off district influence does not disable city travel", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261219000108_keep_city_travel_available_without_influence.sql", import.meta.url), "utf8");
  const travelBlock = migration.split("if p_action='travel' then")[1]?.split(" end if;")[0] || "";
  assert.ok(travelBlock.includes("p_district not in"));
  assert.ok(travelBlock.includes("update public.player_state set district=p_district"));
  assert.doesNotMatch(travelBlock, /district_influence_enabled/);
});
