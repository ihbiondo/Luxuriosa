import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const ROOT = process.cwd();
const SCREENSHOT_DIR = process.env.RESPONSIVE_SCREENSHOT_DIR || "";
const catalogData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/produtos.json"), "utf8"));
const expectedCatalogCards = Array.isArray(catalogData.produtos)
  ? catalogData.produtos.filter(product =>
      product.oculto !== true && product.esgotado !== true &&
      (!product.preVenda || catalogData.config?.preVendaVisivel === true)
    ).length
  : 0;
const productsByName = new Map(catalogData.produtos.map(product => [product.nome, product]));
const expectedLingerieCards = catalogData.produtos.filter(product =>
  product.oculto !== true &&
  product.esgotado !== true &&
  (!product.preVenda || catalogData.config?.preVendaVisivel === true) &&
  (product.categoria === "Lingerie" || product.tipoProduto === "Lingerie")
).length;
const LINGERIE_CLOSEUP_PRODUCT_IDS = new Set([41, 42, 43, 44, 55]);
const REDUCED_ZOOM_PRODUCT_IDS = new Set([62, 63, 64, 65, 66, 67, 68]);

function expectedCatalogImageFit(product) {
  const isLingerie = product && (
    product.categoria === "Lingerie" ||
    product.tipoProduto === "Lingerie"
  );
  const isVerticalPackshot = product && REDUCED_ZOOM_PRODUCT_IDS.has(Number(product.id));
  return isVerticalPackshot ||
    (isLingerie && !LINGERIE_CLOSEUP_PRODUCT_IDS.has(Number(product.id)))
    ? "contain"
    : "cover";
}

const REPORT_PATH = process.env.RESPONSIVE_REPORT_PATH || "";
const VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 740 },
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-430", width: 430, height: 900 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "tablet-1024", width: 1024, height: 900 },
  { name: "desktop-1440", width: 1440, height: 960 }
];

const CORE_ROUTES = [
  "/", "/loja.html", "/loja/lingerie/", "/login.html", "/minha-conta/",
  "/meus-pedidos/", "/pagamento-retorno.html", "/acompanhar-pedido/",
  "/atendimento.html", "/faq.html", "/entregas/", "/privacidade.html",
  "/sobre.html", "/clube/", "/educacao/", "/educacao/interatividade/",
  "/experiencias/", "/experiencias/signos.html", "/portal/",
  "/portal/conquistas/", "/produtos/31-body-sensual-rendado-frente-unica.html", "/digital/"
];

const EXCLUDED_ROUTE = [
  /^\/previa\//,
  /^\/lux-central\//,
  /^\/lux-gestao(?:-pedidos)?\//,
  /^\/gestao-privada-/,
  /^\/442\//
];

function readSitemapRoutes() {
  const file = path.join(ROOT, "sitemap.xml");
  if (!fs.existsSync(file)) return [];
  const xml = fs.readFileSync(file, "utf8");
  return [...xml.matchAll(/<loc>\s*(.*?)\s*<\/loc>/gis)]
    .map(match => {
      try {
        const url = new URL(match[1].replaceAll("&amp;", "&"));
        return url.pathname || "/";
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function normalizeRoute(route) {
  if (!route.startsWith("/")) return "/" + route;
  return route;
}

function isPublicRoute(route) {
  return !EXCLUDED_ROUTE.some(pattern => pattern.test(route));
}

function routeLabel(route) {
  return route === "/" ? "home" :
    route.replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9]+/gi, "-").slice(0, 70) || "home";
}

async function inspectLayout(page, route, viewport) {
  return page.evaluate(({ route, viewport }) => {
    const doc = document.documentElement;
    const body = document.body;
    const offenders = [...document.querySelectorAll("body *")].map(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const parent = element.parentElement;
      const parentStyle = parent ? getComputedStyle(parent) : null;
      const clippedByParent = parentStyle &&
        /(auto|scroll|hidden|clip)/.test(parentStyle.overflowX);
      if (clippedByParent || style.position === "fixed" || style.position === "absolute") return null;
      if (rect.width <= 0 || rect.height <= 0 || rect.left >= viewport.width) return null;
      if (rect.right > viewport.width + 2 || rect.left < -2) {
        return {
          tag: element.tagName.toLowerCase(),
          id: element.id || "",
          className: typeof element.className === "string" ? element.className.slice(0, 100) : "",
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width)
        };
      }
      return null;
    }).filter(Boolean).slice(0, 8);

    return {
      route,
      viewport: viewport.width,
      clientWidth: doc.clientWidth,
      documentWidth: doc.scrollWidth,
      bodyWidth: body ? body.scrollWidth : 0,
      // O body pode ter scrollWidth maior por causa da gaveta fixa fechada.
      // O que determina rolagem horizontal real da página é o scrollWidth do documento.
      horizontalOverflow: doc.scrollWidth > doc.clientWidth + 1,
      hasViewportMeta: Boolean(document.querySelector('meta[name="viewport"]')),
      offenders
    };
  }, { route, viewport });
}

async function capture(page, name) {
  if (!SCREENSHOT_DIR) return;

  // Playwright full-page capture also considers body.scrollWidth. The closed cart
  // drawer is fixed and translated outside the viewport, so it can widen the PNG
  // even though html/body clip horizontal overflow for real visitors. Hide only
  // the closed drawer in this test-only capture; never hide an open cart.
  await page.addStyleTag({
    content: "#cart:not(.open), #cartOverlay:not(.open),\n    header:not(.mobile-menu-active) .navlinks { display: none !important; }"
  });

  // Full-page screenshots do not trigger every lazy image before capture.
  // Visit each image, wait for decoding, then restore the initial scroll position.
  await page.evaluate(async () => {
    const images = [...document.images].filter(image => image.getAttribute("src"));
    for (const image of images) {
      image.scrollIntoView({ block: "center", behavior: "auto" });
      if (typeof image.decode === "function") {
        await Promise.race([
          image.decode().catch(() => {}),
          new Promise(resolve => setTimeout(resolve, 4000))
        ]);
      }
    }
    if (document.fonts?.ready) await document.fonts.ready;
    window.scrollTo(0, 0);
    await new Promise(resolve => requestAnimationFrame(() =>
      requestAnimationFrame(resolve)
    ));
  });

  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, name + ".png"),
    fullPage: true,
    animations: "disabled",
    timeout: 20000
  });
}

async function dismissAgeGate(page) {
  await page.evaluate(() => {
    ["#gate", "#ageGate", "#ageGateOverlay"].forEach(selector => {
      document.querySelectorAll(selector).forEach(element => {
        element.style.setProperty("display", "none", "important");
      });
    });
  });
}

async function openPage(page, route, viewport) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  const response = await page.goto(new URL(route, BASE_URL).href, {
    waitUntil: "domcontentloaded",
    timeout: 20000
  });
  await dismissAgeGate(page);
  await page.waitForTimeout(90);
  return response;
}

const routes = [...new Set([
  ...readSitemapRoutes(),
  ...CORE_ROUTES
].map(normalizeRoute).filter(isPublicRoute))].sort();

const result = {
  baseUrl: BASE_URL,
  checkedAt: new Date().toISOString(),
  routeCount: routes.length,
  viewportNames: VIEWPORTS.map(item => item.name),
  routeFailures: [],
  overflowFailures: [],
  publicMobileViewportResults: [],
  publicMobileViewportFailures: [],
  mobileTouchTargets: [],
  mobileTouchTargetFailures: [],
  mobileTouchTargetComfortFailures: [],
  unifiedNavigationChecks: [],
  unifiedNavigationFailures: [],
  unifiedNavigationInteractions: [],
  homeFeaturedImages: [],
  homeFeaturedImageFailures: [],
  experiencesPresentationOrder: null,
  missingViewportMeta: [],
  coreViewportResults: [],
  catalogCards: [],
  catalogFilterExperience: null,
  catalogCardPresentation: [],
  catalogImageFailures: [],
  catalogImageFitFailures: [],
  catalogCardFrameFailures: [],
  lingerieCards: [],
  lingerieFrameFailures: [],
  catalogViewport320: null,
  catalogImageNavigation: null,
  catalogGridNavigation: null,
  catalogBodyNavigation: null,
  lingerieBodyNavigation: null,
  lingerieBodyNavigation320: null,
  productGalleryLayout: null,
  productImageViewerChecks: { portrait: null, landscape: null },
  pageErrors: [],
  productGalleries: [],
  productGalleryFailures: [],
  productPurchaseVisibility: [],
  retiredBrandChecks: [],
  simpleSignup: {
    checks: [],
    failures: []
  }
};

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"]
});
const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
page.setDefaultTimeout(8000);
page.on("pageerror", error => {
  result.pageErrors.push({ url: page.url(), message: error.message.slice(0, 240) });
});

