import { withSupabase } from "npm:@supabase/server@1.10.0";

const allowed = new Set(["get_tracks", "start", "checkpoint", "cancel"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
    try { body = await req.json(); } catch { return Response.json({ error: "Neplatné JSON telo požiadavky." }, { status: 400 }); }
    if (!body || typeof body.action !== "string" || !allowed.has(body.action)) {
      return Response.json({ error: "Neznáma akcia pretekov." }, { status: 400 });
    }
    const payload = body.payload || {};
    const trackId = typeof payload.track_id === "string" ? payload.track_id : null;
    const runId = typeof payload.run_id === "string" && uuidPattern.test(payload.run_id) ? payload.run_id : null;
    const checkpoint = Number.isInteger(payload.checkpoint_index) ? Number(payload.checkpoint_index) : null;
    if (body.action === "start" && !trackId) return Response.json({ error: "Vyber pretekársku trať." }, { status: 400 });
    if ((body.action === "checkpoint" || body.action === "cancel") && !runId) return Response.json({ error: "Chýba platná identifikácia pretekov." }, { status: 400 });
    if (body.action === "checkpoint" && checkpoint === null) return Response.json({ error: "Chýba číslo checkpointu." }, { status: 400 });
    const { data, error } = await ctx.supabaseAdmin.rpc("underworld_race_action", {
      p_user_id: userId,
      p_action: body.action,
      p_track_id: trackId,
      p_run_id: runId,
      p_checkpoint: checkpoint,
    });
    if (error) {
      const message = error.message || "Preteky sa nepodarilo vykonať.";
      const status = /neexist|nedostup|najprv|príliš rýchlo|správnom poradí|vypršal|neplatn|už nemá/i.test(message) ? 409 : 400;
      return Response.json({ error: message }, { status });
    }
    return Response.json({ ok: true, result: data });
  },
));
