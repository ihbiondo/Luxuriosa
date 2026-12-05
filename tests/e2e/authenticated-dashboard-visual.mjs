import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const SCREENSHOT_DIR = process.env.AUTH_VISUAL_SCREENSHOT_DIR || "";
const REPORT_PATH = process.env.AUTH_VISUAL_REPORT_PATH || "";

const mockSupabaseModule = [
  "const mockUser = {",
  '  id: "visual-review-user",',
  '  email: "cliente.visual@luxuriosa.test",',
  "  user_metadata: {",
  '    display_name: "Cliente",',
  '    full_name: "Cliente Exemplo",',
  '    username: "cliente-exemplo",',
  "    account_setup_completed: true",
  "  }",
  "};",
  "const tableRows = {",
  '  profiles: { username: "cliente-exemplo", full_name: "Cliente Exemplo", display_name: "Cliente", phone: "", birth_date: null },',
  "  addresses: null,",
  "  preferences: { favorite_colors: [] },",
  "  account_data_consents: [],",
  "  contact_consents: null,",
  "  user_permissions: null",
  "};",
  "function queryBuilder(table) {",
  "  const query = {",
  "    select() { return query; },",
  "    eq() { return query; },",
  "    order() { return query; },",
  "    limit() { return query; },",
  "    update() { return query; },",
  "    insert() { return query; },",
  "    delete() { return query; },",
  "    maybeSingle() { return Promise.resolve({ data: tableRows[table] ?? null, error: null }); },",
  "    single() { return Promise.resolve({ data: tableRows[table] ?? null, error: null }); },",
  "    then(resolve, reject) {",
  "      const rows = Array.isArray(tableRows[table]) ? tableRows[table] : [];",
  "      return Promise.resolve({ data: rows, error: null }).then(resolve, reject);",
  "    }",
  "  };",
  "  return query;",
  "}",
  "export function createClient() {",
  "  return {",
  "    auth: {",
  "      getSession: async () => ({ data: { session: { user: mockUser } }, error: null }),",
  "      getUser: async () => ({ data: { user: mockUser }, error: null }),",
  "      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),",
  "      updateUser: async () => ({ data: { user: mockUser }, error: null }),",
  "      signOut: async () => ({ error: null })",
  "    },",
  "    from: table => queryBuilder(table),",
  '    rpc: async name => ({ data: name === "get_club_membership_state" ? { is_member: false } : null, error: null }),',
  "    functions: { invoke: async () => ({ data: { success: true }, error: null }) }",
  "  };",
  "}"
].join("\n");

function installSupabaseMock(page) {
  return page.route("https://esm.sh/**", route => route.fulfill({
    status: 200,
    contentType: "application/javascript; charset=utf-8",
    body: mockSupabaseModule
  }));
}

async function capture(page, filename) {
  if (!SCREENSHOT_DIR) return;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename + ".png"),
    fullPage: true,
    animations: "disabled",
    timeout: 20000
  });
}

async function reviewAccount(browser, viewport) {
  const page = await browser.newPage({ viewport });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await installSupabaseMock(page);
  const response = await page.goto(new URL("/minha-conta/", BASE_URL).href, {
    waitUntil: "domcontentloaded",
    timeout: 20000
  });
  assert.ok(!response || response.status() < 400, "Minha Conta deve carregar sem erro HTTP.");
  await page.locator("#signedInArea:not(.hidden)").waitFor({ state: "visible", timeout: 12000 });
  await page.locator("#account-profile-section").waitFor({ state: "attached" });
  await page.waitForFunction(() => {
    const image = document.querySelector(".top .brand-logo img");
    return Boolean(image && image.complete && image.naturalWidth > 0);
  }, null, { timeout: 10000 });

  const result = await page.evaluate(() => {
    const visible = element => Boolean(element && getComputedStyle(element).display !== "none");
    const cards = [...document.querySelectorAll("#signedInArea .account-home a")];
    const logo = document.querySelector(".top .brand-logo");
    const image = logo?.querySelector("img");
    const profile = document.querySelector("#account-profile-section");
    const basicData = document.querySelector("#account-data-section");
    return {
      viewport: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      accountVisible: visible(document.querySelector("#signedInArea")),
      loginHidden: !visible(document.querySelector("#authArea")),
      email: document.querySelector("#accountEmail")?.textContent.trim() || "",
      cardTitles: cards.map(card => card.querySelector("strong")?.textContent.trim() || ""),
      cardHeights: cards.map(card => Math.round(card.getBoundingClientRect().height)),
      profileOpen: Boolean(profile?.open),
      basicDataOpen: Boolean(basicData?.open),
      contactAndAddressAreOptional: Boolean(document.querySelector(".account-inline-details > summary")?.textContent.includes("opcionais")),
      educationClass: Boolean(document.querySelector(".account-tile-education")),
      experienceClass: Boolean(document.querySelector(".account-tile-experience")),
      achievementsText: document.querySelector(".account-tile-achievements")?.innerText.replace(/\\s+/g, " ").trim() || "",
      logoBackground: logo ? getComputedStyle(logo).backgroundColor : "",
      logoLoaded: Boolean(image?.complete && image.naturalWidth > 0),
      backLink: document.querySelector(".top .back")?.getAttribute("href") || ""
    };
  });

  assert.equal(result.accountVisible, true, "O painel autenticado precisa estar visível.");
  assert.equal(result.loginHidden, true, "A tela de login deve ficar oculta após a sessão simulada.");
  assert.deepEqual(result.cardTitles, ["Meu cadastro", "Minhas compras", "Educação", "Experiências", "Conquistas"]);
  assert.ok(result.email.includes("@luxuriosa.test"), "A captura deve usar apenas e-mail fictício.");
  assert.equal(result.profileOpen, true, "Meu cadastro deve abrir por padrão.");
  assert.equal(result.basicDataOpen, true, "Meus dados deve ficar aberto por padrão.");
  assert.equal(result.contactAndAddressAreOptional, true, "Contato e endereço devem continuar identificados como opcionais.");
  assert.ok(result.educationClass && result.experienceClass, "Educação e Experiências precisam manter estilos próprios.");
  assert.match(result.achievementsText, /preparação/i, "Conquistas deve continuar identificada como em preparação.");
  assert.equal(result.logoBackground, "rgb(104, 21, 47)", "A logo deve ter fundo vinho no cabeçalho claro.");
  assert.equal(result.logoLoaded, true, "A imagem original da marca precisa carregar.");
  assert.equal(result.backLink, "/portal/", "O link autenticado deve retornar ao Portal.");
  assert.ok(result.documentWidth <= result.clientWidth + 1, "Minha Conta não pode apresentar rolagem horizontal.");
  if (viewport.width <= 430) {
    assert.ok(result.cardHeights.every(height => height >= 74), "Os cartões devem manter altura confortável no celular.");
  }
  assert.deepEqual(pageErrors, [], "A página autenticada não deve gerar erros JavaScript: " + pageErrors.join(" | "));
  await capture(page, "minha-conta-autenticada-simulada-" + viewport.width);
  await page.close();
  return result;
}

