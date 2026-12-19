import { withSupabase } from "npm:@supabase/server@1.10.0";

const allowed = new Set(["get_events", "register", "claim"]);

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

    let body: { action?: string; payload?: Record<string, unknown> };
    try { body = await req.json(); }
    catch { return Response.json({ error: "Neplatné JSON telo požiadavky." }, { status: 400 }); }
    if (!body || typeof body.action !== "string" || !allowed.has(body.action)) {
      return Response.json({ error: "Neznáma akcia udalostí." }, { status: 400 });
    }
    if (body.payload !== undefined && (typeof body.payload !== "object" || body.payload === null || Array.isArray(body.payload))) {
      return Response.json({ error: "Neplatné parametre udalosti." }, { status: 400 });
    }
    const rawId = body.payload?.event_id;
    const eventId = typeof rawId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawId) ? rawId : null;
    if (body.action !== "get_events" && !eventId) {
      return Response.json({ error: "Chýba platná identifikácia udalosti." }, { status: 400 });
    }

    const { data, error } = await ctx.supabaseAdmin.rpc("underworld_event_action", {
      p_user_id: userId,
      p_action: body.action,
      p_event_id: eventId,
    });
    if (error) {
      const message = error.message || "Akciu udalosti sa nepodarilo vykonať.";
      const status = /nenašla|registrovaný|už bola|iba počas|až po skončení|neplatn|prekračujú/i.test(message) ? 409 : 400;
      return Response.json({ error: message }, { status });
    }
    return Response.json({ ok: true, result: data });
  },
));
