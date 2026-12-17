import {Env} from "../_lib/auth";
async function ensure(env:Env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS game_chat (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, text TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
}
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 await ensure(env);
 if(request.method==="POST"){
  let input:any;try{input=await request.json()}catch{return Response.json({error:"inválido"},{status:400})}
  const name=String(input.name||"Jugador").slice(0,30);
  const text=String(input.text||"").slice(0,80);
  if(!text)return Response.json({error:"sin texto"},{status:400});
  await env.DB.prepare("INSERT INTO game_chat (name,text) VALUES (?,?)").bind(name,text).run();
  await env.DB.prepare("DELETE FROM game_chat WHERE id NOT IN (SELECT id FROM game_chat ORDER BY id DESC LIMIT 100)").run();
  return Response.json({ok:true});
 }
 const rows=await env.DB.prepare("SELECT id,name,text FROM game_chat WHERE created_at > datetime('now','-1 minute') ORDER BY id DESC LIMIT 20").all();
 return Response.json({messages:(rows.results||[]).reverse()});
};
