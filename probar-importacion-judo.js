"use strict";
/**
 * Ensayo controlado y aislado de la importación del .shi:
 * - Lee un archivo de prueba, NUNCA torneo judo.shi.
 * - Crea copia SQLite independiente y modifica SOLO la copia.
 * - Importa SOLO al campeonato técnico Supabase 900001.
 * - No cambia .env ni programa combates ni inicia WebSocket.
 * - Es seguro volver a ejecutar: la misma copia conserva identidad.
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Database = require("better-sqlite3");
const { createClient } = require("@supabase/supabase-js");
const { iniciarImportacionInscritos } = require("./sincronizar-inscritos-judoshiai");

const ID = 900001;
const NOMBRE = "PRUEBA AISLADA - Importación JudoShiai 2026-12-03";
const ORIGINAL = path.resolve(process.env.USERPROFILE || "C:\\Users\\oscar",
  "JudoShiai-Custom-Test", "prueba-simulador-orden.shi");
const DIRECTORIO_PRUEBA = path.resolve(__dirname, "pruebas");
const COPIA = path.join(DIRECTORIO_PRUEBA, "ensayo-importacion-aislado-900001.shi");

const limpiar = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .trim().toLowerCase().replace(/\s+/g, " ");

async function main() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) {
    throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY en .env. No se modificó nada.");
  }
  if (!fs.existsSync(ORIGINAL)) throw new Error("No existe el .shi de PRUEBA esperado.");
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: campeonato, error: errorCampeonato } = await supabase
    .from("campeonatos").select("id,nombre,inscripciones_abiertas").eq("id", ID).single();
  if (errorCampeonato || !campeonato || limpiar(campeonato.nombre) !== limpiar(NOMBRE)
      || campeonato.inscripciones_abiertas !== false) {
    throw new Error("El campeonato técnico 900001 no coincide o no está cerrado. Operación cancelada.");
  }
  fs.mkdirSync(DIRECTORIO_PRUEBA, { recursive: true });
  if (!fs.existsSync(COPIA)) {
    // backup() copia una instantánea consistente. Nunca abre el original para escritura.
    const original = new Database(ORIGINAL, { readonly: true, fileMustExist: true });
    try {
      await original.backup(COPIA);
    } finally {
      original.close();
    }
    const copia = new Database(COPIA, { fileMustExist: true });
    try {
      const actual = copia.prepare("select value from info where lower(item)='competition' limit 1").get();
      if (!actual) throw new Error("La copia de prueba no tiene el campo Competition.");
      copia.prepare("update info set value=? where lower(item)='competition'").run(NOMBRE);
      copia.prepare("update info set value=? where lower(item)='date'").run("2026-12-03");
    } finally {
      copia.close();
    }
  }
  const copia = new Database(COPIA, { readonly: true, fileMustExist: true });
  let activos;
  try {
    const nombreArchivo = copia.prepare("select value from info where lower(item)='competition' limit 1").get();
    if (!nombreArchivo || limpiar(nombreArchivo.value) !== limpiar(NOMBRE)) {
      throw new Error("La copia no tiene el nombre técnico esperado. No importar.");
    }
    const integridad = copia.pragma("quick_check", { simple: true });
    if (integridad !== "ok") throw new Error("Falló verificación SQLite de copia.");
    activos = copia.prepare(
      "select count(*) total from competitors where coalesce(deleted,0)=0").get().total;
    if (!Number.isInteger(activos) || activos < 1 || activos > 1000) {
      throw new Error("Cantidad de competidores de prueba inesperada: " + activos);
    }
  } finally {
    copia.close();
  }
  console.log("Archivo ORIGINAL: consultado, jamás modificado");
  console.log("Archivo COPIA:", COPIA);
  console.log("Campeonato técnico: 900001, inscripciones cerradas");
  console.log("Competidores no eliminados en copia:", activos);
  process.env.SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI = "1";
  process.env.SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI_UNA_VEZ = "1";
  process.env.JUDOSHIAI_SHI_PATH = COPIA;
  process.env.JUDOSHIAI_CAMPEONATO_ID = String(ID);
  process.env.JUDOSHIAI_TORNEO_ESPERADO = NOMBRE;
  await iniciarImportacionInscritos(supabase);

  const fuenteId = crypto.createHash("sha256").update(COPIA.toLowerCase()).digest("hex");
  const { data: filas, error: errorConsulta } = await supabase.from("inscripciones_judoshiai")
    .select("judoshiai_index,estado,presente_en_archivo")
    .eq("campeonato_id", ID).eq("fuente_id", fuenteId).limit(1000);
  if (errorConsulta) throw errorConsulta;
  const recibidos = (filas || []).filter(x => x.presente_en_archivo).length;
  const pendientes = (filas || []).filter(x => x.estado === "pendiente").length;
  console.log("Registros en la BANDEJA DE PRUEBA:", recibidos);
  console.log("Pendientes de revisión:", pendientes);
  if (recibidos !== activos) {
    throw new Error("Importación INCOMPLETA. Archivo tenía " + activos +
      " activos y Supabase muestra " + recibidos + ". Revisar errores anteriores.");
  }
  console.log("✅ ENSAYO COMPLETADO: cantidad de registros importados coincide.");
  console.log("Panel: https://plataforma-judo.vercel.app/admin/campeonatos/900001/inscritos");
  console.log("Judo padre y Federado sur: sin modificaciones.");
}
main().catch(error => {
  console.error("❌ Ensayo detenido:", error.message);
  process.exitCode = 1;
});