try {
  // Verifica que as páginas descontinuadas não ampliam a tela por causa da logo.
  for (const route of ["/clube/", "/portal/conquistas/"]) {
    for (const width of [320, 360, 390]) {
      const viewport = { name: "mobile-" + width, width, height: 844 };
      const response = await openPage(page, route, viewport);
      assert.ok(!response || response.status() < 400, route + " deve responder sem erro");

      const logo = page.locator("body.retired-page .topbar > .brand img");
      await logo.waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const image = document.querySelector("body.retired-page .topbar > .brand img");
        return Boolean(image && image.complete && image.naturalWidth > 0);
      });

      const audit = await page.evaluate(() => {
        const brand = document.querySelector("body.retired-page .topbar > .brand");
        const image = brand?.querySelector("img");
        const brandRect = brand?.getBoundingClientRect();
        const imageRect = image?.getBoundingClientRect();
        return {
          viewport: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          brandWidth: Math.round(brandRect?.width || 0),
          imageWidth: Math.round(imageRect?.width || 0),
          imageRight: Math.round(imageRect?.right || 0),
          imageLoaded: Boolean(image?.complete && image.naturalWidth > 0)
        };
      });

      result.retiredBrandChecks.push({ route, ...audit });
      assert.ok(audit.documentWidth <= width + 1, route + " não deve ter overflow em " + width + "px");
      assert.ok(audit.imageRight <= width + 1, "Logo não deve ultrapassar a tela em " + route + " a " + width + "px");
      assert.ok(audit.imageWidth <= audit.brandWidth + 1, "Logo deve respeitar a largura do link em " + route);
      assert.ok(audit.imageLoaded, "Logo deve carregar em " + route);
    }
  }
  console.log("[retired-brand-responsive]", JSON.stringify(result.retiredBrandChecks));

  // Verifica que a antiga tela de login não oferece criação de conta.
  const accountFreeViewports = [
    { name: "mobile-320", width: 320, height: 740 },
    { name: "mobile-390", width: 390, height: 844 },
    { name: "desktop-1366", width: 1366, height: 900 }
  ];

  for (const viewport of accountFreeViewports) {
    await openPage(page, "/login.html", viewport);
    await page.locator("h1").waitFor({ state: "visible" });
    const audit = await page.evaluate(() => {
      const heading = document.querySelector("h1")?.textContent.replace(/\\s+/g, " ").trim() || "";
      const storeLink = document.querySelector('a[href="/catalogo/"]');
      const bodyText = document.body.innerText.replace(/\\s+/g, " ").trim();
      const accountControls = document.querySelectorAll(
        "#signupTab, #loginTab, #signupForm, #loginForm, form, input[type='password']"
      );
      return {
        viewport: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        heading,
        explainsNoAccount: /não precisa criar uma conta/i.test(bodyText),
        storeLinkVisible: Boolean(storeLink && storeLink.getClientRects().length),
        accountControls: accountControls.length
      };
    });

    result.simpleSignup.checks.push({ name: viewport.name, ...audit });
    const valid = /não precisa criar uma conta/i.test(audit.heading) &&
      audit.explainsNoAccount && audit.storeLinkVisible &&
      audit.accountControls === 0 && !audit.horizontalOverflow;
    if (!valid) result.simpleSignup.failures.push({ name: viewport.name, ...audit });

    await capture(page, "compra-sem-conta-" + viewport.name);
  }

  // Cobertura ampla: todas as rotas públicas indexadas no sitemap, em 360 px.
  const baseline = { name: "mobile-360", width: 360, height: 800 };
  for (const route of routes) {
    try {
      const response = await openPage(page, route, baseline);
      if (response && response.status() >= 400) {
        result.routeFailures.push({ route, status: response.status() });
        continue;
      }
      const layout = await inspectLayout(page, route, baseline);
      if (layout.horizontalOverflow) result.overflowFailures.push(layout);
      if (!layout.hasViewportMeta) result.missingViewportMeta.push(route);
    } catch (error) {
      result.routeFailures.push({ route, error: error.message.slice(0, 260) });
    }
  }

  // Expande a cobertura mobile para TODAS as rotas públicas em 320 px e 390 px.
  // Isso encontra quebras em páginas editoriais, cidades, educação e conteúdo que não está no grupo central.
  const allPublicMobileViewports = [
    { name: "mobile-320", width: 320, height: 740 },
    { name: "mobile-390", width: 390, height: 844 }
  ];
  for (const route of routes) {
    for (const viewport of allPublicMobileViewports) {
      try {
        const response = await openPage(page, route, viewport);
        const item = {
          route,
          viewport: viewport.name,
          status: response?.status() ?? null,
          ...(await inspectLayout(page, route, viewport))
        };
        result.publicMobileViewportResults.push(item);

        // Confirma que todas as páginas representativas usam o menu mobile simplificado.
        const normalizedRoute = route.startsWith("/") ? route : "/" + route;
        const usesSharedNavigation = normalizedRoute.startsWith("/produtos/") ||
          ["/loja/lingerie/", "/loja/lingerie/index.html", "/atendimento.html", "/entregas/"].includes(normalizedRoute);
        if (viewport.width === 390 && usesSharedNavigation) {
          await page.waitForFunction(() => {
            const nav = document.querySelector("#navlinks");
            const styleLink = [...document.querySelectorAll('link[rel="stylesheet"]')]
              .find(link => (link.href || "").includes("navigation.css"));
            const appScript = [...document.scripts].find(script =>
              (script.src || "").includes("/js/app.js"));
            return Boolean(nav && nav.querySelector(".nav-drawer-close") &&
              styleLink && styleLink.sheet && appScript);
          }, null, { timeout: 10000 });

          const audit = await page.evaluate(() => {
            const nav = document.querySelector("#navlinks");
            const account = nav?.querySelector(".nav-drawer-account-area > .nav-account-primary");
            const help = nav?.querySelector(".nav-menu-group--help");
            const discover = nav?.querySelector(".nav-menu-group--discover");
            const links = [...(nav?.querySelectorAll("a") || [])].filter(link =>
              getComputedStyle(link).display !== "none" && link.getClientRects().length
            );
            const heights = links.map(link => Math.round(link.getBoundingClientRect().height));
            const fontSizes = links.map(link => getComputedStyle(link).fontSize);
            const fontWeights = links.map(link => getComputedStyle(link).fontWeight);
            const hiddenSubmenus = [...(nav?.querySelectorAll(
              ".nav-account-submenu, .nav-store-submenu, .nav-menu-group > .nav-submenu"
            ) || [])].every(item => getComputedStyle(item).display === "none");
            const visibleToggles = [...(nav?.querySelectorAll(
              ".nav-menu-group-toggle, .nav-store-submenu > summary"
            ) || [])].some(item => getComputedStyle(item).display !== "none");
            const categoryGrid = nav?.querySelector(".nav-store-grid");
            return {
              burger: Boolean(document.querySelector("#burger")),
              drawer: Boolean(nav && nav.querySelector(".nav-drawer-top") &&
                nav.querySelector(".nav-drawer-close")),
              brand: nav?.querySelector(".nav-drawer-title")?.textContent.trim() || "",
              appScriptVersion: [...document.scripts].find(script =>
                (script.src || "").includes("/js/app.js"))?.src || "",
              navigationCssVersion: [...document.querySelectorAll('link[rel="stylesheet"]')]
                .find(link => (link.href || "").includes("navigation.css"))?.href || "",
              visibleLinks: links.map(link => link.textContent.trim()),
              expectedLinks: ["Minha conta", "Catálogo", "Atendimento", "Entregas",
                "Dúvidas frequentes", "Educação", "Experiências"],
              accountIsFirst: Boolean(account && links[0] === account),
              hiddenSubmenus,
              visibleToggles,
              categoryGridVisible: Boolean(categoryGrid && getComputedStyle(categoryGrid).display !== "none"),
              firstDivider: help ? getComputedStyle(help).borderTopStyle : "none",
              secondDivider: discover ? getComputedStyle(discover).borderTopStyle : "none",
              uniformHeights: heights.length === 7 && heights.every(value => value === heights[0]),
              uniformTypography: fontSizes.length === 7 &&
                fontSizes.every(value => value === "14px") &&
                fontWeights.every(value => value === "500")
            };
          });
          item.unifiedNavigation = audit;
          result.unifiedNavigationChecks.push({ route: normalizedRoute, ...audit });
          if (!audit.burger || !audit.drawer || !audit.brand ||
              !audit.appScriptVersion.includes("/js/app.js?v=") ||
              !audit.navigationCssVersion.includes("/css/navigation.css?v=") ||
              audit.visibleLinks.join("|") !== audit.expectedLinks.join("|") ||
              !audit.accountIsFirst || !audit.hiddenSubmenus || audit.visibleToggles ||
              audit.categoryGridVisible || audit.firstDivider !== "solid" ||
              audit.secondDivider !== "solid" || !audit.uniformHeights ||
              !audit.uniformTypography) {
            result.unifiedNavigationFailures.push({ route: normalizedRoute, ...audit });
          }
        }

        // Registra alvos de toque reais no celular estreito, sem tratar links inline de texto como botões.
        if (viewport.width === 320) {
          // Aguarda todas as folhas de estilo (inclusive CSS específico de produto) antes de medir.
          await page.waitForFunction(() =>
            [...document.querySelectorAll('link[rel~="stylesheet"]')].every(link => Boolean(link.sheet)),
            null,
            { timeout: 10000 }
          );
          const targets = await page.evaluate(() => {
            const selectors = [
              "button",
              "input:not([type='hidden'])",
              "select",
              "textarea",
              "summary",
              "[role='button']",
              "a.btn",
              "a.button",
              ".navlinks a",
              ".product-detail-gallery button",
              ".filters button"
            ].join(",");
            return [...document.querySelectorAll(selectors)].map(element => {
              const style = getComputedStyle(element);
              const controlRect = element.getBoundingClientRect();
              const wrappingLabel = element.closest("label");
              const associatedLabel = element.labels?.[0] || null;
              // Só substitui a área do controle pela área do label quando o label o envolve.
              // Labels externos de campos de busca podem ser apenas o texto do rótulo, não a área clicável.
              const targetRect = wrappingLabel ? wrappingLabel.getBoundingClientRect() : controlRect;
              const targetStyle = wrappingLabel ? getComputedStyle(wrappingLabel) : style;
              const hidden = style.display === "none" ||
                style.visibility === "hidden" ||
                targetStyle.display === "none" ||
                targetStyle.visibility === "hidden" ||
                Boolean(element.closest("[hidden], [aria-hidden='true']"));
              if (hidden || targetRect.width <= 0 || targetRect.height <= 0) return null;
              const text = (element.getAttribute("aria-label") ||
                element.getAttribute("title") ||
                element.getAttribute("placeholder") ||
                wrappingLabel?.textContent ||
                associatedLabel?.textContent ||
                element.textContent || "").trim().replace(/\s+/g, " ").slice(0, 90);
              const iconOnly = !((element.textContent || "").trim()) &&
                !element.getAttribute("placeholder") && !wrappingLabel;
              return {
                tag: element.tagName.toLowerCase(),
                type: element.getAttribute("type") || "",
                text,
                id: element.id || "",
                className: typeof element.className === "string" ? element.className.slice(0, 100) : "",
                width: Number(targetRect.width.toFixed(1)),
                height: Number(targetRect.height.toFixed(1)),
                controlWidth: Number(controlRect.width.toFixed(1)),
                controlHeight: Number(controlRect.height.toFixed(1)),
                measuredViaLabel: Boolean(wrappingLabel),
                computedDisplay: style.display,
                computedHeight: style.height,
                computedMinHeight: style.minHeight,
                below24: targetRect.width < 24 || targetRect.height < 24,
                belowComfort40: targetRect.height < 40 || (iconOnly && targetRect.width < 40),
                iconOnly
              };
            }).filter(Boolean);
          });
          const pageTargets = {
            route,
            targets,
            below24: targets.filter(target => target.below24),
            belowComfort40: targets.filter(target => target.belowComfort40)
          };
          result.mobileTouchTargets.push(pageTargets);
          if (pageTargets.below24.length) result.mobileTouchTargetFailures.push(pageTargets);
          if (pageTargets.belowComfort40.length) result.mobileTouchTargetComfortFailures.push(pageTargets);
        }

        if ((item.status !== null && item.status >= 400) ||
            item.horizontalOverflow || !item.hasViewportMeta) {
          result.publicMobileViewportFailures.push(item);
        }
      } catch (error) {
        const item = { route, viewport: viewport.name, error: error.message.slice(0, 240) };
        result.publicMobileViewportResults.push(item);
        result.publicMobileViewportFailures.push(item);
      }
    }
  }

  // Verifica a seleção atual de produtos da home após forçar o carregamento lazy real.
  await openPage(page, "/", { name: "mobile-390", width: 390, height: 844 });
  const homeProductCards = page.locator("#destaques-grid article.product");
  const homeProductCount = await homeProductCards.count();
  const homeProductImages = page.locator(
    "#destaques-grid article.product .product-img img.product-card-main-image"
  );
  const homeProductImageCount = await homeProductImages.count();
  if (homeProductCount === 0 || homeProductImageCount !== homeProductCount) {
    result.homeFeaturedImageFailures.push({
      expected: homeProductCount,
      actual: homeProductImageCount,
      reason: "A seleção de produtos da home deve ter uma imagem principal por card."
    });
  }
  for (let index = 0; index < homeProductImageCount; index++) {
    const image = homeProductImages.nth(index);
    await image.scrollIntoViewIfNeeded();
    await page.waitForFunction(
      currentIndex => {
        const current = document.querySelectorAll(
          "#destaques-grid article.product .product-img img.product-card-main-image"
        )[currentIndex];
        return Boolean(current && current.complete);
      },
      index,
      { timeout: 10000 }
    );
    await image.evaluate(async current => {
      if (current.complete && current.naturalWidth > 0 && current.decode) {
        await current.decode().catch(() => {});
      }
    });
  }
  result.homeFeaturedImages = await homeProductImages.evaluateAll(images =>
    images.map(image => ({
      alt: image.alt,
      src: image.getAttribute("src"),
      loaded: image.complete && image.naturalWidth > 0,
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight
    }))
  );
  result.homeFeaturedImageFailures.push(
    ...result.homeFeaturedImages.filter(image => !image.loaded)
  );
  await capture(page, "home-selecao-produtos-mobile-390");

  // Cobertura detalhada nas páginas e jornadas centrais, do celular ao desktop.
  const coreRoutes = [...new Set(CORE_ROUTES)];
  for (const route of coreRoutes) {
    for (const viewport of VIEWPORTS) {
      try {
        const response = await openPage(page, route, viewport);
        const item = {
          route,
          viewport: viewport.name,
          status: response?.status() ?? null,
          ...(await inspectLayout(page, route, viewport))
        };
        result.coreViewportResults.push(item);
        if (item.status !== null && item.status >= 400) {
          result.routeFailures.push({ route, status: item.status, viewport: viewport.name });
        }
        if (item.horizontalOverflow) result.overflowFailures.push(item);
        if (viewport.width === 390) {
          await capture(page, routeLabel(route) + "-390");
        }
      } catch (error) {
        result.routeFailures.push({
          route,
          viewport: viewport.name,
          error: error.message.slice(0, 260)
        });
      }
    }
  }

  // Percorre a vitrine geral para acionar o carregamento lazy de todas as imagens.
  // A captura fullPage, sozinha, não rola a página e pode deixar cards abaixo da dobra em placeholder.
  await openPage(page, "/catalogo/", { name: "mobile-390", width: 390, height: 844 });
  await page.waitForFunction(
    expected => document.querySelectorAll("#grid .product").length === expected,
    expectedCatalogCards,
    { timeout: 15000 }
  );
  // Aciona o carregamento lazy de cada imagem antes de validar a vitrine.
  await page.evaluate(async () => {
    const cards = [...document.querySelectorAll("#grid .product")];
    for (const card of cards) {
      card.scrollIntoView({ block: "center" });
      await new Promise(resolve => setTimeout(resolve, 35));
    }
  });
  await page.waitForFunction(
    expected => [...document.querySelectorAll("#grid .product-card-main-image")]
      .filter(image => image.complete && image.naturalWidth > 0).length === expected,
    expectedCatalogCards,
    { timeout: 30000 }
  );
  // A rolagem acima existe apenas para acionar lazy loading; volte ao topo
  // antes de medir a posição visível dos controles do painel.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => window.scrollY === 0);
  result.catalogFilterExperience = await page.evaluate(() => {
    const panel = document.querySelector(".catalog-filter-panel");
    const search = document.querySelector("#catalogSearchForm");
    const sort = document.querySelector(".catalog-sort-control");
    const sortSelect = document.querySelector("#catalogSort");
    const chips = document.querySelector("#chips");
    const visible = element => Boolean(
      element &&
      element.getClientRects().length &&
      getComputedStyle(element).display !== "none" &&
      getComputedStyle(element).visibility !== "hidden"
    );
    return {
      panelCount: document.querySelectorAll(".catalog-filter-panel").length,
      legacyDirectory: Boolean(document.querySelector(".catalog-category-directory")),
      legacyToggle: Boolean(document.querySelector("#toggleCatalogFilters")),
      filterExpandedByDefault: document.querySelector("#catalogFilterToggle")?.getAttribute("aria-expanded") === "false",
      filterToggleVisible: visible(document.querySelector("#catalogFilterToggle")),
      filterToggleTop: document.querySelector("#catalogFilterToggle")?.getBoundingClientRect().top || 0,
      searchInsidePanel: Boolean(panel && panel.contains(search)),
      sortInsidePanel: Boolean(panel && panel.contains(sortSelect)),
      categoriesInsidePanel: Boolean(panel && panel.contains(chips)),
      categoriesVisible: visible(chips),
      categoryLayout: chips ? getComputedStyle(chips).display : null,
      gridColumns: chips
        ? getComputedStyle(chips).gridTemplateColumns.split(" ").filter(Boolean).length
        : 0,
      categoryLabels: chips
        ? [...chips.querySelectorAll("button[data-categoria]")].map(button => button.textContent.trim())
        : [],
      sortOptions: sortSelect ? [...sortSelect.options].map(option => option.value) : [],
      filterHeaderColumns: panel?.querySelector(".catalog-filter-panel-head")
        ? getComputedStyle(panel.querySelector(".catalog-filter-panel-head")).gridTemplateColumns.split(" ").filter(Boolean).length
        : 0,
      headingHeight: panel?.querySelector(".catalog-filter-heading")?.getBoundingClientRect().height || 0,
      headingBottom: panel?.querySelector(".catalog-filter-heading")?.getBoundingClientRect().bottom || 0,
      sortTop: sort?.getBoundingClientRect().top || 0,
      sortDisplay: sort ? getComputedStyle(sort).display : null
    };
  });

  await page.locator("#catalogFilterToggle").click();
  await page.waitForFunction(() => {
    const chips = document.querySelector("#chips");
    return chips && getComputedStyle(chips).display === "grid" &&
      document.querySelector("#catalogFilterToggle")?.getAttribute("aria-expanded") === "true";
  });
  const expandedFilterLayout = await page.evaluate(() => {
    const chips = document.querySelector("#chips");
    return {
      visible: Boolean(chips && getComputedStyle(chips).display === "grid"),
      layout: chips ? getComputedStyle(chips).display : null,
      columns: chips ? getComputedStyle(chips).gridTemplateColumns.split(" ").filter(Boolean).length : 0
    };
  });
  Object.assign(result.catalogFilterExperience, {
    expandedCategoriesVisible: expandedFilterLayout.visible,
    expandedCategoryLayout: expandedFilterLayout.layout,
    expandedGridColumns: expandedFilterLayout.columns
  });
  await page.locator('#chips button[data-categoria="Lingerie"]').click();
  await page.waitForFunction(
    expected => document.querySelectorAll("#grid .product").length === expected &&
      document.querySelector("#catalogSizeFilterWrap") &&
      !document.querySelector("#catalogSizeFilterWrap").hidden,
    expectedLingerieCards,
    { timeout: 10000 }
  );

  const sizeOptions = await page.locator("#catalogSizeFilter option").evaluateAll(options =>
    options.map(option => option.value)
  );
  assert.deepEqual(sizeOptions, ["Todos", "P", "M", "U", "G", "GG", "G1"],
    "O filtro deve apresentar os tamanhos disponíveis na ordem definida pela Luxuriosa.");

  const sizeFilterResults = {};
  for (const size of sizeOptions.filter(value => value !== "Todos")) {
    await page.locator("#catalogSizeFilter").selectOption(size);

    const expectedNames = catalogData.produtos
      .filter(product => product.categoria === "Lingerie" || product.tipoProduto === "Lingerie")
      .filter(product => {
        const values = Array.isArray(product.tamanhos)
          ? product.tamanhos
          : String(product.tamanhos || "").split(/[,;/|]+/);
        const available = values.map(value => String(value || "").trim().toUpperCase());
        return available.includes(size) ||
          (available.includes("U") && ["P", "M", "G"].includes(size));
      })
      .map(product => product.nome)
      .sort();

    const actualNames = (await page.locator("#grid .product").evaluateAll(cards =>
      cards.map(card => (card.getAttribute("aria-label") || "").replace(/^Ver detalhes de /, ""))
    )).sort();

    assert.deepEqual(actualNames, expectedNames,
      "O filtro " + size + " deve exibir exatamente as peças compatíveis, incluindo tamanho único U apenas em P, M e G.");
    sizeFilterResults[size] = actualNames.length;
  }

  const firstAvailableSize = sizeOptions.find(value => value !== "Todos");
  const lingerieCountAfterSizeFilter = sizeFilterResults[firstAvailableSize];

  await page.locator("#catalogSizeFilter").selectOption("Todos");
  await page.waitForFunction(
    expected => document.querySelectorAll("#grid .product").length === expected,
    expectedLingerieCards,
    { timeout: 10000 }
  );

  const sizeFilter390 = await page.locator("#catalogSizeFilter").evaluate(element => {
    const rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      viewportWidth: document.documentElement.clientWidth,
      right: Math.round(rect.right)
    };
  });
  assert.ok(sizeFilter390.width > 0 && sizeFilter390.height >= 44 &&
    sizeFilter390.right <= sizeFilter390.viewportWidth + 1,
    "O filtro de tamanho deve caber na tela e manter área de toque confortável em 390 px: " +
    JSON.stringify(sizeFilter390));

  await page.locator("#catalogFilterToggle").click();
  await page.waitForFunction(() => {
    const chips = document.querySelector("#chips");
    return chips && getComputedStyle(chips).display === "grid" &&
      document.querySelector("#catalogFilterToggle")?.getAttribute("aria-expanded") === "true";
  });
  await page.locator('#chips button[data-categoria="Todos"]').click();
  await page.waitForFunction(
    expected => document.querySelectorAll("#grid .product").length === expected,
    expectedCatalogCards,
    { timeout: 10000 }
  );

  await page.locator("#catalogSearch").fill("gel");
  await page.waitForFunction(
    expected => {
      const count = document.querySelectorAll("#grid .product").length;
      return count > 0 && count < expected;
    },
    expectedCatalogCards,
    { timeout: 10000 }
  );
  const searchMatchCount = await page.locator("#grid .product").count();
  await page.locator("#catalogSearch").fill("");
  await page.waitForFunction(
    expected => document.querySelectorAll("#grid .product").length === expected,
    expectedCatalogCards,
    { timeout: 10000 }
  );

  result.catalogFilterExperience = {
    ...result.catalogFilterExperience,
    lingerieCount: expectedLingerieCards,
    sizeOptions,
    sizeFilterResults,
    firstAvailableSize,
    lingerieCountAfterSizeFilter,
    sizeFilter390,
    searchMatchCount
  };
  await capture(page, "catalogo-filtros-unificados-mobile-390");

  const catalogImages = page.locator("#grid .product-card-main-image");
  for (let index = 0; index < expectedCatalogCards; index++) {
    const image = catalogImages.nth(index);
    await image.scrollIntoViewIfNeeded();
    await page.waitForFunction(
      indexAtual => {
        const current = document.querySelectorAll("#grid .product-card-main-image")[indexAtual];
        return Boolean(current && current.complete);
      },
      index,
      { timeout: 10000 }
    );
    await image.evaluate(async current => {
      if (current.complete && current.naturalWidth > 0 && current.decode) {
        await current.decode().catch(() => {});
      }
    });
  }
  result.catalogCards = await catalogImages.evaluateAll(images =>
    images.map(image => {
      const frame = image.closest(".product-img") || image.parentElement;
      return {
        product: image.alt,
        src: image.getAttribute("src"),
        loaded: image.complete && image.naturalWidth > 0,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        frameWidth: frame?.clientWidth || 0,
        frameHeight: frame?.clientHeight || 0,
        squareFrame: Boolean(frame && frame.clientWidth > 0 && frame.clientHeight > 0 &&
          Math.abs(frame.clientWidth - frame.clientHeight) <= 2),
        objectFit: getComputedStyle(image).objectFit
      };
    })
  );
  result.catalogImageFailures = result.catalogCards.filter(item => !item.loaded);
  result.catalogImageFitFailures = result.catalogCards.filter(item => {
    const product = productsByName.get(item.product);
    return !product || item.objectFit !== expectedCatalogImageFit(product);
  });
  result.catalogCardFrameFailures = result.catalogCards.filter(item => !item.squareFrame);
  result.catalogCardPresentation = await page.locator("#grid .product").evaluateAll(cards =>
    cards.map(card => {
      const body = card.querySelector(".product-body");
      const title = card.querySelector(".product-body h3");
      const details = card.querySelector(".product-detail-link");
      const purchaseAction = card.querySelector(".product-purchase-row .btn");
      const rect = element => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { width: Math.round(box.width), height: Math.round(box.height) };
      };
      const bodyRect = rect(body);
      const detailRect = rect(details);
      const titleStyle = title ? getComputedStyle(title) : null;
      const lineHeight = titleStyle ? parseFloat(titleStyle.lineHeight) : 0;
      return {
        product: title?.textContent.trim() || "",
        titleLines: title && lineHeight ? Math.round(title.clientHeight / lineHeight) : 0,
        titleClamp: titleStyle?.webkitLineClamp || null,
        titleHyphens: titleStyle?.hyphens || null,
        detailWidthRatio: bodyRect && bodyRect.width && detailRect ? detailRect.width / bodyRect.width : 0,
        detailHeight: detailRect?.height || 0,
        detailsVisible: Boolean(details && details.getClientRects().length),
        purchaseAction: rect(purchaseAction)
      };
    })
  );
  await capture(page, "catalogo-completo-mobile-390");

  // Captura a gaveta real do carrinho após adicionar um produto pelo catálogo.
  // Mantém a verificação restrita ao navegador descartável da auditoria.
  await page.locator("#grid .product-cart-button").first().click();
  await page.locator("#cart.open").waitFor({ state: "visible", timeout: 8000 });
  await page.waitForFunction(() => {
    const items = document.querySelectorAll("#cartItems .cart-item").length;
    const footer = document.querySelector("#cartFooter");
    const checkout = document.querySelector("#cartCheckout");
    return items > 0 && footer && !footer.hidden && checkout;
  }, null, { timeout: 8000 });

  // O estado "visible" é atingido no início da transição CSS de abertura.
  // Aguarda a gaveta terminar de entrar na viewport antes de validar seu layout.
  await page.waitForFunction(() => {
    const cart = document.querySelector("#cart");
    if (!cart || !cart.classList.contains("open")) return false;
    const rect = cart.getBoundingClientRect();
    return rect.left >= -1 && rect.right <= window.innerWidth + 1;
  }, null, { timeout: 2000 });

  const inspectCartDrawer = async (viewportName) => page.evaluate((name) => {
    const cart = document.querySelector("#cart");
    const items = document.querySelector("#cartItems");
    const footer = document.querySelector("#cartFooter");
    const close = document.querySelector("#cartClose");
    const checkout = document.querySelector("#cartCheckout");
    const rect = element => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return {
        left: Math.round(box.left),
        right: Math.round(box.right),
        top: Math.round(box.top),
        bottom: Math.round(box.bottom),
        width: Math.round(box.width),
        height: Math.round(box.height)
      };
    };
    const cartRect = rect(cart);
    return {
      viewport: name,
      viewportWidth: document.documentElement.clientWidth,
      viewportHeight: document.documentElement.clientHeight,
      isOpen: Boolean(cart?.classList.contains("open")),
      ariaHidden: cart?.getAttribute("aria-hidden") || null,
      bodyScrollLocked: document.body.classList.contains("cart-open"),
      cart: cartRect,
      cartWithinViewport: Boolean(cartRect &&
        cartRect.left >= -1 && cartRect.right <= innerWidth + 1 &&
        cartRect.top >= -1 && cartRect.bottom <= innerHeight + 1),
      itemCount: items?.querySelectorAll(".cart-item").length || 0,
      itemsArea: rect(items),
      itemsScrollable: Boolean(items && items.scrollHeight > items.clientHeight),
      footerVisible: Boolean(footer && !footer.hidden &&
        getComputedStyle(footer).display !== "none"),
      footer: rect(footer),
      closeButton: rect(close),
      checkoutButton: rect(checkout),
      checkoutVisible: Boolean(checkout && checkout.getClientRects().length)
    };
  }, viewportName);

  result.cartDrawerMobile = await inspectCartDrawer("mobile-390");
  assert.ok(result.cartDrawerMobile.isOpen && result.cartDrawerMobile.ariaHidden === "false",
    "A gaveta do carrinho não abriu corretamente no mobile.");
  assert.ok(result.cartDrawerMobile.cartWithinViewport,
    "A gaveta do carrinho ultrapassa a viewport mobile: " + JSON.stringify(result.cartDrawerMobile.cart));
  assert.ok(result.cartDrawerMobile.itemCount > 0 &&
    result.cartDrawerMobile.footerVisible && result.cartDrawerMobile.checkoutVisible,
    "O resumo ou a ação de continuar não ficou visível no carrinho mobile.");
  assert.ok(result.cartDrawerMobile.closeButton?.width >= 40 &&
    result.cartDrawerMobile.closeButton?.height >= 40,
    "O botão de fechar do carrinho está pequeno no mobile.");

  if (SCREENSHOT_DIR) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "carrinho-com-item-mobile-390.png"),
      fullPage: false,
      animations: "disabled",
      timeout: 20000
    });
  }

  // A mesma gaveta deve permanecer contida e utilizável na experiência desktop.
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.waitForTimeout(180);
  result.cartDrawerDesktop = await inspectCartDrawer("desktop-1366");
  assert.ok(result.cartDrawerDesktop.isOpen && result.cartDrawerDesktop.cartWithinViewport,
    "A gaveta do carrinho ultrapassa a viewport desktop.");
  assert.ok(result.cartDrawerDesktop.footerVisible && result.cartDrawerDesktop.checkoutVisible,
    "O resumo ou a ação de continuar não ficou visível no carrinho desktop.");

  if (SCREENSHOT_DIR) {
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "carrinho-com-item-desktop-1366.png"),
      fullPage: false,
      animations: "disabled",
      timeout: 20000
    });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#cartClose").click();
  await page.locator("#cart.open").waitFor({ state: "hidden", timeout: 8000 });

  // Todos os cards do catálogo devem apontar para a página individual correspondente.
  const renderedCards = await page.locator("#grid .product").evaluateAll(cards =>
    cards.map(card => {
      const imageLink = card.querySelector(".product-image-link");
      const detailsLink = card.querySelector(".product-detail-link");
      return {
        label: card.getAttribute("aria-label") || "",
        tabIndex: card.tabIndex,
        imageHref: imageLink?.href || null,
        detailsHref: detailsLink?.href || null
      };
    })
  );
  const cardNavigationFailures = renderedCards.filter(card => {
    const product = catalogData.produtos.find(item =>
      card.label === "Ver detalhes de " + item.nome
    );
    const expectedHref = product?.pagina ? new URL(product.pagina, BASE_URL).href : null;
    return !expectedHref || card.tabIndex !== 0 ||
      card.imageHref !== expectedHref || card.detailsHref !== expectedHref;
  });
  result.catalogGridNavigation = {
    rendered: renderedCards.length,
    expected: expectedCatalogCards,
    failures: cardNavigationFailures
  };

  // A foto do card deve seguir o mesmo destino do link "Mais detalhes", sem abrir o modal.
  const firstImageLink = page.locator("#grid .product-image-link").first();
  await firstImageLink.waitFor({ state: "visible", timeout: 10000 });
  const imageLinkData = await firstImageLink.evaluate(link => ({
    href: link.getAttribute("href"),
    cardLabel: link.closest(".product")?.getAttribute("aria-label") || ""
  }));
  const linkedProduct = catalogData.produtos.find(product =>
    imageLinkData.cardLabel === "Ver detalhes de " + product.nome
  );
  const expectedImagePath = linkedProduct?.pagina
    ? new URL(linkedProduct.pagina, BASE_URL).pathname
    : null;
  const clickStaysOutsideCard = await firstImageLink.evaluate(link => {
    const card = link.closest(".product");
    let bubbledToCard = false;
    const watchCard = () => { bubbledToCard = true; };
    const preventNavigation = event => event.preventDefault();
    link.addEventListener("click", preventNavigation);
    card.addEventListener("click", watchCard);
    link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    card.removeEventListener("click", watchCard);
    link.removeEventListener("click", preventNavigation);
    return !bubbledToCard && !document.querySelector("#modal.open");
  });
  await Promise.all([
    page.waitForURL(url => url.pathname === expectedImagePath, { timeout: 10000 }),
    firstImageLink.click()
  ]);
  const actualImagePath = new URL(page.url()).pathname;
  result.catalogImageNavigation = {
    href: imageLinkData.href,
    expectedPath: expectedImagePath,
    actualPath: actualImagePath,
    destinationMatched: Boolean(expectedImagePath && actualImagePath === expectedImagePath),
    clickStaysOutsideCard
  };

  // Confere também se os quadros dos cards continuam utilizáveis na menor largura.
  await page.setViewportSize({ width: 320, height: 740 });
  result.catalogViewport320 = await inspectLayout(page, "/catalogo/ (cards 320 px)", {
    name: "mobile-320", width: 320, height: 740
  });
  if (result.catalogViewport320.horizontalOverflow) {
    result.overflowFailures.push(result.catalogViewport320);
  }

  // O menu mobile deve seguir a ordem aprovada, sem o link independente de Destaques ou submenus.
  await openPage(page, "/", { name: "mobile-390", width: 390, height: 844 });
  await page.locator("#burger").click();
  await page.locator("#navlinks.open").waitFor({ state: "visible", timeout: 8000 });
  await page.waitForTimeout(250);
  result.mobileMenu = await page.evaluate(() => {
    const menu = document.querySelector("#navlinks");
    const account = menu?.querySelector(".nav-drawer-account-area > .nav-account-primary");
    const shop = menu?.querySelector(":scope > .nav-link-shop");
    const help = menu?.querySelector(".nav-menu-group--help");
    const discover = menu?.querySelector(".nav-menu-group--discover");
    const rect = element => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { left: Math.round(box.left), right: Math.round(box.right),
        width: Math.round(box.width), height: Math.round(box.height) };
    };
    const visibleLinks = [...menu.querySelectorAll("a")].filter(link =>
      getComputedStyle(link).display !== "none" && link.getClientRects().length
    ).map(link => link.textContent.trim());
    const hiddenSubmenus = [...menu.querySelectorAll(
      ".nav-store-submenu, .nav-menu-group > .nav-submenu"
    )].every(item => getComputedStyle(item).display === "none");
    const visibleToggles = [...menu.querySelectorAll(
      ".nav-menu-group-toggle, .nav-store-submenu > summary"
    )].some(item => getComputedStyle(item).display !== "none");
    const firstDivider = help ? getComputedStyle(help).borderTopStyle : "none";
    const secondDivider = discover ? getComputedStyle(discover).borderTopStyle : "none";
    const links = [account, shop, ...[...(help?.querySelectorAll(":scope > a") || [])],
      ...[...(discover?.querySelectorAll(":scope > a") || [])]].filter(Boolean);
    const heights = links.map(item => Math.round(item.getBoundingClientRect().height));
    const fontSizes = links.map(item => getComputedStyle(item).fontSize);
    const fontWeights = links.map(item => getComputedStyle(item).fontWeight);
    return {
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      visibleLinks,
      expectedLinks: ["Minha conta", "Catálogo", "Atendimento", "Entregas",
        "Dúvidas frequentes", "Educação", "Experiências"],
      shop: rect(shop),
      accountFirst: Boolean(account && links[0] === account),
      hiddenSubmenus,
      visibleToggles,
      categoryGridVisible: (() => {
        const grid = menu?.querySelector(".nav-store-grid");
        return Boolean(grid && getComputedStyle(grid).display !== "none");
      })(),
      firstDivider,
      secondDivider,
      uniformHeights: heights.length === 7 && heights.every(value => value === heights[0]),
      uniformTypography: fontSizes.length === 7 && fontSizes.every(value => value === "14px") &&
        fontWeights.every(value => value === "500")
    };
  });
  result.mobileMenu.shopRowAligned = Boolean(
    result.mobileMenu.shop &&
    result.mobileMenu.shop.height >= 44 &&
    result.mobileMenu.document <= result.mobileMenu.viewport + 1
  );
  result.mobileMenu.navigationHierarchyCorrect =
    result.mobileMenu.visibleLinks.join("|") === result.mobileMenu.expectedLinks.join("|") &&
    result.mobileMenu.accountFirst &&
    result.mobileMenu.hiddenSubmenus &&
    !result.mobileMenu.visibleToggles &&
    !result.mobileMenu.categoryGridVisible &&
    result.mobileMenu.firstDivider === "solid" &&
    result.mobileMenu.secondDivider === "solid" &&
    result.mobileMenu.uniformHeights &&
    result.mobileMenu.uniformTypography;
  await capture(page, "menu-mobile-lista-aprovada-390");

  // Confere abertura, dimensões, rolagem, conteúdo e fechamento do menu em páginas representativas.
  const unifiedMenuSamples = [
    { route: "/produtos/1-dado-do-prazer-gay.html", name: "produto-detalhe" },
    { route: "/produtos/31-body-sensual-rendado-frente-unica.html", name: "produto-lingerie" },
    { route: "/catalogo/lingerie/", name: "vitrine-lingerie" },
    { route: "/atendimento.html", name: "atendimento" },
    { route: "/entregas/", name: "entregas" }
  ];
  for (const sample of unifiedMenuSamples) {
    await openPage(page, sample.route, { name: "mobile-390", width: 390, height: 844 });
    await page.waitForFunction(() => {
      const styleLink = [...document.querySelectorAll('link[rel="stylesheet"]')]
        .find(link => (link.href || "").includes("navigation.css"));
      const nav = document.querySelector("#navlinks");
      const backdrop = document.querySelector(".nav-drawer-backdrop");
      return Boolean(
        styleLink && styleLink.sheet &&
        document.querySelector("#burger") &&
        nav && backdrop &&
        getComputedStyle(nav).position === "fixed" &&
        getComputedStyle(backdrop).position === "fixed" &&
        Number(getComputedStyle(nav).zIndex) > Number(getComputedStyle(backdrop).zIndex)
      );
    }, null, { timeout: 10000 });

    await page.locator("#burger").click();
    await page.waitForFunction(() => {
      const nav = document.querySelector("#navlinks");
      const button = document.querySelector("#burger");
      const style = nav && getComputedStyle(nav);
      return Boolean(
        nav?.classList.contains("open") &&
        button?.getAttribute("aria-expanded") === "true" &&
        style && style.display !== "none" && style.visibility !== "hidden"
      );
    }, null, { timeout: 8000 }).catch(async () => {
      const state = await page.evaluate(() => {
        const nav = document.querySelector("#navlinks");
        const button = document.querySelector("#burger");
        const backdrop = document.querySelector(".nav-drawer-backdrop");
        const style = nav ? getComputedStyle(nav) : null;
        return {
          route: location.pathname,
          buttonExists: Boolean(button),
          buttonDisabled: button?.disabled ?? null,
          buttonExpanded: button?.getAttribute("aria-expanded") ?? null,
          buttonLabel: button?.getAttribute("aria-label") ?? null,
          menuExists: Boolean(nav),
          menuClasses: nav?.className ?? null,
          menuDisplay: style?.display ?? null,
          menuVisibility: style?.visibility ?? null,
          menuTransform: style?.transform ?? null,
          backdropClasses: backdrop?.className ?? null,
          headerClasses: nav?.closest("header")?.className ?? null
        };
      });
      throw new Error("O menu mobile não abriu após o clique: " + JSON.stringify(state));
    });
    await page.waitForFunction(() => {
      const nav = document.querySelector("#navlinks");
      if (!nav) return false;
      const rect = nav.getBoundingClientRect();
      return rect.left >= -1 && Math.abs(rect.right - innerWidth) <= 1;
    }, null, { timeout: 5000 });

    const interaction = await page.evaluate(() => {
      const nav = document.querySelector("#navlinks");
      const rect = nav?.getBoundingClientRect();
      const links = [...(nav?.querySelectorAll("a") || [])].filter(link =>
        getComputedStyle(link).display !== "none" && link.getClientRects().length
      );
      const visibleLinks = links.map(link => link.textContent.replace(/\s+/g, " ").trim());
      const hiddenSubmenus = [...(nav?.querySelectorAll(
        ".nav-account-submenu, .nav-store-submenu, .nav-menu-group > .nav-submenu"
      ) || [])].every(item => getComputedStyle(item).display === "none");
      const visibleToggles = [...(nav?.querySelectorAll(
        ".nav-menu-group-toggle, .nav-store-submenu > summary"
      ) || [])].some(item => getComputedStyle(item).display !== "none");
      const categoryGrid = nav?.querySelector(".nav-store-grid");
      return {
        open: nav?.classList.contains("open") || false,
        widthWithinViewport: Boolean(rect && rect.left >= -1 && rect.right <= innerWidth + 1),
        heightWithinViewport: Boolean(rect && rect.height <= innerHeight + 1),
        internalScroll: Boolean(nav && ["auto", "scroll"].includes(getComputedStyle(nav).overflowY)),
        backgroundLocked: document.body.classList.contains("mobile-menu-open"),
        visibleLinks,
        approvedLinksOnly: visibleLinks.join("|") === [
          "Minha conta", "Catálogo", "Atendimento", "Entregas",
          "Dúvidas frequentes", "Educação", "Experiências"
        ].join("|"),
        hiddenSubmenus,
        visibleToggles,
        categoryGridHidden: !categoryGrid || getComputedStyle(categoryGrid).display === "none",
        closeButtonPresent: Boolean(nav?.querySelector(".nav-drawer-close"))
      };
    });
    result.unifiedNavigationInteractions.push({ route: sample.route, ...interaction });
    if (!interaction.open || !interaction.widthWithinViewport || !interaction.heightWithinViewport ||
        !interaction.internalScroll || !interaction.backgroundLocked || !interaction.approvedLinksOnly ||
        !interaction.hiddenSubmenus || interaction.visibleToggles ||
        !interaction.categoryGridHidden || !interaction.closeButtonPresent) {
      result.unifiedNavigationFailures.push({ route: sample.route, ...interaction });
    }

    const closeHitTest = await page.evaluate(() => {
      const close = document.querySelector("#navlinks .nav-drawer-close");
      if (!close) return { reachable: false, reason: "botão de fechar ausente" };
      const rect = close.getBoundingClientRect();
      const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return { reachable: Boolean(target && (target === close || close.contains(target))) };
    });
    assert.ok(closeHitTest.reachable,
      "O botão de fechar do menu está encoberto em " + sample.route + ": " + JSON.stringify(closeHitTest));

    await capture(page, "menu-mobile-" + sample.name + "-390");
    await page.locator("#navlinks .nav-drawer-close").click();
    await page.locator("#navlinks.open").waitFor({ state: "hidden", timeout: 8000 });
  }

  // A página Experiências deve destacar Conexão a dois e Astrologia antes das demais opções.
  await openPage(page, "/experiencias/", { name: "mobile-390", width: 390, height: 844 });
  result.experiencesPresentationOrder = await page.evaluate(() => ({
    categories: [...document.querySelectorAll("#experienceCategories .experience-category-card strong")]
      .map(item => item.textContent.trim()),
    featured: [...document.querySelectorAll("#experienceGrid > .card")]
      .map(item => item.querySelector("h3")?.textContent.trim() || ""),
    filters: [...document.querySelectorAll(".filters button[data-filter]")]
      .map(item => item.getAttribute("data-filter"))
  }));
  await capture(page, "experiencias-ordem-mobile-390");

  // Inspeção específica dos cards: preenchimento, carregamento e percentual estimado de corte.
  await openPage(page, "/catalogo/lingerie/", { name: "mobile-390", width: 390, height: 844 });
  await page.evaluate(() => {
    document.querySelectorAll("#grid img[loading='lazy']").forEach(img => { img.loading = "eager"; });
  });
  await page.waitForFunction(
    () => document.querySelectorAll("#grid .product-card-main-image").length > 0,
    null,
    { timeout: 15000 }
  );
  await page.waitForFunction(
    expected => [...document.querySelectorAll("#grid .product-card-main-image")].length === expected,
    expectedLingerieCards,
    { timeout: 15000 }
  );
  await page.evaluate(async () => {
    const images = [...document.querySelectorAll("#grid .product-card-main-image")];
    await Promise.all(images.map(async image => {
      image.loading = "eager";
      if (!image.complete || image.naturalWidth === 0) {
        await new Promise(resolve => {
          image.addEventListener("load", resolve, { once: true });
          image.addEventListener("error", resolve, { once: true });
        });
      }
      if (image.complete && image.naturalWidth > 0 && image.decode) {
        await image.decode().catch(() => {});
      }
    }));
  });
  result.lingerieCards = await page.locator("#grid .product-card-main-image").evaluateAll(images =>
    images.map(image => {
      const frame = image.closest(".product-img") || image.parentElement;
      const frameWidth = frame?.clientWidth || 0;
      const frameHeight = frame?.clientHeight || 0;
      const imageRatio = image.naturalWidth && image.naturalHeight
        ? image.naturalWidth / image.naturalHeight
        : 0;
      const frameRatio = frameWidth && frameHeight ? frameWidth / frameHeight : 0;
      const visibleRatio = imageRatio && frameRatio
        ? Math.min(imageRatio / frameRatio, frameRatio / imageRatio, 1)
        : 0;
      return {
        product: image.alt,
        src: image.getAttribute("src"),
        loaded: image.complete && image.naturalWidth > 0,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        frameWidth,
        frameHeight,
        squareFrame: Boolean(frameWidth > 0 && frameHeight > 0 &&
          Math.abs(frameWidth - frameHeight) <= 2),
        objectFit: getComputedStyle(image).objectFit,
        objectPosition: getComputedStyle(image).objectPosition,
        estimatedCropPercent: visibleRatio ? Math.round((1 - visibleRatio) * 100) : null
      };
    })
  );

  await capture(page, "lingerie-cards-mobile-390");

  const missingLingerieImages = result.lingerieCards.filter(item => !item.loaded);
  const wrongFit = result.lingerieCards.filter(item => {
    const product = productsByName.get(item.product);
    return !product || item.objectFit !== expectedCatalogImageFit(product);
  });
  const nonSquareLingerieFrames = result.lingerieCards.filter(item => !item.squareFrame);
  result.lingerieCropWarnings = result.lingerieCards.filter(item =>
    item.estimatedCropPercent !== null && item.estimatedCropPercent > 20
  );
  if (missingLingerieImages.length) {
    result.imageFailures = missingLingerieImages;
  }
  if (wrongFit.length) {
    result.imageFitFailures = wrongFit;
  }
  if (nonSquareLingerieFrames.length) {
    result.lingerieFrameFailures = nonSquareLingerieFrames;
  }

  // Registra a geometria da tabela de entregas na menor largura testada.
  await openPage(page, "/entregas/", { name: "mobile-320", width: 320, height: 740 });
  result.deliveryTable320 = await page.evaluate(() => {
    const table = document.querySelector(".delivery-comparison");
    const wrapper = document.querySelector(".delivery-table-wrap");
    const rect = element => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { left: Math.round(box.left), right: Math.round(box.right), width: Math.round(box.width) };
    };
    return {
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      wrapper: rect(wrapper),
      table: rect(table),
      rows: [...(table?.querySelectorAll("tbody tr") || [])].map(row => ({
        row: rect(row),
        heading: rect(row.querySelector("th"))
      }))
    };
  });
  await capture(page, "entregas-mobile-320");

  // A área de conteúdo do card também navega para a mesma página individual.
  await openPage(page, "/catalogo/", { name: "mobile-390", width: 390, height: 844 });
  await page.waitForFunction(
    () => document.querySelectorAll("#grid .product").length > 0,
    null,
    { timeout: 15000 }
  );
  const firstCard = page.locator("#grid .product").first();
  const firstCardName = await firstCard.locator(".product-body h3").innerText();
  const firstCardHref = await firstCard.locator(".product-image-link").getAttribute("href");
  const firstCardPath = new URL(firstCardHref, BASE_URL).pathname;
  await Promise.all([
    page.waitForURL(url => url.pathname === firstCardPath, { timeout: 10000 }),
    firstCard.locator(".product-body h3").click()
  ]);
  result.catalogBodyNavigation = {
    name: firstCardName,
    expectedPath: firstCardPath,
    actualPath: new URL(page.url()).pathname,
    destinationMatched: new URL(page.url()).pathname === firstCardPath,
    modalOpened: Boolean(await page.locator("#modal.open").count())
  };
  await capture(page, "produto-aberto-pelo-corpo-card-mobile-390");

  // A mesma regra vale na vitrine específica de Lingerie, mesmo com URL de diretório.
  await openPage(page, "/catalogo/lingerie/", { name: "mobile-390", width: 390, height: 844 });
  await page.waitForFunction(
    expected => document.querySelectorAll("#grid .product").length === expected,
    expectedLingerieCards,
    { timeout: 15000 }
  );
  const lingerieCard = page.locator("#grid .product").filter({
    hasText: "Body Sensual Rendado — Frente Única"
  }).first();
  const lingerieCardHref = await lingerieCard.locator(".product-image-link").getAttribute("href");
  const lingerieCardPath = new URL(lingerieCardHref, BASE_URL).pathname;
  await Promise.all([
    page.waitForURL(url => url.pathname === lingerieCardPath, { timeout: 10000 }),
    lingerieCard.locator(".product-body h3").click()
  ]);
  result.lingerieBodyNavigation = {
    expectedPath: lingerieCardPath,
    actualPath: new URL(page.url()).pathname,
    destinationMatched: new URL(page.url()).pathname === lingerieCardPath,
    modalOpened: Boolean(await page.locator("#modal.open").count())
  };
  await capture(page, "lingerie-aberta-pelo-corpo-card-mobile-390");

  // Confirma o mesmo comportamento na menor largura e verifica o layout da página individual.
  await openPage(page, "/catalogo/lingerie/", { name: "mobile-320", width: 320, height: 740 });
  await page.waitForFunction(
    expected => document.querySelectorAll("#grid .product").length === expected,
    expectedLingerieCards,
    { timeout: 15000 }
  );
  const sizeFilter320 = await page.locator("#catalogSizeFilter").evaluate(element => {
    const rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      viewportWidth: document.documentElement.clientWidth,
      right: Math.round(rect.right)
    };
  });
  assert.ok(sizeFilter320.width > 0 && sizeFilter320.height >= 44 &&
    sizeFilter320.right <= sizeFilter320.viewportWidth + 1,
    "O filtro de tamanho deve caber na tela e manter área de toque confortável em 320 px: " +
    JSON.stringify(sizeFilter320));
  const sizeFilterLayout320 = await inspectLayout(
    page,
    "/catalogo/lingerie/ (filtro 320 px)",
    { name: "mobile-320", width: 320, height: 740 }
  );
  assert.equal(sizeFilterLayout320.horizontalOverflow, false,
    "O filtro de tamanhos da lingerie não deve gerar rolagem horizontal em 320 px: " +
    JSON.stringify(sizeFilterLayout320));
  result.catalogSizeFilterMobile = {
    mobile320: sizeFilter320,
    mobile390: sizeFilter390,
    layout320: sizeFilterLayout320
  };

  const lingerieCard320 = page.locator("#grid .product").filter({
    hasText: "Body Sensual Rendado — Frente Única"
  }).first();
  const lingerieHref320 = await lingerieCard320.locator(".product-image-link").getAttribute("href");
  const lingeriePath320 = new URL(lingerieHref320, BASE_URL).pathname;
  await Promise.all([
    page.waitForURL(url => url.pathname === lingeriePath320, { timeout: 10000 }),
    lingerieCard320.locator(".product-body h3").click()
  ]);
  result.lingerieBodyNavigation320 = {
    expectedPath: lingeriePath320,
    actualPath: new URL(page.url()).pathname,
    destinationMatched: new URL(page.url()).pathname === lingeriePath320,
    modalOpened: Boolean(await page.locator("#modal.open").count()),
    ...(await inspectLayout(page, lingeriePath320, { name: "mobile-320", width: 320, height: 740 }))
  };
  await capture(page, "lingerie-produto-mobile-320");

  // Confere a escala da foto principal em todas as páginas individuais e a troca de miniaturas onde houver galeria.
  const productsWithPage = catalogData.produtos.filter(product => product.pagina);
  for (const product of productsWithPage) {
    const route = product.pagina.charAt(0) === "/" ? product.pagina : "/" + product.pagina;
    try {
      const pageViewport = Number(product.id) === 31
        ? { name: "mobile-360", width: 360, height: 800 }
        : { name: "mobile-390", width: 390, height: 844 };
      await openPage(page, route, pageViewport);
      const mainImage = page.locator(".product-detail-image > img").first();
      await page.waitForFunction(() => {
        const image = document.querySelector(".product-detail-image > img");
        return Boolean(image && image.complete && image.naturalWidth > 0);
      }, null, { timeout: 10000 });
      await page.waitForSelector("#luxProductImageViewer", { state: "attached", timeout: 10000 });

      const productImages = Array.isArray(product.imagens)
        ? product.imagens.filter(image => typeof image === "string" && image.trim())
        : [];
      if (product.imagem && !productImages.includes(product.imagem)) productImages.unshift(product.imagem);
      const expectedThumbCount = productImages.length > 1 ? productImages.length : 0;
      const gallery = page.locator(".product-detail-gallery");
      const galleryCount = await gallery.count();
      const thumbCount = galleryCount ? await gallery.locator("button").count() : 0;
      const initialSrc = await mainImage.getAttribute("src");

      const imageLayout = await page.evaluate(() => {
        const layout = document.querySelector(".product-detail-layout");
        const frame = document.querySelector(".product-detail-image");
        const image = frame?.querySelector(":scope > img");
        const galleryElement = frame?.querySelector(".product-detail-gallery");
        const title = document.querySelector(".product-detail-copy h1");
        const price = document.querySelector(".product-detail-copy .product-detail-price");
        const actions = document.querySelector(".product-detail-copy .product-detail-actions");
        const buyButton = document.querySelector(".product-detail-actions .product-detail-add-to-cart");
        const description = document.querySelector(".product-detail-copy .product-detail-description");
        const frameRect = frame?.getBoundingClientRect();
        const imageRect = image?.getBoundingClientRect();
        const titleRect = title?.getBoundingClientRect();
        const priceRect = price?.getBoundingClientRect();
        const actionsRect = actions?.getBoundingClientRect();
        const buyButtonRect = buyButton?.getBoundingClientRect();
        const descriptionRect = description?.getBoundingClientRect();
        const galleryStyle = galleryElement ? getComputedStyle(galleryElement) : null;
        const thumbRects = [...(galleryElement?.querySelectorAll(".product-detail-gallery-thumb") || [])]
          .map(thumb => thumb.getBoundingClientRect());
        const galleryRect = galleryElement?.getBoundingClientRect();
        const groupLeft = thumbRects.length ? Math.min(...thumbRects.map(rect => rect.left)) : 0;
        const groupRight = thumbRects.length ? Math.max(...thumbRects.map(rect => rect.right)) : 0;
        const groupCenterDelta = galleryRect && thumbRects.length
          ? Math.abs((groupLeft + groupRight) / 2 - (galleryRect.left + galleryRect.right) / 2)
          : null;
        const purchaseOrderCorrect = Boolean(
          titleRect && frameRect && priceRect && actionsRect && descriptionRect &&
          titleRect.bottom <= frameRect.top + 2 &&
          frameRect.bottom <= Math.min(priceRect.top, actionsRect.top) + 2 &&
          descriptionRect.top >= actionsRect.bottom - 2
        );
        return {
          frameWidth: frame?.clientWidth || 0,
          frameHeight: Math.round(frameRect?.height || 0),
          imageHeight: Math.round(imageRect?.height || 0),
          naturalWidth: image?.naturalWidth || 0,
          naturalHeight: image?.naturalHeight || 0,
          viewportHeight: window.innerHeight,
          imageObjectFit: image ? getComputedStyle(image).objectFit : "",
          imageObjectPosition: image ? getComputedStyle(image).objectPosition : "",
          imageZoom: image ? (getComputedStyle(image).transform === "none" ? 1 : Number(new DOMMatrixReadOnly(getComputedStyle(image).transform).a.toFixed(2))) : 1,
          titleTop: titleRect ? Math.round(titleRect.top) : null,
          frameTop: frameRect ? Math.round(frameRect.top) : null,
          priceTop: priceRect ? Math.round(priceRect.top) : null,
          actionsTop: actionsRect ? Math.round(actionsRect.top) : null,
          descriptionTop: descriptionRect ? Math.round(descriptionRect.top) : null,
          priceVisible: Boolean(priceRect && priceRect.top < window.innerHeight && priceRect.bottom > 0),
          purchaseButtonVisible: Boolean(buyButtonRect && buyButtonRect.top < window.innerHeight && buyButtonRect.bottom > 0),
          purchaseButtonFullyVisible: Boolean(buyButtonRect && buyButtonRect.top >= 0 && buyButtonRect.bottom <= window.innerHeight),
          purchasePricePosition: price ? getComputedStyle(price).position : "",
          purchaseButtonPosition: buyButton ? getComputedStyle(buyButton).position : "",
          purchaseOrderCorrect,
          layoutDisplay: layout ? getComputedStyle(layout).display : "",
          copyDisplay: getComputedStyle(document.querySelector(".product-detail-copy")).display,
          imageWidth: imageRect?.width || 0,
          imageFillRatio: frame?.clientWidth && imageRect
            ? Number((imageRect.width / frame.clientWidth).toFixed(3))
            : 0,
          imageCenterDelta: frameRect && imageRect
            ? Number(Math.abs((imageRect.left + imageRect.right) / 2 - (frameRect.left + frameRect.right) / 2).toFixed(2))
            : null,
          groupCenterDelta: groupCenterDelta === null ? null : Number(groupCenterDelta.toFixed(2)),
          galleryFlexWrap: galleryStyle?.flexWrap || null,
          galleryOverflowX: galleryStyle?.overflowX || null,
          galleryJustifyContent: galleryStyle?.justifyContent || null
        };
      });

      if (Number(product.id) === 31) result.productGalleryLayout = imageLayout;

      if (!result.productImageViewerChecks.portrait || !result.productImageViewerChecks.landscape) {
        const originalImageSource = await mainImage.getAttribute("src");
        const orientationFixtures = [
          { orientation: "portrait", width: 400, height: 800 },
          { orientation: "landscape", width: 1400, height: 800 }
        ];

        for (const fixture of orientationFixtures) {
          if (result.productImageViewerChecks[fixture.orientation]) continue;

          const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + fixture.width +
            '" height="' + fixture.height + '" viewBox="0 0 ' + fixture.width + ' ' + fixture.height +
            '"><rect width="100%" height="100%" fill="#A35462"/><circle cx="' +
            (fixture.width / 2) + '" cy="' + (fixture.height / 2) + '" r="' +
            Math.min(fixture.width, fixture.height) / 5 + '" fill="#d4af7c"/></svg>';
          const dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

          await mainImage.evaluate((image, source) => {
            image.src = source;
          }, dataUrl);
          await page.waitForFunction(() => {
            const image = document.querySelector(".product-detail-image > img");
            return Boolean(image && image.complete && image.naturalWidth > 0);
          }, null, { timeout: 5000 });

          await mainImage.click();
          const viewer = page.locator("#luxProductImageViewer");
          await viewer.waitFor({ state: "visible", timeout: 5000 });
          await page.waitForFunction(() => {
            const image = document.querySelector("#luxProductImageViewer img");
            return Boolean(image && image.complete && image.naturalWidth > 0);
          }, null, { timeout: 5000 });

          const initialViewerFocus = await page.evaluate(() => {
            const root = document.querySelector("#luxProductImageViewer");
            const close = root?.querySelector(".lux-product-image-viewer-close");
            return Boolean(root && close && document.activeElement === close);
          });
          assert.ok(initialViewerFocus, "Ao abrir, o foco deve ir para o botão de fechar do visualizador.");

          await page.keyboard.press("Shift+Tab");
          const shiftTabStayedInside = await page.evaluate(() => {
            const root = document.querySelector("#luxProductImageViewer");
            return Boolean(root && root.contains(document.activeElement));
          });
          assert.ok(shiftTabStayedInside, "Shift+Tab não pode levar o foco para trás do visualizador.");

          await page.keyboard.press("Tab");
          const tabStayedInside = await page.evaluate(() => {
            const root = document.querySelector("#luxProductImageViewer");
            return Boolean(root && root.contains(document.activeElement));
          });
          assert.ok(tabStayedInside, "Tab não pode levar o foco para fora do visualizador.");

          const metrics = await page.evaluate(() => {
            const root = document.querySelector("#luxProductImageViewer");
            const image = root?.querySelector("img");
            const rect = image?.getBoundingClientRect();
            const toolbar = root?.querySelector(".lux-product-image-viewer-toolbar");
            return {
              orientation: root?.dataset.orientation || "",
              imageHeight: Math.round(rect?.height || 0),
              viewportHeight: innerHeight,
              toolbarVisible: Boolean(toolbar && !toolbar.hidden && getComputedStyle(toolbar).display !== "none"),
              zoom: Number(image?.dataset.zoom || "1")
            };
          });

          assert.equal(metrics.orientation, fixture.orientation,
            "O visualizador deve identificar corretamente a orientação da imagem.");
          assert.ok(metrics.imageHeight > 0 && metrics.imageHeight <= metrics.viewportHeight * 0.82,
            "A imagem deve caber integralmente na área de aproximadamente 80% da tela.");
          if (fixture.orientation === "portrait") {
            assert.equal(metrics.toolbarVisible, false,
              "Fotos verticais devem manter a visualização limpa, sem controles de zoom.");
          } else {
            assert.equal(metrics.toolbarVisible, true,
              "Fotos horizontais devem apresentar controles de zoom.");
            await viewer.locator("[data-zoom-in]").click();
            const zoom = await viewer.locator("img").getAttribute("data-zoom");
            assert.ok(Number(zoom) > 1,
              "O controle de zoom deve ampliar a foto horizontal.");

            await viewer.locator("[data-reset]").click();
            await page.evaluate(() => {
              const stage = document.querySelector("#luxProductImageViewer .lux-product-image-viewer-stage");
              if (!stage) throw new Error("Palco do visualizador não encontrado.");
              stage.setPointerCapture = function () {};
              const emitir = (type, pointerId, clientX) => stage.dispatchEvent(new PointerEvent(type, {
                bubbles: true, pointerId, pointerType: "touch",
                isPrimary: pointerId === 1, clientX, clientY: 180,
                button: 0, buttons: type === "pointerup" ? 0 : 1
              }));
              emitir("pointerdown", 1, 100);
              emitir("pointerdown", 2, 200);
              emitir("pointermove", 1, 50);
              emitir("pointermove", 2, 250);
            });
            const pinchZoom = await viewer.locator("img").getAttribute("data-zoom");
            assert.ok(Number(pinchZoom) > 1,
              "O gesto de pinça deve ampliar a foto horizontal.");
            await page.evaluate(() => {
              const stage = document.querySelector("#luxProductImageViewer .lux-product-image-viewer-stage");
              stage?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, pointerType: "touch" }));
              stage?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 2, pointerType: "touch" }));
            });

            const panCoverage = await page.evaluate(() => {
              const stage = document.querySelector("#luxProductImageViewer .lux-product-image-viewer-stage");
              const image = document.querySelector("#luxProductImageViewer img");
              if (!stage || !image) throw new Error("Imagem ou palco ausente durante o teste de arraste.");
              stage.setPointerCapture = function () {};

              function arrastar(pointerId, destinoX) {
                const inicioX = 160;
                const emitir = (type, x) => stage.dispatchEvent(new PointerEvent(type, {
                  bubbles: true,
                  pointerId,
                  pointerType: "touch",
                  isPrimary: true,
                  clientX: x,
                  clientY: 180,
                  button: 0,
                  buttons: type === "pointerup" ? 0 : 1
                }));
                emitir("pointerdown", inicioX);
                emitir("pointermove", destinoX);
                const stageRect = stage.getBoundingClientRect();
                const imageRect = image.getBoundingClientRect();
                const coversStage = imageRect.left <= stageRect.left + 2 &&
                  imageRect.right >= stageRect.right - 2;
                // Libera cada ponteiro antes de simular o próximo arraste.
                emitir("pointerup", destinoX);
                return {
                  coversStage,
                  imageLeft: Math.round(imageRect.left),
                  imageRight: Math.round(imageRect.right),
                  stageLeft: Math.round(stageRect.left),
                  stageRight: Math.round(stageRect.right),
                  zoom: Number(image.dataset.zoom || "1")
                };
              }

              return {
                positive: arrastar(3, 12000),
                negative: arrastar(4, -12000)
              };
            });
            metrics.zoom = Number(pinchZoom);
            metrics.panCoverage = panCoverage;
            assert.ok(panCoverage.positive.coversStage && panCoverage.negative.coversStage,
              "O arraste não pode deslocar a foto horizontal para fora da área visível: " +
              JSON.stringify(panCoverage));
          }

          result.productImageViewerChecks[fixture.orientation] = metrics;
          await viewer.locator(".lux-product-image-viewer-close").click();
          await viewer.waitFor({ state: "hidden" });
          const focusRestoredToImage = await mainImage.evaluate(image => document.activeElement === image);
          assert.ok(focusRestoredToImage, "Ao fechar, o foco deve voltar à imagem que abriu o visualizador.");
        }

        await mainImage.evaluate((image, source) => {
          image.src = source;
        }, originalImageSource);
        await page.waitForFunction(() => {
          const image = document.querySelector(".product-detail-image > img");
          return Boolean(image && image.complete && image.naturalWidth > 0);
        }, null, { timeout: 5000 });
      }

      let changedAfterClick = expectedThumbCount === 0;
      if (expectedThumbCount > 1 && thumbCount > 1) {
        const secondThumb = gallery.locator("button").nth(1);
        const expectedSrc = await secondThumb.locator("img").getAttribute("src");
        await secondThumb.click();
        changedAfterClick = (await mainImage.getAttribute("src")) === expectedSrc;
      }
      const item = {
        id: product.id, route, expected: expectedThumbCount, actual: thumbCount,
        changedAfterClick, initialSrc, ...imageLayout
      };
      result.productGalleries.push(item);
      result.productPurchaseVisibility.push({
        id: product.id,
        route,
        viewportHeight: item.viewportHeight,
        purchaseOrderCorrect: item.purchaseOrderCorrect,
        titleTop: item.titleTop,
        frameTop: item.frameTop,
        priceTop: item.priceTop,
        actionsTop: item.actionsTop,
        descriptionTop: item.descriptionTop
      });
      if (thumbCount !== expectedThumbCount || !changedAfterClick ||
          item.imageFillRatio < 0.98 || item.imageCenterDelta > 2 ||
          item.imageObjectFit !== "contain" ||
          item.imageObjectPosition !== "50% 50%" ||
          item.imageZoom !== 1 ||
          item.imageHeight < item.viewportHeight * 0.64 ||
          item.imageHeight > item.viewportHeight * 0.72 ||
          item.purchasePricePosition !== "static" ||
          item.purchaseButtonPosition !== "static" ||
          item.copyDisplay !== "contents" ||
          item.layoutDisplay !== "grid" ||
          !item.purchaseOrderCorrect ||
          (expectedThumbCount > 1 &&
            (item.galleryFlexWrap !== "nowrap" || item.galleryOverflowX !== "auto" || item.galleryJustifyContent !== "center"))) {
        result.productGalleryFailures.push(item);
      }
      if (expectedThumbCount > 1) await capture(page, "produto-galeria-" + product.id + "-mobile");
    } catch (error) {
      const item = { id: product.id, route, error: error.message.slice(0, 220) };
      result.productGalleries.push(item);
      result.productGalleryFailures.push(item);
    }
  }

  // Fixtures temporárias: verificam estados comerciais sem alterar data/produtos.json.
  const availabilityPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await availabilityPage.route("**/data/produtos.json", async route => {
    const response = await route.fetch();
    const payload = await response.json();
    const template = payload.produtos.find(item =>
      !item.esgotado && !item.preVenda && !item.sobConsulta
    ) || payload.produtos[0];

    const fixture = (id, nome, state) => ({
      ...template,
      id,
      nome,
      pagina: null,
      novo: false,
      destaque: false,
      maisVendido: false,
      esgotado: false,
      preVenda: false,
      sobConsulta: false,
      ...state
    });

    payload.config = { ...(payload.config || {}), preVendaVisivel: true };
    payload.produtos.push(
      fixture(99101, "Fixture — Disponível", {}),
      fixture(99102, "Fixture — Esgotado", { esgotado: true }),
      fixture(99103, "Fixture — Pré-venda", { preVenda: true }),
      fixture(99104, "Fixture — Sob consulta", { sobConsulta: true })
    );
    await route.fulfill({ response, body: JSON.stringify(payload) });
  });

  await openPage(availabilityPage, "/catalogo/", { name: "mobile-390", width: 390, height: 844 });
  await availabilityPage.waitForFunction(expected =>
    document.querySelectorAll("#grid .product[data-availability-state]").length >= expected + 4,
    expectedCatalogCards,
    { timeout: 12000 }
  );

  const renderedStates = await availabilityPage.locator("#grid .product").evaluateAll(cards =>
    cards.filter(card => card.querySelector(".product-body h3")?.textContent.trim().startsWith("Fixture —"))
      .map(card => ({
        name: card.querySelector(".product-body h3")?.textContent.trim(),
        state: card.dataset.availabilityState,
        badge: card.querySelector(".badges .badge")?.textContent.trim() || "",
        action: card.querySelector(".product-purchase-row .btn")?.textContent.trim() || "",
        isCartAction: Boolean(card.querySelector(".product-purchase-row .product-cart-button")),
        actionClass: [...(card.querySelector(".product-purchase-row .btn")?.classList || [])]
          .find(name => name.startsWith("product-state-button--")) || ""
      }))
  );
  const states = Object.fromEntries(renderedStates.map(item => [item.name, item]));

  assert.deepEqual(states["Fixture — Disponível"], {
    name: "Fixture — Disponível",
    state: "disponivel",
    badge: "",
    action: "Adicionar",
    isCartAction: true,
    actionClass: ""
  }, "Produtos disponíveis devem oferecer Adicionar ao carrinho.");
  assert.deepEqual(states["Fixture — Esgotado"], {
    name: "Fixture — Esgotado",
    state: "esgotado",
    badge: "Esgotado",
    action: "Avise-me quando voltar",
    isCartAction: false,
    actionClass: "product-state-button--esgotado"
  }, "Produtos esgotados não podem aparentar disponibilidade.");
  assert.deepEqual(states["Fixture — Pré-venda"], {
    name: "Fixture — Pré-venda",
    state: "pre-venda",
    badge: "Pré-venda",
    action: "Consultar disponibilidade",
    isCartAction: false,
    actionClass: "product-state-button--pre-venda"
  }, "Pré-venda deve consultar, sem receber classe de adicionar ao carrinho.");
  assert.deepEqual(states["Fixture — Sob consulta"], {
    name: "Fixture — Sob consulta",
    state: "sob-consulta",
    badge: "Sob consulta",
    action: "Consultar no WhatsApp",
    isCartAction: false,
    actionClass: "product-state-button--sob-consulta"
  }, "Itens sob consulta devem mostrar seu estado e ação próprios.");

  await availabilityPage.close();

} finally {
  await browser.close();
}

