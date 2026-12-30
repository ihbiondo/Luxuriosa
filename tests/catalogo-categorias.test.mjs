import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const catalog = JSON.parse(read("data/produtos.json"));
const catalogScript = read("js/catalogo.js");
const applicationScript = read("js/app.js");
const sitemap = read("sitemap.xml");
const home = read("index.html");
const pagePaths = [
  "catalogo/index.html",
  "catalogo/gels-e-estimulantes/index.html",
  "catalogo/jogos-e-acessorios/index.html",
  "catalogo/kits/index.html",
  "catalogo/lingerie/index.html",
  "catalogo/vibradores-e-masturbadores/index.html",
  "catalogo/sado/index.html",
  "catalogo/perfumes-e-higiene/index.html"
];
const pages = pagePaths.map(read);

test("Perfumes e higiene tem rota própria, indexável e ligada ao filtro correto", () => {
  const products = catalog.produtos.filter(product =>
    ["Perfumes sensuais", "Higiene íntima"].includes(product.tipoProduto) ||
    ["Perfumes sensuais", "Higiene íntima"].includes(product.categoria)
  );
  assert.equal(products.length, 3);
  assert.match(catalogScript, /"\/catalogo\/perfumes-e-higiene": "Perfumes e higiene íntima"/);
  assert.match(pages.at(-1), /<title>Perfumes e higiene íntima em Bauru \| Luxuriosa<\/title>/);
  assert.match(pages.at(-1), /rel="canonical" href="https:\/\/luxuriosa\.com\.br\/catalogo\/perfumes-e-higiene\//);
  assert.match(pages.at(-1), /name="robots" content="index,follow"/);
  assert.match(pages.at(-1), /"@type":"CollectionPage"/);
  assert.match(sitemap, /https:\/\/luxuriosa\.com\.br\/catalogo\/perfumes-e-higiene\//);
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
  assert.match(catalogScript, /parametrosLoja\.get\("categoria"\)/);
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
  assert.ok(legacyShop.includes('"Perfumes e higiene íntima": "/catalogo/perfumes-e-higiene/"'));
  assert.doesNotMatch(sitemap, /https:\/\/luxuriosa\.com\.br\/loja(?:\.html|\/)/);
});

test("a antiga URL de lingerie encaminha para a categoria atual", () => {
  const legacyLingerie = read("loja/lingerie/index.html");
  assert.match(legacyLingerie, /rel="canonical" href="https:\/\/luxuriosa\.com\.br\/catalogo\/lingerie\//);
  assert.match(legacyLingerie, /http-equiv="refresh" content="0;url=\/catalogo\/lingerie\//);
  assert.match(legacyLingerie, /window\.location\.replace\("\/catalogo\/lingerie\//);
});


test("o catálogo reúne busca e ordenação com categorias recolhidas por padrão", () => {
  const catalogHome = pages[0];
  const panel = catalogHome.indexOf('<div class="catalog-filter-panel"');
  const search = catalogHome.indexOf('id="catalogSearchForm"');
  const sort = catalogHome.indexOf('id="catalogSort"');
  const toggle = catalogHome.indexOf('id="catalogFilterToggle"');
  const chips = catalogHome.indexOf('id="chips"');

  assert.ok(panel >= 0, "O painel unificado de filtros deve existir.");
  assert.ok(search > panel, "A busca deve fazer parte do painel unificado.");
  assert.ok(toggle > search, "O controle compacto de categorias deve ficar junto à busca.");
  assert.ok(sort > toggle, "A ordenação deve permanecer disponível no painel.");
  assert.ok(chips > sort, "As categorias filtráveis devem aparecer após a ordenação.");
  assert.match(catalogHome, /aria-expanded="false" aria-controls="chips"/);
  assert.match(catalogHome, /Categorias: Todas/);
  assert.match(catalogHome, /FILTRAR POR CATEGORIA/);
  assert.match(catalogHome, /aria-label="Categorias disponíveis"/);
  assert.match(catalogScript, /function renderizarFiltros\(\)/);
  assert.match(catalogScript, /function atualizarControleFiltrosCategoria\(\)/);
  assert.match(catalogScript, /function configurarControleFiltrosCategoria\(\)/);
  assert.match(catalogScript, /filtrosCategoriaAbertos = false/);
  assert.doesNotMatch(catalogScript, /configurarToggleFiltros|toggleCatalogFilters/);

  const css = read("css/ajustes.css");

  assert.match(css, /CATÁLOGO — CARDS MOBILE MAIS COMPACTOS/);
  assert.match(css, /\.shop-page #grid\.products > \.product \.product-body > \.product-detail-link/);
  assert.match(css, /width: fit-content/);
  assert.match(css, /-webkit-line-clamp: 3/);
  assert.match(css, /hyphens: none/);
  assert.match(css, /grid-template-columns:/);
  assert.match(css, /\.catalog-filter-options\s*\{[^}]*display:\s*none/s);
  assert.match(css, /\.shop-page #catalogo \.catalog-filter-panel \.catalog-filter-options\s*\{[^}]*display:\s*none !important/s);
  assert.match(css, /\.shop-page #catalogo \.catalog-filter-panel \.catalog-filter-options\.is-open\s*\{[^}]*display:\s*grid !important/s);
  assert.match(css, /CATÁLOGO — CORREÇÃO DEFINITIVA DO FILTRO MOBILE/);
});


test("páginas individuais seguem a sequência mobile: título, foto, preço e compra", () => {
  const detailScript = read("js/produto-detalhe.js");
  const detailCss = read("css/produto.css");
  const adjustmentsCss = read("css/ajustes.css");

  assert.match(detailCss, /MOBILE — PÁGINA DE PRODUTO EM COLUNA ÚNICA/);
  assert.match(adjustmentsCss, /\.product-detail-page \.product-detail-layout\.product-detail-layout\s*\{[^}]*display: grid !important;/s);
  assert.match(adjustmentsCss, /\.product-detail-page \.product-detail-layout \.product-detail-copy\s*\{[^}]*display: contents !important;/s);
  assert.match(adjustmentsCss, /\.product-detail-page \.product-detail-layout \.product-detail-copy > h1\s*\{[^}]*order: 2 !important;/s);
  assert.match(adjustmentsCss, /\.product-detail-page \.product-detail-layout \.product-detail-image\s*\{[^}]*order: 4 !important;/s);
  assert.match(adjustmentsCss, /\.product-detail-page \.product-detail-layout \.product-detail-copy > \.product-detail-price\s*\{[^}]*grid-column: 1 !important;/s);
  assert.match(adjustmentsCss, /\.product-detail-page \.product-detail-layout \.product-detail-copy > \.product-detail-actions\s*\{[^}]*grid-column: 2 !important;/s);
  assert.match(adjustmentsCss, /\.product-detail-page \.product-detail-layout \.product-detail-copy > \.product-detail-description\s*\{[^}]*order: 11 !important;/s);
  assert.match(detailCss, /\.product-detail-page \.product-detail-image > img[\s\S]*object-fit: contain !important/);
  assert.doesNotMatch(detailScript, /lux-product-mobile-buybar-height/);
});


test("miniaturas da página individual permitem rolagem horizontal no celular", () => {
  const detailCss = read("css/produto.css");
  assert.match(detailCss, /\.product-detail-page \.product-detail-gallery\s*\{[^}]*overflow-x: auto;/s);
  assert.match(detailCss, /\.product-detail-page \.product-detail-gallery\s*\{[^}]*-webkit-overflow-scrolling: touch;/s);
  assert.match(detailCss, /\.product-detail-page \.product-detail-gallery-thumb\s*\{[^}]*flex: 0 0 50px;/s);
});


test("páginas individuais oferecem imagem fullscreen com zoom para fotos horizontais", () => {
  const detailScript = read("js/produto-detalhe.js");
  const detailCss = read("css/produto.css");
  assert.match(detailScript, /function criarVisualizadorImagem/);
  assert.match(detailScript, /aria-modal/);
  assert.match(detailScript, /naturalWidth > imagem\.naturalHeight/);
  assert.match(detailCss, /\.lux-product-image-viewer\s*\{[^}]*position: fixed;[^}]*inset: 0;/s);
  assert.match(detailCss, /\.lux-product-image-viewer-image\s*\{[^}]*touch-action: none;/s);
  assert.match(detailCss, /\.lux-product-image-viewer\[data-orientation="portrait"\] \.lux-product-image-viewer-image\s*\{[^}]*max-height: 80dvh;/s);
  assert.match(detailScript, /data-zoom-in/);
  assert.match(detailScript, /pointermove/);
  assert.match(detailScript, /dblclick/);
});


test("páginas de produto colocam a compra logo após o preço no mobile", () => {
  const css = read("css/ajustes.css");
  assert.match(css, /PRODUTO — RESUMO E COMPRA ANTES DO TEXTO LONGO NO MOBILE/);
  assert.ok(css.includes(".product-detail-copy > .product-detail-price { order: 4; }"));
  assert.ok(css.includes(".product-detail-copy > .product-detail-actions { order: 5; }"));
  assert.ok(css.includes(".product-detail-copy > .product-detail-description { order: 10; }"));
});

test("cards identificam corretamente os estados de disponibilidade", () => {
  const css = read("css/ajustes.css");
  assert.match(catalogScript, /function obterEstadoDisponibilidade\(produto\)/);
  assert.match(catalogScript, /card\.dataset\.availabilityState = estadoDisponibilidade/);
  assert.match(catalogScript, /badge pre-sale/);
  assert.match(catalogScript, /badge inquiry/);
  assert.match(catalogScript, /podeAdicionarAoCarrinho = estadoDisponibilidade === "disponivel"/);
  assert.match(catalogScript, /product-state-button--/);
  assert.match(catalogScript, /obterEstadoDisponibilidade\(produto\) !== "disponivel"/);
  assert.ok(catalogScript.includes('if (estadoDisponibilidade === "sob-consulta" || estadoDisponibilidade === "pre-venda")'));
  assert.match(css, /CATÁLOGO — ESTADOS CLAROS DE DISPONIBILIDADE/);
  assert.match(css, /product-state-button--esgotado/);
  assert.match(css, /product-state-button--pre-venda/);
  assert.match(css, /product-state-button--sob-consulta/);
});


test("o filtro de lingerie usa a ordem de tamanhos definida pela Luxuriosa", () => {
  const match = catalogScript.match(/var ORDEM_TAMANHOS = \[([^\]]+)\];/);
  assert.ok(match, "A ordem central de tamanhos deve existir.");
  assert.deepEqual(JSON.parse("[" + match[1] + "]"), ["P", "M", "U", "G", "GG", "G1"]);

  const lingeriePage = read("catalogo/lingerie/index.html");
  const select = lingeriePage.match(/<select id="catalogSizeFilter"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(select, "A página de lingerie deve apresentar o filtro de tamanhos.");
  const options = [...select[1].matchAll(/<option value="([^"]+)"/g)].map(item => item[1]);
  assert.deepEqual(options, ["Todos", "P", "M", "U", "G", "GG", "G1"]);

  assert.match(catalogScript, /tamanhosProduto\.indexOf\("U"\) !== -1 &&\s*\["P", "M", "G"\]\.indexOf\(tamanho\) !== -1/);
  assert.match(lingeriePage, /U = tamanho único, veste do P ao G/);
});


test("itens sem estoque ficam ocultos em filtros, destaques e coleções fixas", () => {
  const outOfStock = catalog.produtos.filter(product => product.esgotado === true);
  assert.deepEqual(outOfStock.map(product => product.id).sort((a, b) => a - b), [14, 15, 21, 25, 26]);

  assert.match(catalogScript, /if \(!produto \|\| obterEstadoDisponibilidade\(produto\) === "esgotado"\) return false;/);
  assert.match(catalogScript, /return produto\[propriedade\] === true &&\s*obterEstadoDisponibilidade\(produto\) !== "esgotado";/);
  assert.match(catalogScript, /\.filter\(Boolean\)\.filter\(function \(produto\) \{\s*return obterEstadoDisponibilidade\(produto\) !== "esgotado";/);
});

test("Tarada usa o mesmo enquadramento fechado de Amor e Tesão; Morango segue a apresentação do Xana Loka", () => {
  const tarada = catalog.produtos.find(product => product.id === 55);
  const morango = catalog.produtos.find(product => product.id === 50);
  const morangoPage = read("produtos/50-gel-deslizante-beijavel-morango-25g.html");

  assert.ok(tarada, "O produto Tarada deve existir no catálogo.");
  assert.ok(morango, "O Gel Morango deve existir no catálogo.");
  assert.match(catalogScript, /\[41, 42, 43, 44, 55\]\.indexOf\(Number\(produto\.id\)\)/);
  assert.match(catalogScript, /var fotoVerticalSemCorte = \[62, 63, 64, 65, 66, 67, 68\]/);

  assert.equal(morango.imagem, morango.imagens[0], "A capa deve ser a primeira imagem da galeria.");
  assert.match(morangoPage, /og:image/);
  assert.match(morangoPage, /twitter:image/);
  assert.match(morangoPage, /gel-comestível-morango-25g-1\.jpg/);
});


test("a categoria Sado reúne os acessórios relacionados sem alterar preços e estoque", () => {
  const expected = new Map([[30, 49.9], [45, 29.9], [47, 9.9], [48, 39.9], [49, 139.9]]);
  const sadoProducts = catalog.produtos.filter(product => product.categoria === "Sado");
  assert.deepEqual(sadoProducts.map(product => Number(product.id)).sort((a, b) => a - b), [...expected.keys()]);

  for (const [id, price] of expected) {
    const product = catalog.produtos.find(item => Number(item.id) === id);
    assert.equal(product.tipoProduto, "Sado");
    assert.equal(product.preco, price);
    const page = read(product.pagina);
    assert.match(page, /"category": "Sado"/);
    assert.match(page, /<span class="tag">Sado<\/span>/);
  }

  const kitSado = catalog.produtos.find(product => Number(product.id) === 49);
  assert.equal(kitSado.subcategoria, "Kit Sado");
  assert.equal(kitSado.modeloEstoque, "proprio");
  assert.equal(kitSado.exigirControleEstoque, true);

  const sadoPage = read("catalogo/sado/index.html");
  assert.match(sadoPage, /<title>Sado em Bauru \| Acessórios e kits — Luxuriosa<\/title>/);
  assert.match(sadoPage, /rel="canonical" href="https:\/\/luxuriosa\.com\.br\/catalogo\/sado\//);
  assert.match(sadoPage, /name="robots" content="index,follow"/);
  assert.match(catalogScript, /"\/catalogo\/sado": "Sado"/);
  assert.match(sitemap, /https:\/\/luxuriosa\.com\.br\/catalogo\/sado\//);
  assert.match(home, /href="\/catalogo\/sado\//);
});

test("filtros de características classificam corretamente os estimuladores", () => {
  const product = id => catalog.produtos.find(item => Number(item.id) === id);
  assert.ok(product(17).tags.includes("golfinho"));
  assert.ok(product(18).tags.includes("golfinho"));
  assert.equal(product(17).tags.includes("ponto-g"), false);
  assert.equal(product(18).tags.includes("ponto-g"), false);
  assert.ok(product(68).tags.includes("ponto-g"));
  assert.ok(product(4).tags.includes("para-casal"));
  for (const id of [66, 67]) {
    assert.ok(product(id).tags.includes("para-casal"));
    assert.ok(product(id).tags.includes("controle-por-aplicativo"));
    assert.ok(product(id).tags.includes("baleia-para-casal"));
  }
});


test("nomes de categorias ficam claros na homepage, no menu e preservam as rotas públicas", () => {
  assert.ok(catalogScript.includes('"Géis, lubrificantes e estimulantes"'));
  assert.ok(catalogScript.includes('"Jogos eróticos"'));
  assert.ok(catalogScript.includes('"Perfumes e higiene íntima"'));
  assert.match(catalogScript, /"Géis e estimulantes": "Géis, lubrificantes e estimulantes"/);
  assert.match(catalogScript, /"Jogos e acessórios": "Jogos eróticos"/);
  assert.match(catalogScript, /"Perfumes e higiene": "Perfumes e higiene íntima"/);

  for (const label of [
    "Géis, lubrificantes e estimulantes",
    "Jogos eróticos",
    "Perfumes e higiene íntima"
  ]) {
    assert.ok(home.includes("<b>" + label + "</b>"), "A homepage deve exibir " + label + ".");
    assert.ok(applicationScript.includes(">" + label + "</a>"),
      "O menu global deve exibir " + label + ".");
  }

  assert.ok(home.includes('href="/catalogo/sado/"') && home.includes("<b>Sado</b>"),
    "A homepage deve ter um atalho próprio para Sado.");
  assert.ok(applicationScript.includes('<a href="/catalogo/sado/">Sado</a>'),
    "O menu global deve oferecer a categoria Sado.");
  assert.ok(applicationScript.includes('<a href="/catalogo/lingerie/"') &&
    applicationScript.includes(">Lingerie</a>"),
    "O menu global deve manter a categoria Lingerie.");
  assert.doesNotMatch(applicationScript, /Géis e estimulantes<\/a>|Jogos e acessórios<\/a>|Perfumes e higiene<\/a>/,
    "O menu global não deve manter os rótulos antigos.");
});

test("filtros de vibradores distinguem características e tipos de produto", () => {
  const idsFor = value => {
    const optionMatch = catalogScript.match(new RegExp('value: "' + value + '"[^}]*}'));
    assert.ok(optionMatch, "Filtro " + value + " deve existir.");
    return catalog.produtos.filter(product => {
      const tags = product.tags || [];
      if (value === "golfinho" || value === "ponto-g" || value === "para-casal" ||
          value === "controle-por-aplicativo" || value === "baleia-para-casal" ||
          value === "estimulo-clitoriano") return tags.includes(value);
      const typeMap = {
        "tipo-aneis-penianos": "Anéis penianos",
        "tipo-plugs-anais": "Plugs anais",
        "tipo-proteses": "Próteses",
        "tipo-masturbadores": "Masturbadores"
      };
      return product.tipoProduto === typeMap[value];
    }).map(product => Number(product.id));
  };
  assert.deepEqual(idsFor("golfinho"), [17, 18]);
  assert.deepEqual(idsFor("ponto-g"), [68]);
  assert.deepEqual(idsFor("para-casal"), [4, 66, 67]);
  assert.deepEqual(idsFor("controle-por-aplicativo"), [66, 67]);
  assert.deepEqual(idsFor("tipo-aneis-penianos"), [4, 5]);
  assert.deepEqual(idsFor("tipo-plugs-anais"), [19, 20, 62, 63, 64]);
  assert.deepEqual(idsFor("tipo-proteses"), [9]);
  assert.deepEqual(idsFor("tipo-masturbadores"), [8]);
  assert.deepEqual(idsFor("estimulo-clitoriano"), [65]);
});

test("filtros de lingerie agrupam bodies, conjuntos e calcinhas sem conflitar com tamanho", () => {
  const lingeriePage = read("catalogo/lingerie/index.html");
  const lingerie = catalog.produtos.filter(product => product.categoria === "Lingerie");
  assert.equal(lingerie.filter(product => product.subcategoria === "Body").length, 5);
  assert.equal(lingerie.filter(product => ["Conjunto", "Conjunto Cropped"].includes(product.subcategoria)).length, 11);
  assert.equal(lingerie.filter(product => product.subcategoria === "Calcinha").length, 6);
  assert.match(catalogScript, /FILTROS_MODELOS_LINGERIE/);
  assert.match(catalogScript, /"Filtrar por modelo"/);
  assert.match(lingeriePage, /id="catalogAttributeFilters"/);
  assert.match(lingeriePage, /id="catalogSizeFilterWrap"/);
});


test("filtros de géis separam lubrificantes, sachês, estimulantes e dessensibilizantes", () => {
  const gelsPage = read("catalogo/gels-e-estimulantes/index.html");
  const idsFor = tag => catalog.produtos.filter(product => (product.tags || []).includes(tag)).map(product => Number(product.id));
  assert.deepEqual(idsFor("gel-e-creme"), [7]);
  assert.deepEqual(idsFor("lubrificante"), [50, 52, 53]);
  assert.deepEqual(idsFor("sache-lubrificante"), [52, 53]);
  assert.deepEqual(idsFor("estimulante"), [11, 12, 13]);
  assert.deepEqual(idsFor("dessensibilizante"), [51]);
  assert.match(catalogScript, /FILTROS_CARACTERISTICAS_GELS/);
  assert.match(gelsPage, /id="catalogAttributeFilters"/);
});
