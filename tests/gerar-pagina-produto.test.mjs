import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createProductPage,
  renderDescription,
  renderProductPage,
  validateProduct
} from "../scripts/gerar-pagina-produto.mjs";

const currentCatalog = JSON.parse(
  readFileSync(new URL("../data/produtos.json", import.meta.url), "utf8")
);

test("o gerador consegue renderizar todos os produtos atuais sem sobrescrevê-los", () => {
  assert.equal(currentCatalog.produtos.length, 66);
  for (const product of currentCatalog.produtos) {
    const html = renderProductPage(product);
    assert.ok(html.includes('data-product-id="' + product.id + '"'));
    assert.ok(html.includes('rel="canonical" href="https://luxuriosa.com.br/' + product.pagina + '"'));
    assert.ok(html.includes('src="../' + product.imagem + '"'));
  }
});


const sample = {
  id: 9001,
  nome: "Produto de Teste",
  categoria: "Acessórios",
  subcategoria: "Acessórios",
  marca: "Marca de Teste",
  preco: 29.9,
  precoAntigo: 39.9,
  descricao: "**Produto de Teste**\n\nDescrição com informação conferida.\n\n- Primeiro detalhe\n- Segundo detalhe",
  tamanhos: "U",
  imagem: "img/produtos/teste.jpg",
  novo: true,
  destaque: false,
  esgotado: true,
  maisVendido: false,
  tipoProduto: "Acessórios",
  pagina: "produtos/9001-produto-de-teste.html",
  exigirControleEstoque: true
};

