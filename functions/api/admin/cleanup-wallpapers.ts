// Limpieza profunda de Fondos (solo admin): pocas consultas grandes para no tardar.
import {requireAdmin,Env} from "../../_lib/auth";
export const onRequest:PagesFunction<Env>=async({request,env})=>{
 const denied=await requireAdmin(request,env);if(denied)return denied;
 if(request.method!=="POST")return new Response("Método no permitido",{status:405});
 const junk=["interior","ikea","magazine","scan","document","diagram","logo","screenshot","circuit",
  "unesco","dpla","computer entertainer","annual report","proceedings","skeleton","esqueleto",
  "anatomy","anatomia","course","textbook","graph paper","map of","chart","poster","advertisement",
  "newspaper","watermark","book","libro","cover","portada","quote","frase","meme","comic","manga page"];
 const cond=junk.map(()=>"lower(title) LIKE ?").join(" OR ");
 const r1:any=await env.DB.prepare(
  "DELETE FROM wallpapers WHERE category IN ('autos','arquitectura','tecnologia','ciudades','arte','minimalista','abstracto')"
 ).run();
 const r2:any=await env.DB.prepare("DELETE FROM wallpapers WHERE "+cond)
  .bind(...junk.map(j=>"%"+j+"%")).run();
 const total:any=await env.DB.prepare("SELECT COUNT(*) AS n FROM wallpapers").first();
 const cats=await env.DB.prepare("SELECT category, COUNT(*) AS n FROM wallpapers GROUP BY category ORDER BY n DESC").all();
 return Response.json({ok:true,
  results:{categorias:Number(r1.meta?.changes||0),basura:Number(r2.meta?.changes||0)},
  total:total?.n,categories:cats.results});
};
