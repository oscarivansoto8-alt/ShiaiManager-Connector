"use strict";
const fs=require("node:fs"), path=require("node:path"), crypto=require("node:crypto");
const Database=require("better-sqlite3");
const {createClient}=require("@supabase/supabase-js");
const {validarCorrespondencia}=require("./validar-correspondencia-combates");
const {evaluar}=require("./evaluar-transferencia-planificada");
const {diagnosticarSeries}=require("./diagnosticar-series-combates");
require("dotenv").config({path:path.join(__dirname,".env"),quiet:true});
async function main(){
 const archivo=path.join(__dirname,"pruebas","ensayo-importacion-aislado-900001.shi");
 if(fs.lstatSync(archivo).isSymbolicLink()||fs.realpathSync(archivo)!==path.resolve(archivo)) throw Error("Ruta indirecta");
 const hash=()=>crypto.createHash("sha256").update(fs.readFileSync(archivo)).digest("hex");
 const antes=hash();
 const db=new Database(archivo,{readonly:true,fileMustExist:true});
 let locales,categorias;
 try{
 db.pragma("query_only=ON");
 const info=db.prepare("SELECT value FROM info WHERE lower(item)='competition'").get();
 if(!String(info?.value||"").includes("PRUEBA AISLADA"))throw Error("Torneo incorrecto");
 locales=db.prepare("SELECT category,number,blue,white,deleted,blue_points,white_points,blue_score,white_score,time FROM matches").all();
 categorias=db.prepare('SELECT "index",category,deleted FROM categories').all();
 }finally{db.close();}
 const url=process.env.SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_KEY;
 if(!url||!key||new URL(url).hostname!=="inxrngqqqiwcsjdmolbe.supabase.co")throw Error("Configuración Supabase no validada");
 const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 async function leer(tabla,campos){
 const {data,error}=await sb.from(tabla).select(campos).eq("campeonato_id",900001).order("id").limit(1000);
 if(error)throw Error(error.message);
 if(data.length>=1000)throw Error("Límite de lectura alcanzado");
 return data;
 }
 const {data:torneo,error:err}=await sb.from("campeonatos").select("id,nombre,inscripciones_abiertas").eq("id",900001).single();
 if(err||torneo?.nombre!=="PRUEBA AISLADA - Importación JudoShiai 2026-12-03"||torneo.inscripciones_abiertas!==false)throw Error("Identidad del campeonato no validada");
 const web=await leer("combates_planificador","id,categoria_clave,genero,estado,azul_tipo,blanco_tipo,azul_importacion_id,blanco_importacion_id,orden_combate,ronda_nombre,ronda_numero,combate_numero,azul_referencia_combate,blanco_referencia_combate,azul_nombre,blanco_nombre");
 const importados=await leer("inscripciones_judoshiai","id,judoshiai_index,categoria,genero,estado,presente_en_archivo");
 if(web.length!==117||locales.length!==117)throw Error("Cantidad distinta del ensayo esperado");
 const r=validarCorrespondencia(web,locales,categorias,importados);
 const series=diagnosticarSeries(web,locales,importados,categorias);
 const grupos={};
 for(const c of web){
 const g=grupos[c.categoria_clave]??={total:0,estados:{},dependencias:[]};
 g.total++;
 const estado=r.resultados.find(x=>x.id===c.id).estado;
 g.estados[estado]=(g.estados[estado]||0)+1;
 if(estado==="pendiente_validacion")g.dependencias.push({id:c.id,numero:c.combate_numero,orden:c.orden_combate,ronda:c.ronda_nombre,azul:c.azul_referencia_combate,blanco:c.blanco_referencia_combate});
 }
 const protegidos=locales.filter(m=>!["blue_points","white_points","blue_score","white_score","time"].every(k=>m[k]===0)).map(m=>({categoria:m.category,numero:m.number}));
 if(hash()!==antes)throw Error("Archivo cambiado durante auditoría");
 const resumen={};for(const x of r.resultados)resumen[x.estado]=(resumen[x.estado]||0)+1;
 console.log(JSON.stringify({campeonato:900001,sha256:antes,resumen,grupos,series,protegidos,...r,evaluacion:evaluar({grupos,series,protegidos,resultados:r.resultados})},null,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
