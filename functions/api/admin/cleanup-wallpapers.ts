// Limpieza profunda de Fondos (solo admin, desde Registros):
// borra categorías completas y basura/repetidas de las que quedan.
import {requireAdmin,Env} from "../../_lib/auth";
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 const denied=await requireAdmin(request,env);if(denied)return denied;
 if(request.method!=="POST")return new Response("Método no permitido",{status:405});
 const results:Record<string,number>={};
 const run=async(name:string,sql:string,...bind:any[])=>{
  const r:any=await env.DB.prepare(sql).bind(...bind).run();
  results[name]=Number(r.meta?.changes||0);
 };
 // 1. Categorías eliminadas por orden de Yonis
 await run("categorias_borradas",
  "DELETE FROM wallpapers WHERE category IN ('autos','arquitectura','tecnologia','ciudades','arte','minimalista','abstracto')");
 // 2. Basura evidente en las que quedan
 const junk=["%interior%","%ikea%","%magazine%","%scan%","%document%","%diagram%","%logo%","%screenshot%",
  "%circuit%","%unesco%","%dpla%","%computer entertainer%","%annual report%","%proceedings%",
  "%skeleton%","%esqueleto%","%anatomy%","%anatomia%","%course%","%textbook%","%graph paper%",
  "%map of%","%chart%","%poster%","%advertisement%","%newspaper%","%watermark%","%book%","%libro%",
  "%page %","%cover%","%portada%","%text%","%texto%","%letter%","%sign%","%label%","%caption%",
  "%screenshot%","%wallpaper with text%","%quote%","%frase%","%meme%","%comic%","%manga page%"];
 for(const j of junk){
  await run("basura_"+j.replace(/%/g,""),"DELETE FROM wallpapers WHERE lower(title) LIKE ?",j);
 }
 // 3. Repetidas: mismo título normalizado, se queda la primera
 await run("repetidas",
  "DELETE FROM wallpapers WHERE id NOT IN (SELECT MIN(id) FROM wallpapers GROUP BY lower(trim(title)))");
 const total:any=await env.DB.prepare("SELECT COUNT(*) AS n FROM wallpapers").first();
 const cats=await env.DB.prepare("SELECT category, COUNT(*) AS n FROM wallpapers GROUP BY category ORDER BY n DESC").all();
 return Response.json({ok:true,results,total:total?.n,categories:cats.results});
};
