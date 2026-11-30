import {requireAdmin,Env as AuthEnv} from "../../_lib/auth";
import {json} from "../../_lib/http";

interface Env extends AuthEnv { MEDIA?: R2Bucket }

const MAX_BYTES=50*1024*1024;
const safeName=(name:string)=>name.replace(/[\\/\\\\\\x00-\\x1f]/g,"_").replace(/[^\\p{L}\\p{N}._ -]/gu,"").slice(0,120)||"audio.mp3";

export const onRequest:PagesFunction<Env>=async({request,env})=>{
 const denied=await requireAdmin(request,env);if(denied)return denied;
 if(!env.MEDIA)return json({error:"Falta conectar el bucket R2 MEDIA en Cloudflare Pages."},503);
 if(!env.DB)return json({error:"Falta conectar la base D1 DB."},503);

 if(request.method==="POST"){
  const length=Number(request.headers.get("content-length")||0);
  if(length>MAX_BYTES+1024*1024)return json({error:"El archivo supera el límite de 50 MB."},413);
  let form:FormData;
  try{form=await request.formData()}catch{return json({error:"No se pudo leer el formulario de carga."},400);}
  const file=form.get("file");
  if(!(file instanceof File))return json({error:"Selecciona un archivo MP3."},400);
  if(file.size<1||file.size>MAX_BYTES)return json({error:"El MP3 debe pesar menos de 50 MB."},413);
  if(!file.name.toLowerCase().endsWith(".mp3"))return json({error:"Solo se aceptan archivos .mp3."},415);
  const id=crypto.randomUUID(),key="private/audio/"+id+".mp3",name=safeName(file.name),createdAt=new Date().toISOString();
  try{
   await env.MEDIA.put(key,file.stream(),{httpMetadata:{contentType:"audio/mpeg",contentDisposition:'inline; filename="'+name.replace(/"/g,"")+'"'},customMetadata:{originalName:name,uploadedAt:createdAt}});
   try{
    await env.DB.prepare("INSERT INTO private_media(id,object_key,file_name,content_type,size_bytes,created_at) VALUES(?,?,?,?,?,?)")
     .bind(id,key,name,"audio/mpeg",file.size,createdAt).run();
   }catch(error){await env.MEDIA.delete(key);throw error;}
   return json({ok:true,id,name,size:file.size,created_at:createdAt,message:"MP3 guardado en el almacenamiento privado de NEXORA."},201);
  }catch(error){console.error("NEXORA private media upload failed",error);return json({error:"No se pudo guardar el MP3. Revisa la conexión R2 y D1."},500);}
 }

 if(request.method==="GET"){
  const id=new URL(request.url).searchParams.get("id")||"";
  if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Identificador de audio no válido."},400);
  const row:any=await env.DB.prepare("SELECT object_key,file_name,content_type,size_bytes FROM private_media WHERE id=?").bind(id).first();
  if(!row)return json({error:"No se encontró el audio privado."},404);
  const object=await env.MEDIA.get(row.object_key);
  if(!object)return json({error:"El archivo no está disponible en R2."},404);
  return new Response(object.body,{headers:{"Content-Type":"audio/mpeg","Content-Length":String(row.size_bytes),"Content-Disposition":'inline; filename="'+String(row.file_name).replace(/["\\r\\n]/g,"")+'"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }
 return new Response(JSON.stringify({error:"Método no permitido."}),{status:405,headers:{"content-type":"application/json; charset=utf-8","allow":"GET, POST","cache-control":"no-store"}});
};
