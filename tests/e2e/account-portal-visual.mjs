import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const SUPABASE_URL = process.env.E2E_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.E2E_SERVICE_ROLE_KEY;
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || "";
const PASSWORD = "E2E-Only-2026!";

assert.ok(SUPABASE_URL, "E2E_SUPABASE_URL ausente.");
assert.ok(SERVICE_ROLE_KEY, "E2E_SERVICE_ROLE_KEY ausente.");

async function createTestUser() {
  const email = "area-visual-" + Date.now() + "-" +
    Math.floor(Math.random() * 1000000) + "@example.com";
  const response = await fetch(SUPABASE_URL + "/auth/v1/admin/users", {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: "Bearer " + SERVICE_ROLE_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: {
        display_name: "Cliente Visual E2E",
        full_name: "Cliente Visual E2E",
        account_setup_completed: true
      }
    })
  });
  const payload = await response.json();
  assert.ok(response.ok, "Falha ao criar usuario local E2E: " + JSON.stringify(payload));
  assert.ok(payload.id, "Supabase local nao retornou o ID do usuario.");
  return { id: payload.id, email };
}

async function deleteTestUser(userId) {
  if (!userId) return;
  const response = await fetch(SUPABASE_URL + "/auth/v1/admin/users/" + userId, {
    method: "DELETE",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: "Bearer " + SERVICE_ROLE_KEY
    }
  });
  assert.ok(response.ok, "Falha ao remover usuario temporario: HTTP " + response.status);
}

async function capture(page, filename) {
  if (!SCREENSHOT_DIR) return;
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && typeof active.blur === "function") active.blur();
    document.documentElement.style.setProperty("scroll-behavior", "auto", "important");
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(60);
  await page.screenshot({
    path: SCREENSHOT_DIR + "/" + filename + ".png",
    fullPage: true,
    animations: "disabled"
  });
  await page.evaluate(() => document.documentElement.style.removeProperty("scroll-behavior"));
}

async function assertNoHorizontalOverflow(page, label) {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  assert.ok(
    sizes.document <= sizes.viewport + 1 && sizes.body <= sizes.viewport + 1,
    label + ": largura excedida " + JSON.stringify(sizes)
  );
}

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"]
});
let context;
let user;

