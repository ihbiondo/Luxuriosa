import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CATALOG_PATH = path.join(ROOT, "data", "produtos.json");
const SITEMAP_PATH = path.join(ROOT, "sitemap.xml");
const SITE_ORIGIN = "https://luxuriosa.com.br";
const errors = [];
const warnings = [];

function fail(message) {
  errors.push(message);
}

function localFile(relativePath) {
  if (typeof relativePath !== "string" || !relativePath.trim()) return null;
  const normalized = relativePath.trim().replaceAll("\\", "/");
  if (normalized.startsWith("/") || /^[a-z]+:/i.test(normalized)) return null;
  const segments = normalized.split("/");
  if (segments.some(segment => segment === ".." || segment === "." || !segment)) return null;
  return path.join(ROOT, ...segments);
}

function extractAttribute(html, tag, attribute) {
  const expression = new RegExp("<" + tag + "\\b[^>]*\\b" + attribute + "\\s*=\\s*([\"'])(.*?)\\1", "i");
  return html.match(expression)?.[2] ?? null;
}

function productSchema(html, product) {
  const scripts = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of scripts) {
    try {
      const data = JSON.parse(match[1]);
      const candidates = Array.isArray(data) ? data : [data];
      const found = candidates.find(item => {
        const type = Array.isArray(item?.["@type"]) ? item["@type"] : [item?.["@type"]];
        return type.includes("Product") && (
          String(item?.sku ?? "") === "LX-" + product.id ||
          String(item?.name ?? "") === product.nome
        );
      });
      if (found) return found;
    } catch {
      // Other structured-data blocks are checked independently; malformed JSON-LD is reported below.
      fail("Produto " + product.id + ": bloco JSON-LD inválido.");
    }
  }
  return null;
}

if (!fs.existsSync(CATALOG_PATH)) {
  console.error("Catálogo não encontrado: data/produtos.json");
  process.exit(1);
}

let catalog;
try {
  catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
} catch (error) {
  console.error("JSON do catálogo inválido:", error.message);
  process.exit(1);
}

if (!Array.isArray(catalog?.produtos) || catalog.produtos.length === 0) {
  console.error("O catálogo precisa conter um array produtos não vazio.");
  process.exit(1);
}

const sitemap = fs.existsSync(SITEMAP_PATH) ? fs.readFileSync(SITEMAP_PATH, "utf8") : "";
const sitemapPaths = new Set(
  [...sitemap.matchAll(/<loc>\s*(.*?)\s*<\/loc>/gi)].map(match => {
    try {
      return new URL(match[1].replaceAll("&amp;", "&")).pathname.replace(/^\/+/, "");
    } catch {
      return "";
    }
  }).filter(Boolean)
);

const seenIds = new Set();
const seenPages = new Set();

for (const product of catalog.produtos) {
  const id = Number(product?.id);
  const label = "Produto " + (Number.isFinite(id) ? id : "(sem ID)");

  if (!Number.isSafeInteger(id) || id <= 0) {
    fail(label + ": ID precisa ser um inteiro positivo.");
    continue;
  }
  if (seenIds.has(id)) fail(label + ": ID duplicado.");
  seenIds.add(id);

  for (const field of ["nome", "categoria", "subcategoria", "tipoProduto", "descricao"]) {
    if (typeof product[field] !== "string" || !product[field].trim()) {
      fail(label + ": campo obrigatório vazio (" + field + ").");
    }
  }

  if (!Number.isFinite(Number(product.preco)) || Number(product.preco) <= 0) {
    fail(label + ": preço precisa ser numérico e maior que zero.");
  }
  if (product.precoAntigo !== null && product.precoAntigo !== undefined && product.precoAntigo !== "") {
    const oldPrice = Number(product.precoAntigo);
    if (!Number.isFinite(oldPrice) || oldPrice <= Number(product.preco)) {
      fail(label + ": preço anterior deve ser numérico e maior que o preço atual.");
    }
  }

  const imagePaths = [product.imagem];
  if (product.imagens !== undefined && !Array.isArray(product.imagens)) {
    fail(label + ": o campo imagens precisa ser uma lista.");
  } else if (Array.isArray(product.imagens)) {
    imagePaths.push(...product.imagens);
  }

  const uniqueImages = new Set();
  for (const imagePath of imagePaths) {
    const file = localFile(imagePath);
    if (!file) {
      fail(label + ": caminho de imagem inválido (" + String(imagePath) + ").");
      continue;
    }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      fail(label + ": arquivo de imagem não encontrado (" + imagePath + ").");
    }
    if (uniqueImages.has(imagePath)) warnings.push(label + ": imagem repetida na galeria (" + imagePath + ").");
    uniqueImages.add(imagePath);
  }

  const pagePath = localFile(product.pagina);
  if (!pagePath || !fs.existsSync(pagePath) || !fs.statSync(pagePath).isFile()) {
    fail(label + ": página individual não encontrada ou caminho inválido (" + String(product.pagina) + ").");
    continue;
  }
  if (seenPages.has(product.pagina)) fail(label + ": página individual reutilizada por outro produto.");
  seenPages.add(product.pagina);

  if (!sitemapPaths.has(product.pagina)) {
    fail(label + ": página individual ausente do sitemap.xml.");
  }

  const html = fs.readFileSync(pagePath, "utf8");
  const productIdPattern = new RegExp("\\bdata-product-id=[\"']" + id + "[\"']");
  if (!productIdPattern.test(html)) {
    fail(label + ": botão de compra não referencia o mesmo ID do catálogo.");
  }

  const canonical = extractAttribute(html, "link", "canonical");
  try {
    if (!canonical || new URL(canonical).pathname.replace(/^\/+/, "") !== product.pagina) {
      fail(label + ": URL canonical não corresponde à página individual.");
    }
  } catch {
    fail(label + ": URL canonical ausente ou inválida.");
  }

  const schema = productSchema(html, product);
  if (!schema) {
    fail(label + ": dados estruturados Product (JSON-LD) não encontrados.");
  } else {
    if (schema.sku !== "LX-" + id) {
      fail(label + ": SKU estruturado não corresponde ao ID.");
    }
    const offer = Array.isArray(schema.offers) ? schema.offers[0] : schema.offers;
    const schemaPrice = Number(offer?.price);
    if (!Number.isFinite(schemaPrice) || Math.round(schemaPrice * 100) !== Math.round(Number(product.preco) * 100)) {
      fail(label + ": preço do JSON-LD diverge do catálogo.");
    }
  }

  if (product.estoque !== undefined) {
    warnings.push(label + ": contém campo legado estoque; o saldo válido é mantido no Supabase.");
  }
}

if (errors.length) {
  console.error("Falhas de validação do catálogo (" + errors.length + "):");
  for (const message of errors) console.error(" - " + message);
  for (const message of warnings) console.warn("Aviso: " + message);
  process.exit(1);
}

console.log("Catálogo validado: " + catalog.produtos.length + " produtos, IDs únicos, imagens, páginas, sitemap e preços estruturados coerentes.");
if (warnings.length) {
  console.warn("Avisos não bloqueantes (" + warnings.length + "):");
  for (const message of warnings) console.warn(" - " + message);
}