const failed = result.routeFailures.length > 0 ||
  result.overflowFailures.length > 0 ||
  result.simpleSignup.failures.length > 0 ||
  (result.imageFailures || []).length > 0 ||
  (result.imageFitFailures || []).length > 0 ||
  (result.lingerieFrameFailures || []).length > 0 ||
  result.catalogImageFailures.length > 0 ||
  result.catalogImageFitFailures.length > 0 ||
  result.catalogFilterExperience?.panelCount !== 1 ||
  result.catalogFilterExperience?.legacyDirectory ||
  result.catalogFilterExperience?.legacyToggle ||
  !result.catalogFilterExperience?.searchInsidePanel ||
  !result.catalogFilterExperience?.sortInsidePanel ||
  !result.catalogFilterExperience?.categoriesInsidePanel ||
  result.catalogFilterExperience?.categoriesVisible !== false ||
  result.catalogFilterExperience?.categoryLayout !== "none" ||
  result.catalogFilterExperience?.expandedCategoriesVisible !== true ||
  result.catalogFilterExperience?.expandedCategoryLayout !== "grid" ||
  result.catalogFilterExperience?.expandedGridColumns !== 2 ||
  result.catalogFilterExperience?.lingerieCount !== expectedLingerieCards ||
  result.catalogFilterExperience?.lingerieCountAfterSizeFilter < 1 ||
  result.catalogFilterExperience?.lingerieCountAfterSizeFilter > expectedLingerieCards ||
  result.catalogFilterExperience?.searchMatchCount < 1 ||
  result.catalogCardFrameFailures.length > 0 ||
  result.catalogCardPresentation.length !== expectedCatalogCards ||
  result.catalogCardPresentation.some(item =>
    !item.detailsVisible || item.detailWidthRatio <= 0 || item.detailWidthRatio > 0.86 ||
    item.detailHeight < 40 ||
    item.titleClamp !== "3" || item.titleHyphens !== "none" || item.titleLines < 2 || item.titleLines > 3 ||
    !item.purchaseAction || item.purchaseAction.width < 40 || item.purchaseAction.height < 40
  ) ||
  result.productGalleryFailures.length > 0 ||
  result.productPurchaseVisibility.length !== result.productGalleries.length ||
  result.productPurchaseVisibility.some(item => !item.purchaseOrderCorrect) ||
  !result.productImageViewerChecks.portrait ||
  !result.productImageViewerChecks.landscape ||
  result.mobileTouchTargetFailures.length > 0 ||
  result.mobileTouchTargetComfortFailures.length > 0 ||
  result.unifiedNavigationFailures.length > 0 ||
  !result.mobileMenu?.navigationHierarchyCorrect ||

  result.experiencesPresentationOrder?.categories.join("|") !== "Conexão a dois|Astrologia|Quizzes|Desafios" ||
  result.experiencesPresentationOrder?.featured.join("|") !==
    "Conexão a dois.|Seu signo, suas descobertas.|Descubra seu estilo.|Mitos ou verdades?|Pequenas descobertas." ||
  result.experiencesPresentationOrder?.filters.join("|") !== "all|couple|astrology|quiz|challenge|favorites" ||
  result.catalogGridNavigation?.failures.length > 0 ||
  result.catalogGridNavigation?.rendered !== expectedCatalogCards ||
  !result.catalogImageNavigation?.destinationMatched ||
  !result.catalogBodyNavigation?.destinationMatched ||
  result.catalogBodyNavigation?.modalOpened ||
  !result.lingerieBodyNavigation?.destinationMatched ||
  result.lingerieBodyNavigation?.modalOpened ||
  !result.lingerieBodyNavigation320?.destinationMatched ||
  result.lingerieBodyNavigation320?.modalOpened ||
  result.lingerieBodyNavigation320?.horizontalOverflow ||
  !result.catalogImageNavigation?.clickStaysOutsideCard ||
  !result.productGalleryLayout ||
  result.productGalleryLayout.imageFillRatio < 0.84 ||
  result.productGalleryLayout.groupCenterDelta > 2;

