// NEXORA Voice público: genera voz desde texto. No se guarda nada en el servidor;
// el audio se entrega directo al navegador y el usuario lo descarga si quiere.
interface Env { AI?: any }
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 if(request.method!=="POST")return new Response("Método no permitido",{status:405});
 if(!env.AI)return Response.json({error:"El servicio de voz no está disponible ahora."},{status:503});
 let input:any;try{input=await request.json()}catch{return Response.json({error:"Solicitud inválida."},{status:400})}
 const text=typeof input.text==="string"?input.text.trim():"";
 const allowed=["sirio","nestor","alvaro","javier","aquila"];
 const speaker=allowed.includes(input.speaker)?input.speaker:"sirio";
 if(!text)return Response.json({error:"Escribe un texto para generar el audio."},{status:400});
 if(text.length>1000)return Response.json({error:"El límite público es de 1,000 caracteres por audio."},{status:413});
 try{
  const body=await env.AI.run("@cf/deepgram/aura-2-es",{text,speaker,encoding:"mp3"});
  if(!body)return Response.json({error:"El servicio no devolvió audio."},{status:502});
  return new Response(body,{headers:{"Content-Type":"audio/mpeg","Content-Disposition":'inline; filename="nexora-voz.mp3"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
 }catch(error){
  return Response.json({error:"No se pudo generar el audio. Inténtalo más tarde."},{status:502});
 }
};
