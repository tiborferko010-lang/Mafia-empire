import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("team permission UI exposes only server-enforced delegable capabilities", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219000506_limit_team_permissions_to_enforced_capabilities.sql", import.meta.url), "utf8");
  assert.match(backend, /players:manage/);
  assert.match(backend, /chat:moderate/);
  for (const reserved of ["reports:manage","events:manage","economy:manage","content:manage","announcements:manage","owner_panel:view","team:view"]) {
    assert.ok(!backend.includes('["' + reserved + '"'), "UI must not expose unsupported permission " + reserved);
    assert.ok(!migration.includes("'" + reserved + "'"), "RPC must reject unsupported permission " + reserved);
  }
  assert.match(migration, /'players:manage','chat:moderate'/);
});