console.log(JSON.stringify({
  summary: {
    routesChecked: result.routeCount,
    coreViewportChecks: result.coreViewportResults.length,
    routeFailures: result.routeFailures.length,
    horizontalOverflowFailures: result.overflowFailures.length,
    publicMobileViewportChecks: result.publicMobileViewportResults.length,
    publicMobileViewportFailures: result.publicMobileViewportFailures.length,
    mobileTouchTargetRoutes: result.mobileTouchTargets.length,
    mobileTouchTargetsChecked: result.mobileTouchTargets.reduce((sum, item) => sum + item.targets.length, 0),
    mobileTouchTargetsBelow24: result.mobileTouchTargets.reduce((sum, item) => sum + item.below24.length, 0),
    mobileTouchTargetsBelowComfort40: result.mobileTouchTargets.reduce((sum, item) => sum + item.belowComfort40.length, 0),
    unifiedNavigationPagesChecked: result.unifiedNavigationChecks.length,
    unifiedNavigationFailures: result.unifiedNavigationFailures.length,
    unifiedNavigationInteractions: result.unifiedNavigationInteractions.length,
    homeFeaturedImages: result.homeFeaturedImages.length,
    homeFeaturedImageFailures: result.homeFeaturedImageFailures.length,
    missingViewportMeta: result.missingViewportMeta.length,
    catalogCards: result.catalogCards.length,
    missingCatalogImages: result.catalogImageFailures.length,
    catalogFilterExperience: result.catalogFilterExperience,
    catalogCardPresentation: result.catalogCardPresentation,
    catalogImageFitFailures: result.catalogImageFitFailures.length,
    catalogCardFrameFailures: result.catalogCardFrameFailures.length,
    lingerieCards: result.lingerieCards.length,
    missingLingerieImages: (result.imageFailures || []).length,
    wrongImageFit: (result.imageFitFailures || []).length,
    lingerieFrameFailures: (result.lingerieFrameFailures || []).length,
    lingerieCropWarnings: (result.lingerieCropWarnings || []).length,
    mobileMenuShopAligned: result.mobileMenu?.shopRowAligned ?? false,
    mobileMenuNavigationHierarchyCorrect: result.mobileMenu?.navigationHierarchyCorrect ?? false,
    experiencesPresentationOrder: result.experiencesPresentationOrder,
    productPagesChecked: result.productGalleries.length,
    productGalleryFailures: result.productGalleryFailures.length,
    simpleSignupViewportsChecked: result.simpleSignup.checks.length,
    simpleSignupFailures: result.simpleSignup.failures.length,
    catalogGridNavigation: result.catalogGridNavigation,
    catalogImageNavigation: result.catalogImageNavigation,
    catalogBodyNavigation: result.catalogBodyNavigation,
    lingerieBodyNavigation: result.lingerieBodyNavigation,
    lingerieBodyNavigation320: result.lingerieBodyNavigation320,
    productGalleryLayout: result.productGalleryLayout,
    productImageViewerChecks: result.productImageViewerChecks,
    productPurchaseVisibility: result.productPurchaseVisibility,
    failed
  },
  catalogCards: result.catalogCards,
  catalogImageFailures: result.catalogImageFailures,
  catalogImageFitFailures: result.catalogImageFitFailures,
  catalogCardFrameFailures: result.catalogCardFrameFailures,
  catalogViewport320: result.catalogViewport320,
  lingerieCards: result.lingerieCards,
  lingerieCropWarnings: result.lingerieCropWarnings,
  deliveryTable320: result.deliveryTable320,
  routeFailures: result.routeFailures,
  overflowFailures: result.overflowFailures,
  publicMobileViewportResults: result.publicMobileViewportResults,
  publicMobileViewportFailures: result.publicMobileViewportFailures,
  mobileTouchTargets: result.mobileTouchTargets,
  mobileTouchTargetFailures: result.mobileTouchTargetFailures,
  mobileTouchTargetComfortFailures: result.mobileTouchTargetComfortFailures,
  unifiedNavigationChecks: result.unifiedNavigationChecks,
  unifiedNavigationFailures: result.unifiedNavigationFailures,
  unifiedNavigationInteractions: result.unifiedNavigationInteractions,
  homeFeaturedImages: result.homeFeaturedImages,
  homeFeaturedImageFailures: result.homeFeaturedImageFailures,
  experiencesPresentationOrder: result.experiencesPresentationOrder,
  missingViewportMeta: result.missingViewportMeta,
  pageErrors: result.pageErrors.slice(0, 30),
  simpleSignup: result.simpleSignup
}, null, 2));

