import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const catalog = JSON.parse(readFileSync("data/produtos.json", "utf8"));
const products = new Map(catalog.produtos.map(product => [product.id, product]));

test("o catálogo mantém 47 produtos com descrição preenchida", () => {
  assert.equal(catalog.produtos.length, 47);
  for (const product of catalog.produtos) {
    assert.ok(product.descricao && product.descricao.trim().length > 0, "Descrição ausente: " + product.nome);
  }
});

test("as descrições enriquecidas preservam os atributos cadastrados dos sete produtos", () => {
  const checks = [
    [18, ["Vibrador Golfinho", "Preto", "tamanho P", "1 pilha AA"]],
    [30, ["Vipmix", "estrutura metálica", "acabamento cromado", "regulagem ajustável"]],
    [34, ["Body Veneno", "Pimenta Sexy", "Vermelho", "tamanho único"]],
    [35, ["Body Veneno", "Pimenta Sexy", "Branco", "tamanho único"]],
    [37, ["Conjunto Encanto", "Pimenta Sexy", "branca", "tamanho único"]],
    [38, ["Conjunto Laís", "Pimenta Sexy", "branca", "tamanho único"]],
    [45, ["Vipmix", "tecido", "Preta", "tiras para amarrar"]]
  ];

  for (const [id, terms] of checks) {
    const product = products.get(id);
    assert.ok(product, "Produto não encontrado: " + id);
    for (const term of terms) {
      assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
        "A descrição de " + product.nome + " precisa preservar: " + term);
    }
  }
});
