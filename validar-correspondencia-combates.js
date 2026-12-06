"use strict";
// Función pura: no escribe en SQLite, Supabase ni archivos.
function validarCorrespondencia(web, locales, categorias, importados) {
  const normal = s => String(s ?? "").toLowerCase().replace(/\s|-/g,"");
  const mapa = new Map();
  for (const p of importados) {
    if (mapa.has(p.id)) throw new Error("Importación duplicada");
    mapa.set(p.id,p);
  }
  const resultado = [];
  const usados = new Set();
  for (const c of web) {
    const r = {id:c.id, estado:"pendiente_validacion"};
    resultado.push(r);
    if (c.estado === "pase_libre") { r.estado="pase_libre"; continue; }
    if (c.estado !== "pendiente") { r.estado="protegido"; continue; }
    if (c.azul_tipo !== "deportista" || c.blanco_tipo !== "deportista") continue;
    const a=mapa.get(c.azul_importacion_id), b=mapa.get(c.blanco_importacion_id);
    if (!a || !b || a.presente_en_archivo !== true || b.presente_en_archivo !== true ||
        a.estado !== "aprobado" || b.estado !== "aprobado" ||
        a.genero !== c.genero || b.genero !== c.genero ||
        a.judoshiai_index === b.judoshiai_index ||
        !Number.isSafeInteger(a.judoshiai_index) || !Number.isSafeInteger(b.judoshiai_index) ||
        a.judoshiai_index <= 1 || b.judoshiai_index <= 1 ||
        normal(a.categoria)!==normal(b.categoria)) {r.estado="identidad_no_validada";continue;}
    // Conservar el signo del peso; no confundir +90 con -90.
    const clave=s=>String(s??"").toLowerCase().replace(/\s/g,"").replace(/^sub-/,"sub");
    const cats=categorias.filter(x=>x.deleted===0 && clave(x.category)===clave(a.categoria) && clave(x.category)===clave(b.categoria));
    if(cats.length!==1){r.estado="categoria_ambigua";continue;}
    const candidatos=locales.filter(x=>x.deleted===0 && x.category===cats[0].index &&
      ((x.blue===a.judoshiai_index && x.white===b.judoshiai_index) ||
       (x.white===a.judoshiai_index && x.blue===b.judoshiai_index)));
    if(candidatos.length!==1){r.estado=candidatos.length?"ambiguo":"sin_correspondencia";continue;}
    const m=candidatos[0], k=m.category+":"+m.number;
    if(usados.has(k)){r.estado="duplicado";continue;}
    usados.add(k);
    r.categoria=m.category;r.numero=m.number;
    r.estado=["blue_points","white_points","blue_score","white_score","time"].every(f=>m[f]===0)?"pareja_identificada":"protegido_o_resultado_desconocido";
  }
  return {autorizadoParaAplicar:false,resultados:resultado};
}
module.exports={validarCorrespondencia};
