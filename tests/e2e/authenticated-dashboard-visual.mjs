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
  '  account_data_consents: [{ purpose: "aggregated_insights_sharing", granted: true, consent_text_version: "luxuriosa-account-data-v2-2026-11", created_at: "2026-12-05T12:00:00.000Z" }],',
  "  contact_consents: null,",
  "  user_permissions: null",
  "};",
  "const rpcCalls = [];",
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
  "  "      getSession: async () => ({ data: { session: localStorage.getItem(\"luxuriosa-visual-session\") === \"1\" ? { user: mockUser } : null }, error: null }),",
  "      signInWithPassword: async () => { localStorage.setItem(\"luxuriosa-visual-session\", \"1\"); return { data: { user: mockUser }, error: null }; },",",
  "      getUser: async () => ({ data: { user: mockUser }, error: null }),",
  "      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),",
  "      updateUser: async () => ({ data: { user: mockUser }, error: null }),",
  "  "      signOut: async () => { localStorage.removeItem(\"luxuriosa-visual-session\"); return { error: null }; }"",
  "    },",
  "    from: table => queryBuilder(table),",
  '    rpc: async name => { rpcCalls.push(name); window.__LUXURIOSA_VISUAL_RPC_CALLS__ = [...rpcCalls]; return { data: name === "get_club_membership_state" ? { is_member: false } : null, error: null }; },',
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
  await page.addInitScript(() => localStorage.setItem("luxuriosa-visual-session", "1"));
  const response = await page.goto(new URL("/minha-conta/", BASE_URL).href, {
    waitUntil: "domcontentloaded",
    timeout: 20000
  });
  assert.ok(!response || response.status() < 400, "Minha Conta deve carregar sem erro HTTP.");
  await page.locator("#signedInArea:not(.hidden)").waitFor({ state: "visible", timeout: 12000 });
  await page.locator("#account-profile-section").waitFor({ state: "attached" });
  await page.waitForFunction(() => (document.querySelector("#accountClubStatus")?.textContent || "").includes("participação no Clube está ativa"), null, { timeout: 10000 });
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
      achievementsText: document.querySelector(".account-tile-achievements")?.innerText.replace(/\s+/g, " ").trim() || "",
      logoBackground: logo ? getComputedStyle(logo).backgroundColor : "",
      accountBoxBackground: getComputedStyle(document.querySelector("#signedInArea .account-box")).backgroundColor,
      profilePanelBackground: getComputedStyle(document.querySelector("#account-data-section")).backgroundColor,
      profilePanelTextColor: getComputedStyle(document.querySelector("#account-data-section > summary")).color,
      clubStatus: document.querySelector("#accountClubStatus")?.textContent.trim() || "",
      clubConsentChecked: Boolean(document.querySelector("#accountAggregatedConsent")?.checked),
      privateClubRpcCalls: window.__LUXURIOSA_VISUAL_RPC_CALLS__ || [],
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
  assert.equal(result.accountBoxBackground, "rgb(255, 255, 255)", "O painel interno da conta deve permanecer claro.");
  assert.equal(result.profilePanelBackground, "rgb(255, 255, 255)", "As seções do cadastro não podem herdar o tema escuro antigo.");
  assert.equal(result.profilePanelTextColor, "rgb(41, 33, 38)", "O título do cadastro deve ter contraste sobre branco.");
  assert.match(result.clubStatus, /participação no Clube está ativa/i, "O status do Clube deve refletir o consentimento vigente consultado.");
  assert.equal(result.clubConsentChecked, true, "A autorização vigente do Clube deve aparecer marcada.");
  assert.deepEqual(result.privateClubRpcCalls, [], "O navegador não deve chamar a RPC privada do Clube.");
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
  await page.addInitScript(() => localStorage.setItem("luxuriosa-visual-session", "1"));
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
      desktopNavVisible: Boolean(desktopNav && getComputedStyle(desktopNav).display !== "none"),
      topbarDisplay: getComputedStyle(document.querySelector("#portalApp .topbar")).display,
      topbarAlignItems: getComputedStyle(document.querySelector("#portalApp .topbar")).alignItems,
      brandBackground: getComputedStyle(document.querySelector("#portalApp .brand")).backgroundColor,
      desktopNavDisplay: getComputedStyle(desktopNav).display,
      desktopNavDirection: getComputedStyle(desktopNav).flexDirection,
      brandTop: Math.round(document.querySelector("#portalApp .brand").getBoundingClientRect().top),
      mobileMenuTop: mobileMenu ? Math.round(mobileMenu.getBoundingClientRect().top) : null,
      signOutTop: Math.round(document.querySelector("#portalSignOut").getBoundingClientRect().top)
    };
  });

  assert.equal(result.appVisible, true, "O Portal precisa abrir após a sessão simulada.");
  assert.match(result.greeting, /Olá, Cliente\./, "O Portal deve usar o primeiro nome da conta.");
  assert.deepEqual(result.cardTitles, ["Minhas compras", "Meu cadastro", "Educação", "Experiências", "Conquistas"]);
  assert.equal(result.educationAccent, "rgb(141, 108, 163)", "Educação deve ficar em lilás.");
  assert.equal(result.experienceAccent, "rgb(227, 68, 157)", "Experiências deve ficar em rosa.");
  assert.match(result.achievementsStatus, /preparação/i);
  assert.equal(result.topbarDisplay, "flex", "O cabeçalho do Portal deve usar alinhamento flexível.");
  assert.equal(result.topbarAlignItems, "center", "Os itens do cabeçalho do Portal devem ficar alinhados verticalmente.");
  assert.equal(result.brandBackground, "rgb(104, 21, 47)", "A logo branca deve ter fundo vinho no Portal.");
  if (viewport.width <= 700) {
    assert.ok(Math.abs(result.brandTop - result.mobileMenuTop) <= 12, "Logo e menu devem ficar na mesma linha no celular.");
    assert.ok(Math.abs(result.brandTop - result.signOutTop) <= 12, "Logo e botão Sair devem ficar na mesma linha no celular.");
  } else {
    assert.equal(result.desktopNavDisplay, "flex", "A navegação desktop deve usar layout flex.");
    assert.equal(result.desktopNavDirection, "row", "Os links do Portal devem permanecer em linha no desktop.");
  }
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


async function reviewLoginRedirect(browser, destination) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await installSupabaseMock(page);

  const query = destination === "portal"
    ? "next=portal%2F"
    : "redirect=meus-pedidos%2F";
  const targetPath = destination === "portal" ? "/portal/" : "/meus-pedidos/";
  const response = await page.goto(new URL("/minha-conta/?" + query, BASE_URL).href, {
    waitUntil: "domcontentloaded",
    timeout: 20000
  });
  assert.ok(!response || response.status() < 400, "A tela de login deve carregar sem erro HTTP.");
  await page.locator("#authArea:not(.hidden)").waitFor({ state: "visible", timeout: 10000 });
  await page.locator("#loginForm").waitFor({ state: "visible" });

  await page.locator("#loginEmail").fill("cliente.visual@luxuriosa.test");
  await page.locator("#loginPassword").fill("senha-ficticia-123");
  await page.locator("#loginForm button[type='submit']").click();
  await page.waitForURL(url => url.pathname === targetPath, { timeout: 15000 });

  if (destination === "portal") {
    await page.locator("#portalApp:not([hidden])").waitFor({ state: "visible", timeout: 10000 });
  } else {
    await page.locator("#orders").waitFor({ state: "visible", timeout: 10000 });
    await page.locator("#lastUpdated").waitFor({ state: "visible", timeout: 10000 });
  }

  const result = {
    destination,
    finalPath: new URL(page.url()).pathname,
    authenticatedLandingVisible: destination === "portal"
      ? await page.locator("#portalApp:not([hidden])").isVisible()
      : await page.locator("#orders").isVisible(),
    loginFormSubmitted: true,
    pageErrors
  };
  assert.equal(result.finalPath, targetPath, "O login deve retornar ao destino solicitado.");
  assert.equal(result.authenticatedLandingVisible, true, "O destino autenticado deve abrir após o login.");
  assert.deepEqual(pageErrors, [], "O redirecionamento não deve gerar erros JavaScript: " + pageErrors.join(" | "));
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
    portal: [],
    loginRedirects: []
  };

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1366, height: 900 }
  ]) {
    report.account.push(await reviewAccount(browser, viewport));
    report.portal.push(await reviewPortal(browser, viewport));
  }

  for (const destination of ["meus-pedidos", "portal"]) {
    report.loginRedirects.push(await reviewLoginRedirect(browser, destination));
  }

  if (REPORT_PATH) {
    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  }

  console.log("[authenticated-dashboard-visual]", JSON.stringify(report));
} finally {
  await browser.close();
}
