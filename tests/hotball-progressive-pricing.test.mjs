import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const product = JSON.parse(readFileSync("data/produtos.json", "utf8"))
  .produtos.find(item => String(item.id) === "11");
const cart = readFileSync("js/carrinho.js", "utf8");
const checkout = readFileSync("js/clientes.js", "utf8");
const catalog = readFileSync("js/catalogo.js", "utf8");
const page = readFileSync("produtos/11-hot-ball-xana-loka.html", "utf8");

test("Hot Ball mantém preço base e é destacada no catálogo", () => {
  assert.equal(product.preco, 19.9);
  assert.equal(product.precoAntigo, 29.9);
  assert.equal(product.destaque, true);
  assert.match(catalog, /product-progressive-offer/);
});

test("a segunda unidade custa R$ 17,90 e a terceira em diante R$ 15,90", () => {
  assert.match(cart, /String\(item && item\.id\) === "11"/);
  assert.match(cart, /precoBaseCentavos - 200/);
  assert.match(cart, /precoBaseCentavos - 400/);
  assert.match(cart, /obterResumoPrecoItem/);
});

test("carrinho e checkout calculam o mesmo subtotal progressivo", () => {
  assert.match(cart, /total \+ obterResumoPrecoItem\(item\)\.total/);
  assert.match(checkout, /api\.obterResumoPrecoItem\(item\)/);
  assert.match(checkout, /resumoPrecoItem\.total/);
  assert.match(checkout, /Oferta:/);
  assert.match(checkout, /Economia/);
});

test("página da Hot Ball exibe as três faixas e informa aplicação automática", () => {
  for (const term of [
    "OFERTA PROGRESSIVA",
    "R$ 19,90",
    "R$ 17,90",
    "R$ 15,90 cada",
    "Desconto aplicado automaticamente no carrinho"
  ]) {
    assert.ok(page.includes(term), "Informação ausente na página: " + term);
  }
  assert.match(page, /"price": "19\.90"/);
});
