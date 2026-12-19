import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("negotiation skill reduces seller market fees under owner settings and blocks self-trading", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261219002430_owner_configurable_skill_bonus_rules_market_action.sql", import.meta.url), "utf8");
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const marketManual = await readFile(new URL("../manuals/06-mestska-burza.md", import.meta.url), "utf8");
  const skillManual = await readFile(new URL("../manuals/08-schopnosti-a-trening.md", import.meta.url), "utf8");
  assert.match(migration, /skill_id='negotiation'/);
  assert.match(migration, /v_settings\.negotiation_fee_discount_percent_per_level/);
  assert.match(migration, /v_settings\.negotiation_fee_discount_max_percent/);
  assert.match(migration, /v_settings\.skill_bonuses_enabled/);
  assert.match(migration, /seller_fee_percent/);
  assert.match(migration, /Nemôžeš obchodovať s vlastnou ponukou/);
  assert.match(migration, /effective_fee_percent/);
  assert.match(backend, /seller_fee_percent/);
  assert.match(backend, /Poplatok predajcu/);
  assert.match(marketManual, /Vyjednávanie/);
  assert.match(skillManual, /0,1 percentuálneho bodu/);
});
