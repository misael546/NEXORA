// Entrenamiento manual del bot: Yonis agrega pregunta -> respuesta desde Registros.
// El bot público las descarga y las usa. GET público, escritura solo admin.
import {requireAdmin,Env} from "../_lib/auth";
async function ensure(env:Env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS bot_training (id INTEGER PRIMARY KEY AUTOINCREMENT, question TEXT, answer TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
}
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 await ensure(env);
 if(request.method==="GET"){
  const rows=await env.DB.prepare("SELECT id,question,answer FROM bot_training ORDER BY id DESC LIMIT 200").all();
  return Response.json({training:rows.results});
 }
 const denied=await requireAdmin(request,env);if(denied)return denied;
 let input:any;try{input=await request.json()}catch{return Response.json({error:"inválido"},{status:400})}
 if(request.method==="POST"){
  const q=String(input.question||"").trim().slice(0,120);
  const a=String(input.answer||"").trim().slice(0,500);
  if(!q||!a)return Response.json({error:"Escribe pregunta y respuesta."},{status:400});
  await env.DB.prepare("INSERT INTO bot_training (question,answer) VALUES (?,?)").bind(q,a).run();
  return Response.json({ok:true});
 }
 if(request.method==="DELETE"){
  await env.DB.prepare("DELETE FROM bot_training WHERE id=?").bind(Number(input.id)).run();
  return Response.json({ok:true});
 }
 return new Response("Método no permitido",{status:405});
};
