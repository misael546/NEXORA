// Comentarios de videos de la comunidad. El bot aprende de lo que la gente
// comenta (temas y actividad), sin necesidad de contestar.
import {Env} from "../_lib/auth";
async function ensure(env:Env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS video_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, video_id INTEGER, author TEXT, text TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
}
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 await ensure(env);
 const url=new URL(request.url);
 if(request.method==="GET"){
  const vid=Number(url.searchParams.get("video")||0);
  const rows=await env.DB.prepare("SELECT id,author,text,created_at FROM video_comments WHERE video_id=? ORDER BY id DESC LIMIT 50").bind(vid).all();
  return Response.json({comments:rows.results});
 }
 if(request.method==="POST"){
  let input:any;try{input=await request.json()}catch{return Response.json({error:"inválido"},{status:400})}
  const vid=Number(input.video_id||0);
  const author=String(input.author||"Anónimo").trim().slice(0,40)||"Anónimo";
  const text=String(input.text||"").trim().slice(0,300);
  if(!vid||!text)return Response.json({error:"Escribe un comentario."},{status:400});
  await env.DB.prepare("INSERT INTO video_comments (video_id,author,text) VALUES (?,?,?)").bind(vid,author,text).run();
  // el bot aprende: registra actividad y tema clave del comentario
  try{
   await env.DB.prepare("CREATE TABLE IF NOT EXISTS bot_activity (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, detail TEXT, page TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
   await env.DB.prepare("INSERT INTO bot_activity (type,detail,page) VALUES ('comentario_video',?,?)").bind(text.slice(0,120),"/videos-comunidad").run();
   const words=text.toLowerCase().replace(/[^a-záéíóúñ0-9 ]/gi,"").split(/\s+/).filter(w=>w.length>4).slice(0,3);
   await env.DB.prepare("CREATE TABLE IF NOT EXISTS bot_topics (topic TEXT PRIMARY KEY, count INTEGER DEFAULT 0)").run();
   for(const w of words){
    await env.DB.prepare("INSERT INTO bot_topics (topic,count) VALUES (?,1) ON CONFLICT(topic) DO UPDATE SET count=count+1").bind(w.slice(0,30)).run();
   }
  }catch(e){}
  return Response.json({ok:true});
 }
 return new Response("Método no permitido",{status:405});
};
