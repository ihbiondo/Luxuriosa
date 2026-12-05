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
});

test("o histórico de compras exige sessão e direciona visitantes ao cadastro real", () => {
  const html = read("meus-pedidos/index.html");
  assert.ok(html.includes('.eq("customer_id",user.id)'));
  assert.ok(html.includes('/minha-conta/?redirect=meus-pedidos/'));
  assert.ok(html.includes('href="/minha-conta/?redirect=meus-pedidos/"'));
});


test("o histórico explica como associar compras feitas antes da conta", () => {
  const html = read("meus-pedidos/index.html");
  assert.ok(html.includes('href="/minha-conta/?redirect=meus-pedidos/"'));
  assert.ok(html.includes('href="/atendimento.html"'));
  assert.ok(html.includes("Associar compras anteriores"));
  assert.ok(html.includes("nome completo e o WhatsApp usados na compra"));
  assert.ok(html.includes("A consulta só é feita depois que você entra na sua conta"));
  assert.ok(html.includes("podem precisar de conferência pelo"));
});

test("a loja e o catálogo oferecem acesso à conta sem obrigar cadastro na compra", () => {
  const home = read("index.html");
  const catalog = read("catalogo/index.html");
  assert.ok(home.includes('href="/minha-conta/?redirect=meus-pedidos/"') && home.includes(">Minha conta</span>"));
  assert.ok(catalog.includes('href="/minha-conta/?redirect=meus-pedidos/"') && catalog.includes(">Minha conta</span>"));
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
