import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../meus-pedidos/index.html", import.meta.url), "utf8");

test("o estado vazio de Minhas compras direciona diretamente ao Catálogo", () => {
  assert.ok(html.includes('el("a","button","IR PARA O CATÁLOGO")'));
  assert.ok(html.includes('{href:"/catalogo/"}'));
  assert.ok(!html.includes("IR PARA A LOJA"));
  assert.ok(!html.includes('href:"/loja.html"'));
});
