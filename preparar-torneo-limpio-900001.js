"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),Database=require("better-sqlite3");
async function main(){
 const dir=path.join(__dirname,"pruebas");
 const origen=path.join(dir,"ensayo-importacion-aislado-900001.shi");
 const destino=path.join(dir,"ensayo-web-limpio-900001.shi");
 if(fs.existsSync(destino))throw Error("La copia limpia ya existe; no se sobrescribe");
 if(fs.realpathSync(origen)!==path.resolve(origen)||fs.lstatSync(origen).isSymbolicLink())throw Error("Ruta no validada");
 const hash=()=>crypto.createHash("sha256").update(fs.readFileSync(origen)).digest("hex");
 const antes=hash();
 if(antes!=="d1d5edc3d4ee8fb1c5affc8bdee3ec108b37aae661100ca777a4a2ca8312fa63")throw Error("El archivo de ensayo cambió; detener");
 const db=new Database(origen,{readonly:true,fileMustExist:true});
 try{
 const info=db.prepare("select value from info where lower(item)='competition'").get();
 if(info?.value!=="PRUEBA AISLADA - Importación JudoShiai 2026-12-03")throw Error("Torneo incorrecto");
 await db.backup(destino);
 }finally{db.close();}
 const copia=new Database(destino,{fileMustExist:true});
 try{
 const contar=t=>copia.prepare("select count(*) n from "+t).get().n;
 const competidores=contar("competitors"),categorias=contar("categories");
 const eliminados=copia.transaction(()=>{
 const n=copia.prepare("delete from matches").run().changes;
 if(contar("matches")!==0||contar("competitors")!==competidores||contar("categories")!==categorias)throw Error("Verificación fallida");
 if(copia.pragma("integrity_check",{simple:true})!=="ok")throw Error("Integridad fallida");
 return n;
 })();
 if(hash()!==antes)throw Error("Origen cambiado");
 console.log(JSON.stringify({destino,eliminados,competidores,categorias,origenIntacto:true,aptoParaCompetir:false},null,2));
 }finally{copia.close();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
