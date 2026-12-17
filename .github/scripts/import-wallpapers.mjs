import {mkdirSync,readFileSync,writeFileSync} from "node:fs";

const endpoint=process.env.WALLPAPER_INGEST_URL;
const token=process.env.WALLPAPER_INGEST_TOKEN;
const accessClientId=process.env.WALLPAPER_ACCESS_CLIENT_ID;
const accessClientSecret=process.env.WALLPAPER_ACCESS_CLIENT_SECRET;
if(!endpoint||!token)throw new Error("Faltan los secretos WALLPAPER_INGEST_URL o WALLPAPER_INGEST_TOKEN.");
if(Boolean(accessClientId)!==Boolean(accessClientSecret))throw new Error("Configura ambos secretos de Cloudflare Access.");

const topics=[
 ["nature-forests","forest nature landscape photography","naturaleza"],
 ["flowers-botanical","flowers botanical macro photography","naturaleza"],
 ["mountains","mountain landscape scenery lake","paisajes"],
 ["oceans-waterfalls","ocean beach waterfall coastline","paisajes"],
 ["wildlife","wildlife birds mammals animal photography","animales"],
 ["pets","cats dogs pets animal portrait photography","animales"],
 ["space","galaxy nebula planets astronomy","espacio"],
 ["anime","anime manga character illustration drawing","anime"],
 ["gaming","video game digital art pixel art game scenery","gaming"],
 ["gaming-pixel","pixel art landscape retro game art","gaming"],
 ["gaming-concept","video game concept art game environment","gaming"],
 ["anime-art","anime manga art drawing","anime"],
 ["anime-illustration","manga illustration character drawing","anime"],
 ["animals-birds","bird wildlife photography","animales"]
].map(([key,query,category])=>({key,query,category}));

