import { withSupabase } from "npm:@supabase/server@1.10.0";

const allowed = new Set([
  "assign_team_role",
  "organization_list",
  "organization_update",
  "organization_suspend",
  "organization_restore",
  "organization_remove_member",
  "organization_transfer_leadership",
  "set_member_permissions",
  "set_world_settings",
  "grant_wallet",
  "set_moderation",
  "publish_announcement",
  "create_event",
  "update_event_status",
  "set_contract_module_settings",
  "upsert_contract",
  "set_collectible_settings",
  "upsert_collectible",
  "set_district_influence_settings",
  "set_race_settings",
  "upsert_race_track",
  "set_market_settings",
  "upsert_mission",
  "upsert_business",
  "upsert_vehicle",
  "upsert_property",
  "upsert_item",
  "update_player_profile",
  "upsert_skill",
  "upsert_achievement",
]);

Deno.serve(withSupabase(
  {
    auth: "user",
    cors: {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    },
  },
  async (req, ctx) => {
    if (req.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });
    const actorId = ctx.userClaims?.id;
    if (!actorId) return Response.json({ error: "Prihlásenie je povinné." }, { status: 401 });

    const { data: actor, error: actorError } = await ctx.supabaseAdmin.auth.admin.getUserById(actorId);
    if (actorError || actor.user?.app_metadata?.role !== "owner") {
      return Response.json({ error: "Túto operáciu môže vykonať iba majiteľ." }, { status: 403 });
    }

    let body: { action?: string; payload?: Record<string, unknown> };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Neplatné JSON telo požiadavky." }, { status: 400 });
    }
    if (!body || typeof body.action !== "string" || !allowed.has(body.action)) {
      return Response.json({ error: "Neznáma operácia majiteľa." }, { status: 400 });
    }
    if (body.payload !== undefined &&
        (typeof body.payload !== "object" || body.payload === null || Array.isArray(body.payload))) {
      return Response.json({ error: "Neplatné parametre majiteľa." }, { status: 400 });
    }

    const isContractAdminAction = body.action === "set_contract_module_settings" || body.action === "upsert_contract";
    const isCollectibleAdminAction = body.action === "set_collectible_settings" || body.action === "upsert_collectible";
    const isDistrictInfluenceAdminAction = body.action === "set_district_influence_settings";
    const isRaceAdminAction = body.action === "set_race_settings" || body.action === "upsert_race_track";
    const isMarketAdminAction = body.action === "set_market_settings";
    const isSkillAdminAction = body.action === "upsert_skill";
    const isAchievementAdminAction = body.action === "upsert_achievement";
    const isOrganizationAdminAction = ["organization_list","organization_update","organization_suspend","organization_restore","organization_remove_member","organization_transfer_leadership"].includes(body.action);
    const isCatalogAdminAction = ["upsert_mission", "upsert_business", "upsert_vehicle", "upsert_property", "upsert_item"].includes(body.action);
    const rpcName = isCatalogAdminAction
      ? "underworld_catalog_admin_action"
      : isContractAdminAction
      ? "underworld_contract_admin_action"
      : isCollectibleAdminAction
      ? "underworld_collectible_admin_action"
      : isDistrictInfluenceAdminAction
      ? "underworld_district_influence_admin_action"
      : isRaceAdminAction
      ? "underworld_race_admin_action"
      : isMarketAdminAction
      ? "underworld_market_admin_action"
      : isSkillAdminAction
      ? "underworld_skill_admin_action"
      : isAchievementAdminAction
      ? "underworld_achievement_admin_action"
      : isOrganizationAdminAction
      ? "underworld_organization_admin_action"
      : "underworld_owner_action";
    const rpcArgs = isDistrictInfluenceAdminAction || isMarketAdminAction || isSkillAdminAction || isAchievementAdminAction
      ? { p_actor_id: actorId, p_payload: body.payload || {} }
      : { p_actor_id: actorId, p_action: body.action, p_payload: body.payload || {} };
    const { data, error } = await ctx.supabaseAdmin.rpc(rpcName, rpcArgs);
    if (error) {
      return Response.json({ error: error.message || "Operáciu majiteľa sa nepodarilo vykonať." }, { status: 400 });
    }
    return Response.json({ ok: true, result: data });
  },
));
