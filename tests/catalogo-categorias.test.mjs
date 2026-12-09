import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const catalog = JSON.parse(read("data/produtos.json"));
const catalogScript = read("js/catalogo.js");
const sitemap = read("sitemap.xml");
const home = read("index.html");
const pagePaths = [
  "catalogo/index.html",
  "catalogo/gels-e-estimulantes/index.html",
  "catalogo/jogos-e-acessorios/index.html",
  "catalogo/kits/index.html",
  "catalogo/lingerie/index.html",
  "catalogo/vibradores-e-masturbadores/index.html",
  "catalogo/perfumes-e-higiene/index.html"
];
const pages = pagePaths.map(read);

test("Perfumes e higiene tem rota própria, indexável e ligada ao filtro correto", () => {
  const products = catalog.produtos.filter(product =>
    ["Perfumes sensuais", "Higiene íntima"].includes(product.tipoProduto) ||
    ["Perfumes sensuais", "Higiene íntima"].includes(product.categoria)
  );
  assert.equal(products.length, 3);
  assert.match(catalogScript, /"\/catalogo\/perfumes-e-higiene": "Perfumes e higiene"/);
  assert.match(pages.at(-1), /<title>Perfumes e higiene íntima em Bauru \| Luxuriosa<\/title>/);
  assert.match(pages.at(-1), /rel="canonical" href="https:\/\/luxuriosa\.com\.br\/catalogo\/perfumes-e-higiene\//);
  assert.match(pages.at(-1), /name="robots" content="index,follow"/);
  assert.match(pages.at(-1), /"@type":"CollectionPage"/);
  assert.match(sitemap, /https:\/\/luxuriosa\.com\.br\/catalogo\/perfumes-e-higiene\//);
  assert.match(pages[0], /href="\/catalogo\/perfumes-e-higiene\/">Perfumes e higiene/);
});

test("páginas comerciais do catálogo não exibem convites antigos do Clube", () => {
  for (const page of pages) {
    assert.doesNotMatch(page, /Clube de Vantagens|membros do Clube|benefício de frete do Clube|cartClubInfo|cartClubJoinLink/i);
    assert.doesNotMatch(page, /href=["'][^"']*clube(?:\.html|\/)/i);
    assert.doesNotMatch(page, /js\/clube-precos\.js/);
  }
  assert.match(pages[0], /class="cart-fulfillment-preview"/);
  assert.match(pages[0], /Retirada agendada/);
  assert.doesNotMatch(pages[0], /id="cartFulfillmentMethod"/);
  assert.match(pages[0], /id="customerFulfillmentMode"/);
});

test("a categoria de óleos continua acessível pelo filtro, sem criar página isolada de produto único", () => {
  assert.match(catalogScript, /"Óleos para massagem": \["Óleos para massagem"\]/);
  assert.match(pages[0], /categoria=%C3%93leos%20para%20massagem/);
  assert.equal(catalog.produtos.filter(product =>
    product.categoria === "Óleos para massagem" || product.tipoProduto === "Óleos para massagem"
  ).length, 1);
});



test("atalhos da página inicial levam à página SEO de perfumes e higiene", () => {
  assert.equal(home.split('href="/catalogo/perfumes-e-higiene/').length - 1, 2);
});


test("a navegação de lingerie usa a página de categoria canônica", () => {
  assert.match(home, /<span>Catálogo<\/span>/);
  assert.match(home, /href="\/catalogo\/lingerie\/">Lingerie/);
  assert.doesNotMatch(home, /href="\/catalogo\/\?categoria=Lingerie"/);
  for (const page of pages) {
    assert.doesNotMatch(page, /href="\/catalogo\/\?categoria=Lingerie"/);
  }
});

test("a rota antiga da loja encaminha para o catálogo e preserva categorias conhecidas", () => {
  const legacyShop = read("loja.html");
  assert.match(legacyShop, /rel="canonical" href="https:\/\/luxuriosa\.com\.br\/catalogo\//);
  assert.match(legacyShop, /new URLSearchParams\(window\.location\.search\)/);
  assert.match(legacyShop, /var target = new URL\(destination, window\.location\.origin\)/);
  assert.match(legacyShop, /window\.location\.replace\(target\.pathname \+ target\.search \+ window\.location\.hash\)/);
  assert.match(legacyShop, /"abrirCarrinho", "utm_source", "utm_medium", "utm_campaign"/);
  assert.match(legacyShop, /value\.slice\(0, 200\)/);
  assert.ok(legacyShop.includes('"Lingerie": "/catalogo/lingerie/"'));
  assert.ok(legacyShop.includes('"Kits": "/catalogo/kits/"'));
  assert.ok(legacyShop.includes('"Perfumes e higiene": "/catalogo/perfumes-e-higiene/"'));
  assert.doesNotMatch(sitemap, /https:\/\/luxuriosa\.com\.br\/loja(?:\.html|\/)/);
});

test("a antiga URL de lingerie encaminha para a categoria atual", () => {
  const legacyLingerie = read("loja/lingerie/index.html");
  assert.match(legacyLingerie, /rel="canonical" href="https:\/\/luxuriosa\.com\.br\/catalogo\/lingerie\//);
  assert.match(legacyLingerie, /http-equiv="refresh" content="0;url=\/catalogo\/lingerie\//);
  assert.match(legacyLingerie, /window\.location\.replace\("\/catalogo\/lingerie\//);
});


test("o hub do catálogo oferece links HTML rastreáveis para as seis páginas de categoria", () => {
  const catalogHome = pages[0];
  const start = catalogHome.indexOf('<nav class="catalog-category-directory"');
  const end = catalogHome.indexOf("</nav>", start);
  const directory = start >= 0 && end >= 0 ? catalogHome.slice(start, end + 6) : "";
  assert.ok(directory, "O diretório de categorias deve existir no HTML inicial, sem depender do JavaScript.");
  const routes = [
    ["/catalogo/lingerie/", "Lingerie"],
    ["/catalogo/kits/", "Kits"],
    ["/catalogo/vibradores-e-masturbadores/", "Vibradores e masturbadores"],
    ["/catalogo/gels-e-estimulantes/", "Géis e estimulantes"],
    ["/catalogo/jogos-e-acessorios/", "Jogos e acessórios"],
    ["/catalogo/perfumes-e-higiene/", "Perfumes e higiene"]
  ];
  for (const [route, label] of routes) {
    assert.ok(directory.includes('href="' + route + '">' + label + '</a>'),
      "Link de categoria ausente no diretório: " + label);
  }
  assert.ok(read("css/ajustes.css").includes(".shop-page .catalog-category-directory"));
});
