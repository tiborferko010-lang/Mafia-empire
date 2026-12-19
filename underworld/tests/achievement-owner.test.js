import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("achievements are server-calculated, one-time and owner-managed", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const ownerEdge = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const playerEdge = await readFile(new URL("../supabase/functions/achievement-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219001120_audit_achievement_reward_claims.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../manuals/09-uspechy-a-odmeny.md", import.meta.url), "utf8");
  assert.match(backend, /renderAchievementsPage/);
  assert.match(backend, /achievement_catalog/);
  assert.match(backend, /upsert_achievement/);
  assert.match(ownerEdge, /underworld_achievement_admin_action/);
  assert.match(ownerEdge, /isAchievementAdminAction/);
  assert.match(playerEdge, /underworld_achievement_action/);
  assert.match(migration, /claimed_at=now\(\)/);
  assert.match(migration, /claim_achievement/);
  assert.match(migration, /grant execute on function public\.underworld_achievement_action.*service_role/);
  assert.match(manual, /vyzdvihnúť iba raz/);
});
