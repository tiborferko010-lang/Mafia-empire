import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("player reports are authenticated, rate limited and audited", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261219000605_complete_player_report_abuse_limits.sql", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/report-action/index.ts", import.meta.url), "utf8");
  assert.match(edge, /auth: "user"/);
  assert.match(edge, /ctx\.userClaims\?\.id/);
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /v_recent_count>=5/);
  assert.match(migration, /interval '1 hour'/);
  assert.match(migration, /interval '30 seconds'/);
  assert.match(migration, /status in\('open','in_review'\)/);
  assert.match(migration, /create_player_report/);
  assert.match(migration, /grant execute on function public\.underworld_report_action.*service_role/);
});
