import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const content = JSON.parse(readFileSync("digital/content.json", "utf8"));
const html = readFileSync("digital/index.html", "utf8");
const routeHtml = readFileSync("digital/kama-sutra/index.html", "utf8");
const css = readFileSync("digital/digital.css", "utf8");
const js = readFileSync("digital/digital.js", "utf8");
const migration = readFileSync("supabase/migrations/20261223011839_create_kama_sutra_card_contents.sql", "utf8");

test("a coleção pública contém as 48 capas da edição", () => {
  assert.equal(content.cards.length, 48);
  assert.deepEqual(
    content.cards.map(card => card.id),
    Array.from({ length: 48 }, (_, index) => "KS-" + String(index + 1).padStart(3, "0"))
  );
});

test("a distribuição cobre todas as configurações de participantes", () => {
  const counts = Object.fromEntries(
    Object.entries(content.cards.reduce((acc, card) => {
      acc[card.category] = (acc[card.category] || 0) + 1;
      return acc;
    }, {})).sort(([a], [b]) => a.localeCompare(b))
  );
  assert.deepEqual(counts, {
    duplas: 14,
    "grupo-de-sete": 3,
    individual: 8,
    quartetos: 6,
    quintetos: 5,
    sextetos: 4,
    trios: 8
  });
});

test("o JSON público não contém os textos completos dos versos", () => {
  const privateFields = ["intention", "preparation", "experience", "adaptation", "care", "reflection"];
  for (const card of content.cards) {
    assert.ok(card.title && card.summary && card.subtitle, card.id + ": capa pública incompleta");
    for (const field of privateFields) {
      assert.equal(Object.hasOwn(card, field), false, card.id + ": conteúdo reservado exposto em " + field);
    }
  }
});

test("a tela oferece cartas frente e verso, favoritos e progresso", () => {
  for (const id of ["cardFace", "flipCard", "dialogFavorite", "markComplete", "progressNote"]) {
    assert.ok(html.includes('id="' + id + '"'), "Controle não encontrado: " + id);
  }
  assert.ok(html.includes('digital.js?v=6-kama-sculpture'));
  assert.ok(css.includes(".digital-card-face[data-side=\"back\"]"));
  assert.ok(js.includes("function renderCardFace"));
  assert.ok(js.includes("async function markComplete"));
});

test("o verso completo depende de autorização digital e consulta a tabela protegida", () => {
  assert.ok(js.includes('rpc("has_digital_access",{p_product_code:PRODUCT_CODE})'));
  assert.ok(js.includes('.from("digital_card_contents")'));
  assert.ok(js.includes('if(!session||!hasDigitalAccess||!id)return'));
  assert.ok(migration.includes("alter table public.digital_card_contents enable row level security"));
  assert.ok(migration.includes("grant select on table public.digital_card_contents to authenticated"));
  assert.ok(migration.includes("public.has_digital_access(product_code)"));
  assert.ok(migration.includes("revoke all on table public.digital_card_contents from public, anon, authenticated"));
});

test("a coleção conserva a barreira de 18 anos e a navegação do portal", () => {
  assert.ok(html.includes('name="robots" content="noindex,nofollow"'));
  assert.ok(html.includes('id="ageGate"'));
  assert.ok(html.includes('href="/portal/"'));
});

test("as 48 cartas geram arte escultural SVG na quantidade correta de participantes", () => {
  const start = js.indexOf("function artMarkup(");
  const end = js.indexOf("\nasync function loadAccount()", start);
  assert.ok(start >= 0 && end > start, "Gerador de ilustrações não encontrado");

  const artMarkup = new Function(js.slice(start, end) + "; return artMarkup;")();
  for (const card of content.cards) {
    const svg = artMarkup(card.participants, card.id, "test");
    const figures = svg.match(/class="sculpture-figure/g) || [];
    assert.equal(figures.length, card.participants, card.id + ": quantidade de figuras incorreta");
    assert.match(svg, /não explícita/, card.id + ": descrição acessível da ilustração ausente");

    const gradientIds = [...svg.matchAll(/id="(clay-[^"]+)"/g)].map(match => match[1]);
    const gradientRefs = [...svg.matchAll(/url\(#(clay-[^)]+)\)/g)].map(match => match[1]);
    assert.equal(new Set(gradientIds).size, gradientIds.length, card.id + ": IDs SVG duplicados");
    assert.ok(gradientRefs.every(ref => gradientIds.includes(ref)), card.id + ": gradiente SVG sem definição");
  }
});

test("a página Kama Sutra usa a identidade escura e vermelha de Experiências", () => {
  assert.ok(routeHtml.includes('class="kama-red-theme"'));
  assert.ok(routeHtml.includes("digital.css?v=20261225-acessos-v1"));
  assert.ok(routeHtml.includes("digital.js?v=6-kama-sculpture"));
  assert.ok(css.includes(".kama-red-theme .editorial-figure-art"));
  assert.ok(css.includes("#B83A49"));
  assert.ok(css.includes("#E8754F"));
  assert.ok(css.includes("#E5A45F"));
});