const statePath=".github/data/wallpaper-import-state.json";
let cursors={};
try{cursors=JSON.parse(readFileSync(statePath,"utf8"));}catch{cursors={};}
const pagesPerTopic=Math.max(1,Math.min(12,Number(process.env.WALLPAPER_PAGES_PER_TOPIC||4)));
const pageSize=50;
const clean=s=>String(s||"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim().slice(0,500);
// Escaneos de libros e informes de Internet Archive: no son fondos de pantalla.
// Auditoría 2026-12-11: 3,529 de 17,575 fondos publicados eran escaneos IA.
const bookScanMarkers=["(ia ","gov.gpo","microform","cihm","ia gov"];
const isBookScan=title=>{const t=String(title||"").toLowerCase();return bookScanMarkers.some(m=>t.includes(m));};
// Basura que no es fondo: logos, diagramas, desarmes, papel, capturas (auditoría 2026-12-16).
const junkMarkers=["graph paper","logo","diagram","polygon","teardown","oscilloscope","screenshot","copyright office","board book","circuit board","dj mixer","multimeter","action figure","ground plans","containing designs","printed circuit","pet perfection","infringes","dry marker","whiteboard","document","invoice","receipt","certificate","map of","chart","table of","watermark","book cover","book page","textbook","newspaper","magazine","poster","advertisement","skeleton","anatomy","interior","ikea","annual report","proceedings","quote","meme","comic page","manga page","sign ","label","caption"];
const isJunk=title=>{const t=String(title||"").toLowerCase();return junkMarkers.some(m=>t.includes(m));};
const seenTitles=new Set();
const badTitle=title=>{const t=String(title||"").trim();return t.length<4||/^[\d\s\-\/\.]+$/.test(t);};
const isDupTitle=title=>{const t=String(title||"").trim().toLowerCase();if(seenTitles.has(t))return true;seenTitles.add(t);return false;};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let lastRequestAt=0;
const seen=new Set();
let totalScanned=0,totalCandidates=0,totalInserted=0,totalReceived=0;

async function fetchCommons(url,topic){
 const minimumWait=Math.max(0,1100-(Date.now()-lastRequestAt));
 if(minimumWait)await pause(minimumWait);
 for(let attempt=1;attempt<=4;attempt++){
  lastRequestAt=Date.now();
  const response=await fetch(url,{headers:{"User-Agent":"NEXORA-WallpaperBot/2.1 (contact: https://nexora-ey8.pages.dev/)"}});
  if(response.ok)return response;
  if(response.status!==429&&response.status!==503)throw new Error("Wikimedia falló en '"+topic+"': HTTP "+response.status+" "+(await response.text()).slice(0,180));
  if(attempt===4)throw new Error("Wikimedia mantiene límite de velocidad para '"+topic+"' después de 4 intentos. Se guardará el progreso anterior.");
  const retryAfter=Number(response.headers.get("retry-after")||0)*1000;
  const wait=Math.max(retryAfter,15000*attempt);
  console.warn("Wikimedia limitó la consulta",topic,"(HTTP",response.status+"). Pausa",Math.round(wait/1000),"s.");
  await pause(wait);
 }
 throw new Error("No se pudo completar la consulta de Wikimedia para "+topic);
}

async function sendBatch(wallpapers){
 let inserted=0,received=0;
 for(let i=0;i<wallpapers.length;i+=200){
  const headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"};
  if(accessClientId&&accessClientSecret){
   headers["CF-Access-Client-Id"]=accessClientId;
   headers["CF-Access-Client-Secret"]=accessClientSecret;
  }
  const response=await fetch(endpoint,{
   method:"POST",headers,body:JSON.stringify({wallpapers:wallpapers.slice(i,i+200)})
  });
  const responseText=await response.text();
  if(!response.ok)throw new Error("NEXORA API HTTP "+response.status+": "+responseText.slice(0,300));
  let result;
  try{result=JSON.parse(responseText);}catch{
   throw new Error("NEXORA respondió contenido no JSON. Comprueba la política Service Auth de Cloudflare Access.");
  }
  inserted+=Number(result.inserted||0);
  received+=Number(result.received||0);
  console.log("Lote guardado:",JSON.stringify(result));
 }
 return{inserted,received};
}

function saveState(){
 mkdirSync(".github/data",{recursive:true});
 writeFileSync(statePath,JSON.stringify(cursors,null,2)+"\n");
}

// Limpieza profunda (orden de Yonis 2026-12-16): solo quedan naturaleza,
// paisajes, animales, espacio, anime y gaming. Fuera basura y repetidas.
async function deepCleanup(){
 const base="https://nexora-ey8.pages.dev/api/wallpapers";
 const junkRe=/interior|ikea|magazine|scan|document|diagram|logo|screenshot|circuit|unesco|dpla|computer entertainer|annual report|proceedings|skeleton|esqueleto|anatomy|textbook|graph paper|poster|advertisement|newspaper|watermark|book|libro|cover|portada|quote|meme|comic|manga page/i;
 const toDelete=new Set();const seenT=new Set();
 const cats=[["autos",9999],["arquitectura",9999],["tecnologia",9999],["ciudades",9999],["arte",9999],["minimalista",9999],["abstracto",9999],
  ["naturaleza",0],["paisajes",0],["animales",0],["espacio",0],["anime",0],["gaming",0]];
 for(const [cat,dropAll] of cats){
  let page=1,total=1;
  while((page-1)*48<total){
   const r=await fetch(base+"?category="+cat+"&limit=48&page="+page,{headers:{"User-Agent":"NEXORA-WallpaperBot/2.1"}});
   if(!r.ok)break;
   const d=await r.json();total=d.total||0;
   for(const w of d.wallpapers||[]){
    const k=w.title.toLowerCase().replace(/[\d\W]+/g," ").trim();
    if(dropAll||junkRe.test(w.title)||seenT.has(k))toDelete.add(w.id);
    seenT.add(k);
   }
   page++;await pause(300);
  }
  console.log("Limpieza",cat,"total",total,"a borrar acumulado",toDelete.size);
 }
 const ids=[...toDelete];let deleted=0;
 const headers={"Authorization":"Bearer "+token,"Content-Type":"application/json","User-Agent":"NEXORA-WallpaperBot/2.1 (contact: https://nexora-ey8.pages.dev/)"};
 if(accessClientId){headers["CF-Access-Client-Id"]=accessClientId;headers["CF-Access-Client-Secret"]=accessClientSecret;}
 for(let i=0;i<ids.length;i+=200){
  const r=await fetch(endpoint,{method:"DELETE",headers,body:JSON.stringify({ids:ids.slice(i,i+200)})});
  const d=await r.json().catch(()=>({}));
  deleted+=Number(d.deleted||0);
  console.log("Limpieza lote",i/200+1,JSON.stringify(d));
 }
 console.log("Limpieza profunda: eliminados",deleted,"de",ids.length);
}
await deepCleanup();

for(const topic of topics){
 let offset=Math.max(0,Number(cursors[topic.key]||0));
 let accepted=0,scanned=0,skipped=0;
 const topicBatch=[];
 for(let pageNo=0;pageNo<pagesPerTopic;pageNo++){
  const params=new URLSearchParams({
   action:"query",format:"json",generator:"search",gsrsearch:topic.query,gsrnamespace:"6",
   gsrlimit:String(pageSize),gsroffset:String(offset),maxlag:"5",prop:"imageinfo",
   iiprop:"url|size|extmetadata",iiurlwidth:"1600"
  });
  const response=await fetchCommons("https://commons.wikimedia.org/w/api.php?"+params.toString(),topic.key);
  const data=await response.json();
  if(data.errors?.length)throw new Error("Wikimedia API: "+JSON.stringify(data.errors));
  const pages=Object.values(data.query?.pages||{});
  scanned+=pages.length;
  for(const page of pages){
   const info=page.imageinfo?.[0],meta=info?.extmetadata||{};
   if(!info?.url||!info?.thumburl||!String(info.url).startsWith("https://upload.wikimedia.org/"))continue;
   const width=Number(info.width||0),height=Number(info.height||0);
   const minSide=Math.min(width,height),maxSide=Math.max(width,height),ratio=width/height;
   if(minSide<900||maxSide<1600||ratio<0.45||ratio>2.2)continue;
   const license=clean(meta.LicenseShortName?.value||meta.License?.value||"");
   if(!license)continue;
   const id="commons-"+page.pageid;
   if(seen.has(id))continue;
   seen.add(id);
   const title=clean(page.title).replace(/^File:/,"").replace(/\.[^.]+$/,"").replace(/[_-]+/g," ").slice(0,180);
   if(isBookScan(title)||isJunk(title)||badTitle(title)||isDupTitle(title)){skipped++;continue;}
   const source=String(info.descriptionurl||"");
   if(!source.startsWith("https://commons.wikimedia.org/"))continue;
   topicBatch.push({
    id,title,category:topic.category,tags:clean(meta.ImageDescription?.value||page.title),
    thumb_url:info.thumburl,image_url:info.url,source_url:source,
    author:clean(meta.Artist?.value||"Comunidad").slice(0,120),
    license:license.slice(0,80),width,height
   });
   accepted++;
  }
  const nextOffset=Number(data.continue?.gsroffset);
  if(Number.isFinite(nextOffset)&&nextOffset>offset)offset=nextOffset;
  else{offset=0;break;}
 }
 totalScanned+=scanned;
 totalCandidates+=topicBatch.length;
 if(topicBatch.length){
  const saved=await sendBatch(topicBatch);
  totalInserted+=saved.inserted;
  totalReceived+=saved.received;
 }
 cursors[topic.key]=offset;
 saveState();
 console.log("Wikimedia:",topic.key,"—",scanned,"archivos examinados;",accepted,"fondos aptos;",skipped,"escaneos de libro descartados;",topicBatch.length,"enviados; offset siguiente:",offset);
}


const openverseTopics=[
 ["nature","nature forest flowers photography","naturaleza"],
 ["landscapes","mountain ocean waterfall landscape","paisajes"],
 ["wildlife","wildlife animal bird photography","animales"],
 ["pets","cats dogs pets photography","animales"],
 ["space","galaxy nebula astronomy space","espacio"],
 ["anime","anime manga illustration","anime"],
 ["gaming","video game pixel art game environment","gaming"],
 ["flowers","flower botanical macro photography","naturaleza"],
 ["travel","travel scenic road mountains coast","paisajes"],
 ["ocean","ocean sea marine coast photography","paisajes"]
];
const openversePages=Math.max(1,Math.min(8,Number(process.env.OPENVERSE_PAGES_PER_TOPIC||2)));
let openverseScanned=0,openverseCandidates=0,openverseInserted=0,openverseReceived=0;
const acceptedLicenses=new Set(["cc0","pdm","by","by-sa"]);

for(const [key,query,category] of openverseTopics){
 const stateKey="openverse:"+key;
 let page=Math.max(1,Number(cursors[stateKey]||1));
 let accepted=0,scanned=0,skipped=0;
 const topicBatch=[];
 for(let pageNo=0;pageNo<openversePages;pageNo++){
  const params=new URLSearchParams({
   q:query,page:String(page),page_size:"20",
   license:"cc0,pdm,by,by-sa",filter_dead:"true",mature:"false"
  });
  const response=await fetchCommons("https://api.openverse.org/v1/images/?"+params.toString(),"Openverse "+key);
  const data=await response.json();
  if(!Array.isArray(data.results))throw new Error("Openverse devolvió una respuesta inesperada para '"+key+"'.");
  const pageCount=Math.max(1,Number(data.page_count||1));
  scanned+=data.results.length;
  for(const item of data.results){
   const width=Number(item.width||0),height=Number(item.height||0);
   const minSide=Math.min(width,height),maxSide=Math.max(width,height),ratio=width/height;
   if(!item.id||!item.url||!item.thumbnail||!item.foreign_landing_url)continue;
   if(!String(item.url).startsWith("https://")||!String(item.thumbnail).startsWith("https://")||!String(item.foreign_landing_url).startsWith("https://"))continue;
   if(minSide<900||maxSide<1600||ratio<0.45||ratio>2.2)continue;
   const license=String(item.license||"").toLowerCase();
   if(!acceptedLicenses.has(license))continue;
   const id="openverse-"+item.id;
   if(seen.has(id))continue;
   seen.add(id);
   const title=clean(item.title||"Wallpaper Openverse").slice(0,180);
   if(isBookScan(title)||isJunk(title)||badTitle(title)||isDupTitle(title)){skipped++;continue;}
   const tags=Array.isArray(item.tags)?item.tags.map(tag=>tag?.name).filter(Boolean).join(", "):"";
   const provider=clean(item.provider||item.source||"Openverse").slice(0,70);
   topicBatch.push({
    id,title,category,tags:clean(tags||title),thumb_url:item.thumbnail,
    image_url:item.url,source_url:item.foreign_landing_url,
    source_name:"Openverse · "+provider,
    author:clean(item.creator||"Autor no indicado").slice(0,120),
    license:(license.toUpperCase()+(item.license_version?" "+item.license_version:"")).slice(0,80),
    width,height
   });
   accepted++;
  }
  if(page>=pageCount){page=1;break;}
  page++;
 }
 openverseScanned+=scanned;
 openverseCandidates+=topicBatch.length;
 if(topicBatch.length){
  const saved=await sendBatch(topicBatch);
  openverseInserted+=saved.inserted;
  openverseReceived+=saved.received;
 }
 cursors[stateKey]=page;
 saveState();
 console.log("Openverse:",key,"—",scanned,"resultados;",accepted,"fondos aptos;",skipped,"escaneos de libro descartados;",topicBatch.length,"enviados; página siguiente:",page);
}

console.log("Wikimedia:",totalScanned,"archivos examinados;",totalCandidates,"candidatos;",totalInserted,"nuevos registros.");
console.log("Openverse:",openverseScanned,"resultados examinados;",openverseCandidates,"candidatos;",openverseInserted,"nuevos registros.");
console.log("Total de esta ejecución:",totalInserted+openverseInserted,"nuevos fondos guardados en NEXORA.");
console.log("Objetivo del catálogo: 100000 wallpapers. Esta ejecución es una tanda incremental.");
