import { withSupabase } from "npm:@supabase/server@1.10.0";

const allowed = new Set([
  "create_organization",
  "create_invite",
  "accept_invite",
  "leave_organization",
  "transfer_leadership",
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
    if (req.method !== "POST") {
      return Response.json({ error: "Method not allowed." }, { status: 405 });
    }
    const userId = ctx.userClaims?.id;
    if (!userId) return Response.json({ error: "Prihlásenie je povinné." }, { status: 401 });

    let body: { action?: string; payload?: Record<string, unknown> };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Neplatné JSON telo požiadavky." }, { status: 400 });
    }
    if (!body || typeof body.action !== "string" || !allowed.has(body.action)) {
      return Response.json({ error: "Neznáma akcia rodiny." }, { status: 400 });
    }
    if (body.payload !== undefined &&
        (typeof body.payload !== "object" || body.payload === null || Array.isArray(body.payload))) {
      return Response.json({ error: "Neplatné parametre rodiny." }, { status: 400 });
    }

    const { data, error } = await ctx.supabaseAdmin.rpc("underworld_organization_action", {
      p_user_id: userId,
      p_action: body.action,
      p_payload: body.payload || {},
    });
    if (error) {
      const message = error.message || "Akciu rodiny sa nepodarilo vykonať.";
      return Response.json({ error: message }, { status: 409 });
    }
    return Response.json({ ok: true, result: data });
  },
));
