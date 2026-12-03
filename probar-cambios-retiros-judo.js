"use strict";
/**
 * Ensayo automatizado de cambios y retiros del importador JudoShiai.
 * SOLO campeonato técnico 900001 y copia desechable del .shi de prueba.
 * Crea dos fichas ficticias, las aprueba en Supabase y comprueba:
 *  - cambio de club => ficha vuelve a pendiente
 *  - retiro del archivo => no figura activa ni aprobada
 *  - sincronizar repetidas veces => sin duplicados
 * Limpia filas QA y copia temporal aunque la prueba falle.
 * No inicia index.js, no cambia .env y no escribe archivos originales.
 */
require("dotenv").config({ quiet: true });
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { createClient } = require("@supabase/supabase-js");
const { iniciarImportacionInscritos } = require("./sincronizar-inscritos-judoshiai");

const ID = 900001;
const NOMBRE = "PRUEBA AISLADA - Importación JudoShiai 2026-12-03";
const BASE = path.resolve(process.env.USERPROFILE || "C:\\Users\\oscar", "JudoShiai-Custom-Test", "prueba-simulador-orden.shi");
const TEMP = path.join(__dirname, "pruebas", "qa-cambios-retiros-900001.shi");
const FUENTE = crypto.createHash("sha256").update(TEMP.toLowerCase()).digest("hex");
const eq = text => String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
const configs = ["SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI","SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI_UNA_VEZ","JUDOSHIAI_SHI_PATH","JUDOSHIAI_CAMPEONATO_ID","JUDOSHIAI_TORNEO_ESPERADO"];
let supabase;
let creado = false;
let limpiarFilas = false;

