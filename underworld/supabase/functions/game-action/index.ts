import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Prihlásenie je povinné." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  const secretKey = secretKeys.default;
  if (!supabaseUrl || !secretKey) {
    return json({ error: "Server nie je správne nakonfigurovaný." }, 500);
  }

  const admin = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: authError } = await admin.auth.getUser(token);
  if (authError || !userData.user) return json({ error: "Prihlásenie vypršalo. Prihlás sa znova." }, 401);

  let body: { action?: string; payload?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Neplatné JSON telo požiadavky." }, 400);
  }

  const allowed = new Set(["start_mission", "complete_mission", "buy_business", "collect_income"]);
  if (!body || typeof body.action !== "string" || !allowed.has(body.action)) {
    return json({ error: "Neznáma herná akcia." }, 400);
  }
  if (body.payload !== undefined && (typeof body.payload !== "object" || body.payload === null || Array.isArray(body.payload))) {
    return json({ error: "Neplatné parametre hernej akcie." }, 400);
  }

  const { data, error } = await admin.rpc("underworld_game_action", {
    p_user_id: userData.user.id,
    p_action: body.action,
    p_payload: body.payload || {},
  });

  if (error) {
    const message = error.message || "Hernú akciu sa nepodarilo vykonať.";
    const status = /neexistuje|nenašla|nenašiel|nedostato|neznáma|neplatn|dostupná|vlastníš|rozpracovaná|dokončená|počkaj|pripravený/i.test(message) ? 409 : 400;
    return json({ error: message }, status);
  }

  return json({ ok: true, result: data });
});
