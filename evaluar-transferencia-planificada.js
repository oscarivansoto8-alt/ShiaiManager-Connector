"use strict";
function evaluar(informe){
 const series=informe.series||[], protegidos=informe.protegidos||[];
 const resultados=informe.resultados||[];
 const grupos=Object.entries(informe.grupos||{}).map(([categoria,g])=>{
 const s=series.find(x=>x.categoria===categoria);
 const e=g.estados;
 let estado="bloqueado";
 let candidatos=[];
 if(e.pareja_identificada===g.total)estado="parejas_completas_pendientes_de_orden";
 else if(e.ambiguo===3&&g.total===3&&s&&s.web.length===3&&s.locales.length===3){
 const w=[...s.web].sort((a,b)=>a.orden-b.orden),l=[...s.locales].sort((a,b)=>a.numero-b.numero);
 if(w.every((x,i)=>x.orden===i+1&&String(x.ronda).includes("Combate "+(i+1)))&&String(w[2].ronda).includes("si es necesario")&&l.every((x,i)=>x.numero===i+1&&!x.resultadoProtegido&&x.categoria===l[0].categoria)){
 estado="serie_candidata_pendiente_de_reglas";
 candidatos=w.map((x,i)=>({id:x.id,categoria:l[i].categoria,numero:l[i].numero,condicional:i===2}));
 }
 }else if(e.sin_correspondencia)estado="llave_divergente_no_transferir";
 return {categoria,estado,candidatos};
 });
 const claves=resultados.filter(x=>x.estado==="pareja_identificada").map(x=>x.categoria+":"+x.numero);
 return {grupos,protegidos,duplicados:claves.length-new Set(claves).size,autorizadoParaAplicar:false};
}
module.exports={evaluar};
