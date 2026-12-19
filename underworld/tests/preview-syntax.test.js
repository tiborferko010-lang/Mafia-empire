import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

test("all inline scripts in the preview parse without syntax errors", async () => {
  const html = await readFile(new URL("../preview/index.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((source) => source.trim().length > 0);

  assert.ok(scripts.length > 0, "expected at least one inline script");
  scripts.forEach((source, index) => {
    const filename = "preview-inline-" + (index + 1) + ".js";
    assert.doesNotThrow(
      () => new Script(source, { filename }),
      "inline script " + (index + 1) + " should parse",
    );
  });
});


test("server chat forces readable typed and sent message text", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../preview/index.html", import.meta.url), "utf8");
  assert.match(html, /id="chatForm"[\s\S]*?id="chatInput"/);
  assert.match(backend, /input\.type = "text"/);
  assert.match(backend, /-webkit-text-fill-color", "#fff", "important"/);
  assert.match(backend, /id = "underworld-chat-readability"/);
  assert.match(backend, /form\.addEventListener\("submit", sendServerMessage, true\)/);
  assert.match(backend, /body\.textContent = message\.body/);
});

test("final layout rules do not pin the main navigation over the game", async () => {
  const html = await readFile(new URL("../preview/index.html", import.meta.url), "utf8");
  const layout = html.slice(html.lastIndexOf('id="persistent-game-layout-v2"'));
  assert.match(layout, /\.side\{position:static!important/);
  assert.doesNotMatch(layout, /\.side\{position:sticky!important/);
});


test("daily and weekly contracts use server actions and owner controls", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const gameAction = await readFile(new URL("../supabase/functions/game-action/index.ts", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218232833_server_authoritative_daily_weekly_contracts.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  assert.match(backend, /async function renderContractsPage/);
  assert.match(backend, /gameAction\("get_contracts"\)/);
  assert.match(backend, /gameAction\("claim_contract"/);
  assert.match(backend, /set_contract_module_settings/);
  assert.match(backend, /upsert_contract/);
  assert.match(gameAction, /"get_contracts", "claim_contract"/);
  assert.match(gameAction, /underworld_contract_action/);
  assert.match(ownerAction, /"set_contract_module_settings"/);
  assert.match(ownerAction, /underworld_contract_admin_action/);
  assert.match(migration, /unique\(user_id,contract_id,period_start\)/);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on function public\.underworld_contract_action/);
  assert.match(manual, /Denné a týždenné kontrakty/);
  assert.match(manual, /implementovaný serverový modul/);
});

test("owner can list disabled contracts without exposing them to players", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261218233038_owner_can_read_disabled_contracts.sql", import.meta.url), "utf8");
  assert.match(migration, /auth\.jwt\(\).*app_metadata/);
  assert.match(migration, /role.*owner/);
});

test("contract catalogue read policy is consolidated and owner-aware", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261218233104_consolidate_contract_catalog_read_policy.sql", import.meta.url), "utf8");
  assert.match(migration, /enabled or \(select auth\.jwt\(\).*app_metadata/);
  assert.match(migration, /role.*owner/);
  assert.match(migration, /drop policy if exists/i);
});

test("contract owner JWT is evaluated once per statement in RLS", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261218233134_optimize_contract_owner_rls_jwt_lookup.sql", import.meta.url), "utf8");
  assert.ok(migration.includes("((select auth.jwt()) -> 'app_metadata'"));
});

test("contract navigation is ordered beside work and closes when switching sections", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  assert.match(backend, /workNavButton\.after\(contractsNavButton\)/);
  assert.doesNotMatch(backend, /"underworldInventory"\]\.forEach/);
});

test("live events use authenticated registration and one-time server rewards", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/event-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218233349_server_backed_live_event_registration_and_rewards.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  assert.match(backend, /async function renderEventsPage/);
  assert.match(backend, /eventAction\("register"/);
  assert.match(backend, /eventAction\("claim"/);
  assert.match(backend, /reward:\{cash:Number\(eventCash\.value\)/);
  assert.match(edge, /auth: "user"/);
  assert.match(edge, /underworld_event_action/);
  assert.match(migration, /unique\(event_id,user_id\)/);
  assert.match(migration, /claimed_at is not null/);
  assert.match(migration, /revoke all on function public\.underworld_event_action/);
  assert.match(manual, /serverový kalendár, registrácia a jednorazové odmeny sú implementované/i);
});

test("owner event rewards are validated before publication", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261218233508_validate_owner_event_reward_limits.sql", import.meta.url), "utf8");
  assert.match(migration, /Odmeny udalosti musia byť číselné hodnoty/);
  assert.match(migration, /Odmeny udalosti prekračujú povolené limity/);
  assert.match(migration, /v_event_cash numeric/);
});

test("collectors vault is server-backed and mission drops are not client-controlled", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const gameAction = await readFile(new URL("../supabase/functions/game-action/index.ts", import.meta.url), "utf8");
  const collectibleAction = await readFile(new URL("../supabase/functions/collectible-action/index.ts", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218233628_server_backed_collectors_vault_and_mission_drops.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  assert.match(backend, /async function renderCollectiblesPage/);
  assert.match(backend, /collectibleAction\(\)/);
  assert.match(backend, /collectible_drop\.title/);
  assert.match(backend, /upsert_collectible/);
  assert.match(gameAction, /mission_collectible_drops/);
  assert.match(gameAction, /collectible_drop:/);
  assert.match(collectibleAction, /underworld_collectible_action/);
  assert.match(ownerAction, /underworld_collectible_admin_action/);
  assert.match(migration, /after update of status on public\.player_missions/i);
  assert.match(migration, /random\(\)\*100/);
  assert.match(migration, /unique|primary key/i);
  assert.match(manual, /Zberateľský trezor/);
  assert.match(manual, /serverový album a náhodné nálezy/i);
});

test("a completed mission can award at most one collectible", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261218233817_make_collectible_mission_drops_idempotent.sql", import.meta.url), "utf8");
  assert.ok(migration.includes("exists(select 1 from public.mission_collectible_drops where player_mission_id=new.id)"));
  assert.ok(migration.includes("returning collectible_id into v_recorded_id"));
  assert.ok(migration.includes("if v_recorded_id is null then return new"));
});

test("district influence is seasonal, organization-based and owner-configurable", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/district-influence-action/index.ts", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218233940_server_backed_district_influence.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  assert.match(backend, /async function renderDistrictInfluencePage/);
  assert.match(backend, /districtInfluenceAction\("travel"/);
  assert.match(backend, /set_district_influence_settings/);
  assert.match(edge, /underworld_district_influence_action/);
  assert.match(ownerAction, /underworld_district_influence_admin_action/);
  assert.match(migration, /award_district_influence_after_mission_completion/);
  assert.match(migration, /district_influence_contributions/);
  assert.match(migration, /influence_season_starts_at/);
  assert.match(manual, /sezónny rebríček a bodovanie rodín sú implementované/i);
});

test("checkpoint racing is server-timed and owner-configurable", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/race-action/index.ts", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218234207_server_backed_checkpoint_racing.sql", import.meta.url), "utf8");
  const protection = await readFile(new URL("../supabase/migrations/20261218234309_protect_active_race_runs_from_owner_edits.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  assert.match(backend, /async function renderRacesPage/);
  assert.match(backend, /raceAction\("checkpoint"/);
  assert.match(backend, /raceEditor/);
  assert.match(edge, /underworld_race_action/);
  assert.match(edge, /checkpoint_index/);
  assert.match(ownerAction, /underworld_race_admin_action/);
  assert.match(migration, /min_checkpoint_seconds/);
  assert.match(migration, /player_race_one_active_run_idx/);
  assert.match(migration, /elapsed_seconds/);
  assert.match(protection, /Trať nemožno meniť/);
  assert.match(manual, /checkpointové časovky sú implementované/i);
});

test("paused racing still exposes active runs for finish or cancellation", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218234451_keep_active_races_visible_when_module_paused.sql", import.meta.url), "utf8");
  assert.match(backend, /hasActiveRun/);
  assert.match(backend, /Rozbehnutý pokus môžeš ešte dokončiť alebo zrušiť/);
  assert.match(migration, /status='active'/);
  assert.match(migration, /p_action='start'/);
});

test("market listings and auctions use escrowed items and server-side money", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/market-action/index.ts", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218234629_server_backed_collectible_market_and_auctions.sql", import.meta.url), "utf8");
  const hardening = await readFile(new URL("../supabase/migrations/20261218234643_harden_market_inventory_and_seller_wallet.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  assert.match(backend, /async function renderMarketPage/);
  assert.match(backend, /marketAction\("create_listing"/);
  assert.match(backend, /marketAction\("bid"/);
  assert.match(backend, /marketAction\("settle"/);
  assert.match(backend, /marketSettingsCard/);
  assert.match(edge, /underworld_market_action/);
  assert.match(ownerAction, /underworld_market_admin_action/);
  assert.match(migration, /player_collectibles/);
  assert.match(migration, /market_bids/);
  assert.match(migration, /currency_ledger/);
  assert.match(migration, /highest_bidder/);
  assert.match(hardening, /Peňaženka predávajúceho sa nenašla/);
  assert.match(manual, /serverový trh s pevnou cenou a časovanými aukciami/i);
});

test("each of the six new modules has a dedicated manual linked from the owner catalogue", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const mainManual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  const paths = [
    "../manuals/01-kontrakty.md",
    "../manuals/02-zive-udalosti.md",
    "../manuals/03-zberatelsky-trezor.md",
    "../manuals/04-vplyv-stvrtí.md",
    "../manuals/05-podzemne-preteky.md",
    "../manuals/06-mestska-burza.md",
  ];
  for (const path of paths) {
    const manual = await readFile(new URL(path, import.meta.url), "utf8");
    assert.ok(manual.startsWith("# Manuál:"), path + " must be a standalone Slovak manual");
    assert.ok(mainManual.includes(path.replace("../", "")), path + " must be linked from the main manual");
    assert.ok(backend.includes(path.split("/").pop()), path + " must be linked from the owner catalogue");
  }
});


test("owner panel edits all core game catalogs through the trusted server endpoint", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218235024_owner_managed_core_catalogs.sql", import.meta.url), "utf8");
  for (const action of ["upsert_mission", "upsert_business", "upsert_vehicle", "upsert_property", "upsert_item"]) {
    assert.ok(backend.includes(action), "owner UI should expose " + action);
    assert.ok(ownerAction.includes(action), "owner endpoint should allow " + action);
    assert.ok(migration.includes(action), "server RPC should implement " + action);
  }
  for (const table of ["mission_catalog", "business_catalog", "vehicle_catalog", "property_catalog", "item_catalog"]) {
    assert.ok(backend.includes('from("' + table + '")'), "owner UI should load " + table);
    assert.match(migration, new RegExp("owner reads disabled"));
  }
  assert.match(backend, /xp_per_level,max_player_level/);
  assert.match(backend, /xp_per_level:Number\(xpPerLevel.value\),max_player_level:Number\(maxLevel.value\)/);
  assert.match(backend, /Klasické/);
  assert.match(backend, /id\.readOnly=!!row/);
  assert.match(ownerAction, /underworld_catalog_admin_action/);
  assert.match(migration, /raw_app_meta_data->>'role'/);
  assert.match(migration, /revoke all on function public\.underworld_catalog_admin_action/);
  assert.match(migration, /grant execute on function public\.underworld_catalog_admin_action.*service_role/);
});

test("each new gameplay module is connected to its dedicated server action and manual", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const manual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  const manuals = [
    "01-kontrakty.md", "02-zive-udalosti.md", "03-zberatelsky-trezor.md",
    "04-vplyv-stvrtí.md", "05-podzemne-preteky.md", "06-mestska-burza.md",
    "07-podpora-a-nahlasenia.md", "08-schopnosti-a-trening.md", "09-uspechy-a-odmeny.md",
    "10-ucet-postava-a-profil.md", "11-mesto-a-stvrte.md", "12-misie-a-postup.md",
    "13-podniky-a-ekonomika.md", "14-garaz-a-vozidla.md", "15-inventar-a-nehnutelnosti.md",
    "16-rodiny-a-organizacie.md", "17-chat-a-komunita.md", "18-panel-majitela-a-tim.md",
    "19-rebricky-a-sezony.md", "20-energia-a-casovace.md",
  ];
  for (const file of manuals) {
    await readFile(new URL("../manuals/" + file, import.meta.url), "utf8");
    assert.ok(manual.includes(file), "main manual should link " + file);
  }
  for (const action of ["market-action", "race-action", "district-influence-action", "collectible-action", "event-action", "skill-action", "achievement-action", "report-action"]) {
    assert.ok(backend.includes(action), "preview should call " + action);
  }
});

