import {Env} from "../_lib/auth";
async function ensure(env:Env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS game_players (id TEXT PRIMARY KEY, name TEXT, planet INTEGER, x REAL, y REAL, r REAL, apex INTEGER, score INTEGER, team INTEGER DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))").run();
}
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 await ensure(env); try{await env.DB.prepare("ALTER TABLE game_players ADD COLUMN team INTEGER DEFAULT 0").run();}catch{}
 if(request.method==="POST"){
  let i:any;try{i=await request.json()}catch{return Response.json({error:"inválido"},{status:400})}
  const id=String(i.id||"").slice(0,40);if(!id)return Response.json({error:"sin id"},{status:400});
  await env.DB.prepare("DELETE FROM game_players WHERE lower(name)=lower(?) AND id<>?").bind(String(i.name||"Jugador").slice(0,16),id).run();
  await env.DB.prepare("INSERT INTO game_players (id,name,planet,x,y,r,apex,score,team,updated_at) VALUES (?,?,?,?,?,?,?,?,?,datetime('now')) ON CONFLICT(id) DO UPDATE SET name=excluded.name,planet=excluded.planet,x=excluded.x,y=excluded.y,r=excluded.r,apex=excluded.apex,score=excluded.score,team=excluded.team,updated_at=datetime('now')")
   .bind(id,String(i.name||"Jugador").slice(0,16),Number(i.planet)||0,Number(i.x)||0,Number(i.y)||0,Number(i.r)||18,i.apex?1:0,Number(i.score)||0,Math.min(3,Math.max(0,Number(i.team)||0))).run();
  return Response.json({ok:true});
 }
 const rows=await env.DB.prepare("SELECT id,name,planet,x,y,r,apex,score,team FROM game_players WHERE updated_at > datetime('now','-5 seconds') LIMIT 50").all();
 return Response.json({players:rows.results||[]});
};
