import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const catalog = JSON.parse(
  readFileSync(new URL("../data/produtos.json", import.meta.url), "utf8")
);
const products = Array.isArray(catalog.produtos) ? catalog.produtos : [];

test("todo produto físico do catálogo exige contagem de estoque", () => {
  const physicalProducts = products.filter(product =>
    String(product.categoria || "").trim().toLowerCase() !== "kits"
  );
  assert.ok(physicalProducts.length > 0, "O catálogo precisa ter produtos físicos para validar.");
  const missing = physicalProducts
    .filter(product => product.exigirControleEstoque !== true)
    .map(product => product.id + " — " + product.nome);
  assert.deepEqual(missing, [], "Produtos físicos sem exigirControleEstoque: true: " + missing.join("; "));
});
