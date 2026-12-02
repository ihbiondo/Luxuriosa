import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const measurement = readFileSync("js/consentimento.js", "utf8");
const catalog = readFileSync("js/catalogo.js", "utf8");
const cart = readFileSync("js/carrinho.js", "utf8");
const checkout = readFileSync("js/clientes.js", "utf8");
const productDetail = readFileSync("js/produto-detalhe.js", "utf8");

test("eventos de interesse do GA4 não enviam nomes, IDs, categorias ou termos", () => {
  for (const event of ["product_detail_view", "catalog_search", "cart_opened", "checkout_started"]) {
    assert.ok(
      [catalog, cart].some(source =>
        source.includes('LuxuriosaMedicao.registrar("' + event + '")')
      ),
      "Evento ausente: " + event
    );
  }

  assert.match(measurement, /if \(!consent \|\| !consent\.analytics \|\|/);
  assert.match(measurement, /var permitidos = \["method", "step", "quantity"\]/);
  assert.match(measurement, /page_type: contexto\.type/);
  assert.doesNotMatch(catalog, /LuxuriosaMedicao\.registrar\("catalog_search",\s*\{/);
  assert.doesNotMatch(catalog, /LuxuriosaMedicao\.registrar\("product_detail_view",\s*\{/);
  assert.doesNotMatch(productDetail, /LuxuriosaMedicao\.registrar\("product_detail_view",\s*\{/);
  assert.doesNotMatch(cart, /LuxuriosaMedicao\.registrar\("(?:cart_opened|checkout_started)",\s*\{/);
});

test("a etapa de compra distingue clique no WhatsApp de venda confirmada", () => {
  assert.match(cart, /LuxuriosaMedicao\.registrar\("checkout_started"\)/);
  assert.match(cart, /LuxuriosaMedicao\.registrar\("cart_item_added", \{ quantity: quantidade \}\)/);
  assert.doesNotMatch(cart, /LuxuriosaMedicao\.registrar\("add_to_cart"/);
  assert.match(checkout, /LuxuriosaMedicao\.registrar\("checkout_review"/);
  assert.match(checkout, /LuxuriosaMedicao\.registrar\("checkout_whatsapp"/);
  assert.doesNotMatch(
    [catalog, cart, checkout].join("\n"),
    /LuxuriosaMedicao\.registrar\(["']purchase["']/
  );
});

test("pesquisa e visualização só são medidas com consentimento analítico", () => {
  assert.match(measurement, /if \(!consent \|\| !consent\.analytics \|\|/);
  assert.match(catalog, /String\(campo\.value \|\| ""\)\.trim\(\)/);
  assert.match(catalog, /window\.LuxuriosaMedicao\.registrar\("catalog_search"\)/);
  assert.match(catalog, /window\.LuxuriosaMedicao\.registrar\("product_detail_view"\)/);
  assert.match(productDetail, /window\.LuxuriosaMedicao\.registrar\("product_detail_view"\)/);
});
