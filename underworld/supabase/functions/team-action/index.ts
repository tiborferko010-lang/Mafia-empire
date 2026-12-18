import { withSupabase } from "npm:@supabase/server@1.10.0";

Deno.serve(withSupabase(
  {
    auth:"user",
    cors:{headers:{
      "Access-Control-Allow-Origin":"*",
      "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods":"POST, OPTIONS",
    }},
  },
  async (req,ctx) => {
    if(req.method!=="POST")return Response.json({error:"Method not allowed."},{status:405});
    const actorId=ctx.userClaims?.id;
    if(!actorId)return Response.json({error:"Prihlásenie je povinné."},{status:401});
    let body:{action?:string;payload?:Record<string,unknown>};
    try{body=await req.json();}catch{return Response.json({error:"Neplatné JSON telo požiadavky."},{status:400});}
    if(body?.action!=="moderate_player"||!body.payload||typeof body.payload!=="object"||Array.isArray(body.payload))
      return Response.json({error:"Neznáma tímová operácia."},{status:400});
    const p=body.payload;
    const {data,error}=await ctx.supabaseAdmin.rpc("underworld_team_moderate",{
      p_actor_id:actorId,
      p_target_id:p.target_id,
      p_mode:p.mode,
      p_duration_seconds:p.duration_seconds,
      p_reason:p.reason||"",
    });
    if(error)return Response.json({error:error.message||"Tímová operácia sa nepodarila."},{status:403});
    return Response.json({ok:true,result:data});
  }
));