test("owner can manage core mission, business, vehicle, property and item catalogs", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218235024_owner_managed_core_catalogs.sql", import.meta.url), "utf8");
  for (const label of ["Editor mestských prác","Editor podnikov","Editor vozidiel","Editor nehnuteľností","Editor predmetov inventára"]) {
    assert.ok(backend.includes(label), label + " must exist in the owner panel");
  }
  for (const action of ["upsert_mission","upsert_business","upsert_vehicle","upsert_property","upsert_item"]) {
    assert.ok(edge.includes(action), action + " must be allow-listed by owner-action");
    assert.ok(migration.includes(action), action + " must be validated by the server RPC");
  }
  assert.match(edge, /underworld_catalog_admin_action/);
  assert.match(migration, /Túto operáciu môže vykonať iba majiteľ|Katalógy môže meniť iba majiteľ/);
  assert.match(migration, /audit_log/);
});

test("owner-configurable XP progression is used by every reward path", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218235357_owner_configurable_xp_progression.sql", import.meta.url), "utf8");
  assert.match(backend, /XP potrebné na ďalšiu úroveň/);
  assert.match(backend, /Maximálna úroveň hráča/);
  assert.match(migration, /underworld_level_for_xp/);
  assert.match(migration, /xp_per_level/);
  assert.match(migration, /max_player_level/);
  for (const fn of ["underworld_game_action","underworld_contract_action","underworld_event_action","underworld_race_action"]) {
    assert.ok(migration.includes(fn), fn + " must use the shared progression rule");
  }
});