if (REPORT_PATH) {
  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(result, null, 2));
}

assert.equal(result.simpleSignup.checks.length, 3,
  "O cadastro simplificado deve ser verificado em 320 px, 390 px e desktop.");
assert.equal(result.simpleSignup.failures.length, 0,
  "A tela sem cadastro apresentou problemas de acesso ou layout: " +
  JSON.stringify(result.simpleSignup.failures));
assert.equal(result.routeFailures.length, 0, "Uma ou mais rotas públicas falharam.");
assert.equal(result.overflowFailures.length, 0, "Foram encontrados casos de rolagem horizontal.");
assert.equal(result.publicMobileViewportFailures.length, 0,
  "Foram encontradas falhas nas rotas públicas em 320/390 px: " +
  JSON.stringify(result.publicMobileViewportFailures.slice(0, 20)));
assert.equal(result.mobileTouchTargetFailures.length, 0,
  "Foram encontrados controles essenciais menores que 24 × 24 px: " +
  JSON.stringify(result.mobileTouchTargetFailures.slice(0, 15)));
assert.equal(result.mobileTouchTargetComfortFailures.length, 0,
  "Foram encontrados controles importantes abaixo de 40 px de altura/largura: " +
  JSON.stringify(result.mobileTouchTargetComfortFailures.slice(0, 15)));
