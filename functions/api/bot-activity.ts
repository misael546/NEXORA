// Actividad del bot público: registra eventos clave (sin datos personales)
// y el admin los consulta en Registros.
import {requireAdmin,Env} from "../_lib/auth";
async function ensure(env:Env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS bot_activity (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, detail TEXT, page TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
}
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 await ensure(env);
 if(request.method==="POST"){
  let input:any;try{input=await request.json()}catch{return Response.json({error:"inválido"},{status:400})}
  const type=String(input.type||"").slice(0,30);
  const detail=String(input.detail||"").slice(0,120);
  const page=String(input.page||"").slice(0,60);
  if(!type)return Response.json({error:"sin tipo"},{status:400});
  await env.DB.prepare("INSERT INTO bot_activity (type,detail,page) VALUES (?,?,?)").bind(type,detail,page).run();
  // conservar solo los últimos 2000 registros
  await env.DB.prepare("DELETE FROM bot_activity WHERE id NOT IN (SELECT id FROM bot_activity ORDER BY id DESC LIMIT 2000)").run();
  return Response.json({ok:true});
 }
 const denied=await requireAdmin(request,env);if(denied)return denied;
 const stats=await env.DB.prepare("SELECT type, COUNT(*) AS n FROM bot_activity GROUP BY type ORDER BY n DESC").all();
 const recent=await env.DB.prepare("SELECT type,detail,page,created_at FROM bot_activity ORDER BY id DESC LIMIT 50").all();
 const unanswered=await env.DB.prepare("SELECT detail, COUNT(*) AS n FROM bot_activity WHERE type='sin_respuesta' GROUP BY detail ORDER BY n DESC LIMIT 20").all();
 const topics=await env.DB.prepare("SELECT topic,count FROM bot_topics ORDER BY count DESC LIMIT 10").all().catch(()=>({results:[]}));
 return Response.json({stats:stats.results,recent:recent.results,unanswered:unanswered.results,topics:topics.results});
};