test("owner profile corrections are validated and audited on the server", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218235515_owner_profile_management_action.sql", import.meta.url), "utf8");
  assert.match(backend, /Úprava profilu hráča/);
  assert.match(backend, /update_player_profile/);
  assert.match(edge, /update_player_profile/);
  assert.match(migration, /bio/);
  assert.match(migration, /visibility/);
  assert.match(migration, /audit_log/);
});

test("chat sender identity, timestamps and owner slow-mode settings are server-enforced", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261218235639_owner_chat_controls_and_sender_binding.sql", import.meta.url), "utf8");
  assert.match(backend, /Chat – nastavenia a ochrana/);
  assert.match(backend, /chat_slow_mode_seconds/);
  assert.match(migration, /new\.user_id:=auth\.uid\(\)/);
  assert.match(migration, /new\.username:=v_username/);
  assert.match(migration, /new\.created_at:=now\(\)/);
  assert.match(migration, /Pred ďalšou správou chvíľu počkaj/);
  assert.match(migration, /p\.username=chat_messages\.username/);
});

test("city map district pins use persistent server-backed travel", async () => {
  const html = await readFile(new URL("../preview/index.html", import.meta.url), "utf8");
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  assert.match(html, /underworldDistrictInfluenceAction\("travel"/);
  assert.match(html, /player-district-indicator/);
  assert.match(backend, /underworldDistrictInfluenceAction=districtInfluenceAction/);
  assert.doesNotMatch(html, /Demo: "\+b\.dataset\.action/);
});

test("owner can pause new event registrations without blocking existing claims", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219000059_owner_event_module_pause_control.sql", import.meta.url), "utf8");
  assert.match(backend, /Živé udalosti – hlavný prepínač/);
  assert.match(backend, /events_enabled/);
  assert.match(migration, /v_events_enabled/);
  assert.match(migration, /Udalosti sú momentálne vypnuté majiteľom/);
  assert.match(migration, /claimed_at is null/);
  assert.match(migration, /can_claim/);
});

test("player reports are private, rate-limited and owner-resolved with an audit", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/report-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219000207_server_backed_player_reports.sql", import.meta.url), "utf8");
  const hardening = await readFile(new URL("../supabase/migrations/20261219000300_harden_player_report_rate_limits.sql", import.meta.url), "utf8");
  assert.match(backend, /renderSupportPage/);
  assert.match(backend, /Nahlásenia hráčov/);
  assert.match(edge, /underworld_report_action/);
  assert.match(migration, /reporter_id=\(select auth\.uid\(\)\)/);
  assert.match(migration, /Nahlásenia môže spravovať iba majiteľ/);
  assert.match(migration, /audit_log/);
  assert.match(hardening, /Pred ďalším nahlásením chvíľu počkaj/);
});

