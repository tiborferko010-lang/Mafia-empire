import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("owner action sends exact arguments for every RPC signature", async () => {
  const edge = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  assert.match(edge, /isDistrictInfluenceAdminAction \|\| isMarketAdminAction \|\| isSkillAdminAction \|\| isAchievementAdminAction/);
  assert.match(edge, /\? \{ p_actor_id: actorId, p_payload: body\.payload \|\| \{\} \}/);
  assert.match(edge, /: \{ p_actor_id: actorId, p_action: body\.action, p_payload: body\.payload \|\| \{\} \}/);
  assert.match(edge, /underworld_district_influence_admin_action/);
  assert.match(edge, /underworld_market_admin_action/);
  assert.match(edge, /underworld_skill_admin_action/);
  assert.match(edge, /underworld_achievement_admin_action/);
  assert.match(edge, /isOrganizationAdminAction/);
  assert.match(edge, /underworld_organization_admin_action/);
  const skills = await readFile(new URL("../supabase/migrations/20261219000417_server_backed_skills_and_owner_editor.sql", import.meta.url), "utf8");
  const achievements = await readFile(new URL("../supabase/migrations/20261219000845_server_backed_achievements_and_owner_editor.sql", import.meta.url), "utf8");
  const district = await readFile(new URL("../supabase/migrations/20261218233940_server_backed_district_influence.sql", import.meta.url), "utf8");
  const market = await readFile(new URL("../supabase/migrations/20261218234629_server_backed_collectible_market_and_auctions.sql", import.meta.url), "utf8");
  const organizations = await readFile(new URL("../supabase/migrations/20261219003012_owner_organization_management.sql", import.meta.url), "utf8");
  assert.match(skills, /underworld_skill_admin_action\(p_actor_id uuid, p_payload jsonb/);
  assert.match(achievements, /underworld_achievement_admin_action\(p_actor_id uuid, p_payload jsonb/);
  assert.match(district, /underworld_district_influence_admin_action\(p_actor_id uuid, p_payload jsonb/);
  assert.match(market, /underworld_market_admin_action\(p_actor_id uuid, p_payload jsonb/);
  assert.match(organizations, /underworld_organization_admin_action\(p_actor_id uuid,p_action text,p_payload jsonb/);
});
