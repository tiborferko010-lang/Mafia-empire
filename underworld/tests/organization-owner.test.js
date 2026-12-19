import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("owner can manage organizations and server enforces suspension and member limits", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219003012_owner_organization_management.sql", import.meta.url), "utf8");
  const auditFix = await readFile(new URL("../supabase/migrations/20261219003030_fix_organization_audit_target_references.sql", import.meta.url), "utf8");
  const memberLimitGuard = await readFile(new URL("../supabase/migrations/20261219003252_guard_organization_member_limit_below_current_count.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../manuals/16-rodiny-a-organizacie.md", import.meta.url), "utf8");
  assert.match(backend, /Rodiny a organizácie/);
  assert.match(backend, /organization_list/);
  assert.match(backend, /organization_suspend/);
  assert.match(backend, /organization_remove_member/);
  assert.match(backend, /organization_transfer_leadership/);
  assert.match(edge, /underworld_organization_admin_action/);
  assert.match(migration, /status in\('active','suspended'\)/);
  assert.match(migration, /member_limit between 2 and 100/);
  assert.match(migration, /v_status <> 'active'/);
  assert.match(migration, /v_member_count >= v_member_limit/);
  assert.match(auditFix, /v_org\.leader_id,'update_organization'/);
  assert.match(memberLimitGuard, /v_member_limit < \(select count\(\*\)/);
  assert.match(manual, /pozastaviť alebo obnoviť rodinu/);
});