assert.equal(result.unifiedNavigationFailures.length, 0,
  "O menu unificado falhou em páginas públicas: " +
  JSON.stringify(result.unifiedNavigationFailures.slice(0, 15)));
const expectedProductNavigationPages = catalogData.produtos.filter(product => product.pagina).length;
const checkedProductNavigationPages = result.unifiedNavigationChecks.filter(item => item.route.startsWith("/produtos/")).length;
assert.equal(checkedProductNavigationPages, expectedProductNavigationPages,
  "Nem todas as páginas individuais foram verificadas quanto ao menu unificado.");
assert.equal(result.unifiedNavigationInteractions.length, 5,
  "Nem todas as páginas representativas tiveram a abertura do menu testada.");
assert.equal(result.homeFeaturedImageFailures.length, 0,
  "Uma ou mais imagens da seleção de produtos da home não carregaram: " +
  JSON.stringify(result.homeFeaturedImageFailures));
assert.equal(result.catalogCards.length, expectedCatalogCards, "A auditoria deve conferir todos os cards do catálogo.");
assert.equal(result.catalogImageFailures.length, 0, "Uma ou mais imagens do catálogo geral não carregaram.");
assert.equal(result.catalogFilterExperience?.panelCount, 1,
  "O catálogo mobile deve ter somente um painel de filtros.");
