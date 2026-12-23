import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const productDirectory = path.join(root, "produtos");
const productFiles = readdirSync(productDirectory)
  .filter((file) => file.endsWith(".html"))
  .sort();

const publicNavigationFiles = [
  "catalogo/index.html",
  "cidades/sex-shop-agudos.html",
  "cidades/sex-shop-lencois-paulista.html",
  "cidades/sex-shop-pederneiras.html",
  "cidades/sex-shop-piratininga.html",
  "entregas/index.html",
  "atendimento.html",
  "faq.html",
  "educacao/duvidas-frequentes/index.html"
];

test("todas as páginas de produto usam o caminho atual do Catálogo", () => {
  assert.equal(productFiles.length, 66, "a quantidade de páginas deve acompanhar o catálogo atual");
  for (const file of productFiles) {
    const html = readFileSync(path.join(productDirectory, file), "utf8");
    assert.doesNotMatch(html, /loja\\.html/i, file + " ainda aponta para a rota antiga");
    assert.doesNotMatch(html, /<a\\b[^>]*>\\s*Sexshop\\s*<\\/a>/i, file + " ainda usa o rótulo antigo no breadcrumb");
  }
});

test("os atalhos públicos e regionais apontam diretamente para Catálogo", () => {
  for (const relativePath of publicNavigationFiles) {
    const html = readFileSync(path.join(root, relativePath), "utf8");
    assert.doesNotMatch(html, /loja\\.html/i, relativePath + " ainda usa a rota legada");
    assert.doesNotMatch(html, /<a\\b[^>]*>\\s*Loja\\s*<\\/a>/i, relativePath + " ainda exibe o rótulo Loja");
    assert.match(html, /catalogo\\//i, relativePath + " precisa manter um destino para o Catálogo");
  }
  const catalog = readFileSync(path.join(root, "catalogo/index.html"), "utf8");
  assert.match(catalog, /<a href="#catalogo">Catálogo<\\/a>/i);
});
