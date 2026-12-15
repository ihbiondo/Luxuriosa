#!/usr/bin/env node
/**
 * Gera a página individual de um produto a partir de data/produtos.json.
 * Nunca sobrescreve páginas existentes nem inventa dados comerciais.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_URL = "https://luxuriosa.com.br";
const WHATSAPP_NUMBER = "5514996355924";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function plainDescription(markdown) {
  return String(markdown ?? "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/[*_\x60#]/g, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function inlineMarkdown(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(.+?)__/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/_(.+?)_/g, "<em>$1</em>")
    .replace(/\x60(.+?)\x60/g, "<code>$1</code>");
}

/** Renderiza parágrafos e listas simples, sempre escapando HTML fornecido no cadastro. */
export function renderDescription(markdown) {
  const source = String(markdown ?? "").trim();
  if (!source) return "";
  return source.split(/\r?\n\s*\r?\n/).map((block) => {
    const lines = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (!lines.length) return "";
    if (lines.every((line) => /^[-*]\s+/.test(line))) {
      return "<ul>" + lines.map((line) =>
        "<li>" + inlineMarkdown(line.replace(/^[-*]\s+/, "")) + "</li>"
      ).join("") + "</ul>";
    }
    return "<p>" + lines.map(inlineMarkdown).join(" ") + "</p>";
  }).filter(Boolean).join("\n            ");
}

function assertSafeRelativePath(value, label, productId, requiredPrefix) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(label + " ausente no produto " + productId + ".");
  }
  const normalized = value.replace(/\\/g, "/");
  if (normalized.startsWith("/") || normalized.split("/").includes("..")) {
    throw new Error(label + " contém caminho inseguro no produto " + productId + ".");
  }
  if (requiredPrefix && !normalized.startsWith(requiredPrefix)) {
    throw new Error(label + " deve ficar dentro de " + requiredPrefix + " no produto " + productId + ".");
  }
  return normalized;
}

function productImagePaths(product) {
  const images = Array.isArray(product.imagens)
    ? product.imagens.filter((image) => typeof image === "string" && image.trim())
    : [];
  if (product.imagem && !images.includes(product.imagem)) images.unshift(product.imagem);
  return [...new Set(images)];
}

