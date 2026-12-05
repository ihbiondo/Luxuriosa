const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");

const read = path => fs.readFileSync(path, "utf8");

test("a página de acesso não oferece cadastro nem login de conta", () => {
  const html = read("login.html");
  assert.ok(html.includes("Você não precisa criar uma conta."));
  assert.ok(html.includes('href="/catalogo/"'));
  for (const legacy of [
    "<form", "signupForm", "signupTab", "loginForm", "loginTab",
    "googleAuthButton", 'type="password"', "signUp(", "signInWithPassword",
    "signInWithOAuth", "supabase-js"
  ]) {
    assert.ok(!html.includes(legacy), "A tela de acesso ainda contém: " + legacy);
  }
});


test("a conta exibe cadastro simplificado e acesso ao histórico", () => {
  const html = read("minha-conta/index.html");
  assert.ok(html.includes('<div id="authArea">'));
  assert.ok(!/#authArea\\s*\\{\\s*display\\s*:\\s*none/i.test(html), "A autenticação não pode ficar escondida para visitantes.");
  for (const id of ["signupEmail", "signupPassword", "confirmPassword", "signupAgeConfirmation"]) {
    assert.ok(html.includes('id="' + id + '"'), "Campo de cadastro ausente: " + id);
  }
  assert.ok(!html.includes('id="username"'), "Usuário não é exigido no cadastro simplificado.");
  assert.ok(!html.includes('id="phone"'), "WhatsApp não é exigido no cadastro simplificado.");
  assert.ok(html.includes('class="account-tile-featured" href="/meus-pedidos/"'));
  for (const destination of [
    'href="#account-profile-section"',
    'href="/meus-pedidos/"',
    'href="/educacao/"',
    'href="/experiencias/"',
    'href="/portal/conquistas/"'
  ]) {
    assert.ok(html.includes(destination), "Atalho da área pessoal ausente: " + destination);
  }
  assert.ok(html.includes('data-open-account="account-profile-section"'));
  assert.ok(html.includes('data-scroll-account="account-profile-section"'));
});

test("o status do Clube usa o consentimento vigente já consultado, sem RPC privado", () => {
  const html = read("minha-conta/index.html");
  const loadStart = html.indexOf("async function loadAccountData(user)");
  const loadEnd = html.indexOf("async function loadAdminAccess(user)", loadStart);
  assert.ok(loadStart >= 0 && loadEnd > loadStart, "Função de leitura do cadastro ausente.");
  const load = html.slice(loadStart, loadEnd);
  assert.ok(load.includes('const aggregatedConsentCurrent = aggregatedConsent?.granted === true'));
  assert.ok(load.includes('$("accountClubStatus").textContent = aggregatedConsentCurrent'));
  assert.ok(load.includes("aggregatedConsentNeedsReview"));
  assert.ok(!load.includes('supabase.rpc("get_club_membership_state")'),
    "A consulta não deve chamar uma função privada pelo endpoint público.");
});

test("o Portal apresenta cinco áreas e mantém Conquistas identificada como em preparação", () => {
  const portal = read("portal/index.html");
  const css = read("css/portal-hub.css");
  const achievements = read("portal/conquistas/index.html");
  for (const id of ["ordersTitle", "profileTitle", "educationTitle", "experienceTitle", "achievementsTitle"]) {
    assert.ok(portal.includes('id="' + id + '"'), "Cartão do Portal ausente: " + id);
  }
  assert.ok(portal.includes('href="/portal/conquistas/"'));
  assert.ok(css.includes(".portal-grid--personal{grid-template-columns:1fr}"));
  assert.ok(achievements.includes("em preparação"));
  assert.ok(achievements.includes("permanecem desativados"));
});

test("o histórico de compras exige sessão e direciona visitantes ao cadastro real", () => {
  const html = read("meus-pedidos/index.html");
  assert.ok(html.includes('.eq("customer_id",user.id)'));
  assert.ok(html.includes('/minha-conta/?redirect=meus-pedidos/'));
  assert.ok(html.includes('href:"/minha-conta/?redirect=meus-pedidos/"'));
});


test("o histórico explica como associar compras feitas antes da conta", () => {
  const html = read("meus-pedidos/index.html");
  assert.ok(html.includes('href:"/minha-conta/?redirect=meus-pedidos/"'));
  assert.ok(html.includes('href="/atendimento.html"'));
  assert.ok(html.includes("Associar compras anteriores"));
  assert.ok(html.includes("nome completo e o WhatsApp usados na compra"));
  assert.ok(html.includes("A consulta só é feita depois que você entra na sua conta"));
  assert.ok(html.includes("podem precisar de conferência pelo"));
});

test("a loja e o catálogo oferecem acesso à conta sem obrigar cadastro na compra", () => {
  const home = read("index.html");
  const catalog = read("catalogo/index.html");
  const hasAccountLink = html =>
    html.includes('href="/minha-conta/"') ||
    html.includes('href:"/minha-conta/?redirect=meus-pedidos/"');
  assert.ok(hasAccountLink(home) && home.includes("<span>Minha conta</span>"));
  assert.ok(hasAccountLink(catalog) && catalog.includes("<span>Minha conta</span>"));
});

test("o perfil existente continua com endereço opcional", () => {
  const html = read("minha-conta/index.html");
  for (const id of [
    "accountPostalCode", "accountAddressNumber", "accountStreet",
    "accountNeighborhood", "accountCity", "accountState"
  ]) {
    const input = html.match(new RegExp('<input[^>]*id="' + id + '"[^>]*>'));
    assert.ok(input, "Campo ausente: " + id);
    assert.ok(!input[0].includes(" required"), "Campo de endereço não pode bloquear o perfil: " + id);
  }
  assert.ok(html.includes("if (hasCompleteAddress)"));
  assert.ok(html.includes("hasAnyAddress && !hasCompleteAddress"));
  assert.ok(html.includes("accountUsername"));
});

test("fixture E2E do Supabase mantém username no perfil legado", () => {
  const fixture = read("tests/e2e/login-fixtures.sql");
  assert.ok(fixture.includes("username text unique"));
});

test("checkout exige endereço somente para entrega e permite retirada agendada", () => {
  const clients = read("js/clientes.js");
  const index = read("index.html");
  const shop = read("catalogo/index.html");
  assert.ok(clients.includes("exigirEnderecoEntrega = exigirEndereco && !modalidadeRetirada()"));
  assert.ok(clients.includes("campoCep.required = !pickup"));
  assert.ok(clients.includes('campoCep.setAttribute("aria-required", pickup ? "false" : "true")'));
  const start = clients.indexOf("var required = exigirEnderecoEntrega");
  const end = clients.indexOf("document.querySelectorAll", start);
  const requiredBlock = clients.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.ok(requiredBlock.includes("customerName") && requiredBlock.includes("customerPhone"));
  assert.ok(!requiredBlock.includes("customerEmail"), "E-mail deve ser opcional.");
  assert.ok(!shop.includes('id="customerCepHelp">Opcional.'));
  for (const [name, html] of [["index.html", index], ["catalogo/index.html", shop]]) {
    assert.ok(html.includes('id="customerCep"') && html.includes("required"), name + " precisa exigir CEP para entrega");
    assert.ok(html.includes('id="customerCepHelp">Obrigatório para entrega.'), name + " precisa explicar o CEP");
    assert.ok(html.includes('id="customerFulfillmentMode"'), name + " precisa oferecer retirada");
    assert.ok(html.includes('value="pickup">Retirada agendada gratuita em Bauru'));
    assert.ok(html.includes('id="customerPickupDate"'));
    assert.ok(html.includes('id="customerPickupTime"'));
  }
});