test("gera página com dados de SEO, produto, preço e botão ligado ao mesmo ID", () => {
  const html = renderProductPage(sample);
  assert.match(html, /<title>Produto de Teste \| Luxuriosa<\/title>/);
  assert.match(html, /rel="canonical" href="https:\/\/luxuriosa\.com\.br\/produtos\/9001-produto-de-teste\.html"/);
  assert.match(html, /"sku": "LX-9001"/);
  assert.match(html, /"price": "29\.90"/);
  assert.match(html, /"availability": "https:\/\/schema\.org\/OutOfStock"/);
  assert.match(html, /data-product-id="9001"/);
  assert.match(html, /Tamanho \/ apresentação: <strong>U<\/strong>/);
  assert.match(html, /R\$\s+29,90/);
  assert.match(html, /R\$\s+39,90/);
  assert.match(html, /<strong>Produto de Teste<\/strong>/);
  assert.match(html, /<li>Primeiro detalhe<\/li>/);
  assert.match(html, /src="\.\.\/img\/produtos\/teste\.jpg"/);
  assert.match(html, /produto-detalhe\.js/);
  assert.match(html, /carrinho\.js\?v=20261209-cart-fulfillment-choice-v1/);
  assert.match(html, /\/catalogo\//);
});

test("escapa conteúdo fornecido no cadastro e não injeta HTML", () => {
  const unsafe = { ...sample, nome: '<script>alert("x")</script>', descricao: '<img src=x onerror=alert(1)>' };
  const html = renderProductPage(unsafe);
  assert.ok(html.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
  assert.ok(html.includes("\\u003c/script\\u003e"), "JSON-LD deve escapar fechamento de script.");
});

test("exige modelo explícito para kits e estoque ativo para kits prontos", () => {
  assert.throws(
    () => validateProduct({ ...sample, exigirControleEstoque: false }),
    /precisa de exigirControleEstoque/
  );
  assert.throws(
    () => validateProduct({ ...sample, categoria: "Kits", modeloEstoque: undefined, exigirControleEstoque: undefined }),
    /precisa definir modeloEstoque/
  );
  assert.doesNotThrow(() => validateProduct({
    ...sample, categoria: "Kits", modeloEstoque: "composicao", exigirControleEstoque: undefined
  }));
  assert.doesNotThrow(() => validateProduct({
    ...sample, categoria: "Kits", modeloEstoque: "proprio", exigirControleEstoque: true
  }));
  assert.throws(
    () => validateProduct({ ...sample, categoria: "Kits", modeloEstoque: "proprio", exigirControleEstoque: false }),
    /estoque próprio.*exigirControleEstoque/
  );
  assert.throws(
    () => validateProduct({ ...sample, categoria: "Acessórios", modeloEstoque: "composicao" }),
    /Somente produtos da categoria Kits/
  );
});

test("não aceita página ou imagem fora das pastas públicas permitidas", () => {
  assert.throws(() => renderProductPage({ ...sample, pagina: "../index.html" }), /caminho inseguro/);
  assert.throws(() => renderProductPage({ ...sample, imagem: "../segredo.jpg" }), /caminho inseguro/);
});

test("cria página somente quando o arquivo não existe e preserva imagens reais", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "luxuriosa-product-page-"));
  try {
    mkdirSync(path.join(root, "img/produtos"), { recursive: true });
    writeFileSync(path.join(root, "img/produtos/teste.jpg"), "imagem-de-teste");
    const result = createProductPage(sample, { root });
    assert.equal(result.created, true);
    assert.equal(result.relativePath, "produtos/9001-produto-de-teste.html");
    assert.throws(() => createProductPage(sample, { root }), /não será sobrescrita/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("modo prévia não grava arquivo", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "luxuriosa-product-dry-run-"));
  try {
    mkdirSync(path.join(root, "img/produtos"), { recursive: true });
    writeFileSync(path.join(root, "img/produtos/teste.jpg"), "imagem-de-teste");
    const result = createProductPage(sample, { root, dryRun: true });
    assert.equal(result.created, false);
    assert.ok(result.html.includes('data-product-id="9001"'));
    assert.equal(result.path.endsWith("9001-produto-de-teste.html"), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("renderiza descrição em texto seguro com parágrafos e listas", () => {
  const html = renderDescription("Linha um.\nLinha dois.\n\n- Item A\n- Item B");
  assert.match(html, /<p>Linha um\. Linha dois\.<\/p>/);
  assert.match(html, /<ul><li>Item A<\/li><li>Item B<\/li><\/ul>/);
});


test("as 66 páginas atuais de produto usam os ativos atuais de navegação", () => {
  for (const product of currentCatalog.produtos) {
    const html = readFileSync(new URL("../" + product.pagina, import.meta.url), "utf8");
    assert.ok(html.includes("../css/navigation.css?v=20261223-nav-menu-v2"));
    assert.ok(html.includes("../js/produto-detalhe.js?v=20261223-nav-menu-v2"));
    assert.ok(html.includes("../js/app.js?v=20261223-nav-menu-v2"));
    assert.ok(html.includes("../js/carrinho.js?v=20261209-cart-fulfillment-choice-v1"),
      "Página " + product.pagina + " precisa usar o cache atual do carrinho.");
  }
});

test("o menu público preserva a navegação aprovada e não injeta app.js duplicado", () => {
  const navigation = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  const productScript = readFileSync(new URL("../js/produto-detalhe.js", import.meta.url), "utf8");
  assert.ok(navigation.includes('href="/catalogo/"'));
  assert.ok(navigation.includes('href="/educacao/"'));
  assert.ok(navigation.includes('href="/experiencias/"'));
  assert.ok(!navigation.includes('href="/destaques/"'));
  assert.ok(!navigation.includes('href="/digital/"'));
  assert.ok(!productScript.includes("carregarMenuPublico"));
});


test("as páginas regionais usam a versão atual do menu público", () => {
  const pages = [
    "../cidades/sex-shop-agudos.html",
    "../cidades/sex-shop-lencois-paulista.html",
    "../cidades/sex-shop-pederneiras.html",
    "../cidades/sex-shop-piratininga.html"
  ];
  for (const page of pages) {
    const html = readFileSync(new URL(page, import.meta.url), "utf8");
    assert.ok(html.includes("../js/app.js?v=20261223-nav-menu-v2"));
  }
});


test("as seis categorias do catálogo usam os ativos atuais de navegação", () => {
  const pages = [
    "../catalogo/gels-e-estimulantes/index.html",
    "../catalogo/jogos-e-acessorios/index.html",
    "../catalogo/kits/index.html",
    "../catalogo/lingerie/index.html",
    "../catalogo/perfumes-e-higiene/index.html",
    "../catalogo/vibradores-e-masturbadores/index.html"
  ];
  for (const page of pages) {
    const html = readFileSync(new URL(page, import.meta.url), "utf8");
    assert.ok(html.includes("css/navigation.css?v=20261223-nav-menu-v2"));
    assert.ok(html.includes("js/app.js?v=20261223-nav-menu-v2"));
  }
});
