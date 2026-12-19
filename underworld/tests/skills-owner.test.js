import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("skills have server training and owner-managed catalog", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const ownerEdge = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const skillEdge = await readFile(new URL("../supabase/functions/skill-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219000417_server_backed_skills_and_owner_editor.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../manuals/08-schopnosti-a-trening.md", import.meta.url), "utf8");
  assert.match(backend, /renderSkillsPage/);
  assert.match(backend, /skill_catalog/);
  assert.match(backend, /upsert_skill/);
  assert.match(backend, /skillAction\("train"/);
  assert.match(ownerEdge, /underworld_skill_admin_action/);
  assert.match(skillEdge, /underworld_skill_action/);
  assert.match(migration, /grant execute on function public\.underworld_skill_action.*service_role/);
  assert.match(migration, /grant execute on function public\.underworld_skill_admin_action.*service_role/);
  assert.match(manual, /Editor schopností/);
});
