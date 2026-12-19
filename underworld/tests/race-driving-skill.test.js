import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("driving skill increases server-calculated race rewards with a hard cap", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261219002413_owner_configurable_skill_bonus_rules_race_action.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../manuals/08-schopnosti-a-trening.md", import.meta.url), "utf8");
  assert.match(migration, /skill_id='driving'/);
  assert.match(migration, /least\(v_driving_level,20\)/);
  assert.match(migration, /v_cash_reward:=floor/);
  assert.match(migration, /v_xp_reward:=floor/);
  assert.match(migration, /reward_cash=v_cash_reward/);
  assert.match(migration, /complete_race/);
  assert.match(manual, /najviac o 20 %/);
});
