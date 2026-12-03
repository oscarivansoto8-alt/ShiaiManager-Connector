"use strict";
const assert = require("node:assert/strict");
const { inferirGeneroCategoria, determinarGenero } = require("./inferir-genero-categoria");
const casos = [
  ["sub18 -52","F"], ["sub18 -48","F"], ["sub18 -44","F"], ["sub18 -40","F"],
  ["sub21 -52","F"],["sub21 -48","F"],["Sub18 -66","M"], ["Sub18 -73","M"],
  ["Sub18 -90","M"],["Sub18 +90","M"],["Sub18 -55","M"],["Sub18 -50","M"],
  ["Sub18 -81","M"],["Sub18 -60","M"],
  ["Sub18 -57","F"],["Sub21 -60","M"],["Sub21 -78","F"],
  ["Sub21 +78","F"],["Sub21 +100","M"],
  ["Sub18","null"],["-52","null"],["Sub15 -52","null"],
  ["Sub21 -40","null"],["Sub18 -100","null"],
  ["Sub18 -52 -66","null"],["Sub21 +90","null"],
];
for (const [categoria,esperado] of casos) {
  assert.equal(inferirGeneroCategoria(categoria), esperado === "null" ? null : esperado, categoria);
}
assert.equal(determinarGenero("F","Sub18 -66"),"F","Género explícito prevalece");
assert.equal(determinarGenero("M","Sub18 -52"),"M","Género explícito prevalece");
console.log("✅ "+(casos.length+2)+" pruebas de inferencia de género correctas.");