async function reviewPortal(browser, viewport) {
  const page = await browser.newPage({ viewport });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await installSupabaseMock(page);
  const response = await page.goto(new URL("/portal/", BASE_URL).href, {
    waitUntil: "domcontentloaded",
    timeout: 20000
  });
  assert.ok(!response || response.status() < 400, "Portal deve carregar sem erro HTTP.");
  await page.locator("#portalApp:not([hidden])").waitFor({ state: "visible", timeout: 12000 });
  await page.locator(".portal-grid--personal .portal-card").nth(4).waitFor({ state: "visible" });

  const result = await page.evaluate(() => {
    const cards = [...document.querySelectorAll(".portal-grid--personal .portal-card")];
    const education = document.querySelector(".portal-card--education");
    const experience = document.querySelector(".portal-card--experience");
    const mobileMenu = document.querySelector(".mobile-menu");
    const desktopNav = document.querySelector(".desktop-nav");
    return {
      viewport: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      appVisible: !document.querySelector("#portalApp")?.hidden,
      greeting: document.querySelector("#welcomeTitle")?.textContent.trim() || "",
      cardTitles: cards.map(card => card.querySelector("h3")?.textContent.trim() || ""),
      cardHeights: cards.map(card => Math.round(card.getBoundingClientRect().height)),
      educationAccent: education ? getComputedStyle(education).borderTopColor : "",
      experienceAccent: experience ? getComputedStyle(experience).borderTopColor : "",
      achievementsStatus: document.querySelector(".portal-card--achievements .portal-card-status")?.textContent.trim() || "",
      mobileMenuVisible: Boolean(mobileMenu && getComputedStyle(mobileMenu).display !== "none"),
      desktopNavVisible: Boolean(desktopNav && getComputedStyle(desktopNav).display !== "none")
    };
  });

  assert.equal(result.appVisible, true, "O Portal precisa abrir após a sessão simulada.");
  assert.match(result.greeting, /Olá, Cliente\\./, "O Portal deve usar o primeiro nome da conta.");
  assert.deepEqual(result.cardTitles, ["Minhas compras", "Meu cadastro", "Educação", "Experiências", "Conquistas"]);
  assert.equal(result.educationAccent, "rgb(141, 108, 163)", "Educação deve ficar em lilás.");
  assert.equal(result.experienceAccent, "rgb(227, 68, 157)", "Experiências deve ficar em rosa.");
  assert.match(result.achievementsStatus, /preparação/i);
  assert.ok(result.documentWidth <= result.clientWidth + 1, "Portal não pode apresentar rolagem horizontal.");
  if (viewport.width <= 700) {
    assert.equal(result.mobileMenuVisible, true, "O menu compacto deve aparecer no celular.");
    assert.equal(result.desktopNavVisible, false, "A navegação desktop deve ficar oculta no celular.");
  } else {
    assert.equal(result.mobileMenuVisible, false, "O menu compacto deve ficar oculto no desktop.");
    assert.equal(result.desktopNavVisible, true, "A navegação desktop deve aparecer.");
  }
  assert.deepEqual(pageErrors, [], "O Portal não deve gerar erros JavaScript: " + pageErrors.join(" | "));
  await capture(page, "portal-autenticado-simulado-" + viewport.width);
  await page.close();
  return result;
}

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"]
});

try {
  const report = {
    mode: "synthetic-session-only-no-production-auth-or-data",
    checkedAt: new Date().toISOString(),
    account: [],
    portal: []
  };

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1366, height: 900 }
  ]) {
    report.account.push(await reviewAccount(browser, viewport));
    report.portal.push(await reviewPortal(browser, viewport));
  }

  if (REPORT_PATH) {
    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  }

  console.log("[authenticated-dashboard-visual]", JSON.stringify(report));
} finally {
  await browser.close();
}
