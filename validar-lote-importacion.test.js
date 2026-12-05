"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { comprobarLote } = require("./validar-lote-importacion");

const fila = judoshiai_index => ({ judoshiai_index });
const previo = judoshiai_index => ({ judoshiai_index, presente_en_archivo: true });
test("lote inicial válido", () =>
  assert.deepEqual(comprobarLote({ filas:[fila(1),fila(2)], previos:[] }), { activos:2, retirados:0 }));
test("archivo vacío bloqueado", () =>
  assert.throws(() => comprobarLote({ filas:[], previos:[previo(1)] }), /sin competidores activos/));
test("índice inválido bloqueado", () =>
  assert.throws(() => comprobarLote({ filas:[fila(0)], previos:[] }), /índice JudoShiai inválido/));
test("índices duplicados bloqueados", () =>
  assert.throws(() => comprobarLote({ filas:[fila(1),fila(1)], previos:[] }), /repetido/));
test("retiro individual permitido", () =>
  assert.deepEqual(comprobarLote({ filas:[fila(1)], previos:[previo(1),previo(2)] }), {activos:1,retirados:1}));
test("retiro masivo bloqueado", () =>
  assert.throws(() => comprobarLote({
    filas: Array.from({length:4},(_,i)=>fila(i+1)),
    previos:Array.from({length:12},(_,i)=>previo(i+1))
  }), /retiro masivo/));
test("retiro de exactamente mitad permitido", () =>
  assert.equal(comprobarLote({
    filas:Array.from({length:6},(_,i)=>fila(i+1)),
    previos:Array.from({length:12},(_,i)=>previo(i+1))
  }).retirados,6));
test("historial posiblemente truncado bloqueado", () =>
  assert.throws(() => comprobarLote({
    filas:[fila(1)],previos:Array.from({length:1000},(_,i)=>previo(i+1))
  }), /paginación/));
test("fichas previamente retiradas no se vuelven a retirar", () =>
  assert.equal(comprobarLote({
    filas:[fila(1)],previos:[previo(1),{...previo(2),presente_en_archivo:false}]
  }).retirados,0));
