import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("owner controls skill bonus enablement, rates and caps", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const columns = await readFile(new URL("../supabase/migrations/20261219002342_owner_configurable_skill_bonus_rules.sql", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/migrations/20261219002402_owner_configurable_skill_bonus_rules_action.sql", import.meta.url), "utf8");
  const race = await readFile(new URL("../supabase/migrations/20261219002413_owner_configurable_skill_bonus_rules_race_action.sql", import.meta.url), "utf8");
  const market = await readFile(new URL("../supabase/migrations/20261219002430_owner_configurable_skill_bonus_rules_market_action.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../manuals/18-panel-majitela-a-tim.md", import.meta.url), "utf8");
  assert.match(backend, /Schopnosti – bonusy a vyváženie/);
  assert.match(backend, /skill_bonuses_enabled/);
  assert.match(backend, /driving_reward_bonus_percent_per_level/);
  assert.match(backend, /negotiation_fee_discount_max_percent/);
  assert.match(columns, /add column if not exists skill_bonuses_enabled/);
  assert.match(ownerAction, /driving_reward_bonus_max_percent/);
  assert.match(ownerAction, /negotiation_fee_discount_percent_per_level/);
  assert.match(race, /v_settings\.driving_reward_bonus_percent_per_level/);
  assert.match(market, /v_settings\.negotiation_fee_discount_percent_per_level/);
  assert.match(manual, /globálne zapína\/vypína bonusy/);
});