assert.equal(result.catalogFilterExperience?.legacyDirectory, false,
  "O segundo menu de categorias deve permanecer removido do catálogo principal.");
assert.equal(result.catalogFilterExperience?.legacyToggle, false,
  "As categorias devem ficar abertas sem botão de recolher.");
assert.ok(result.catalogFilterExperience?.searchInsidePanel &&
  result.catalogFilterExperience?.sortInsidePanel &&
  result.catalogFilterExperience?.categoriesInsidePanel,
  "Busca, ordenação e categorias devem estar no mesmo painel.");
assert.ok(result.catalogFilterExperience?.filterHeaderColumns === 2 &&
  result.catalogFilterExperience?.sortDisplay === "grid" &&
  result.catalogFilterExperience?.sortInsidePanel &&
  result.catalogFilterExperience?.filterToggleTop > 0,
  "Botão de categorias e ordenação devem ocupar duas colunas alinhadas.");
assert.ok(result.catalogFilterExperience?.filterExpandedByDefault &&
  result.catalogFilterExperience?.filterToggleVisible,
  "As categorias devem iniciar recolhidas e mostrar um controle compacto.");
assert.ok(result.catalogFilterExperience?.categoriesVisible === false,
  "As categorias devem permanecer ocultas antes da interação.");
assert.ok(result.catalogFilterExperience?.expandedCategoriesVisible &&
  result.catalogFilterExperience?.expandedCategoryLayout === "grid" &&
  result.catalogFilterExperience?.expandedGridColumns === 2,
  "Ao expandir, as categorias devem aparecer em duas colunas.");