export function validateProduct(product) {
  if (!product || typeof product !== "object") throw new Error("Produto inválido.");
  const id = String(product.id ?? "").trim();
  if (!/^\d+$/.test(id)) throw new Error("ID numérico inválido.");
  for (const field of ["nome", "marca", "categoria", "descricao", "imagem", "pagina"]) {
    if (typeof product[field] !== "string" || !product[field].trim()) {
      throw new Error("Campo obrigatório ausente (" + field + ") no produto " + id + ".");
    }
  }
  if (!Number.isFinite(Number(product.preco)) || Number(product.preco) <= 0) {
    throw new Error("Preço inválido no produto " + id + ".");
  }
  const category = product.categoria.trim().toLocaleLowerCase("pt-BR");
  const stockModel = product.modeloEstoque || (category === "kits" ? "" : "proprio");
  if (category === "kits" && !["proprio", "composicao"].includes(stockModel)) {
    throw new Error("Kit " + id + " precisa definir modeloEstoque como proprio ou composicao.");
  }
  if (category !== "kits" && stockModel !== "proprio") {
    throw new Error("Somente produtos da categoria Kits podem usar estoque por composição (produto " + id + ").");
  }
  if (stockModel === "proprio" && product.exigirControleEstoque !== true) {
    throw new Error("Produto com estoque próprio " + id + " precisa de exigirControleEstoque: true.");
  }
  assertSafeRelativePath(product.pagina, "Página", id, "produtos/");
  if (!product.pagina.endsWith(".html")) {
    throw new Error("A página do produto " + id + " deve terminar em .html.");
  }
  const images = productImagePaths(product);
  if (!images.length) throw new Error("O produto " + id + " precisa de ao menos uma imagem.");
  for (const image of images) {
    if (/^https?:\/\//i.test(image)) continue;
    assertSafeRelativePath(image, "Imagem", id, "img/");
  }
  return { id, images };
}

function imageUrl(image, siteUrl) {
  if (/^https?:\/\//i.test(image)) return image;
  return new URL(image.replace(/^\/+/, ""), siteUrl + "/").toString();
}

function pageAssetPath(image) {
  if (/^https?:\/\//i.test(image)) return image;
  return "../" + image.replace(/^\/+/, "").replace(/^\.\//, "");
}

function serializeJsonLd(value) {
  return JSON.stringify(value, null, 2)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

function createProductSchema(product, id, canonical, images, description, siteUrl) {
  const unavailable = product.esgotado === true || product.sobConsulta === true;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.nome,
    brand: { "@type": "Brand", name: product.marca },
    description,
    image: images.map((image) => imageUrl(image, siteUrl)),
    sku: "LX-" + id,
    category: product.categoria,
    offers: {
      "@type": "Offer",
      url: canonical,
      priceCurrency: "BRL",
      price: Number(product.preco).toFixed(2),
      availability: unavailable ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      hasMerchantReturnPolicy: { "@id": siteUrl + "/#return-policy" }
    }
  };
}

export function renderProductPage(product, { siteUrl = SITE_URL } = {}) {
  const { id, images } = validateProduct(product);
  const canonical = new URL(product.pagina, siteUrl + "/").toString();
  const description = plainDescription(product.descricao).slice(0, 220);
  const image = images[0];
  const absoluteImage = imageUrl(image, siteUrl);
  const size = String(product.tamanhos ?? "").trim();
  const hasOldPrice = Number.isFinite(Number(product.precoAntigo)) &&
    Number(product.precoAntigo) > Number(product.preco);
  const currentPrice = Number(product.preco).toLocaleString("pt-BR", {
    style: "currency", currency: "BRL"
  });
  const oldPrice = hasOldPrice
    ? Number(product.precoAntigo).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : "";
  const whatsappMessage = encodeURIComponent("Olá! Tenho interesse em: " + product.nome);
  const catalogPath = "../catalogo/";
  const productSchema = createProductSchema(
    product, id, canonical, images, plainDescription(product.descricao), siteUrl
  );
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Início", item: siteUrl + "/" },
      { "@type": "ListItem", position: 2, name: "Catálogo", item: siteUrl + "/catalogo/" },
      { "@type": "ListItem", position: 3, name: product.nome, item: canonical }
    ]
  };

  const lines = [
    "<!doctype html>",
    '<html lang="pt-BR">',
    "<head>",
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width,initial-scale=1">',
    "  <title>" + escapeHtml(product.nome + " | Luxuriosa") + "</title>",
    '  <meta name="description" content="' + escapeHtml(description) + '">',
    '  <meta name="robots" content="index,follow">',
    '  <meta name="author" content="Luxuriosa">',
    '  <meta name="theme-color" content="#0B0B0B">',
    '  <link rel="canonical" href="' + escapeHtml(canonical) + '">',
    '  <meta property="og:type" content="product">',
    '  <meta property="og:locale" content="pt_BR">',
    '  <meta property="og:site_name" content="Luxuriosa">',
    '  <meta property="og:title" content="' + escapeHtml(product.nome) + '">',
    '  <meta property="og:description" content="' + escapeHtml(description) + '">',
    '  <meta property="og:url" content="' + escapeHtml(canonical) + '">',
    '  <meta property="og:image" content="' + escapeHtml(absoluteImage) + '">',
    '  <meta property="og:image:alt" content="' + escapeHtml(product.nome) + '">',
    '  <meta name="twitter:card" content="summary_large_image">',
    '  <meta name="twitter:title" content="' + escapeHtml(product.nome) + '">',
    '  <meta name="twitter:description" content="' + escapeHtml(description) + '">',
    '  <meta name="twitter:image" content="' + escapeHtml(absoluteImage) + '">',
    '  <link rel="icon" href="../favicon.ico">',
    '  <link rel="stylesheet" href="../css/style.css">',
    '  <link rel="stylesheet" href="../css/responsive.css">',
    '  <link rel="stylesheet" href="../css/ajustes.css">',
    '  <link rel="stylesheet" href="../css/produto.css?v=20261210-price-cart-row-v4">',
    '  <link rel="stylesheet" href="../css/navigation.css?v=20261203-account-menu-v4">',
    '  <script type="application/ld+json">',
    serializeJsonLd(productSchema),
    "  </script>",
    '  <script type="application/ld+json">',
    serializeJsonLd(breadcrumbSchema),
    "  </script>",
    "</head>",
    "<body>",
    '  <div class="overlay" id="gate" role="dialog" aria-modal="true" aria-labelledby="gateTitle">',
    '    <div class="gate">',
    '      <div class="gate-icon" aria-hidden="true">♡</div>',
    '      <div class="kicker">Luxuriosa</div>',
    '      <h3 id="gateTitle">Conteúdo para maiores de 18</h3>',
    '      <p>A Luxuriosa é um sexshop com produtos para intimidade e prazer, além de lingerie selecionada. Nossos produtos são destinados exclusivamente a adultos.</p>',
    '      <p>Você tem 18 anos ou mais?</p>',
    '      <div class="buttons">',
    '        <button class="btn primary" id="gateYes" type="button">Sim, tenho 18+</button>',
    '        <a class="btn ghost" href="https://www.google.com.br">Sair</a>',
    "      </div>",
    "    </div>",
    "  </div>",
    "  <header>",
    '    <div class="container nav">',
    '      <a class="logo" href="../index.html" aria-label="Luxuriosa — início">LUXURIOSA</a>',
    '      <nav class="navlinks" aria-label="Navegação da página">',
    '        <a href="' + catalogPath + '">Catálogo</a>',
    '        <a href="../atendimento.html">Atendimento</a>',
    '        <a href="../atendimento.html#entrega">Entrega</a>',
    "      </nav>",
    "    </div>",
    "  </header>",
    '  <main class="product-detail-page">',
    '    <div class="container">',
    '      <nav class="product-breadcrumb" aria-label="Caminho de navegação">',
    '        <a href="../index.html">Início</a> / <a href="' + catalogPath + '">Catálogo</a> / <span>' + escapeHtml(product.nome) + "</span>",
    "      </nav>",
    '      <article class="product-detail-layout">',
    '        <div class="product-detail-image">',
    '          <img src="' + escapeHtml(pageAssetPath(image)) + '" alt="' + escapeHtml(product.nome) + '" width="720" height="720" fetchpriority="high" decoding="async">',
    "        </div>",
    '        <div class="product-detail-copy">',
    '          <div class="kicker">Luxuriosa • Bauru e região</div>',
    '          <span class="tag">' + escapeHtml(product.categoria) + "</span>",
    "          <h1>" + escapeHtml(product.nome) + "</h1>",
    '          <p class="product-detail-note">Marca: <strong>' + escapeHtml(product.marca) + "</strong></p>"
  ];
  if (size) {
    lines.push('          <p class="product-detail-note">Tamanho / apresentação: <strong>' + escapeHtml(size) + "</strong></p>");
  }
  lines.push(
    '          <div class="product-detail-price">' +
      (hasOldPrice
        ? "<strong>" + escapeHtml(currentPrice) + "</strong> <s>" + escapeHtml(oldPrice) + "</s>"
        : escapeHtml(currentPrice)) +
      "</div>",
    "          <p>Confira as informações e as imagens deste produto. Atendimento reservado e entrega discreta em Bauru e região.</p>",
    '          <div class="product-detail-actions">',
    '            <button class="btn primary product-detail-add-to-cart" type="button" data-add-to-cart data-product-id="' + escapeHtml(id) + '" disabled aria-disabled="true">Carregando produto…</button>',
    '            <a class="btn ghost" href="https://wa.me/' + WHATSAPP_NUMBER + "?text=" + whatsappMessage + '" target="_blank" rel="noopener noreferrer">Consultar pelo WhatsApp</a>',
    '            <a class="btn ghost" href="' + catalogPath + '">Voltar ao catálogo</a>',
    "          </div>",
    '          <p id="productCartStatus" class="product-detail-note" role="status" aria-live="polite"></p>',
    '          <p class="product-detail-note">Conteúdo destinado exclusivamente a maiores de 18 anos. Consulte as orientações do fabricante e confirme a disponibilidade antes de utilizar o produto.</p>',
    '          <div class="product-detail-description">',
    "            <h2>Sobre este produto</h2>",
    "            " + renderDescription(product.descricao),
    "          </div>",
    "        </div>",
    "      </article>",
    "    </div>",
    '    <section class="product-related" aria-labelledby="relatedTitle">',
    '      <h2 id="relatedTitle">Explore também</h2>',
    "      <p>Descubra outros produtos selecionados pela Luxuriosa.</p>",
    '      <p><a href="' + catalogPath + '">Ver todos os produtos do catálogo</a></p>',
    "    </section>",
    "  </main>",
    "  <footer>",
    '    <div class="container">',
    "      <p>Luxuriosa — Sexshop &amp; Lingerie · Bauru/SP</p>",
    '      <p><a href="../privacidade.html">Política de privacidade</a> · <a href="../atendimento.html">Atendimento</a></p>',
    "    </div>",
    "  </footer>",
    '  <script src="../js/carrinho.js?v=20261201-friendly-checkout-v2"></script>',
    '  <script src="../js/produto-detalhe.js?v=20261210-mobile-layout-fix-v2"></script>',
    '  <script src="../js/inteligencia.js?v=20261215-cart-instance-v1"></script>',
    '  <script src="../js/consentimento.js?v=20261201-ga4-category-paths-v2"></script>',
    '  <script src="../js/app.js?v=20261203-menu-account-v4"></script>',
    "</body>",
    "</html>"
  );
  return lines.join("\n") + "\n";
}

export function createProductPage(product, { root = PROJECT_ROOT, siteUrl = SITE_URL, dryRun = false } = {}) {
  const { id, images } = validateProduct(product);
  const rootPath = path.resolve(root);
  const pagePath = path.resolve(rootPath, product.pagina);
  const relativePage = path.relative(rootPath, pagePath);
  if (!relativePage || relativePage.startsWith("..") || path.isAbsolute(relativePage)) {
    throw new Error("A página do produto " + id + " está fora do repositório.");
  }
  if (existsSync(pagePath)) {
    throw new Error("A página já existe e não será sobrescrita: " + product.pagina);
  }
  for (const image of images) {
    if (/^https?:\/\//i.test(image)) continue;
    const imagePath = path.resolve(rootPath, image);
    const relativeImage = path.relative(rootPath, imagePath);
    if (!relativeImage || relativeImage.startsWith("..") || path.isAbsolute(relativeImage)) {
      throw new Error("A imagem do produto " + id + " está fora do repositório.");
    }
    if (!existsSync(imagePath)) {
      throw new Error("Imagem não encontrada para o produto " + id + ": " + image);
    }
  }
  const html = renderProductPage(product, { siteUrl });
  if (!dryRun) {
    mkdirSync(path.dirname(pagePath), { recursive: true });
    writeFileSync(pagePath, html, "utf8");
  }
  return { id, path: pagePath, relativePath: relativePage, html, created: !dryRun };
}

function parseArgs(args) {
  const options = { id: null, dryRun: false, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--id") {
      options.id = args[index + 1] ?? null;
      index += 1;
    } else if (argument === "--dry-run") {
      options.dryRun = true;
    } else if (argument === "--help" || argument === "-h") {
      options.help = true;
    } else {
      throw new Error("Argumento desconhecido: " + argument);
    }
  }
  return options;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help || !options.id) {
    process.stdout.write(
      "Uso: node scripts/gerar-pagina-produto.mjs --id <ID> [--dry-run]\n" +
      "Gera uma página individual a partir de data/produtos.json. Nunca sobrescreve páginas existentes.\n"
    );
    if (!options.help) process.exitCode = 2;
    return;
  }
  const id = String(options.id).trim();
  if (!/^\d+$/.test(id)) throw new Error("O ID deve ser numérico.");
  const catalogPath = path.join(PROJECT_ROOT, "data/produtos.json");
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  if (!catalog || !Array.isArray(catalog.produtos)) {
    throw new Error("data/produtos.json não contém a lista produtos esperada.");
  }
  const product = catalog.produtos.find((item) => item && String(item.id) === id);
  if (!product) throw new Error("Produto " + id + " não encontrado em data/produtos.json.");
  const result = createProductPage(product, { root: PROJECT_ROOT, dryRun: options.dryRun });
  process.stdout.write(
    (options.dryRun ? "Prévia pronta: " : "Página criada: ") + result.relativePath + "\n"
  );
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (invokedPath === import.meta.url) {
  try {
    main();
  } catch (error) {
    process.stderr.write("Erro ao gerar página: " + error.message + "\n");
    process.exitCode = 1;
  }
}
