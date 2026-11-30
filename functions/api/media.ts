interface Env { GITHUB_TOKEN?: string; GITHUB_REPO?: string; GITHUB_MEDIA_BRANCH?: string; TURNSTILE_SECRET?: string; TURNSTILE_SITE_KEY?: string; TURNSTILE_HOSTNAME?: string }
const MAX_BYTES=8*1024*1024;
const OWNER_REPO=(env:Env)=>env.GITHUB_REPO||"misael546/NEXORA";
const BRANCH=(env:Env)=>env.GITHUB_MEDIA_BRANCH||"media";
const headers=(env:Env)=>({"Authorization":"Bearer "+env.GITHUB_TOKEN,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"});
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const safe=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9._-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,70)||"audio";
function toBase64(bytes:Uint8Array){let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary)}
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 if(!env.GITHUB_TOKEN)return json({error:"El servidor aún no tiene configurado el token de GitHub."},503);
 const repo=OWNER_REPO(env),branch=BRANCH(env),base="https://api.github.com/repos/"+repo;
 if(request.method==="GET"){
  const params=new URL(request.url).searchParams;
  if(params.get("config")==="1")return json({siteKey:env.TURNSTILE_SITE_KEY||""});
  const file=params.get("file");
  if(file){
   if(!/^audio\/[a-zA-Z0-9._-]+\.mp3$/.test(file))return json({error:"Archivo no válido."},400);
   const upstream=await fetch(base+"/contents/"+file.split("/").map(encodeURIComponent).join("/")+"?ref="+encodeURIComponent(branch),{headers:{...headers(env),Accept:"application/vnd.github.raw+json"}});
   if(!upstream.ok)return json({error:upstream.status===404?"No se encontró el audio.":"GitHub no pudo entregar el audio."},upstream.status===404?404:502);
   return new Response(upstream.body,{headers:{"content-type":"audio/mpeg","cache-control":"public, max-age=3600","x-content-type-options":"nosniff","content-disposition":"inline"}});
  }
  const listing=await fetch(base+"/contents/audio?ref="+encodeURIComponent(branch),{headers:headers(env)});
  if(listing.status===404)return json({files:[]});
  if(!listing.ok)return json({error:"No se pudo consultar la biblioteca de GitHub."},502);
  const data:any=await listing.json();
  const files=(Array.isArray(data)?data:[]).filter((x:any)=>x.type==="file"&&/^[0-9a-f-]{36}-.+\.mp3$/i.test(x.name)).map((x:any)=>({name:x.name.replace(/^[0-9a-f-]{36}-/,"").replace(/\.mp3$/i,"").replace(/-/g," "),file:x.path,size:x.size,url:"/api/media?file="+encodeURIComponent(x.path)})).sort((a:any,b:any)=>a.name.localeCompare(b.name));
  return json({files});
 }
 if(request.method==="POST"){
  if(!env.TURNSTILE_SECRET)return json({error:"La protección anti-spam aún no está configurada."},503);
  const honeypot=request.headers.get("x-nexora-website")||"";
  if(honeypot)return json({error:"Solicitud rechazada."},400);
  const length=Number(request.headers.get("content-length")||0);
  if(length>MAX_BYTES+1024*1024)return json({error:"El límite por archivo es de 8 MB."},413);
  let form:FormData;try{form=await request.formData()}catch{return json({error:"No se pudo leer el archivo."},400)}
  const captcha=String(form.get("cf-turnstile-response")||"");
  if(!captcha)return json({error:"Completa la verificación anti-spam."},403);
  const verifyBody=new URLSearchParams({secret:env.TURNSTILE_SECRET,response:captcha});
  const remoteIp=request.headers.get("CF-Connecting-IP");
  if(remoteIp)verifyBody.set("remoteip",remoteIp);
  let verified:any;
  try{const check=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:verifyBody});verified=await check.json()}catch{return json({error:"No se pudo verificar el control anti-spam."},502)}
  if(!verified?.success||verified.action!=="upload"||(env.TURNSTILE_HOSTNAME&&verified.hostname!==env.TURNSTILE_HOSTNAME))return json({error:"La verificación anti-spam no fue válida. Inténtalo de nuevo."},403);
  const file=form.get("file");
  if(!(file instanceof File)||file.size<4||file.size>MAX_BYTES)return json({error:"Selecciona un MP3 de hasta 8 MB."},413);
  if(!file.name.toLowerCase().endsWith(".mp3"))return json({error:"Solo se aceptan archivos MP3."},415);
  const bytes=new Uint8Array(await file.arrayBuffer());
  const isID3=bytes[0]===0x49&&bytes[1]===0x44&&bytes[2]===0x33;
  const isFrame=bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0;
  if(!isID3&&!isFrame)return json({error:"El archivo no parece contener audio MP3 válido."},415);
  const id=crypto.randomUUID(),name=safe(file.name.replace(/\.mp3$/i,""))+".mp3",path="audio/"+id+"-"+name;
  const upload=await fetch(base+"/contents/"+path.split("/").map(encodeURIComponent).join("/"),{method:"PUT",headers:headers(env),body:JSON.stringify({message:"Add public NEXORA audio: "+name,content:toBase64(bytes),branch})});
  if(!upload.ok){const detail=await upload.text();console.error("GitHub upload failed",upload.status,detail.slice(0,500));return json({error:upload.status===401||upload.status===403?"GitHub rechazó el token o sus permisos.":"GitHub no pudo guardar el MP3. Revisa el token y la rama media."},502)}
  return json({ok:true,name,file:path,size:file.size,url:"/api/media?file="+encodeURIComponent(path)},201);
 }
 return json({error:"Método no permitido."},405);
};
