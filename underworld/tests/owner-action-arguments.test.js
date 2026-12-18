import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("owner action sends exact arguments for every RPC signature", async () => {
  const edge = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  assert.match(edge, /isDistrictInfluenceAdminAction \|\| isMarketAdminAction/);
  assert.match(edge, /\? \{ p_actor_id: actorId, p_payload: body\.payload \|\| \{\} \}/);
  assert.match(edge, /: \{ p_actor_id: actorId, p_action: body\.action, p_payload: body\.payload \|\| \{\} \}/);
  assert.match(edge, /underworld_district_influence_admin_action/);
  assert.match(edge, /underworld_market_admin_action/);
});