test("support reports have a standalone manual linked from player and owner documentation", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const mainManual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  const manual = await readFile(new URL("../manuals/07-podpora-a-nahlasenia.md", import.meta.url), "utf8");
  assert.match(backend, /manuals\/07-podpora-a-nahlasenia\.md/);
  assert.match(mainManual, /manuals\/07-podpora-a-nahlasenia\.md/);
  assert.match(manual, /Nahlásenia môže spravovať iba účet s dôveryhodnou rolou owner/);
});

test("skills are trained server-side and owner-editable with a dedicated manual", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/skill-action/index.ts", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219000417_server_backed_skills_and_owner_editor.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../manuals/08-schopnosti-a-trening.md", import.meta.url), "utf8");
  assert.match(backend, /renderSkillsPage/);
  assert.match(backend, /Editor schopností/);
  assert.match(backend, /manuals\/08-schopnosti-a-trening\.md/);
  assert.match(backend, /__uwSkillTimers/);
  assert.match(backend, /clearInterval\(timer\)/);
  assert.match(edge, /underworld_skill_action/);
  assert.match(ownerAction, /upsert_skill/);
  assert.match(ownerAction, /isDistrictInfluenceAdminAction \|\| isMarketAdminAction \|\| isSkillAdminAction/);
  assert.match(migration, /player_skills/);
  assert.match(migration, /training_cooldown_seconds/);
  assert.match(migration, /underworld_skill_admin_action/);
  assert.match(manual, /Tréning neodoberá energiu/);
});

