const test=require("node:test"),assert=require("node:assert/strict");
const {evaluar}=require("./evaluar-transferencia-planificada");
const base={grupos:{a:{total:6,estados:{pareja_identificada:6}},b:{total:3,estados:{ambiguo:3}},c:{total:11,estados:{sin_correspondencia:1}}},series:[{categoria:"b",web:[1,2,3].map(n=>({id:n,orden:n,ronda:"Combate "+n+(n===3?" (si es necesario)":"")})),locales:[1,2,3].map(n=>({categoria:10049,numero:n,resultadoProtegido:false}))}],protegidos:[],resultados:[]};
test("clasifica sin autorizar",()=>{const r=evaluar(base);assert.equal(r.autorizadoParaAplicar,false);assert.equal(r.grupos[0].estado,"parejas_completas_pendientes_de_orden");assert.equal(r.grupos[1].candidatos.length,3);assert.equal(r.grupos[1].candidatos[2].condicional,true);assert.equal(r.grupos[2].estado,"llave_divergente_no_transferir");});
test("resultado en serie bloquea",()=>{const d=structuredClone(base);d.series[0].locales[0].resultadoProtegido=true;assert.equal(evaluar(d).grupos[1].candidatos.length,0);});
test("tercero no condicional bloquea",()=>{const d=structuredClone(base);d.series[0].web[2].ronda="Combate 3";assert.equal(evaluar(d).grupos[1].candidatos.length,0);});
test("detecta mapeo duplicado",()=>{const d=structuredClone(base);d.resultados=[1,2].map(id=>({id,estado:"pareja_identificada",categoria:10,numero:1}));assert.equal(evaluar(d).duplicados,1);});