function check(error, contexto) {
  if (error) throw new Error(contexto + ": " + error.message);
}
async function obtener() {
  const { data,error } = await supabase.from("inscripciones_judoshiai")
    .select("id,judoshiai_index,nombre,apellido,club,categoria,estado,presente_en_archivo,persona_principal_id,datos_fuente")
    .eq("campeonato_id", ID).eq("fuente_id", FUENTE);
  check(error,"Lectura QA");
  return data || [];
}
async function sincronizar() {
  await iniciarImportacionInscritos(supabase);
}
async function principal() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY)
    throw new Error("Faltan credenciales de Supabase en .env. No se modificó ningún archivo.");
  if (!fs.existsSync(BASE)) throw new Error("No se encontró el archivo .shi original DE PRUEBA.");
  if (fs.existsSync(TEMP)) throw new Error("Existe una copia temporal QA anterior. Se detiene sin modificarla: " + TEMP);
  supabase=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_KEY,{
    auth:{autoRefreshToken:false,persistSession:false}
  });
  const {data:campeonato,error:errCampeonato}=await supabase.from("campeonatos")
    .select("id,nombre,inscripciones_abiertas").eq("id",ID).single();
  check(errCampeonato,"Verificación campeonato");
  if (!campeonato || eq(campeonato.nombre)!==eq(NOMBRE) || campeonato.inscripciones_abiertas!==false)
    throw new Error("El campeonato técnico 900001 no está cerrado o su nombre no coincide.");
  const anteriores=await obtener();
  if (anteriores.length) throw new Error("La fuente de QA ya contiene registros; no se borrará ningún dato existente.");
  fs.mkdirSync(path.dirname(TEMP),{recursive:true});
  const original=new Database(BASE,{readonly:true,fileMustExist:true,timeout:1000});
  try { await original.backup(TEMP); creado=true; }
  finally { original.close(); }
  let indices;
  const copia=new Database(TEMP,{fileMustExist:true});
  try {
    const x=copia.prepare("select \"index\" as idx,category from competitors where coalesce(deleted,0)=0 and \"index\">0 and trim(coalesce(category,''))<>'' order by \"index\" limit 2").all();
    if (x.length!==2) throw new Error("La copia no tiene 2 competidores de prueba para el ensayo.");
    indices=x.map(a=>Number(a.idx));
    const trans=copia.transaction(()=>{
      copia.prepare("update info set value=? where lower(item)='competition'").run(NOMBRE);
      copia.prepare("update competitors set deleted=1 where \"index\" not in (?,?)").run(...indices);
      copia.prepare("update competitors set first=?,last=?,club=?,birthyear=? where \"index\"=?")
        .run("PERSONA","CAMBIO QA","CLUB QA",2008,indices[0]);
      copia.prepare("update competitors set first=?,last=?,club=?,birthyear=? where \"index\"=?")
        .run("PERSONA","RETIRO QA","CLUB QA",2008,indices[1]);
    });
    trans();
    assert.equal(copia.prepare("select count(*) as n from competitors where coalesce(deleted,0)=0").get().n,2);
    assert.equal(copia.pragma("quick_check",{simple:true}),"ok");
  } finally {copia.close();}
  limpiarFilas=true;
  // Solo altera variables del proceso Node actual; .env y Connector principal intactos.
  process.env.SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI="1";
  process.env.SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI_UNA_VEZ="1";
  process.env.JUDOSHIAI_SHI_PATH=TEMP;
  process.env.JUDOSHIAI_CAMPEONATO_ID=String(ID);
  process.env.JUDOSHIAI_TORNEO_ESPERADO=NOMBRE;

  await sincronizar();
  let filas=await obtener();
  assert.equal(filas.length,2,"Se importan dos filas QA y ninguna otra");
  assert(filas.every(r=>r.estado==="pendiente"&&r.presente_en_archivo));
  console.log("✅ Fase 1: 2 fichas ficticias importadas como pendientes.");

  // Solo se aprueban fichas creadas por este script, dentro del campeonato técnico.
  for(const fila of filas){
    const {data,error}=await supabase.from("inscripciones_judoshiai")
      .update({estado:"aprobado"}).eq("campeonato_id",ID).eq("fuente_id",FUENTE)
      .eq("id",fila.id).eq("estado","pendiente").select("id");
    check(error,"Aprobación temporal QA");
    assert.equal(data?.length,1);
  }
  filas=await obtener();
  assert(filas.every(r=>r.estado==="aprobado"));
  console.log("✅ Fase 2: dos aprobaciones ficticias para comprobar su revocación.");

  // Solo modificar copia temporal: club de una ficha y baja de la otra.
  const modificada=new Database(TEMP,{fileMustExist:true});
  try {
    modificada.transaction(()=>{
      modificada.prepare("update competitors set club=? where \"index\"=?").run("CLUB QA MODIFICADO",indices[0]);
      modificada.prepare("update competitors set deleted=1 where \"index\"=?").run(indices[1]);
    })();
  } finally {modificada.close();}

  await sincronizar();
  filas=await obtener();
  assert.equal(filas.length,2,"Sin nuevas filas ni duplicados");
  const cambio=filas.find(r=>r.judoshiai_index===indices[0]);
  const retiro=filas.find(r=>r.judoshiai_index===indices[1]);
  assert(cambio&&retiro);
  assert.equal(cambio.club,"CLUB QA MODIFICADO");
  assert.equal(cambio.estado,"pendiente","Cambio debe revocar aprobación");
  assert.equal(cambio.presente_en_archivo,true);
  assert.equal(retiro.estado,"pendiente","Retiro debe revocar aprobación");
  assert.equal(retiro.presente_en_archivo,false,"Retiro no aparece activo");
  console.log("✅ Fase 3: cambio de club actualiza ficha y revoca aprobación.");
  console.log("✅ Fase 4: retiro conserva historial pero no cuenta como activo.");
  await sincronizar();
  const ultima=await obtener();
  assert.equal(ultima.length,2);
  assert.equal(ultima.filter(r=>r.presente_en_archivo).length,1);
  assert.equal(ultima.filter(r=>r.estado==="aprobado").length,0);
  console.log("✅ Fase 5: tercera sincronización sin duplicados.");
}

async function finalizar() {
  if (limpiarFilas&&supabase) {
    // Filtrar por ID Y fuente específica para no afectar los 80 originales.
    const {error}=await supabase.from("inscripciones_judoshiai").delete()
      .eq("campeonato_id",ID).eq("fuente_id",FUENTE);
    check(error,"Limpieza de registros QA");
    const restantes=await obtener();
    assert.equal(restantes.length,0,"La limpieza no fue completa");
    console.log("✅ Limpieza: 0 registros QA restantes en Supabase.");
  }
  if (creado && fs.existsSync(TEMP)) {
    fs.unlinkSync(TEMP);
    console.log("✅ Limpieza: copia temporal QA eliminada; original intacto.");
  }
}

(async()=>{
  let errorPrincipal;
  try { await principal(); }
  catch(error) {errorPrincipal=error; console.error("❌ Falla de prueba:",error.message);}
  finally {
    try {await finalizar();}
    catch(error) {console.error("❌ Limpieza incompleta:",error.message);process.exitCode=1;}
    for(const key of configs) delete process.env[key];
  }
  if(errorPrincipal) process.exitCode=1;
  else if(!process.exitCode) console.log("✅ PRUEBA 3 SUPERADA: cambios y retiros funcionan en copia aislada.");
})();