try {
  user = await createTestUser();
  context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(20000);

  await page.goto(BASE_URL + "/minha-conta/", { waitUntil: "domcontentloaded" });
  await page.locator("#loginForm").waitFor({ state: "visible" });
  await page.locator("#loginEmail").fill(user.email);
  await page.locator("#loginPassword").fill(PASSWORD);
  await Promise.all([
    page.locator("#signedInArea:not(.hidden)").waitFor({ state: "visible", timeout: 30000 }),
    page.locator('#loginForm button[type="submit"]').click()
  ]);
  await page.locator("#authArea").waitFor({ state: "hidden", timeout: 10000 });

  const persistedAuthKeys = await page.evaluate(() =>
    Object.keys(localStorage).filter(key => key.endsWith("-auth-token"))
  );
  assert.ok(persistedAuthKeys.length > 0,
    "A sessão autenticada deve persistir ao navegar de Minha Conta para Minhas compras.");

  const accountView = await page.evaluate(() => {
    const visible = element => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return style.display !== "none" && style.visibility !== "hidden" &&
        Number(style.opacity) > 0 && box.width > 0 && box.height > 0;
    };
    const logo = document.querySelector(".brand-logo img");
    const primary = document.querySelector("#signedInArea .primary");
    const links = [...document.querySelectorAll("#signedInArea .account-home a")].filter(visible);
    const iconColors = Object.fromEntries(links.map(link => [
      link.getAttribute("href"),
      getComputedStyle(link.querySelector(".tile-icon")).color
    ]));
    return {
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      links: links.map(link => link.getAttribute("href")),
      iconColors,
      primaryBackground: primary ? getComputedStyle(primary).backgroundColor : null,
      logoFilter: logo ? getComputedStyle(logo).filter : "missing"
    };
  });
  assert.deepEqual(accountView.links,
    ["/portal/", "/meus-pedidos/", "/educacao/", "/experiencias/", "/digital/"],
    "Minha Conta autenticada deve oferecer Portal, Minhas compras, Educação, Experiências e Luxuriosa Digital.");
  assert.equal(accountView.colorScheme, "dark", "Minha Conta deve seguir a identidade principal Luxuriosa.");
  assert.deepEqual(accountView.iconColors, {
    "/portal/": "rgb(212, 175, 124)",
    "/meus-pedidos/": "rgb(212, 175, 124)",
    "/educacao/": "rgb(220, 203, 231)",
    "/experiencias/": "rgb(232, 117, 79)",
    "/digital/": "rgb(232, 117, 79)"
  }, "Atalhos devem preservar dourado, lavanda e coral das identidades de cada area.");
  assert.equal(accountView.primaryBackground, "rgb(163, 84, 98)", "Botao principal deve usar o marsala da Luxuriosa.");
  assert.notEqual(accountView.logoFilter, "none", "Logotipo precisa de contraste no fundo claro.");

  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow(page, "Minha Conta autenticada 390 px");
  await capture(page, "minha-conta-autenticada-mobile-390");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await assertNoHorizontalOverflow(page, "Minha Conta autenticada 1440 px");
  await capture(page, "minha-conta-autenticada-desktop-1440");

  await page.goto(BASE_URL + "/meus-pedidos/", { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Minhas compras", level: 1 })
    .waitFor({ state: "visible", timeout: 20000 });
  assert.equal(await page.title(), "Minhas compras | Luxuriosa",
    "O título da página deve acompanhar o nome usado no menu e no Portal.");
  await page.locator("#historyRecoveryNote:not([hidden])").waitFor({ state: "visible", timeout: 20000 });
  await page.locator("#orders .message").waitFor({ state: "visible", timeout: 20000 });
  const emptyHistoryMessage = (await page.locator("#orders .message").innerText()).trim();
  assert.ok(
    emptyHistoryMessage.includes("Você ainda não tem pedidos vinculados."),
    "A consulta autenticada do histórico deve retornar a mensagem de lista vazia, não uma falha. Retorno: " + emptyHistoryMessage
  );
  const historyLoadedAt = await page.locator("#lastUpdated").innerText();
  assert.match(
    historyLoadedAt,
    /^Atualizado às /,
    "O histórico deve confirmar que a consulta ao Supabase foi concluída. Retorno: " + historyLoadedAt
  );
  const historyRecovery = await page.locator("#historyRecoveryNote").innerText();
  assert.ok(historyRecovery.includes("mesmo número de WhatsApp"),
    "A recuperação de compras antigas deve exigir conferência pelo mesmo WhatsApp.");
  assert.ok(historyRecovery.includes("não associamos compras anteriores apenas com nome e telefone"),
    "A interface deve deixar claro que dados pessoais isolados não autorizam associação.");
  assert.ok(!(await page.locator("#orders").innerText()).includes("Associar compras anteriores"),
    "A tela não deve mencionar o antigo formulário de associação.");
  const recoveryLink = await page.locator("#historyRecoveryNote a").getAttribute("href");
  assert.ok(recoveryLink?.includes("api.whatsapp.com/send?phone="),
    "A recuperação deve direcionar ao atendimento oficial pelo WhatsApp.");
  const refreshBox = await page.locator("#refresh").boundingBox();
  assert.ok(refreshBox && refreshBox.height >= 44,
    "O botão Atualizar deve ter área de toque mínima de 44 px.");

  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow(page, "Minhas compras autenticada 390 px");
  await capture(page, "minhas-compras-autenticada-mobile-390");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await assertNoHorizontalOverflow(page, "Minhas compras autenticada 1440 px");
  await capture(page, "minhas-compras-autenticada-desktop-1440");

  await page.goto(BASE_URL + "/portal/", { waitUntil: "domcontentloaded" });
  await page.locator("#portalApp:not([hidden])").waitFor({ state: "visible", timeout: 30000 });
  await page.locator("#portalLoading").waitFor({ state: "hidden", timeout: 10000 });

  const portalView = await page.evaluate(() => {
    const education = document.querySelector(".portal-card--education");
    const experiences = document.querySelector(".portal-card--experience");
    const logo = document.querySelector("#portalApp .brand img");
    return {
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      educationBorder: education ? getComputedStyle(education).borderTopColor : null,
      experiencesBorder: experiences ? getComputedStyle(experiences).borderTopColor : null,
      logoFilter: logo ? getComputedStyle(logo).filter : "missing",
      desktopLinks: [...document.querySelectorAll(".desktop-nav a")]
        .map(link => link.textContent.trim())
    };
  });
  assert.equal(portalView.colorScheme, "dark", "Portal deve seguir o tema principal Luxuriosa.");
  assert.equal(portalView.educationBorder, "rgb(185, 154, 203)", "Educacao deve conservar o detalhe lilas.");
  assert.equal(portalView.experiencesBorder, "rgb(232, 117, 79)", "Experiências devem usar o detalhe coral.");
  assert.notEqual(portalView.logoFilter, "none", "Logotipo do Portal precisa de contraste.");
  assert.deepEqual(portalView.desktopLinks,
    ["Meu espaço", "Minhas compras", "Meu cadastro", "Educação", "Experiências", "Luxuriosa Digital"],
    "Portal deve exibir os seis destinos de navegação.");

  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow(page, "Portal autenticado 390 px");
  const mobileMenu = page.locator("#portalApp .mobile-menu");
  await mobileMenu.locator("summary").click();
  await mobileMenu.locator(".mobile-menu-panel a").first().waitFor({ state: "visible" });
  assert.equal(await mobileMenu.locator(".mobile-menu-panel a").count(), 6,
    "Menu do Portal deve expor seis destinos em celular.");
  await mobileMenu.locator("summary").click();
  await capture(page, "portal-autenticado-mobile-390");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await assertNoHorizontalOverflow(page, "Portal autenticado 1440 px");
  await capture(page, "portal-autenticado-desktop-1440");

  console.log("E2E Conta, Minhas compras e Portal: PASS — login local, recuperação segura, navegação, identidade visual e responsividade.");
} finally {
  await context?.close();
  await browser.close();
  await deleteTestUser(user?.id);
}
