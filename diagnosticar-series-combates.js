"use strict";
// Diagnóstico puro. No asigna ni modifica números de ejecución.
function diagnosticarSeries(web, locales, importados, categorias) {
 const personas=new Map(importados.map(p=>[p.id,p]));
 const grupos=new Map();
 for(const c of web){
 if(c.estado!=="pendiente"||c.azul_tipo!=="deportista"||c.blanco_tipo!=="deportista")continue;
 const a=personas.get(c.azul_importacion_id),b=personas.get(c.blanco_importacion_id);
 if(!a||!b||a.id===b.id||a.estado!=="aprobado"||b.estado!=="aprobado"||!a.presente_en_archivo||!b.presente_en_archivo)continue;
 const ids=[a.judoshiai_index,b.judoshiai_index].sort((x,y)=>x-y);
 const k=JSON.stringify([c.categoria_clave,ids]);
 if(!grupos.has(k))grupos.set(k,{categoria:c.categoria_clave,ids,web:[],categoriaOriginal:a.categoria});
 grupos.get(k).web.push({id:c.id,orden:c.orden_combate,ronda:c.ronda_nombre});
 }
 const normal=s=>String(s??"").toLowerCase().replace(/\s/g,"").replace(/^sub-/,"sub");
 return [...grupos.values()].filter(g=>g.web.length>1).map(g=>{
 const cats=categorias.filter(c=>c.deleted===0&&normal(c.category)===normal(g.categoriaOriginal));
 const candidatos=cats.length===1?locales.filter(m=>m.deleted===0&&m.category===cats[0].index&&[m.blue,m.white].sort((a,b)=>a-b).every((id,i)=>id===g.ids[i])):[];
 return {...g,locales:candidatos.map(m=>({categoria:m.category,numero:m.number,resultadoProtegido:!["blue_points","white_points","blue_score","white_score","time"].every(k=>m[k]===0)})),estado:"requiere_validacion_del_sistema",autorizadoParaAplicar:false};
 });
}
module.exports={diagnosticarSeries};
