import { withSupabase } from "npm:@supabase/server@1.10.0";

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
    const userId = ctx.userClaims?.id;
    if (!userId) return Response.json({ error: "Prihlásenie je povinné." }, { status: 401 });
    const { data: moderation, error: moderationError } = await ctx.supabaseAdmin
      .from("player_moderation").select("banned_until").eq("user_id", userId).maybeSingle();
    if (moderationError) return Response.json({ error: "Nepodarilo sa overiť stav účtu." }, { status: 503 });
    if (moderation?.banned_until && new Date(moderation.banned_until).getTime() > Date.now()) {
      return Response.json({ error: "Tvoj účet má dočasne zablokovaný prístup do hry." }, { status: 403 });
    }
    const { data, error } = await ctx.supabaseAdmin.rpc("underworld_collectible_action", { p_user_id: userId });
    if (error) return Response.json({ error: error.message || "Trezor sa nepodarilo načítať." }, { status: 400 });
    return Response.json({ ok: true, result: data });
  },
));
