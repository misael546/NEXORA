// NEXORA asistente: burbuja de chat que ayuda a navegar, buscar fondos y responde preguntas del sitio.
(function(){
const css=`
#nx-chat-btn{position:fixed;right:18px;bottom:18px;width:60px;height:60px;border-radius:50%;border:none;cursor:pointer;z-index:9999;background:linear-gradient(135deg,#2563eb,#06b6d4);color:#fff;font-size:26px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
#nx-chat-box{position:fixed;right:18px;bottom:90px;width:min(360px,92vw);height:min(520px,75vh);z-index:9999;display:none;flex-direction:column;background:#0b1220;color:#e5edff;border:1px solid #1e3a5f;border-radius:18px;overflow:hidden;box-shadow:0 16px 40px rgba(0,0,0,.5);font-family:system-ui,sans-serif}
#nx-chat-head{padding:14px 16px;background:linear-gradient(135deg,#1d4ed8,#0891b2);font-weight:700}
#nx-chat-head small{display:block;font-weight:400;opacity:.85}
#nx-chat-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
.nx-msg{max-width:85%;padding:10px 12px;border-radius:14px;line-height:1.45;font-size:14px;white-space:pre-wrap}
.nx-bot{background:#16233c;align-self:flex-start}
.nx-user{background:#2563eb;color:#fff;align-self:flex-end}
.nx-msg a{color:#7dd3fc}
.nx-msg img{width:100%;border-radius:10px;margin-top:6px}
#nx-chat-quick{display:flex;gap:6px;flex-wrap:wrap;padding:0 14px 10px}
#nx-chat-quick button{background:#16233c;color:#bfdbfe;border:1px solid #1e3a5f;border-radius:999px;padding:6px 10px;cursor:pointer;font-size:12px}
#nx-chat-form{display:flex;border-top:1px solid #1e3a5f}
#nx-chat-input{flex:1;background:#0b1220;color:#fff;border:none;padding:14px;outline:none}
#nx-chat-send{background:#2563eb;color:#fff;border:none;padding:0 18px;cursor:pointer;font-weight:700}`;
const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
const btn=document.createElement('button');btn.id='nx-chat-btn';btn.textContent='💬';btn.title='Asistente NEXORA';
const box=document.createElement('div');box.id='nx-chat-box';
box.innerHTML=`<div id="nx-chat-head">Asistente NEXORA<small>Pregúntame por fondos, artículos o ayuda</small></div>
<div id="nx-chat-msgs"></div>
<div id="nx-chat-quick">
<button data-q="Busca fondos de anime">Fondos anime</button>
<button data-q="Busca fondos de naturaleza">Fondos naturaleza</button>
<button data-q="¿Qué artículos hay?">Artículos</button>
<button data-q="¿Cómo animo mis fotogramas?">Animar</button>
<button data-q="Ayuda">Ayuda</button></div>
<form id="nx-chat-form"><input id="nx-chat-input" placeholder="Escribe tu pregunta..." autocomplete="off"><button id="nx-chat-send">Enviar</button></form>`;
document.body.appendChild(btn);document.body.appendChild(box);
const msgs=box.querySelector('#nx-chat-msgs');
function add(text,who='bot',html=false){
 const d=document.createElement('div');d.className='nx-msg nx-'+who;
 if(html)d.innerHTML=text;else d.textContent=text;
 msgs.appendChild(d);msgs.scrollTop=msgs.scrollHeight;return d;
}

// Aprendizaje ligero: solo datos clave en el navegador del visitante (categorías favoritas y conteos).
// Nada pesado: máximo unas decenas de entradas, sin guardar conversaciones completas.
const MEM_KEY='nexora-bot-mem-v1';
function loadMem(){try{return JSON.parse(localStorage.getItem(MEM_KEY))||{cats:{},visits:0}}catch(e){return{cats:{},visits:0}}}
function saveMem(m){try{
 const cats=Object.entries(m.cats).sort((a,b)=>b[1]-a[1]).slice(0,12);
 localStorage.setItem(MEM_KEY,JSON.stringify({cats:Object.fromEntries(cats),visits:m.visits,name:m.name||''}));
 if(typeof idb!=='undefined')idb.put({cats:Object.fromEntries(cats),visits:m.visits,name:m.name||''});
}catch(e){}}
let mem=loadMem();mem.visits=(mem.visits||0)+1;saveMem(mem);

// El bot se instala en el almacenamiento de cada usuario (IndexedDB) para que su memoria crezca con cada visita.
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
const idb={
 db:null,
 open(){return new Promise(res=>{
  try{
   const r=indexedDB.open('nexora-bot',1);
   r.onupgradeneeded=()=>{r.result.createObjectStore('mem');};
   r.onsuccess=()=>{idb.db=r.result;res(true);};
   r.onerror=()=>res(false);
  }catch(e){res(false);}
 });},
 get(){return new Promise(res=>{
  if(!idb.db)return res(null);
  try{const rq=idb.db.transaction('mem').objectStore('mem').get('main');
   rq.onsuccess=()=>res(rq.result||null);rq.onerror=()=>res(null);}catch(e){res(null);}
 });},
 put(v){if(!idb.db)return;try{idb.db.transaction('mem','readwrite').objectStore('mem').put(v,'main');}catch(e){}}
};
idb.open().then(async ok=>{
 if(!ok)return;
 const stored=await idb.get();
 if(stored&&stored.cats){
  // fusionar: la memoria instalada manda y sigue creciendo
  for(const [k,v] of Object.entries(stored.cats))mem.cats[k]=Math.max(mem.cats[k]||0,v);
  mem.visits=Math.max(mem.visits||0,stored.visits||0);
  if(stored.name&&!mem.name)mem.name=stored.name;
 }
 saveMem(mem);idb.put({cats:mem.cats,visits:mem.visits,name:mem.name||''});
});

function learnCat(q){const k=q.toLowerCase().trim().slice(0,30);if(!k)return;mem.cats[k]=(mem.cats[k]||0)+1;saveMem(mem);
 fetch('/api/bot-memory',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({topic:k})}).catch(()=>{});}
let popular=[];
function logAct(type,detail){fetch('/api/bot-activity',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type,detail:(detail||'').slice(0,120),page:location.pathname})}).catch(()=>{});}
let training=[];
fetch('/api/bot-training').then(r=>r.json()).then(d=>{training=d.training||[];}).catch(()=>{});
logAct('visita',location.pathname);
fetch('/api/bot-memory').then(r=>r.json()).then(d=>{popular=(d.popular||[]).map(x=>x.topic);}).catch(()=>{});
function favCat(){const e=Object.entries(mem.cats).sort((a,b)=>b[1]-a[1]);return e.length?e[0][0]:null;}

