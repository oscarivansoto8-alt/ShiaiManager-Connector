"use strict";
/**
 * Diagnóstico no destructivo. SOLO LECTURA, sin escribir a Supabase ni modificar .shi.
 * Resume los archivos de prueba para elegir el torneo que corresponde realmente.
 */
const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const roots = [
  path.resolve(process.env.USERPROFILE || "C:\\Users\\oscar", "JudoShiai-Custom-Test"),
  path.resolve(__dirname, "pruebas"),
];
const found = [];
function scan(dir, depth = 0) {
  if (depth > 5 || !fs.existsSync(dir)) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!["node_modules", ".git"].includes(entry.name)) scan(full, depth + 1);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".shi")) {
      found.push(full);
    }
  }
}
for (const dir of roots) scan(dir);
found.sort((a, b) => a.localeCompare(b));
console.log("=== DIAGNÓSTICO DE ARCHIVOS .SHI (SOLO LECTURA) ===");
console.log("Archivos detectados:", found.length);
for (const full of found) {
  let db;
  try {
    db = new Database(full, { readonly: true, fileMustExist: true, timeout: 500 });
    const tables = new Set(db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table'").all().map(x => x.name));
    if (!tables.has("competitors") || !tables.has("info")) {
      console.log(JSON.stringify({ archivo: full, estado: "Sin tablas competitors/info" }));
      continue;
    }
    const cols = new Set(db.prepare("PRAGMA table_info(competitors)").all().map(x => x.name));
    const deletedExpr = cols.has("deleted") ? "COALESCE(deleted,0)" : "0";
    const stats = db.prepare(
      "SELECT COUNT(*) total, SUM(CASE WHEN " + deletedExpr + " = 0 THEN 1 ELSE 0 END) activos " +
      "FROM competitors").get();
    const infoCols = new Set(db.prepare("PRAGMA table_info(info)").all().map(x => x.name));
    let nombre = "";
    let fecha = "";
    if (infoCols.has("item") && infoCols.has("value")) {
      const info = db.prepare("SELECT item,value FROM info WHERE lower(item) IN ('competition','date')").all();
      nombre = String(info.find(x => String(x.item).toLowerCase() === "competition")?.value || "").trim();
      fecha = String(info.find(x => String(x.item).toLowerCase() === "date")?.value || "").trim();
    }
    console.log(JSON.stringify({
      archivo: full, competencia: nombre || "(SIN NOMBRE)",
      fecha: fecha || "(SIN FECHA)",
      activos: stats.activos || 0, registros_totales: stats.total || 0
    }));
  } catch (error) {
    console.log(JSON.stringify({ archivo: full, error: error.message }));
  } finally {
    if (db) try { db.close(); } catch {}
  }
}
console.log("FIN: No se modificó ningún archivo ni se envió información a Supabase.");
