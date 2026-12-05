"use strict";

/**
 * Importación conservadora de la lista completa desde un archivo .shi (SQLite).
 * Opt-in explícito. JAMÁS inserta en deportistas ni inscripciones oficiales:
 * mantiene los registros en inscripciones_judoshiai para revisión del administrador.
 * No modifica el .shi ni los combates de JudoShiai.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Database = require("better-sqlite3");
const { determinarGenero } = require("./inferir-genero-categoria");
const { comprobarLote } = require("./validar-lote-importacion");

const intervaloMs = 30000;
function normalizar(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .trim().toLowerCase().replace(/\s+/g, " ");
}
function cadena(s) { return String(s == null ? "" : s).trim(); }
function categoriaSegura(row) { return cadena(row.category) || cadena(row.regcategory); }

async function iniciarImportacionInscritos(supabase) {
  if (process.env.SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI !== "1") return;
  const archivo = path.resolve(cadena(process.env.JUDOSHIAI_SHI_PATH));
  const campeonatoId = Number(process.env.JUDOSHIAI_CAMPEONATO_ID);
  const torneoEsperado = cadena(process.env.JUDOSHIAI_TORNEO_ESPERADO);
  if (!fs.existsSync(archivo) || !Number.isSafeInteger(campeonatoId) ||
      campeonatoId <= 0 || !torneoEsperado) {
    console.error("⚠️ Importación desactivada: configura ruta .shi, campeonato ID y nombre esperado.");
    return;
  }

  const fuenteId = crypto.createHash("sha256").update(archivo.toLowerCase()).digest("hex");
  let trabajando = false;
  async function sincronizar() {
    if (trabajando) return;
    trabajando = true;
    try {
      const { data: torneo, error: errorTorneo } = await supabase
        .from("campeonatos").select("id,nombre").eq("id", campeonatoId).single();
      if (errorTorneo || !torneo || normalizar(torneo.nombre) !== normalizar(torneoEsperado)) {
        throw new Error("El ID de campeonato no coincide con JUDOSHIAI_TORNEO_ESPERADO.");
      }

      // No permitir que la misma ruta/fuente .shi alimente campeonatos diferentes.
      // Es una consulta de solo lectura, anterior a cualquier escritura.
      const { data: fuenteAjena, error: errorFuente } = await supabase
        .from("inscripciones_judoshiai")
        .select("campeonato_id")
        .eq("fuente_id", fuenteId).neq("campeonato_id", campeonatoId).limit(1);
      if (errorFuente) throw errorFuente;
      if (fuenteAjena && fuenteAjena.length) {
        throw new Error("Este archivo .shi ya está asociado al campeonato " +
          fuenteAjena[0].campeonato_id + ". Importación cruzada bloqueada.");
      }

      // Solo lectura: si JudoShiai está escribiendo, no bloquear su base.
      const db = new Database(archivo, { readonly: true, fileMustExist: true, timeout: 1000 });
      let filas, nombreArchivoTorneo;
      try {
        const tablas = db.prepare("select name from sqlite_master where type='table'").all()
          .map(r => r.name);
        if (!tablas.includes("competitors") || !tablas.includes("info")) {
          throw new Error("El archivo no tiene las tablas de JudoShiai esperadas.");
        }
        const columnas = new Set(db.prepare("pragma table_info(competitors)").all().map(r => r.name));
        const esperadas = ["index", "last", "first", "birthyear", "club", "category", "regcategory", "weight"];
        if (esperadas.some(col => !columnas.has(col))) {
          throw new Error("La tabla competitors no tiene todas las columnas requeridas.");
        }
        const info = db.prepare("select value from info where lower(item) = 'competition' limit 1").get();
        nombreArchivoTorneo = cadena(info && info.value);
        if (!nombreArchivoTorneo || normalizar(nombreArchivoTorneo) !== normalizar(torneoEsperado)) {
          throw new Error(
            "El torneo abierto en .shi (" + (nombreArchivoTorneo || "sin nombre") +
            ") NO coincide con " + torneoEsperado + ". No se importó nadie."
          );
        }
        const campos = [
          '"index" as judoshiai_index', "last", "first", "birthyear",
          "club", "category", "regcategory", "weight",
          columnas.has("id") ? "id as id_externo" : "null as id_externo",
          columnas.has("country") ? "country" : "null as country",
          columnas.has("gender") ? "gender" :
            columnas.has("sex") ? "sex as gender" : "null as gender",
        ];
        const where = columnas.has("deleted") ? "where coalesce(deleted,0)=0" : "";
        filas = db.prepare("select " + campos.join(", ") + " from competitors " + where).all();
      } finally {
        db.close();
      }

      const { data: previos, error: previosError } = await supabase
        .from("inscripciones_judoshiai")
        .select("id,judoshiai_index,apellido,nombre,club,anio_nacimiento,categoria,registro_categoria,peso_kg,id_externo,pais,genero,estado,datos_fuente,presente_en_archivo")
        .eq("campeonato_id", campeonatoId).eq("fuente_id", fuenteId);
      if (previosError) throw previosError;
      // Validar todo el lote ANTES de insertar, modificar o retirar participaciones.
      comprobarLote({ filas, previos: previos || [] });
      const mapa = new Map((previos || []).map(p => [p.judoshiai_index, p]));
      let agregados = 0, actualizados = 0;
      const vistos = new Set();
      for (const row of filas) {
        const judoIndex = Number(row.judoshiai_index);
        if (!Number.isInteger(judoIndex) || judoIndex <= 0) continue;
        vistos.add(judoIndex);
        const gender = cadena(row.gender).toUpperCase();
        const bruto = Number(row.weight);
        const nacio = Number(row.birthyear);
        const item = {
          campeonato_id: campeonatoId,
          fuente_id: fuenteId,
          judoshiai_index: judoIndex,
          id_externo: cadena(row.id_externo) || null,
          apellido: cadena(row.last),
          nombre: cadena(row.first),
          club: cadena(row.club),
          anio_nacimiento: Number.isInteger(nacio) && nacio > 1900 ? nacio : null,
          categoria: categoriaSegura(row),
          registro_categoria: cadena(row.regcategory) || null,
          peso_kg: Number.isFinite(bruto) && bruto > 0 ? bruto / 1000 : null,
          pais: cadena(row.country) || null,
          genero: determinarGenero(gender, categoriaSegura(row)),
        };
        const previo = mapa.get(judoIndex);
        if (previo) {
          const origenAnterior = previo.datos_fuente && Object.keys(previo.datos_fuente).length
            ? previo.datos_fuente : previo;
          const cambio = ["apellido","nombre","club","anio_nacimiento","categoria",
            "registro_categoria","peso_kg","id_externo","pais","genero"]
            .some(k => (origenAnterior[k] ?? null) !== (item[k] ?? null));
          if (cambio || previo.presente_en_archivo === false) {
            // Otras categorías que agrupamos a esta ficha requieren nueva revisión.
            const { error: errorDependientes } = await supabase.from("inscripciones_judoshiai")
              .update({ persona_principal_id: null, estado: "pendiente",
                revisado_en: null, revisado_por: null })
              .eq("campeonato_id", campeonatoId).eq("persona_principal_id", previo.id);
            if (errorDependientes) throw errorDependientes;
            // Aprobaciones existentes deben revisarse si la ficha cambió.
            const { error } = await supabase.from("inscripciones_judoshiai")
              .update({ ...item, datos_fuente: item, presente_en_archivo: true,
                estado: "pendiente", vinculado_deportista_id: null, persona_principal_id: null,
                sincronizado_en: new Date().toISOString(), revisado_en: null, revisado_por: null })
              .eq("campeonato_id", campeonatoId).eq("fuente_id", fuenteId)
              .eq("judoshiai_index", judoIndex);
            if (error) throw error;
            actualizados++;
          }
        } else {
          const { error } = await supabase.from("inscripciones_judoshiai")
            .insert({ ...item, datos_fuente: item, presente_en_archivo: true, estado: "pendiente" });
          if (error) throw error;
          agregados++;
        }
      }
      // Si el competidor fue retirado del archivo, se conserva el historial,
      // pero deja de contarse como participación aprobada.
      for (const previo of previos || []) {
        if (!vistos.has(previo.judoshiai_index) && previo.presente_en_archivo !== false) {
          const { error: errorDependientes } = await supabase.from("inscripciones_judoshiai")
            .update({ persona_principal_id: null, estado: "pendiente",
              revisado_en: null, revisado_por: null })
            .eq("campeonato_id", campeonatoId).eq("persona_principal_id", previo.id);
          if (errorDependientes) throw errorDependientes;
          const { error } = await supabase.from("inscripciones_judoshiai")
            .update({ presente_en_archivo: false, estado: "pendiente",
              vinculado_deportista_id: null, revisado_en: null, revisado_por: null })
            .eq("campeonato_id", campeonatoId).eq("fuente_id", fuenteId)
            .eq("judoshiai_index", previo.judoshiai_index);
          if (error) throw error;
          actualizados++;
        }
      }
      if (agregados || actualizados) console.log(
        "🥋 JudoShiai importación: " + agregados + " nuevos, " +
        actualizados + " actualizados. Revisa en administración de " + torneo.nombre + "."
      );
    } catch (error) {
      console.error("⚠️ No se pudo sincronizar inscritos JudoShiai: " + error.message);
    } finally {
      trabajando = false;
    }
  }
  console.log("🥋 Importación de inscritos ACTIVADA (solo lista de revisión; archivo .shi en solo lectura).");
  await sincronizar();
  if (process.env.SINCRONIZAR_INSCRIPCIONES_JUDOSHIAI_UNA_VEZ !== "1") {
    setInterval(sincronizar, intervaloMs);
  }
}

module.exports = { iniciarImportacionInscritos };
