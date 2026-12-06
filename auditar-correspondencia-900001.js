"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Database = require("better-sqlite3");
const archivo = path.join(__dirname,"pruebas","ensayo-importacion-aislado-900001.shi");
if (!fs.existsSync(archivo)) throw new Error("No existe la copia aislada.");
if (fs.lstatSync(archivo).isSymbolicLink() || fs.realpathSync(archivo) !== path.resolve(archivo)) throw new Error("Ruta indirecta no permitida.");
const hash = () => crypto.createHash("sha256").update(fs.readFileSync(archivo)).digest("hex");
const antes = hash();
const db = new Database(archivo,{readonly:true,fileMustExist:true});
try {
  db.pragma("query_only = ON");
  const tablas = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(x=>x.name);
  const esquema = {};
  for (const t of tablas) {
    const q = '"' + t.replace(/"/g,'""') + '"';
    esquema[t] = {columnas:db.prepare("PRAGMA table_info("+q+")").all().map(x=>({nombre:x.name,tipo:x.type,pk:x.pk})),cantidad:db.prepare("SELECT count(*) n FROM "+q).get().n};
  }
  const info = db.prepare("SELECT value FROM info WHERE lower(item)='competition'").get();
  if (!String(info?.value||"").includes("PRUEBA AISLADA")) throw new Error("Identidad de prueba no confirmada.");
  const datos = {};
  for (const t of ["matches","categories","competitors"]) {
    if (!tablas.includes(t)) continue;
    const permitidas = ["index","category","number","blue","white","tatami","group","system","wishsys","numcomp","deleted","visible","forcedtatami","forcednumber","regcategory","blue_points","white_points","matchtime"];
    const cols = esquema[t].columnas.map(x=>x.nombre).filter(x=>permitidas.includes(x.toLowerCase()));
    if (cols.length) datos[t] = db.prepare("SELECT "+cols.map(x=>'"'+x+'"').join(",")+" FROM "+t+(t==="competitors"&&cols.includes("deleted")?" WHERE deleted=0":"")+" LIMIT 10000").all();
  }
  console.log(JSON.stringify({campeonato:900001,sha256:antes,esquema,datos},null,2));
} finally {db.close();}
if(hash()!==antes) throw new Error("El archivo cambió durante la lectura.");
console.log("FIN: SHA256 intacto; sin escritura SQLite ni Supabase.");
