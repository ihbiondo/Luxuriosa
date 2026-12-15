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
      assert.match(html, /href="css\/responsive\.css\?v=\d{8}-[a-z0-9-]+"/, path);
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
  assert.doesNotMatch(cart, /RECEBIMENTO_STORAGE_KEY|salvarPreferenciaRecebimento|restaurarPreferenciaRecebimento|cartFulfillmentMethod/);
  assert.doesNotMatch(cart, /function obterResumoRecebimento|function atualizarResumoRecebimento/);
  assert.doesNotMatch(cart, /iniciarFinalizacaoWhatsApp|Entre ou crie sua conta|validar sua conta/);

  for (const { path, html } of checkoutPages) {
    assert.doesNotMatch(html, /id="cartFulfillmentMethod"|id="cartDeliveryInfo"|id="cartFreightValue"|id="cartGrandTotal"/, path);
    assert.match(html, /class="cart-fulfillment-preview"/, path);
    assert.match(html, /Receba do seu jeito/, path);
    assert.match(html, /Retirada agendada/, path);
    assert.match(html, /id="customerFulfillmentMode"/, path);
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

test("o WhatsApp recebe resumo compacto, com itens e dados essenciais", () => {
  for (const emoji of [
    "\\u{2764}\\u{FE0F}", "\\u{1F6F5}", "\\u{1F6CD}",
    "\\u{1F4B0}", "\\u{1F464}", "\\u{1F4CD}", "\\u{1F4AC}"
  ]) assert.ok(client.includes(emoji), "Emoji ausente: " + emoji);

  for (const section of [
    "*PEDIDO | LUXURIOSA*", "*ITENS*", "\\u{1F4B0} Produtos:",
    "\\u{1F464} Cliente:", "*ENDEREÇO DE ENTREGA*", "*RETIRADA AGENDADA*",
    "A equipe confirma disponibilidade, prazo e pagamento"
  ]) assert.ok(client.includes(section), "Seção ou informação ausente: " + section);

  assert.ok(client.includes('lines.push("• " + quantity + "x " + item.nome'));
  assert.ok(client.includes("formatarPreco(resumoPrecoItem ? resumoPrecoItem.total : price * quantity)"));
  assert.ok(!client.includes("var number = String(index + 1)"));
  assert.ok(!client.includes("PRÓXIMOS PASSOS"));
  assert.ok(client.includes('return lines.join("\\n");'));
});


test("checkout mantém somente os dados necessários para a solicitação pelo WhatsApp", () => {
  assert.match(client, /function iniciarFinalizacao\(\)/);
  assert.match(client, /function abrir\(\)/);
  assert.match(client, /var registroPedidoTentado = false;/);
  assert.match(client, /var registrarPedidoAgora = !registroPedidoTentado;/);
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
  assert.match(intelligence, /return sendCartAction\(\{\s*action: "whatsapp_opened",\s*items: normalizedItems,/);
  assert.ok(intelligence.includes("}, normalizedItems).then(function (result)"));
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
  assert.match(client, /return \{ nome: "Tibiriçá", comum: 20, pedagio: false \}/);
  assert.match(client, /"bauru": \{ nome: "Bauru", comum: 15, pedagio: false \}/);
  assert.match(client, /"agudos": \{ nome: "Agudos", comum: 25, pedagio: false \}/);
  assert.match(client, /"piratininga": \{ nome: "Piratininga", comum: 25, pedagio: false \}/);
  assert.match(client, /"pederneiras": \{ nome: "Pederneiras", comum: 25, pedagio: false \}/);
  assert.match(client, /"lencois paulista": \{ nome: "Lençóis Paulista", comum: 50, pedagio: true \}/);
  assert.match(client, /"borebi": \{ nome: "Borebi", comum: 50, pedagio: true \}/);
  assert.match(client, /if \(estado !== "SP"\) return 0;/);
  assert.match(client, /if \(cidade === "bauru"\) return 20;/);
  assert.match(client, /if \(\["agudos", "piratininga", "pederneiras", "lencois paulista", "borebi"\]\.indexOf\(cidade\) !== -1\) return 50;/);
  assert.match(client, /integridade\.subtotal\s*<\s*minimoLocalidade/);

  for (const [name, value] of [
    ["Bauru", "15,00"], ["Tibiriçá", "20,00"], ["Agudos", "25,00"],
    ["Piratininga", "25,00"], ["Pederneiras", "25,00"],
    ["Lençóis Paulista", "50,00"], ["Borebi", "50,00"]
  ]) {
    const expected = '<th scope="row">' + name + '</th><td data-label="Frete">R$ ' + value + '</td>';
    assert.ok(delivery.includes(expected), "Tarifa divergente na página de entregas: " + name);
  }
  assert.match(delivery, /R\$ 20,00 em Bauru e R\$ 50,00 nas demais cidades atendidas/);
});
