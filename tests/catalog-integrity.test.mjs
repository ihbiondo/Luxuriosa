import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(readFileSync(path.join(root, "data/produtos.json"), "utf8"));
const products = Array.isArray(catalog.produtos) ? catalog.produtos : [];

function safeCatalogPath(value, label, productId) {
  assert.equal(typeof value, "string", label + " ausente no produto " + productId);
  const resolved = path.resolve(root, value);
  const relative = path.relative(root, resolved);
  assert.ok(relative && !relative.startsWith("..") && !path.isAbsolute(relative),
    label + " fora do repositório no produto " + productId);
  return resolved;
}

test("IDs, nomes e preços do catálogo são válidos e não duplicados", () => {
  assert.ok(products.length > 0, "O catálogo público não pode ficar vazio.");
  const ids = new Set();

  for (const product of products) {
    const id = String(product?.id ?? "").trim();
    assert.match(id, /^\d+$/, "ID inválido no catálogo.");
    assert.ok(!ids.has(id), "ID duplicado no catálogo: " + id);
    ids.add(id);
    assert.ok(typeof product.nome === "string" && product.nome.trim(),
      "Nome ausente no produto " + id);
    assert.ok(typeof product.marca === "string" && product.marca.trim(),
      "Marca ausente no produto " + id);
    assert.ok(typeof product.categoria === "string" && product.categoria.trim(),
      "Categoria ausente no produto " + id);
    assert.ok(Number.isFinite(Number(product.preco)) && Number(product.preco) > 0,
      "Preço inválido no produto " + id);
    assert.ok(typeof product.descricao === "string" && product.descricao.trim(),
      "Descrição ausente no produto " + id);
  }
});

test("cada produto aponta para uma página própria que corresponde ao seu ID", () => {
  for (const product of products) {
    const id = String(product.id);
    const pagePath = String(product.pagina || "");
    assert.ok(pagePath.startsWith("produtos/") && pagePath.endsWith(".html"),
      "Página individual inválida no produto " + id);
    const absolutePage = safeCatalogPath(pagePath, "Página", id);
    assert.ok(existsSync(absolutePage), "Página ausente no produto " + id + ": " + pagePath);

    const html = readFileSync(absolutePage, "utf8");
    assert.ok(html.includes('data-product-id="' + id + '"'),
      "Botão de compra aponta para outro ID ou está ausente na página " + pagePath);
    assert.ok(html.includes('rel="canonical" href="https://luxuriosa.com.br/' + pagePath + '"'),
      "Canonical divergente na página " + pagePath);
  }
});

test("a imagem principal de cada produto existe e está ligada à página individual", () => {
  for (const product of products) {
    const id = String(product.id);
    const image = String(product.imagem || "");
    assert.ok(image, "Imagem principal ausente no produto " + id);

    if (/^https?:\/\//i.test(image)) continue;

    const absoluteImage = safeCatalogPath(image, "Imagem", id);
    assert.ok(existsSync(absoluteImage), "Arquivo de imagem ausente no produto " + id + ": " + image);

    const html = readFileSync(safeCatalogPath(product.pagina, "Página", id), "utf8");
    assert.ok(html.includes("../" + image) || html.includes(image),
      "A página individual não aponta para a imagem definida no catálogo do produto " + id);
  }
});

test("kits declaram modelo de estoque e todo SKU próprio exige contagem ativa", () => {
  const kits = products.filter(product =>
    String(product.categoria || "").trim().toLowerCase() === "kits"
  );
  assert.ok(kits.length > 0);
  assert.deepEqual(
    kits.filter(product => !["proprio", "composicao"].includes(product.modeloEstoque)).map(product => String(product.id)),
    [],
    "Todo produto da categoria Kits precisa declarar modeloEstoque."
  );
  const invalidCompositions = products.filter(product =>
    product.modeloEstoque === "composicao" &&
    String(product.categoria || "").trim().toLowerCase() !== "kits"
  );
  assert.deepEqual(invalidCompositions.map(product => String(product.id)), []);

  const physicalProducts = products.filter(product => product.modeloEstoque !== "composicao");
  assert.ok(physicalProducts.length > 0);
  const missing = physicalProducts
    .filter(product => product.exigirControleEstoque !== true)
    .map(product => String(product.id) + " — " + product.nome);
  assert.deepEqual(missing, [], "Produtos com estoque próprio sem exigirControleEstoque: true: " + missing.join("; "));
});