let greeted=false;
btn.onclick=()=>{box.style.display=box.style.display==='flex'?'none':'flex';
 if(!greeted){greeted=true;const fav=favCat();
  add(mem.visits>1&&fav?('¡Hola de nuevo! La vez pasada te gustaron los fondos de '+fav+'. ¿Te busco más de esos o quieres otra cosa?')
   :('¡Hola! Soy el asistente de NEXORA. Puedo buscarte fondos, recomendarte artículos y platicar contigo.'+(popular.length?' Lo que más busca la gente aquí es: '+popular.slice(0,3).join(', ')+'.':'')+' Prueba: "busca fondos de espacio"'));}};
const ARTICLES=[
 ['GTA VI: récords y ventas','/articulo-gta-vi'],
 ['NVIDIA y la SEC','/articulo-nvidia-sec'],
 ['Anthropic y su salida a bolsa','/articulo-anthropic-ipo'],
 ['Gaming en Android','/articulo-android-gaming'],
 ['Mantenimiento de PC','/articulo-pc']];
async function searchWallpapers(q){learnCat(q);logAct('busqueda_fondos',q);
 const d=add('Buscando fondos de "'+q+'"...');
 try{
  const r=await fetch('/api/wallpapers?q='+encodeURIComponent(q)+'&limit=3');
  const data=await r.json();
  const list=(data.wallpapers||[]).slice(0,3);
  if(!list.length){d.textContent='No encontré fondos de "'+q+'". Prueba con anime, naturaleza, espacio, autos o gaming.';return;}
  d.innerHTML='Aquí tienes fondos de <b>'+q+'</b>:<br>'+list.map(w=>
   `<a href="/wallpaper?q=${encodeURIComponent(q)}"><img src="${w.thumb_url}" alt=""></a>${w.title}`).join('<br>')+
   `<br><a href="/wallpaper?q=${encodeURIComponent(q)}">Ver todos en la galería →</a>`;
 }catch(e){d.textContent='No pude buscar ahora. Entra a la galería: /fondos';}
 msgs.scrollTop=msgs.scrollHeight;
}
function answer(raw){
 const t=raw.toLowerCase();
 logAct('pregunta',raw);
 const trained=training.find(x=>t.includes(x.question.toLowerCase())||x.question.toLowerCase().includes(t));
 if(trained){add(trained.answer);logAct('respuesta_entrenada',trained.question);return;}
 if(/no (me )?carga|no funciona|se queda en blanco|p[áa]gina en blanco|error|falla|bug/.test(t)){
  add('Uy, perdón por eso. Recarga la página y revisa tu conexión; si sigue igual, cuéntanos qué sección es y qué pasó en <a href="/contacto">Contacto</a> y lo revisamos.','bot',true);return;}
 if(/(cambiar|poner|establecer|aplicar|usar).*(fondo|wallpaper)|fondo de pantalla/.test(t)){
  add('Primero descarga el fondo que te guste. Luego:\n• Android: abre la imagen en Galería → ⋮ → "Establecer como fondo".\n• iPhone: Fotos → Compartir → "Usar como fondo de pantalla".\n• Windows: clic derecho en la imagen → "Establecer como fondo de escritorio".\n¿Quieres que te busque uno? Escríbeme "fondos de" y el tema.');return;}
 if(/resoluci[oó]n|tama[ñn]o (ideal|recomendado)|medidas (de|para)|full hd|\b4k\b|1080|1920/.test(t)){
  add('Guía rápida de tamaño:\n• Celular: 1080×1920 (vertical) o más.\n• PC/laptop: 1920×1080 (Full HD); si tu pantalla es 4K, 3840×2160.\nElige una imagen igual o más grande que tu pantalla para que no se vea borrosa ni estirada. ¿Te busco fondos de algún tema?');return;}
 const fondo=t.match(/(?:fondo|fondos|wallpaper|imagen|imágenes|imagenes)(?:\s+de|\s+sobre)?\s+(.+)/);
 if(fondo){searchWallpapers(fondo[1].replace(/[?.!]/g,'').trim());return;}
 if(/hola|buenas|qué tal|que tal/.test(t)){add('¡Hola! ¿Buscas fondos, un artículo o ayuda con algo de la página?');return;}
 if(/artículo|articulo|leer|noticias|blog/.test(t)){
  add('Estos son los artículos de NEXORA:<br>'+ARTICLES.map(a=>`<a href="${a[1]}">${a[0]}</a>`).join('<br>'),'bot',true);return;}
 if(/gta/.test(t)){add('Tenemos un artículo de GTA VI: <a href="/articulo-gta-vi">GTA VI: récords y ventas</a>','bot',true);return;}
 if(/nvidia/.test(t)){add('Aquí está: <a href="/articulo-nvidia-sec">NVIDIA y la SEC</a>','bot',true);return;}
 if(/fps|cuadros por segundo|fotogramas por segundo|velocidad de (la )?animaci[oó]n/.test(t)){
  add('Los fps son los fotogramas por segundo: a 6 fps se ve tranquilo y retro, a 12 fps ya se siente fluido estilo caricatura, y a 24 fps es muy suave pero necesitas el doble de dibujos. Para empezar prueba 12 en <a href="/animar">Animar</a> y ajusta a tu gusto.','bot',true);return;}
 if(/anim|fotograma|sprite/.test(t)){
  add('En <a href="/animar">Animar</a> puedes subir tus fotogramas en secuencia y el motor los anima. También acepta una hoja de sprites: ajusta Columnas y Filas y pulsa "Cortar en fotogramas".','bot',true);return;}
 if(/video/.test(t)){add('La sección de videos está en <a href="/videos">Videos</a>.','bot',true);return;}
 if(/fotoeditor|editar (una |mi )?(foto|imagen)|filtro|brillo|contraste|saturaci|blanco y negro|sepia|girar|voltear/.test(t)){
  add('En el <a href="/remove-bg">Fotoeditor</a> puedes ajustar brillo, contraste y saturación, aplicar blanco y negro, sepia o vivo, y girar o voltear tu foto antes de descargarla.','bot',true);return;}
 if(/nexora voice|texto a voz|convertir.*(a voz|en audio)|leer.*en voz alta|voz(es)? (ia|con ia|artificial)|audio con voz/.test(t)){
  add('En <a href="/voice">NEXORA Voice</a> pegas un texto (hasta 1,000 caracteres), eliges entre cinco voces en español, lo escuchas y puedes descargar el audio en MP3. Nada se guarda en los servidores.','bot',true);return;}
 if(/quitar fondo|remove|recortar/.test(t)){add('Para quitar el fondo de una imagen usa <a href="/remove-bg">Quitar fondo</a>.','bot',true);return;}
 if(/nova/.test(t)){add('NOVA es nuestro robotito, la mascota de NEXORA.','bot',true);return;}
 if(/contacto|correo|email|hablar/.test(t)){add('Puedes escribirnos desde <a href="/contacto">Contacto</a>.','bot',true);return;}
 if(/qué es nexora|que es nexora|acerca|quiénes|quienes/.test(t)){
  add('NEXORA es la página de Yonis con fondos gratis, artículos, Fotoeditor, Video Editor, Voice, el juego de planetas y la música de adixto. Más en <a href="/acerca">Acerca de</a>.','bot',true);return;}
 if(/descargar|bajar/.test(t)){add('Entra a <a href="/fondos">Fondos</a>, elige el que te guste y descárgalo en alta resolución.','bot',true);return;}
 if(/qué recuerdas|que recuerdas|mi favorito|mis gustos/.test(t)){
  const fav=favCat();
  add(fav?('Solo guardo lo clave: te gustan los fondos de '+fav+' y has entrado '+mem.visits+' veces. Nada pesado, y queda en tu navegador.')
   :'Todavía no aprendo tus gustos. Busca fondos y voy recordando tus categorías favoritas.');return;}
 if(/c[oó]mo me llamo|cu[aá]l es mi nombre|recuerdas mi nombre|sabes mi nombre/.test(t)){
  add(mem.name?('Claro, te llamas '+mem.name+'. Lo guardé de cuando me lo dijiste. ¿En qué te ayudo?')
   :'Todavía no me has dicho tu nombre. Escríbeme "me llamo..." y lo recuerdo para saludarte.');return;}
 const nameMatch=t.match(/me llamo ([a-záéíóúñ]+)/);
 if(nameMatch){mem.name=nameMatch[1];saveMem(mem);add('¡Mucho gusto, '+mem.name+'! Lo recordaré.');return;}
 if(/cómo estás|como estas|qué onda|que onda/.test(t)){add('¡Muy bien! Aquí aprendiendo de cada persona que entra. ¿Y tú, cómo estás?');return;}
 if(/quién eres|quien eres|tu nombre|cómo te llamas|como te llamas/.test(t)){add('Soy el asistente de NEXORA, el robotito de la burbuja. Aprendo los gustos de cada visitante para ayudar mejor.');return;}
 if(/chiste/.test(t)){add('¿Por qué el fondo de pantalla nunca se aburre? Porque siempre tiene algo nuevo que mostrar. 😄');return;}
 if(/popular|qué busca la gente|que busca la gente|tendencia/.test(t)){
  add(popular.length?('Lo que más han buscado los visitantes es: '+popular.join(', ')+'. ¿Te busco alguno?')
   :'Todavía estoy aprendiendo qué busca la gente. Sé de los primeros: pide fondos de algo.');return;}
 
 if(/gratis|cuesta|precio|pagar/.test(t)){add('NEXORA es gratis: los artículos, los fondos y las herramientas no cuestan nada.');return;}
 if(/celular|móvil|movil|teléfono|telefono|android|iphone/.test(t)){add('La página funciona en celular. Los fondos se descargan en alta resolución y sirven para pantalla de inicio o bloqueo.');return;}
 if(/quién hizo|quien hizo|creador|dueño|dueno/.test(t)){add('NEXORA lo creó Yonis, también conocido por su música como adixto.');return;}
 if(/adixto|música|musica|canción|cancion|rap|beat/.test(t)){add('adixto es el proyecto musical del creador de NEXORA. En su página de Facebook sube rolas y retos de rap cada día.');return;}
 if(/motor visual|animar|animación|animacion|video editor|editar video/.test(t)){add('Mi herramienta de animación es el motor visual de NEXORA: en <a href="/video-editor">Video Editor</a> animas fotograma por fotograma y miras videos de la comunidad.','bot',true);return;}
 if(/juguemos|piedra|tijera|papel(?!\s+tapiz)/.test(t)){
  const opciones=['piedra','papel','tijera'];
  const mencionadas=opciones.filter(o=>t.includes(o));
  if(mencionadas.length!==1){add('¡Va, piedra, papel o tijera! ✊✋✌️ Escribe solo tu elección: piedra, papel o tijera.');return;}
  const tuya=mencionadas[0],mia=opciones[Math.floor(Math.random()*3)];
  const emoji={piedra:'✊',papel:'✋',tijera:'✌️'};
  const ganas=(tuya==='piedra'&&mia==='tijera')||(tuya==='papel'&&mia==='piedra')||(tuya==='tijera'&&mia==='papel');
  add('Tú: '+emoji[tuya]+' '+tuya+' · Yo: '+emoji[mia]+' '+mia+'\n'+(tuya===mia?'¡Empate! Otra ronda: escribe piedra, papel o tijera.':ganas?'¡Ganaste! 🎉 ¿Otra ronda?':'¡Gané yo! 😄 ¿La revancha? Escribe tu elección.'));return;}
 if(/c[oó]mo se juega|c[oó]mo me muevo|controles|joystick|pantalla completa.*juego|juego.*pantalla completa/.test(t)){
  add('En <a href="/juego">NEXORA Game</a> te mueves con el joystick en pantalla si estás en celular (puedes moverte y presionar botones al mismo tiempo) o con las teclas en PC. Al poner pantalla completa, el juego se acomoda en horizontal para que veas más. ¡Come estrellas y crece!','bot',true);return;}
 if(/jugar|nexora game|juego de planetas|come estrellas|planeta alpha/.test(t)){add('¡Aquí mismo puedes jugar! En <a href="/juego">NEXORA Game</a> eliges tu planeta (skin) y tu equipo por color de aro: verde, rojo, azul o amarillo, y comes estrellas para crecer. El más grande es el más fuerte: a los 5000 puntos te vuelves Apex, el Sol ☀️, y a los 10000 Alpha ⭐, y pasas a la sala de estrellas. Los de tu mismo color de aro son tu equipo y aliados hasta que alguien se vuelve Apex.','bot',true);return;}
 if(/juego|videojuego|gaming/.test(t)){add('De videojuegos tenemos el artículo de <a href="/articulo-gta-vi">GTA VI</a> y el de <a href="/articulo-android-gaming">gaming en Android</a>. También puedes pedirme fondos de gaming.','bot',true);return;}
 if(/inteligencia artificial|\bia\b|chatgpt|robot/.test(t)){add('De tecnología te puedo buscar fondos o mostrarte los artículos de la página.');return;}
 if(/adiós|adios|bye|hasta luego|nos vemos/.test(t)){add('¡Hasta luego! Aquí sigo en la burbuja cuando vuelvas.');return;}
 if(/eres real|eres humano|eres una ia|eres robot/.test(t)){add('Soy un bot de NEXORA, no una persona. Aprendo de cada visitante para ayudar mejor.');return;}
 if(/te quiero|me gustas|eres genial|buen bot/.test(t)){add('¡Gracias! Tú también me caes bien. ¿Te busco unos fondos?');return;}
 if(/aburrido|qué hago|que hago|recomienda|recomiéndame/.test(t)){
  const fav=favCat();
  add(fav?('Te recomiendo fondos de '+fav+', son tus favoritos. Escríbeme "fondos de '+fav+'" y te muestro.')
   :'Te recomiendo ver los artículos o pedirme fondos de anime, espacio o naturaleza.');return;}
 if(/hora|fecha|qué día|que dia/.test(t)){add('Hoy es '+new Date().toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'})+'.');return;}
 if(/gracias/.test(t)){add('¡De nada! Aquí estoy si necesitas otra cosa.');return;}
 if(/estoy (triste|cansad[oa]|estresad[oa]|feliz|content[oa])|me siento (triste|cansad[oa]|estresad[oa]|feliz|content[oa])|tengo sue[ñn]o|ando bajonead[oa]/.test(t)){
  if(/feliz|content/.test(t))add('¡Eso! Aprovecha el buen ánimo: ¿te busco fondos alegres o te muestro un artículo para celebrar?');
  else if(/cansad|sue/.test(t))add('Descansa un rato, te lo mereces. Si quieres, te busco fondos relajantes de naturaleza para bajar el ritmo.');
  else add('Ánimo, aquí estoy contigo. A veces ayuda ver algo bonito: pídeme "fondos de naturaleza" o escucha una rola de adixto para despejarte.');
  return;}
 if(/sorpréndeme|sorprendeme|aleatorio|al azar|random/.test(t)){
  const temas=['anime','espacio','naturaleza','autos','gaming','ciudades','océano','montañas'];
  const tema=temas[Math.floor(Math.random()*temas.length)];
  add('¡Va, sorpresa! Te tocó: '+tema+'. A ver qué te parece:');
  searchWallpapers(tema);return;}
 if(/en qué página|en que pagina|dónde estoy|donde estoy|qué página es esta|que pagina es esta/.test(t)){
  const p=location.pathname;
  const donde=p==='/'?'la página principal':p.startsWith('/articulo-')?'un artículo':({'/wallpaper':'la galería de fondos','/fondos':'la galería de fondos','/animar':'el motor de animación','/videos':'la sección de videos','/remove-bg':'el Fotoeditor','/contacto':'la página de contacto','/acerca':'la página Acerca de'}[p]||'una sección de NEXORA');
  add('Estás en '+donde+' ('+p+'). Si quieres ir a otra parte, dime "ayuda" y te muestro las opciones.');return;}
 if(/pc lenta|computadora lenta|laptop lenta|mantenimiento de (pc|computadora)|limpiar (mi )?(pc|computadora)|se traba|va lento/.test(t)){
  add('Si tu compu va lenta, empieza por cerrar programas que no uses, revisar qué arranca solo al encender y liberar espacio en disco. Te dejo la guía completa: <a href="/articulo-pc">Mantenimiento de PC</a>','bot',true);return;}
 if(/privacidad|qué datos|que datos|guardas de mí|guardas de mi|mis datos|me rastreas/.test(t)){
  add('Solo guardo lo clave en tu propio navegador: tus temas favoritos y cuántas veces entras, para saludarte mejor. La memoria colectiva solo cuenta temas buscados, sin guardar conversaciones completas.');return;}
 if(/qué es nexora|que es nexora|de qué trata|de que trata/.test(t)){add('NEXORA es la página de Yonis: fondos gratis para cel y PC, artículos, Fotoeditor, Video Editor, NEXORA Voice, el juego de planetas y la música de adixto. Todo gratis.');return;}
 if(/secciones|qué hay|que hay|qué puedo hacer|que puedo hacer/.test(t)){add('En NEXORA puedes:\n• 🖼 Fondos gratis\n• 📰 Artículos\n• 📸 Fotoeditor (quitar fondo, filtros)\n• 🎬 Video Editor (animar fotogramas)\n• 🎙 Voice (texto a voz)\n• 🎮 NEXORA Game\n• 🎵 Música de adixto');return;}
 if(/apex|alpha|asteroide|imán|iman|explota|partirme|aliado/.test(t)){add('Reglas del juego: tu equipo es por color de aro (verde, rojo, azul, amarillo); el planeta es solo skin. Explota dona tus puntos a tu equipo. A los 5000 eres Apex, el Sol ☀️, y puedes partirte en dos. A los 10000 eres Alpha ⭐ con imán que atrae partículas 5 segundos (enfriamiento 10 min). A los 50000 te vuelves asteroide ☄️.');return;}
 if(/antimagia|brisa|polvo y sol|rola|reel|facebook/.test(t)){add('adixto sube una rola diaria y un reto de rap diario a su página de Facebook. ANTIMAGIA es la rola del juego, suena bajita de fondo.');return;}
 if(/quitar fondo|sin fondo|transparente/.test(t)){add('En el <a href="/remove-bg">Fotoeditor</a> subes tu foto y se le quita el fondo con IA en tu navegador. También tiene filtros, brillo, contraste, girar y voltear.','bot',true);return;}
 if(/comunidad|subir (un )?video|compartir video|drive|youtube/.test(t)){add('En Videos de la comunidad pegas el enlace de tu video de Google Drive o YouTube y aparece en NEXORA. La gente puede comentar y yo aprendo de los comentarios.');return;}
 if(/contacto|correo|email|hablar con/.test(t)){add('Puedes escribir desde <a href="/contacto">Contacto</a>.','bot',true);return;}
 if(/ciencia|universo|espacio|planeta|estrella|galaxia|agujero negro/.test(t)){add('Dato: la luz del Sol tarda unos 8 minutos en llegar a la Tierra. El universo observable mide unos 93,000 millones de años luz. ¿Quieres fondos de espacio?');return;}
 if(/historia|quién fue|quien fue|año|siglo/.test(t)){add('De historia te ayudo con lo básico: dime un personaje o una época y te cuento lo importante en corto.');return;}
 if(/matemática|matematica|cuánto es|cuanto es|suma|resta|multiplic/.test(t)){const m=t.match(/(\d+)\s*([+\-x*\/])\s*(\d+)/);if(m){const a=+m[1],b=+m[3];const r=m[2]==='+'?a+b:m[2]==='-'?a-b:m[2]==='/'?(b?a/b:'no se divide entre cero'):a*b;add(a+' '+m[2]+' '+b+' = '+r);return;}add('Pásame la cuenta, ej. 12 x 8, y te la resuelvo.');return;}
 if(/salud|ejercicio|dormir|comer sano/.test(t)){add('Lo básico que funciona: dormir 7-9 horas, moverte diario aunque sea caminar, tomar agua y no saltarte comidas. Si es algo médico serio, ve con un doctor.');return;}
 if(/inglés|ingles|traduce|traducción|traduccion/.test(t)){add('Te traduzco palabras y frases cortas al inglés o al español. Escríbeme la frase.');return;}
 if(/consejo|motivación|motivacion|ánimo|animo/.test(t)){add('Consejo de hoy: empieza chiquito pero diario. La constancia le gana al talento cuando el talento no es constante.');return;}
 if(/dato curioso|curiosidad|sabías|sabias/.test(t)){const datos=['Los pulpos tienen tres corazones.','La miel nunca se echa a perder.','Hay más estrellas en el universo que granos de arena en todas las playas.','Tu cerebro genera electricidad suficiente para encender una bombilla pequeña.','Los tiburones existen desde antes que los árboles.'];add(datos[Math.floor(Math.random()*datos.length)]);return;}
 if(/ayuda|qué puedes|que puedes|opciones/.test(t)){
  add('Puedo ayudarte con:\n• Buscar fondos: "busca fondos de anime"\n• Artículos: "¿qué artículos hay?"\n• Animar fotogramas\n• Quitar fondos de imágenes\n• Convertir texto a voz con NEXORA Voice\n• Contacto y secciones de la página');return;}
 logAct('sin_respuesta',raw);
 add('No estoy seguro de eso todavía. Puedo buscar fondos (ej. "fondos de espacio"), mostrarte artículos o ayudarte a llegar a una sección. Escribe "ayuda" para ver opciones.');
}
box.querySelector('#nx-chat-form').onsubmit=e=>{
 e.preventDefault();
 const input=box.querySelector('#nx-chat-input');
 const v=input.value.trim();if(!v)return;
 add(v,'user');input.value='';setTimeout(()=>answer(v),250);
};
box.querySelectorAll('#nx-chat-quick button').forEach(b=>b.onclick=()=>{
 add(b.dataset.q,'user');setTimeout(()=>answer(b.dataset.q),250);
});
})();
