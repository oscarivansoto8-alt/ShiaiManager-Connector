"use strict";
/**
 * Validaciones previas a escribir en Supabase. No accede a .shi ni a la red.
 * La importación se detiene ante archivos vacíos, índices ambiguos,
 * respuestas truncadas o retiros masivos inesperados.
 */
function comprobarLote({ filas, previos }) {
  if (!Array.isArray(filas) || !Array.isArray(previos))
    throw new Error("No se pudo comprobar la lista de competidores.");

  // PostgREST suele paginar a 1000 registros; sin paginación, no debemos
  // interpretar un resultado truncado como la totalidad del historial.
  if (previos.length >= 1000)
    throw new Error("Historial de importación demasiado grande: revisión de paginación obligatoria.");

  const vistos = new Set();
  for (const fila of filas) {
    const indice = Number(fila.judoshiai_index);
    if (!Number.isSafeInteger(indice) || indice <= 0)
      throw new Error("Hay un competidor activo con índice JudoShiai inválido.");
    if (vistos.has(indice))
      throw new Error("Índice JudoShiai repetido en el archivo: " + indice);
    vistos.add(indice);
  }
  if (vistos.size === 0)
    throw new Error("Archivo .shi sin competidores activos. No se retirará ninguna inscripción.");

  const activosPrevios = previos.filter(p => p.presente_en_archivo !== false);
  const retirados = activosPrevios.filter(p => !vistos.has(Number(p.judoshiai_index)));
  if (activosPrevios.length >= 10 && retirados.length > activosPrevios.length / 2)
    throw new Error("Se detectó un retiro masivo inesperado (" +
      retirados.length + "/" + activosPrevios.length +
      "). Importación detenida para revisión manual.");

  return { activos: vistos.size, retirados: retirados.length };
}

module.exports = { comprobarLote };
