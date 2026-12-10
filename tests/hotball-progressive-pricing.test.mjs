import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const product = JSON.parse(readFileSync("data/produtos.json", "utf8"))
  .produtos.find(item => String(item.id) === "11");
const cart = readFileSync("js/carrinho.js", "utf8");
const checkout = readFileSync("js/clientes.js", "utf8");
const catalog = readFileSync("js/catalogo.js", "utf8");
const page = readFileSync("produtos/11-hot-ball-xana-loka.html", "utf8");

test("Hot Ball mantém R$ 19,90 como preço original e R$ 14,90 como preço promocional", () => {
  assert.equal(product.preco, 14.9);
  assert.equal(product.precoAntigo, 19.9);
  assert.equal(product.destaque, true);
  assert.match(catalog, /product-progressive-offer/);
  assert.match(catalog, /2 por R\$ 12,50 cada/);
});

test("2 unidades custam R$ 12,50 cada e 3 ou mais custam R$ 9,90 cada", () => {
  assert.match(cart, /String\(item && item\.id\) === "11"/);
  assert.match(cart, /quantidade === 2\) \{\s*precoAplicadoCentavos = 1250;/);
  assert.match(cart, /quantidade >= 3\) \{\s*precoAplicadoCentavos = 990;/);
  assert.match(cart, /obterResumoPrecoItem/);
});

test("carrinho e checkout calculam o mesmo subtotal progressivo", () => {
  assert.match(cart, /total \+ obterResumoPrecoItem\(item\)\.total/);
  assert.match(checkout, /api\.obterResumoPrecoItem\(item\)/);
  assert.match(checkout, /resumoPrecoItem\.total/);
  assert.match(checkout, /Oferta:/);
  assert.match(checkout, /Economia/);
});

test("página da Hot Ball exibe o preço promocional, original e faixas de quantidade", () => {
  for (const term of [
    "OFERTA PROGRESSIVA",
    "R$ 14,90",
    "R$ 19,90",
    "R$ 12,50 cada",
    "R$ 9,90 cada",
    "automaticamente a todas as unidades"
  ]) {
    assert.ok(page.includes(term), "Informação ausente na página: " + term);
  }
  assert.match(page, /"price": "14\.90"/);
});
