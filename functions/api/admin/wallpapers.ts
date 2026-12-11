import {json} from "../../_lib/http";

interface Env { DB?: D1Database; WALLPAPER_INGEST_TOKEN?: string }

const isHttpsUrl=(value:string)=>{
 try{
  const url=new URL(value);
  return url.protocol==="https:"&&!url.username&&!url.password&&url.hostname.includes(".");
 }catch{return false;}
};

export const onRequest:PagesFunction<Env>=async({request,env})=>{
 const expected=env.WALLPAPER_INGEST_TOKEN,auth=request.headers.get("Authorization")||"";
 if(!expected||auth!=="Bearer "+expected)return json({error:"No autorizado"},401);
 if(!env.DB)return json({error:"La base D1 no está conectada."},503);

 // Eliminar fondos (curaduría): borra el registro de la base de datos.
 // Es permanente y no se puede revertir desde la galería.
 // Máximo 250 IDs por llamada.
 if(request.method==="DELETE"){
  try{
   let body:any;
   try{body=await request.json();}catch{return json({error:"JSON inválido"},400);}
   const ids=[...new Set((Array.isArray(body.ids)?body.ids:[]).map((x:any)=>String(x||"").trim()).filter((x:string)=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(x)))];
   if(!ids.length||ids.length>250)return json({error:"Lista de IDs no válida (1–250)."},400);
   // D1 admite como máximo 100 parámetros por consulta, así que los lotes
   // de hasta 250 IDs se parten en sub-lotes de 50.
   let deleted=0;
   for(let i=0;i<ids.length;i+=50){
    const chunk=ids.slice(i,i+50);
    const placeholders=chunk.map(() => "?").join(",");
    const result:any=await env.DB.prepare("DELETE FROM wallpapers WHERE id IN ("+placeholders+")").bind(...chunk).run();
    deleted+=Number(result.meta?.changes||0);
   }
   return json({deleted,requested:ids.length,v:"v3-sub50"});
  }catch(e:any){
   // Devuelve el mensaje real del error en vez de dejar que el Worker
   // reviente con 1101, para ver la causa en el registro del workflow.
   return json({error:"DELETE falló: "+(e?.message||String(e))},500);
  }
 }

 if(request.method!=="POST")return json({error:"Método no permitido"},405);
 let body:any;
 try{body=await request.json();}catch{return json({error:"JSON inválido"},400);}
 if(!Array.isArray(body.wallpapers)||body.wallpapers.length>250)return json({error:"Lote no válido (máximo 250)."},400);

 const allowed=new Set(["naturaleza","paisajes","animales","espacio","anime","gaming","autos","arquitectura","tecnologia","ciudades","arte","minimalista","abstracto"]);
 const statements=[];
 for(const w of body.wallpapers){
  const id=String(w.id||"").slice(0,100);
  const title=String(w.title||"").trim().slice(0,180);
  const image=String(w.image_url||"");
  const thumb=String(w.thumb_url||"");
  const source=String(w.source_url||"");
  if(!id||!title||!isHttpsUrl(image)||!isHttpsUrl(thumb)||!isHttpsUrl(source))continue;
  const category=allowed.has(w.category)?w.category:"naturaleza";
  const sourceName=String(w.source_name||"Wikimedia Commons").slice(0,100);
  const author=String(w.author||"Comunidad").slice(0,120);
  const license=String(w.license||"Consultar fuente").slice(0,80);
  const tags=String(w.tags||"").slice(0,500);
  const width=Math.max(0,Number(w.width)||0),height=Math.max(0,Number(w.height)||0);
  statements.push(env.DB.prepare(
   "INSERT OR IGNORE INTO wallpapers(id,title,category,tags,thumb_url,image_url,source_url,source_name,author,license,width,height,downloads,status,created_at,published_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,'published',?,?)"
  ).bind(id,title,category,tags,thumb,image,source,sourceName,author,license,width,height,new Date().toISOString(),new Date().toISOString()));
 }
 if(!statements.length)return json({inserted:0,received:body.wallpapers.length,source:"mixed"});
 const result=await env.DB.batch(statements);
 const inserted=result.reduce((n:any,r:any)=>n+Number(r.meta?.changes||0),0);
 return json({inserted,received:body.wallpapers.length});
};
