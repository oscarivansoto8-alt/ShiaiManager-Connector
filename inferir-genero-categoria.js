"use strict";

/**
 * Inferencia conservadora desde CATEGORIA ASIGNADA de combate,
 * nunca desde el peso corporal medido del competidor.
 * Tablas IJF 2026: Sub18 (cadetes) y Sub21 (junior).
 * Cualquier categoría no estándar, abreviatura dudosa, peso o edad
 * ambiguos quedan sin género para revisión administrativa.
 */
const CATEGORIAS = Object.freeze({
  "18": Object.freeze({
    M: new Set(["-50", "-55", "-60", "-66", "-73", "-81", "-90", "+90"]),
    F: new Set(["-40", "-44", "-48", "-52", "-57", "-63", "-70", "+70"]),
  }),
  "21": Object.freeze({
    M: new Set(["-60", "-66", "-73", "-81", "-90", "-100", "+100"]),
    F: new Set(["-48", "-52", "-57", "-63", "-70", "-78", "+78"]),
  }),
});

function inferirGeneroCategoria(categoria) {
  const valor = String(categoria || "").normalize("NFKC")
    .replace(/[−–—]/g, "-").trim();
  const patron = /^sub\s*(18|21)\s*([+-])\s*(\d{2,3})(?:\s*kg)?$/i;
  const coinc = valor.match(patron);
  if (!coinc) return null;
  const pesos = CATEGORIAS[coinc[1]];
  const pesoClase = coinc[2] + String(Number(coinc[3]));
  const masculino = pesos.M.has(pesoClase);
  const femenino = pesos.F.has(pesoClase);
  if (masculino === femenino) return null;
  return masculino ? "M" : "F";
}

/** Un género explícito del archivo prevalece sobre cualquier inferencia. */
function determinarGenero(generoArchivo, categoria) {
  const especificado = String(generoArchivo || "").trim().toUpperCase();
  if (especificado === "M" || especificado === "F") return especificado;
  return inferirGeneroCategoria(categoria);
}

module.exports = { inferirGeneroCategoria, determinarGenero };
