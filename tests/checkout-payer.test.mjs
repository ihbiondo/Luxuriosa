import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const checkoutPagePaths = [
  "index.html",
  "catalogo/index.html",
  "catalogo/gels-e-estimulantes/index.html",
  "catalogo/jogos-e-acessorios/index.html",
  "catalogo/kits/index.html",
  "catalogo/lingerie/index.html",
  "catalogo/perfumes-e-higiene/index.html",
  "catalogo/vibradores-e-masturbadores/index.html"
];
const checkoutPages = checkoutPagePaths.map((path) => ({
  path,
  html: readFileSync(path, "utf8")
}));
const cart = readFileSync("js/carrinho.js", "utf8");
const catalog = readFileSync("js/catalogo.js", "utf8");
const client = readFileSync("js/clientes.js", "utf8");
const delivery = readFileSync("entregas/index.html", "utf8");
const app = readFileSync("js/app.js", "utf8");
const login = readFileSync("login.html", "utf8");
const clubLegacy = readFileSync("clube.html", "utf8");
const clubRoute = readFileSync("clube/index.html", "utf8");

test("home, catálogo e todas as categorias carregam o checkout atual sem conta", () => {
  for (const { path, html } of checkoutPages) {
    assert.match(html, /src="js\/inteligencia\.js\?v=\d{8}-[a-z0-9-]+"/, path);
    assert.match(html, /src="js\/carrinho\.js\?v=\d{8}-[a-z0-9-]+"/, path);
    assert.match(html, /src="js\/clientes\.js\?v=\d{8}-[a-z0-9-]+"/, path);
    assert.match(html, /src="js\/app\.js\?v=\d{8}-[a-z0-9-]+"/, path);
    if (path !== "index.html") {
      assert.ok(html.includes('href="css/responsive.css?v=20261119-modal-compact-v3'), path);
      assert.match(html, /href="css\/ajustes\.css\?v=\d{8}-[a-z0-9-]+"/, path);

      const sharedScriptOrder = [...html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi)]
        .map(match => match[1].split("?")[0].split("/").pop())
        .filter(name => ["inteligencia.js", "carrinho.js", "clientes.js", "catalogo.js", "app.js", "consentimento.js"].includes(name));
      assert.deepEqual(
        sharedScriptOrder,
        ["inteligencia.js", "carrinho.js", "clientes.js", "catalogo.js", "app.js", "consentimento.js"],
        path + ": as dependências do carrinho e checkout devem carregar antes do catálogo."
      );
    }
  }
});