test("achievements use live server progress, one-time rewards and owner-managed targets", async () => {
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const edge = await readFile(new URL("../supabase/functions/achievement-action/index.ts", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219000845_server_backed_achievements_and_owner_editor.sql", import.meta.url), "utf8");
  const fix = await readFile(new URL("../supabase/migrations/20261219001247_add_live_unlock_flag_to_achievement_board.sql", import.meta.url), "utf8");
  const claimLock = await readFile(new URL("../supabase/migrations/20261219001214_serialize_achievement_reward_claims.sql", import.meta.url), "utf8");
  const optimized = await readFile(new URL("../supabase/migrations/20261219001406_remove_duplicate_achievement_board_query.sql", import.meta.url), "utf8");
  const manual = await readFile(new URL("../manuals/09-uspechy-a-odmeny.md", import.meta.url), "utf8");
  assert.match(backend, /renderAchievementsPage/);
  assert.match(backend, /Editor úspechov/);
  assert.match(backend, /manuals\/09-uspechy-a-odmeny\.md/);
  assert.match(edge, /underworld_achievement_action/);
  assert.match(ownerAction, /upsert_achievement/);
  assert.ok(ownerAction.includes("isMarketAdminAction || isSkillAdminAction || isAchievementAdminAction"));
  assert.match(migration, /player_achievements/);
  assert.match(migration, /underworld_achievement_admin_action/);
  assert.ok(fix.includes("'unlocked'"));
  assert.ok(claimLock.includes("on conflict(user_id,achievement_id) do nothing"));
  assert.ok(claimLock.includes("for update"));
  assert.ok(optimized.includes("underworld_achievement_action"));
  assert.match(manual, /Odmenu môžeš vyzdvihnúť iba raz/);
});

test("every core and new game system has its own manual linked in the owner catalogue", async () => {
  const files = [
    "01-kontrakty.md","02-zive-udalosti.md","03-zberatelsky-trezor.md","04-vplyv-stvrtí.md",
    "05-podzemne-preteky.md","06-mestska-burza.md","07-podpora-a-nahlasenia.md","08-schopnosti-a-trening.md",
    "09-uspechy-a-odmeny.md","10-ucet-postava-a-profil.md","11-mesto-a-stvrte.md","12-misie-a-postup.md",
    "13-podniky-a-ekonomika.md","14-garaz-a-vozidla.md","15-inventar-a-nehnutelnosti.md",
    "16-rodiny-a-organizacie.md","17-chat-a-komunita.md","18-panel-majitela-a-tim.md",
    "19-rebricky-a-sezony.md","20-energia-a-casovace.md"
  ];
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const mainManual = await readFile(new URL("../MANUAL_SK.md", import.meta.url), "utf8");
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  for (const file of files) {
    const manual = await readFile(new URL("../manuals/" + file, import.meta.url), "utf8");
    assert.ok(manual.length > 200, file + " should contain a practical manual");
    assert.ok(mainManual.includes("manuals/" + file), file + " must be linked from the main guide");
    assert.ok(readme.includes("manuals/" + file), file + " must be linked from README");
    assert.ok(backend.includes("manuals/" + file), file + " must be linked from owner catalogue");
  }
});

test("published world information and rules are rendered from server settings", async () => {
  const systems = await readFile(new URL("../preview/systems.js", import.meta.url), "utf8");
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  const ownerAction = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219003703_owner_managed_world_information_and_rules.sql", import.meta.url), "utf8");
  assert.match(backend, /world_info_text,rules_text/);
  assert.match(systems, /field=key==="info"\?"world_info_text":"rules_text"/);
  assert.match(systems, /published\?String\(settings\[field\]\?\?""\):String\(state\[key\]\?\?""\)/);
  assert.match(systems, /esc\(value\)/, "published text must be escaped before rendering");
  assert.match(systems, /Obsah publikovaný majiteľom a načítaný zo servera/);
  assert.match(backend, /worldInfoArea\.maxLength=5000/);
  assert.match(backend, /rulesArea\.maxLength=5000/);
  assert.match(backend, /ownerAction\("set_world_settings",\{world_info_text:worldInfoArea\.value,rules_text:rulesArea\.value/);
  assert.match(ownerAction, /"set_world_settings"/);
  assert.match(migration, /char_length\(world_info_text\)<=5000/);
  assert.match(migration, /char_length\(rules_text\)<=5000/);
});

test("owner controls are excluded from gameplay cooldown and owner panel modules are searchable", async () => {
  const systems = await readFile(new URL("../preview/systems.js", import.meta.url), "utf8");
  const backend = await readFile(new URL("../preview/backend.js", import.meta.url), "utf8");
  assert.match(systems, /button\.closest\("#underworldOwner,#underworldTeamPanel"\)/);
  assert.match(backend, /ownerSearch\.type="search"/);
  assert.match(backend, /Vyhľadať modul alebo nastavenie/);
  assert.match(backend, /el\.dataset\.ownerCardTitle=title/);
  assert.match(backend, /item\.hidden=!match/);
});

test("owner organization management actions pass the edge-function allowlist", async () => {
  const edge = await readFile(new URL("../supabase/functions/owner-action/index.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/20261219003012_owner_organization_management.sql", import.meta.url), "utf8");
  const actions = [
    "organization_list",
    "organization_update",
    "organization_suspend",
    "organization_restore",
    "organization_remove_member",
    "organization_transfer_leadership",
  ];
  for (const action of actions) {
    assert.match(edge, new RegExp('"' + action + '"'));
    assert.match(migration, new RegExp("'" + action + "'"));
  }
  assert.match(edge, /isOrganizationAdminAction/);
  assert.match(edge, /underworld_organization_admin_action/);
});