assert.ok(result.catalogFilterExperience?.categoryLabels.includes("Lingerie"),
  "A opção Lingerie deve continuar presente no painel.");
assert.ok([
  "Todos",
  "Lingerie",
  "Kits",
  "Vibradores e masturbadores",
  "Géis e estimulantes",
  "Jogos e acessórios",
  "Perfumes e higiene",
  "Óleos para massagem"
].every(category => result.catalogFilterExperience.categoryLabels.includes(category)),
  "Uma ou mais categorias do filtro unificado estão ausentes.");
assert.deepEqual(result.catalogFilterExperience?.sortOptions,
  ["relevancia", "alfabetica", "categoria", "menor-preco", "maior-preco"],
  "As opções de ordenação devem continuar disponíveis.");
assert.equal(result.catalogFilterExperience?.lingerieCount, expectedLingerieCards,
  "O filtro Lingerie deve exibir todas as peças visíveis cadastradas: " + expectedLingerieCards + ".");
assert.ok(result.catalogFilterExperience?.sizeOptions.includes("P") &&
  result.catalogFilterExperience?.sizeOptions.includes("M"),
  "O filtro de tamanhos da lingerie deve disponibilizar tamanhos reais.");
assert.ok(result.catalogFilterExperience?.lingerieCountAfterSizeFilter >= 1 &&
  result.catalogFilterExperience?.lingerieCountAfterSizeFilter <= expectedLingerieCards,
  "A seleção de tamanho deve filtrar as peças sem quebrar a vitrine.");
assert.ok(result.catalogFilterExperience?.searchMatchCount >= 1 &&
  result.catalogFilterExperience?.searchMatchCount < expectedCatalogCards,
  "A busca deve restringir os produtos e restaurar a vitrine ao limpar.");
assert.equal(result.catalogImageFitFailures.length, 0, "Há imagens do catálogo geral fora do enquadramento esperado para sua categoria.");
assert.equal(result.catalogCardFrameFailures.length, 0, "Os cards do catálogo devem usar quadros de imagem quadrados e válidos.");
assert.equal(result.catalogCardPresentation.length, expectedCatalogCards,
  "A auditoria deve inspecionar a apresentação de todos os cards do catálogo.");
assert.equal(result.catalogCardPresentation.filter(item =>
  item.detailsVisible && item.detailWidthRatio > 0 && item.detailWidthRatio <= 0.86 &&
  item.detailHeight >= 40 &&
  item.titleClamp === "3" && item.titleHyphens === "none" && item.titleLines >= 2 && item.titleLines <= 3 &&
  item.purchaseAction && item.purchaseAction.width >= 40 && item.purchaseAction.height >= 40
).length, expectedCatalogCards,
  "Os cards mobile devem ter botão de detalhes compacto, títulos limitados a três linhas e ação de compra confortável.");
assert.equal((result.imageFailures || []).length, 0, "Uma ou mais imagens de lingerie não carregaram.");
assert.equal((result.imageFitFailures || []).length, 0, "Há imagens de lingerie fora do enquadramento esperado para cada peça.");
assert.equal((result.lingerieFrameFailures || []).length, 0, "Os cards de lingerie devem manter a mesma moldura quadrada dos demais produtos.");
assert.equal(result.lingerieCards.length, expectedLingerieCards, "A auditoria deve conferir todas as lingeries visíveis do catálogo.");
assert.ok(result.mobileMenu?.shopRowAligned,
  "O link Loja deve ser o primeiro item alinhado do menu mobile: " + JSON.stringify(result.mobileMenu));
assert.ok(result.mobileMenu?.navigationHierarchyCorrect,
  "O menu mobile deve exibir os sete links da navegação atual, em lista plana e sem submenus: " +
  JSON.stringify(result.mobileMenu));
assert.deepEqual(result.experiencesPresentationOrder?.categories,
  ["Conexão a dois", "Astrologia", "Quizzes", "Desafios", "Mais experiências", "Área 18+"],
  "A vitrine deve priorizar Conexão a dois e Astrologia e preservar as demais categorias.");
assert.deepEqual(result.experiencesPresentationOrder?.featured,
  ["Conexão a dois.", "Seu signo, suas descobertas.", "Descubra seu estilo.", "Mitos ou verdades?", "Pequenas descobertas."],
  "Os cards em destaque da página Experiências devem seguir a ordem atual.");
assert.deepEqual(result.experiencesPresentationOrder?.filters,
  ["all", "couple", "astrology", "quiz", "challenge", "favorites"],
  "Os filtros devem seguir a nova prioridade de categorias.");
assert.ok(result.productImageViewerChecks.portrait,
  "A auditoria deve abrir uma foto vertical em tela cheia.");
assert.ok(result.productImageViewerChecks.landscape,
  "A auditoria deve abrir uma foto horizontal e testar o zoom.");
assert.equal(result.productGalleryFailures.length, 0, "Uma ou mais páginas individuais apresentam galeria incompleta ou não seguem a ordem título, foto, compra e informações: " + JSON.stringify(result.productGalleryFailures));
assert.equal(result.catalogGridNavigation?.rendered, expectedCatalogCards,
  "A auditoria deve validar a navegação de todos os cards.");
assert.equal(result.catalogGridNavigation?.failures.length, 0,
  "Um ou mais cards não apontam para sua página individual: " + JSON.stringify(result.catalogGridNavigation?.failures));
assert.ok(result.catalogBodyNavigation?.destinationMatched && !result.catalogBodyNavigation?.modalOpened,
  "Clicar no corpo do card da loja não abriu a página individual.");
assert.ok(result.lingerieBodyNavigation?.destinationMatched && !result.lingerieBodyNavigation?.modalOpened,
  "Clicar no corpo do card de Lingerie não abriu a página individual.");
assert.ok(result.lingerieBodyNavigation320?.destinationMatched &&
  !result.lingerieBodyNavigation320?.modalOpened &&
  !result.lingerieBodyNavigation320?.horizontalOverflow,
  "A navegação do card de Lingerie falhou ou gerou rolagem horizontal em 320 px.");
assert.ok(result.catalogImageNavigation?.destinationMatched,
  "Clicar na foto do card não abriu a página de detalhes correspondente.");
assert.ok(result.catalogImageNavigation?.clickStaysOutsideCard,
  "O clique na foto também acionou o modal do card.");
assert.ok(result.productGalleryLayout?.imageFillRatio >= 0.90,
  "A foto principal da lingerie não preencheu suficientemente o quadro mobile: " + JSON.stringify(result.productGalleryLayout));
assert.ok(result.productGalleryLayout?.groupCenterDelta <= 2,
  "As miniaturas da página do produto não ficaram centralizadas.");
assert.ok(result.productGalleryLayout?.imageCenterDelta <= 2,
  "A foto principal da página do produto não ficou centralizada.");

console.log("Auditoria responsiva Playwright: PASS.");