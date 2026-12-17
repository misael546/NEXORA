// Videos de la comunidad: el archivo vive en el Google Drive del usuario.
// NEXORA solo guarda el enlace (ID), título y autor. Cero almacenamiento de video.
import {requireAdmin,Env} from "../_lib/auth";
async function ensure(env:Env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS community_videos (id INTEGER PRIMARY KEY AUTOINCREMENT, drive_id TEXT, title TEXT, author TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
}
function driveId(url:string):string|null{
 const yt=url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/);
 if(yt)return "yt:"+yt[1];
 const m=url.match(/drive\.google\.com\/file\/d\/([\w-]+)/)||url.match(/[?&]id=([\w-]+)/);
 return m?m[1]:null;
}
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 await ensure(env);
 if(request.method==="GET"){
  const rows=await env.DB.prepare("SELECT id,drive_id,title,author,created_at FROM community_videos ORDER BY id DESC LIMIT 60").all();
  return Response.json({videos:rows.results});
 }
 let input:any;try{input=await request.json()}catch{return Response.json({error:"inválido"},{status:400})}
 if(request.method==="POST"){
  const id=driveId(String(input.url||""));
  const title=String(input.title||"").trim().slice(0,100);
  const author=String(input.author||"Anónimo").trim().slice(0,40)||"Anónimo";
  if(!id)return Response.json({error:"Pega un enlace de Google Drive o de YouTube."},{status:400});
  if(!title)return Response.json({error:"Ponle un título a tu video."},{status:400});
  const dup=await env.DB.prepare("SELECT id FROM community_videos WHERE drive_id=?").bind(id).first();
  if(dup)return Response.json({error:"Ese video ya está publicado."},{status:409});
  await env.DB.prepare("INSERT INTO community_videos (drive_id,title,author) VALUES (?,?,?)").bind(id,title,author).run();
  return Response.json({ok:true});
 }
 if(request.method==="DELETE"){
  const denied=await requireAdmin(request,env);if(denied)return denied;
  await env.DB.prepare("DELETE FROM community_videos WHERE id=?").bind(Number(input.id)).run();
  return Response.json({ok:true});
 }
 return new Response("Método no permitido",{status:405});
};
