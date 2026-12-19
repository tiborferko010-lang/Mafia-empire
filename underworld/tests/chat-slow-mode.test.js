import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("chat slow mode serializes concurrent inserts per authenticated sender", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261218235722_serialize_chat_slow_mode_checks.sql", import.meta.url), "utf8");
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /hashtextextended\(auth\.uid\(\)::text,0\)/);
  assert.match(migration, /created_at>now\(\)-make_interval\(secs=>v_slow\)/);
  assert.match(migration, /new\.user_id:=auth\.uid\(\)/);
  assert.match(migration, /new\.username:=v_username/);
});
