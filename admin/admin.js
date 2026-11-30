const $=id=>document.getElementById(id);let articles=[],current=null;
function note(message,type=""){const n=$("notice");n.textContent=message;n.className="notice "+type}
function formReset(){current=null;$("articleForm").reset();$("formHeading").textContent="Nueva publicación";$("deleteBtn").hidden=true;$("statusPill").textContent="BORRADOR";document.querySelectorAll(".article-item").forEach(x=>x.classList.remove("active"))}
function fill(a){current=a;$("title").value=a.title;$("category").value=a.category;$("status").value=a.status;$("excerpt").value=a.excerpt||"";$("content").value=a.content;$("formHeading").textContent="Editar publicación";$("deleteBtn").hidden=false;$("statusPill").textContent=a.status==="published"?"PUBLICADO":"BORRADOR";document.querySelectorAll(".article-item").forEach(x=>x.classList.toggle("active",x.dataset.slug===a.slug))}
function renderList(){const box=$("articleList");box.innerHTML="";if(!articles.length){box.innerHTML='<p class="empty">Todavía no hay publicaciones creadas desde el panel.</p>';return}articles.forEach(a=>{const b=document.createElement("button");b.className="article-item";b.dataset.slug=a.slug;const title=document.createElement("strong"),meta=document.createElement("small");title.textContent=a.title;meta.textContent=a.category+" · "+(a.status==="published"?"Publicado":"Borrador");b.append(title,meta);b.addEventListener("click",()=>fill(a));box.append(b)})}
async function api(url,options={}){const r=await fetch(url,{...options,headers:{"content-type":"application/json",...(options.headers||{})}});let data={};try{data=await r.json()}catch{}if(!r.ok)throw new Error(data.error||("Error "+r.status));return data}
async function load(){try{const data=await api("/api/admin/articles");articles=data.articles||[];renderList();note("Panel conectado. Tus publicaciones están listas para administrarse.","ok")}catch(e){note("No se pudo abrir el panel: "+e.message+". Comprueba el acceso protegido y la configuración de Cloudflare.","error")}}
$("newBtn").addEventListener("click",formReset);$("resetBtn").addEventListener("click",formReset);
$("status").addEventListener("change",()=>{$("statusPill").textContent=$("status").value==="published"?"PUBLICADO":"BORRADOR"});
$("articleForm").addEventListener("submit",async e=>{e.preventDefault();const payload={title:$("title").value,category:$("category").value,status:$("status").value,excerpt:$("excerpt").value,content:$("content").value};$("saveBtn").disabled=true;try{if(current){await api("/api/admin/articles/"+encodeURIComponent(current.slug),{method:"PUT",body:JSON.stringify(payload)});note("Artículo actualizado.","ok")}else{await api("/api/admin/articles",{method:"POST",body:JSON.stringify(payload)});note("Artículo guardado.","ok")}await load();formReset()}catch(err){note(err.message,"error")}finally{$("saveBtn").disabled=false}});
$("deleteBtn").addEventListener("click",async()=>{if(!current||!confirm("¿Eliminar este artículo permanentemente?"))return;try{await api("/api/admin/articles/"+encodeURIComponent(current.slug),{method:"DELETE"});note("Artículo eliminado.","ok");formReset();await load()}catch(e){note(e.message,"error")}});
formReset();load();
/* NEXORA VOICE · Workers AI · escucha integrada y descarga opcional */
(()=>{
 const text=$("voiceText"),generate=$("voiceGenerate"),status=$("voiceStatus"),area=$("voiceDownloadArea"),audio=$("voiceAudio"),download=$("voiceDownload");
 if(!text||!generate||!audio||!download)return;
 let audioUrl=null;
 const setStatus=(message,error=false)=>{status.textContent=message;status.classList.toggle("error",error)};
 const clearAudio=()=>{
  if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null}
  audio.pause();audio.removeAttribute("src");audio.load();area.hidden=true;
 };
 text.addEventListener("input",()=>{
  $("voiceCount").textContent=text.value.length+" / 3000";
  if(audioUrl){clearAudio();setStatus("Texto actualizado. Genera un nuevo audio para escucharlo.");}
 });
 $("voiceSpeaker").addEventListener("change",()=>{
  if(audioUrl){clearAudio();setStatus("Voz cambiada. Genera de nuevo para escucharla.");}
 });
 generate.addEventListener("click",async()=>{
  const value=text.value.trim();
  if(!value){setStatus("Escribe un texto antes de generar el audio.",true);text.focus();return}
  if(value.length>3000){setStatus("El texto supera el límite de 3,000 caracteres.",true);return}
  generate.disabled=true;generate.textContent="Generando audio…";setStatus("Generando tu voz. Espera un momento…");
  try{
   const response=await fetch("/api/admin/voice",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:value,speaker:$("voiceSpeaker").value})});
   if(!response.ok){let msg="No se pudo generar el audio.";try{const d=await response.json();msg=d.error||msg}catch{}throw new Error(msg)}
   const blob=await response.blob();
   if(!blob.size||(!blob.type.includes("audio")&&blob.type!=="application/octet-stream"))throw new Error("El servicio no devolvió un archivo de audio válido.");
   if(audioUrl)URL.revokeObjectURL(audioUrl);
   audioUrl=URL.createObjectURL(blob);
   audio.src=audioUrl;download.href=audioUrl;area.hidden=false;audio.load();
   setStatus("¡Audio listo! Pulsa reproducir para escucharlo aquí. Si te gusta, puedes descargarlo; no se descarga automáticamente.");
   area.scrollIntoView({behavior:"smooth",block:"nearest"});
  }catch(e){setStatus(e.message,true)}
  finally{generate.disabled=false;generate.textContent="Generar y escuchar"}
 });
 window.addEventListener("pagehide",()=>{if(audioUrl)URL.revokeObjectURL(audioUrl)});
})();
/* NEXORA PRIVATE AUDIO UPLOAD — requires Cloudflare Access + private R2 bucket */
(()=>{
 const form=$("projectAudioForm"),fileInput=$("projectAudioFile"),button=$("projectAudioUpload"),result=$("projectAudioResult"),player=$("projectAudioPlayer");
 if(!form||!fileInput||!button||!result||!player)return;
 form.addEventListener("submit",async event=>{
  event.preventDefault();
  const file=fileInput.files&&fileInput.files[0];
  if(!file){result.textContent="Selecciona primero un archivo MP3.";return}
  if(!file.name.toLowerCase().endsWith(".mp3")||file.size>50*1024*1024){result.textContent="Selecciona un MP3 de máximo 50 MB.";return}
  button.disabled=true;button.textContent="Guardando…";result.textContent="Subiendo el archivo al almacenamiento privado de NEXORA…";
  player.hidden=true;player.removeAttribute("src");player.load();
  try{
   const body=new FormData();body.append("file",file,file.name);
   const response=await fetch("/api/admin/media",{method:"POST",body});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||("Error "+response.status));
   result.textContent="Guardado: "+data.name+" · "+(data.size/1024/1024).toFixed(2)+" MB. Archivo privado, no publicado.";
   player.src="/api/admin/media?id="+encodeURIComponent(data.id);player.hidden=false;player.load();
  }catch(error){result.textContent=error.message}
  finally{button.disabled=false;button.textContent="Guardar MP3 privado"}
 });
})();
