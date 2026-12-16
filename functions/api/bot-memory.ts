import {json} from "../_lib/http";

interface Env { DB?: D1Database }

// Memoria colectiva ligera del bot: solo conteos de temas buscados por todos los usuarios.
// No guarda conversaciones, nombres ni datos personales.
async function ensureTable(env:Env){
 await env.DB!.prepare(
  "CREATE TABLE IF NOT EXISTS bot_topics (topic TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0)"
 ).run();
}

export const onRequest:PagesFunction<Env>=async({request,env})=>{
 if(!env.DB)return json({error:"DB no configurada"},503);
 try{
  await ensureTable(env);
  if(request.method==="GET"){
   const rows=await env.DB.prepare(
    "SELECT topic,count FROM bot_topics ORDER BY count DESC LIMIT 8"
   ).all();
   return json({popular:rows.results||[]});
  }
  if(request.method==="POST"){
   const body=await request.json().catch(()=>({})) as any;
   const topic=String(body?.topic||"").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9 ]/g,"").trim().slice(0,30);
   if(topic.length<3)return json({error:"tema inválido"},400);
   await env.DB.prepare(
    "INSERT INTO bot_topics(topic,count) VALUES(?,1) ON CONFLICT(topic) DO UPDATE SET count=count+1"
   ).bind(topic).run();
   return json({ok:true,topic});
  }
  return json({error:"método no permitido"},405);
 }catch(e:any){
  return json({error:"bot-memory falló: "+(e?.message||String(e))},500);
 }
};
