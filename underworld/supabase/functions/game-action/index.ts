import { withSupabase } from "npm:@supabase/server@1.10.0";

const allowed = new Set(["start_mission", "complete_mission", "buy_business", "collect_income", "get_contracts", "claim_contract"]);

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
    if (req.method !== "POST") {
      return Response.json({ error: "Method not allowed." }, { status: 405 });
    }

    const userId = ctx.userClaims?.id;
    if (!userId) {
      return Response.json({ error: "Prihlásenie je povinné." }, { status: 401 });
    }

    const { data: moderation, error: moderationError } = await ctx.supabaseAdmin
      .from("player_moderation").select("banned_until").eq("user_id", userId).maybeSingle();
    if (moderationError) {
      return Response.json({ error: "Nepodarilo sa overiť stav účtu." }, { status: 503 });
    }
    if (moderation?.banned_until && new Date(moderation.banned_until).getTime() > Date.now()) {
      return Response.json({ error: "Tvoj účet má dočasne zablokovaný prístup do hry." }, { status: 403 });
    }

    let body: { action?: string; payload?: Record<string, unknown> };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Neplatné JSON telo požiadavky." }, { status: 400 });
    }

    if (!body || typeof body.action !== "string" || !allowed.has(body.action)) {
      return Response.json({ error: "Neznáma herná akcia." }, { status: 400 });
    }
    if (body.payload !== undefined &&
        (typeof body.payload !== "object" || body.payload === null || Array.isArray(body.payload))) {
      return Response.json({ error: "Neplatné parametre hernej akcie." }, { status: 400 });
    }

    const isContractAction = body.action === "get_contracts" || body.action === "claim_contract";
    const { data, error } = isContractAction
      ? await ctx.supabaseAdmin.rpc("underworld_contract_action", {
          p_user_id: userId,
          p_action: body.action === "get_contracts" ? "get_board" : "claim_contract",
          p_contract_id: typeof body.payload?.contract_id === "string" ? body.payload.contract_id : null,
        })
      : await ctx.supabaseAdmin.rpc("underworld_game_action", {
          p_user_id: userId,
          p_action: body.action,
          p_payload: body.payload || {},
        });

    if (error) {
      const message = error.message || "Hernú akciu sa nepodarilo vykonať.";
      const status = /neexistuje|nenašla|nenašiel|nedostato|neznáma|neplatn|dostupná|vlastníš|rozpracovaná|dokončená|počkaj|pripravený|dostatok/i.test(message) ? 409 : 400;
      return Response.json({ error: message }, { status });
    }

    let resultData: unknown = data;
    if (body.action === "complete_mission" && typeof body.payload?.player_mission_id === "string") {
      const { data: dropRow, error: dropError } = await ctx.supabaseAdmin
        .from("mission_collectible_drops")
        .select("collectible_id")
        .eq("player_mission_id", body.payload.player_mission_id)
        .eq("user_id", userId)
        .maybeSingle();
      if (!dropError && dropRow?.collectible_id) {
        const [{ data: item }, { data: owned }] = await Promise.all([
          ctx.supabaseAdmin.from("collectible_catalog").select("title,rarity").eq("id", dropRow.collectible_id).maybeSingle(),
          ctx.supabaseAdmin.from("player_collectibles").select("quantity").eq("user_id", userId).eq("collectible_id", dropRow.collectible_id).maybeSingle(),
        ]);
        if (item && data && typeof data === "object") {
          resultData = { ...(data as Record<string, unknown>), collectible_drop: { ...item, quantity: owned?.quantity ?? 1 } };
        }
      }
    }
    return Response.json({ ok: true, result: resultData });
  },
));