test("catálogo não desvia o cliente para WhatsApp quando o carrinho está indisponível", () => {
  const handler = catalog.match(/function adicionarAoCarrinho\(produto\) \{([\s\S]*?)\n  \}/)?.[1] || "";
  assert.match(handler, /carrinho\.adicionar\(produto,\s*1\)/);
  assert.match(handler, /window\.alert\(/);
  assert.doesNotMatch(handler, /abrirWhatsApp/);
});

test("carrinho abre a coleta de dados sem exigir login ou cadastro", () => {
  assert.match(cart, /function enviarPedidoWhatsApp\(\)/);
  assert.match(cart, /checkout\.iniciarFinalizacao\(\)/);
  assert.match(cart, /function finalizarPedido\(\)/);
  assert.match(cart, /RECEBIMENTO_STORAGE_KEY/);
  assert.match(cart, /salvarPreferenciaRecebimento\(\)/);
  assert.match(cart, /restaurarPreferenciaRecebimento\(\)/);
  assert.doesNotMatch(cart, /iniciarFinalizacaoWhatsApp|Entre ou crie sua conta|validar sua conta/);

  for (const { path, html } of checkoutPages) {
    assert.match(html, /id="cartFulfillmentMethod"/, path);
    assert.match(html, /id="cartDeliveryInfo"/, path);
    assert.match(html, /id="customerCep"/, path);
    assert.doesNotMatch(html, /id="cartDeliveryCity"/, path);
    assert.doesNotMatch(html, /cartClubInfo|cartClubJoinLink/, path);
    assert.match(html, /id="customerForm"/, path);
    assert.match(html, /id="customerWhatsAppButton"/, path);
    assert.doesNotMatch(html, /customerPaymentButton|PAGAR COM PIX OU CARTÃO/, path);
    assert.doesNotMatch(html, /id="customerAccountLoad"|id="customerPaymentButton"|id="customerPayerType"/, path);
    assert.doesNotMatch(html, /Entre ou crie sua conta|Cadastre-se para comprar|PAGAR COM PIX OU CARTÃO/, path);
    assert.doesNotMatch(html, /id="customerEmail"/, path);
    assert.match(html, /id="customerName"[^>]*required/, path);
    assert.match(html, /id="customerPhone"[^>]*required/, path);
  }
});

test("o menu público oferece Minha conta e o checkout continua sem exigir cadastro", () => {
  assert.match(app, /nav-drawer-account-area/);
  assert.match(app, /nav-account-primary/);
  assert.match(app, /Minha conta/);
  assert.match(app, /data-nav-account/);
  assert.match(app, /\.account-trigger/);
  assert.doesNotMatch(app, /supabase\.auth\.getSession\(\)/);
  assert.doesNotMatch(login, /<form|signupTab|loginTab|signupForm|loginForm|type="password"/);
  assert.match(login, /Você não precisa criar uma conta/);
  assert.match(login, /href="\/catalogo\/"/);
  assert.doesNotMatch(login, /Criar conta|Cadastre-se|Minha conta/);
  for (const { path, html } of checkoutPages) {
    assert.doesNotMatch(html, /data-nav-account|account-trigger|cartClubJoinLink[^>]*login\.html/, path);
  }
});


test("as rotas antigas do Clube são descontinuadas e direcionam às informações de entrega", () => {
  for (const [path, html] of [["clube.html", clubLegacy], ["clube/index.html", clubRoute]]) {
    assert.match(html, /name="robots" content="noindex,nofollow"/, path);
    assert.match(html, /Esta página (?:foi descontinuada|não está mais disponível)/i, path);
    assert.ok(html.includes('href="https://luxuriosa.com.br/entregas/"'), path);
    assert.ok(html.includes('href="/entregas/"'), path);
    assert.match(html, /compras continuam disponíveis normalmente|consultar tarifas de entrega/i, path);
    assert.doesNotMatch(html, /<form|type=["']password["']|signupForm|signupEmail|createAccount/i, path);
    assert.doesNotMatch(html, /novas adesões[^.]*suspensas|Entre gratuitamente|Faça seu cadastro gratuito|Cadastre-se para comprar/i, path);
    assert.ok(html.includes("<main") && html.includes("</main>"), path);
  }
});

test("o WhatsApp recebe resumo completo com emojis, indentação e quebras de linha", () => {
  for (const emoji of [
    "\\u{2764}\\u{FE0F}", "\\u{1F6F5}", "\\u{1F6CD}", "\\u{1F4B0}", "\\u{1F464}",
    "\\u{1F4CD}", "\\u{1F4AC}", "\\u{1F512}"
  ]) assert.ok(client.includes(emoji), "Emoji ausente: " + emoji);

  for (const section of [
    "*PEDIDO | LUXURIOSA*", "*ITENS DO PEDIDO*", "*RESUMO DOS VALORES*",
    "*DADOS DE CONTATO*", "*ENDEREÇO DE ENTREGA*", "*PRÓXIMOS PASSOS*"
  ]) assert.ok(client.includes(section), "Seção ausente: " + section);

  assert.match(client, /lines\.push\("   " \+ number \+ "\. " \+ item\.nome\)/);
  assert.match(client, /lines\.push\("       " \+ quantity \+ "x/);
  assert.ok(client.includes('return lines.join("\\n");'));
  assert.match(client, /function continuarWhatsApp\(\)/);
  assert.match(client, /https:\/\/api\.whatsapp\.com\/send\?phone=5514996355924&text=/);
  assert.match(client, /window\.open\(url, "_blank", "noopener,noreferrer"\)/);
  assert.doesNotMatch(client, /\\uFFFD|�/);
});

test("checkout mantém somente os dados necessários para a solicitação pelo WhatsApp", () => {
  assert.match(client, /function iniciarFinalizacao\(\)/);
  assert.match(client, /function abrir\(\)/);
  assert.match(client, /form\.addEventListener\("submit", revisarPedido\)/);
  assert.match(client, /customerWhatsAppButton/);
  for (const field of [
    "customerName", "customerPhone", "customerCep",
    "customerStreet", "customerNumber", "customerDistrict",
    "customerCity", "customerState"
  ]) assert.ok(client.includes(field), "Campo ausente: " + field);

  assert.doesNotMatch(client, /obterClienteSupabase|supabase\.auth|create-payment-order|customerPaymentButton|continuarPagamento|iniciarFinalizacaoWhatsApp/);
  const requiredStart = client.indexOf("var required = exigirEnderecoEntrega");
  const requiredEnd = client.indexOf("document.querySelectorAll", requiredStart);
  const requiredBlock = client.slice(requiredStart, requiredEnd);
  assert.ok(requiredStart >= 0 && requiredEnd > requiredStart, "A lista de campos obrigatórios deve existir.");
  assert.ok(requiredBlock.includes("customerName") && requiredBlock.includes("customerPhone"));
  assert.ok(!requiredBlock.includes("customerEmail"), "O checkout não deve exigir nem solicitar e-mail.");
});

test("abrir o WhatsApp registra o pedido no painel com os dados do cliente", () => {
  const intelligence = readFileSync("js/inteligencia.js", "utf8");
  assert.ok(client.includes("LuxuriosaInteligencia.registrarPedido(itensAtuais, dadosAtuais)"));
  assert.ok(!client.includes('registrarEtapa("whatsapp_opened"'));
  assert.ok(intelligence.includes("function registrarPedido(items, customer, shippingAmount)"));
  assert.ok(intelligence.includes("customer: customer"));
  assert.ok(intelligence.includes('action: "whatsapp_opened", items: normalizeItems(items),'));
});

test("pedido mínimo das localidades com tarifa fixa é aplicado antes de revisar", () => {
  const reviewStart = client.indexOf("function revisarPedido(event)");
  const reviewEnd = client.indexOf("function copiarMensagem()", reviewStart);
  const review = client.slice(reviewStart, reviewEnd);
  assert.ok(reviewStart >= 0 && reviewEnd > reviewStart, "A rotina de revisão do pedido deve existir.");
  assert.match(review, /minimoEntregaPorEndereco\(formData\.address\)/);
  assert.match(review, /integridade\.subtotal\s*<\s*minimoLocalidade/);
  assert.match(review, /avisar\(/);
  assert.match(review, /return;/);
  assert.match(review, /formData\.fulfillmentType\s*!==\s*"pickup"/);
});

test("tarifas e pedidos mínimos seguem a tabela pública de entregas", () => {
  const source = name => {
    const match = client.match(new RegExp("function " + name + "\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}"));
    assert.ok(match, "Função ausente: " + name);
    return match[0];
  };
  const rules = new Function(
    source("normalizarLocalidade") + "\\n" +
    source("minimoEntregaPorEndereco") + "\\n" +
    source("obterTarifasOficiais") +
    "\\nreturn { minimoEntregaPorEndereco, obterTarifasOficiais };"
  )();

  assert.equal(rules.obterTarifasOficiais({ city: "Bauru", district: "Jardim Cruzeiro do Sul", state: "SP" }).comum, 15);
  assert.equal(rules.obterTarifasOficiais({ city: "Bauru", district: "Tibiriçá", state: "SP" }).comum, 20);
  assert.equal(rules.obterTarifasOficiais({ city: "Agudos", state: "SP" }).comum, 25);
  assert.equal(rules.obterTarifasOficiais({ city: "Piratininga", state: "SP" }).comum, 25);
  assert.equal(rules.obterTarifasOficiais({ city: "Pederneiras", state: "SP" }).comum, 25);
  assert.equal(rules.obterTarifasOficiais({ city: "Lençóis Paulista", state: "SP" }).comum, 50);
  assert.equal(rules.obterTarifasOficiais({ city: "Borebi", state: "SP" }).comum, 50);
  assert.equal(rules.obterTarifasOficiais({ city: "Lençóis Paulista", state: "SP" }).pedagio, true);
  assert.equal(rules.obterTarifasOficiais({ city: "Borebi", state: "SP" }).pedagio, true);

  assert.equal(rules.minimoEntregaPorEndereco({ city: "Bauru", district: "Jardim Cruzeiro do Sul", state: "SP" }), 20);
  assert.equal(rules.minimoEntregaPorEndereco({ city: "Bauru", district: "Tibiriçá", state: "SP" }), 50);
  for (const city of ["Agudos", "Piratininga", "Pederneiras", "Lençóis Paulista", "Borebi"]) {
    assert.equal(rules.minimoEntregaPorEndereco({ city, state: "SP" }), 50, city);
  }
  assert.equal(rules.minimoEntregaPorEndereco({ city: "Bauru", state: "PR" }), 0);

  for (const [name, value] of [
    ["Bauru", "15,00"], ["Tibiriçá", "20,00"], ["Agudos", "25,00"],
    ["Piratininga", "25,00"], ["Pederneiras", "25,00"],
    ["Lençóis Paulista", "50,00"], ["Borebi", "50,00"]
  ]) {
    assert.ok(delivery.includes("<th scope=\\"row\\">" + name + "</th><td data-label=\\"Frete\\">R$ " + value + "</td>"),
      "Tarifa divergente na página de entregas: " + name);
  }
  assert.match(delivery, /R\$ 20,00 em Bauru e R\$ 50,00 nas demais cidades atendidas/);
});
