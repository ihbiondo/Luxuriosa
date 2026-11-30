import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const catalog = JSON.parse(fs.readFileSync("data/produtos.json", "utf8"));
const product = catalog.produtos.find(item => String(item.id) === "6");
assert.ok(product && Number(product.preco) >= 20, "Produto estável para o teste não encontrado.");

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"]
});
const page = await browser.newPage();
page.setDefaultTimeout(10000);
const openedUrls = [];
const paymentRequests = [];
const orderRequests = [];
page.on("request", request => {
  if (request.url().includes("/functions/v1/create-payment-order")) {
    paymentRequests.push(request.url());
  }
});
await page.addInitScript(() => {
  try {
    localStorage.setItem("lux18", "1");
    localStorage.removeItem("luxuriosa_checkout_after_login");
  } catch (_) {}
  window.__luxuriosaOpenedUrls = [];
  window.open = function (url) {
    window.__luxuriosaOpenedUrls.push(String(url));
    return null;
  };
});
await page.route("**/functions/v1/cart-orders", async route => {
  const request = route.request();
  const origin = request.headers().origin || new URL(BASE_URL).origin;
  const corsHeaders = {
    "access-control-allow-origin": origin,
    "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    "vary": "Origin"
  };
  if (request.method() === "OPTIONS") {
    return route.fulfill({ status: 204, headers: corsHeaders });
  }
  if (request.method() !== "POST") return route.continue();
  let body;
  try { body = request.postDataJSON(); } catch (_) {
    return route.fulfill({
      status: 400,
      headers: corsHeaders,
      contentType: "application/json",
      body: JSON.stringify({ error: "Corpo inválido no teste." })
    });
  }
  if (body?.action !== "whatsapp_opened") {
    return route.fulfill({
      status: 200,
      headers: corsHeaders,
      contentType: "application/json",
      body: JSON.stringify({ ok: true })
    });
  }
  orderRequests.push(body);
  const customerReady = Boolean(
    body.customer &&
    typeof body.customer.name === "string" && body.customer.name.trim() &&
    typeof body.customer.phone === "string" && body.customer.phone.trim() &&
    Array.isArray(body.items) && body.items.length > 0
  );
  return route.fulfill({
    status: customerReady ? 200 : 400,
    headers: corsHeaders,
    contentType: "application/json",
    body: JSON.stringify(customerReady
      ? { ok: true, order_number: "TESTE-0001" }
      : { error: "Dados do pedido incompletos." })
  });
});
await page.route("https://viacep.com.br/ws/**", route => route.fulfill({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify({
    cep: "17030-290",
    logradouro: "Rua Madre Clélia",
    bairro: "Jardim Cruzeiro do Sul",
    localidade: "Bauru",
    uf: "SP"
  })
}));

try {
  await page.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.LuxuriosaCarrinho && window.LuxuriosaClientes && window.LuxuriosaInteligencia));
  await page.evaluate(item => window.LuxuriosaCarrinho.adicionar(item, 1), product);
  await page.locator("#cartCount").waitFor({ state: "visible" });
  // adicionar() já abre o carrinho; aguarda o painel em vez de clicar novamente no gatilho encoberto.
  await page.locator("#cart.open").waitFor({ state: "visible" });

  await page.locator("#cartFulfillmentMethod").selectOption("delivery");
  await page.locator("#cartDeliveryCity").selectOption("bauru");
  await page.locator("#cartCheckout").click();
  await page.locator("#customerOverlay:not([hidden])").waitFor({ state: "visible" });

  await page.locator("#customerName").fill("Cliente de Teste");
  await page.locator("#customerPhone").fill("(14) 99999-9999");
  await page.locator("#customerCep").fill("17030-290");
  await page.locator("#customerStreet").fill("Rua Madre Clélia");
  await page.locator("#customerNumber").fill("5-44");
  await page.locator("#customerDistrict").fill("Jardim Cruzeiro do Sul");
  await page.locator("#customerCity").fill("Bauru");
  await page.locator("#customerState").fill("SP");

  await page.locator("#customerReviewButton").click();
  await page.locator("#customerReview:not([hidden])").waitFor({ state: "visible" });
  const preview = await page.locator("#customerMessagePreview").textContent();

  assert.ok(preview.includes("PEDIDO | LUXURIOSA"));
  assert.ok(preview.includes("❤️ *PEDIDO | LUXURIOSA*"), "O título deve usar o coração vermelho.");
  assert.ok(preview.includes("🛵 *ENDEREÇO DE ENTREGA*"), "A entrega deve usar o ícone de motocicleta.");
  assert.ok(!preview.includes("📍 *ENDEREÇO DE ENTREGA*"), "O ícone de localização fica reservado à retirada.");
  assert.ok(preview.includes(product.nome));
  assert.ok(preview.includes("Cliente de Teste"));
  assert.ok(preview.includes("(14) 99999-9999"));
  assert.ok(preview.includes("Rua Madre Clélia"));
  assert.ok(preview.includes("Bauru/SP"));
  assert.ok(preview.includes("15,00"), "Frete de Bauru precisa constar no resumo.");
  assert.ok(preview.includes((Number(product.preco) + 15).toFixed(2).replace(".", ",")),
    "Total estimado precisa somar produto e frete.");
  for (const emoji of ["❤️", "🛵", "🛍", "💰", "👤", "💬", "🔒"]) {
    assert.ok(preview.includes(emoji), "Emoji ausente na mensagem: " + emoji);
  }
  const firstItemLine = preview.split("\n").find(line => line.includes("01."));
  assert.ok(firstItemLine && firstItemLine.startsWith("   01."), "Itens precisam ficar indentados e numerados.");
  assert.match(preview, /^ {7}1x/m, "Quantidade e preço precisam ficar na segunda linha indentada.");
  assert.ok(!preview.includes("InfinitePay"));
  assert.ok(!preview.includes("chave PIX"));

  const orderResponsePromise = page.waitForResponse(response => {
    if (!response.url().includes("/functions/v1/cart-orders") || response.request().method() !== "POST") return false;
    try { return response.request().postDataJSON().action === "whatsapp_opened"; } catch (_) { return false; }
  });
  await page.locator("#customerWhatsAppButton").click();
  const orderResponse = await orderResponsePromise;
  assert.equal(orderResponse.status(), 200, "O pedido precisa ser aceito pelo endpoint interno.");
  const orderPayload = orderResponse.request().postDataJSON();
  assert.equal(orderPayload.action, "whatsapp_opened");
  assert.equal(orderPayload.customer.name, "Cliente de Teste");
  assert.equal(orderPayload.customer.phone, "(14) 99999-9999");
  assert.ok(Array.isArray(orderPayload.items) && orderPayload.items.length > 0);
  assert.equal(orderRequests.length, 1, "O checkout deve criar um único registro de pedido.");
  await page.waitForFunction(() => document.getElementById("customerStatus").textContent.includes("Pedido #TESTE-0001"));
  await page.waitForFunction(() => window.__luxuriosaOpenedUrls.length === 1);
  const finalUrls = await page.evaluate(() => window.__luxuriosaOpenedUrls.slice());
  openedUrls.push(...finalUrls);
  const whatsapp = new URL(finalUrls[0]);
  assert.equal(whatsapp.hostname, "api.whatsapp.com");
  assert.equal(whatsapp.pathname, "/send");
  assert.equal(whatsapp.searchParams.get("phone"), "5514996355924");
  const message = whatsapp.searchParams.get("text");
  assert.ok(message && message.includes("PEDIDO | LUXURIOSA"));
  assert.ok(message.includes("❤️ *PEDIDO | LUXURIOSA*"));
  assert.ok(message.includes("🛵 *ENDEREÇO DE ENTREGA*"));
  assert.ok(!message.includes("💗"), "O coração antigo não deve aparecer no pedido.");
  assert.ok(message.includes("Cliente de Teste"));
  for (const emoji of ["❤️", "🛵", "🛍", "💰", "👤", "💬", "🔒"]) {
    assert.ok(message.includes(emoji), "Emoji corrompido ou ausente no link do WhatsApp: " + emoji);
  }
  assert.ok(!message.includes("\uFFFD"), "A mensagem do WhatsApp não pode conter o caractere de substituição.");
  assert.equal(paymentRequests.length, 0, "O fluxo WhatsApp não pode iniciar checkout de pagamento.");
  assert.ok(!page.url().includes("login.html"), "A compra não deve redirecionar para login.");
  assert.ok(!page.url().includes("pagamento"), "A compra não deve abrir pagamento no site.");

  // Confere a tarifa mínima de Tibiriçá pelo distrito real retornado no endereço.
  async function revisarRegiao(regiao, address) {
    await page.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => Boolean(window.LuxuriosaCarrinho && window.LuxuriosaClientes && window.LuxuriosaInteligencia));
    await page.evaluate(() => window.LuxuriosaCarrinho.limpar());
    await page.evaluate(item => window.LuxuriosaCarrinho.adicionar(item, 1), product);
    await page.locator("#cart.open").waitFor({ state: "visible" });
    await page.locator("#cartFulfillmentMethod").selectOption("delivery");
    await page.locator("#cartDeliveryCity").selectOption(regiao);
    await page.locator("#cartCheckout").click();
    await page.locator("#customerOverlay:not([hidden])").waitFor({ state: "visible" });
    await page.locator("#customerName").fill("Cliente de Teste");
    await page.locator("#customerPhone").fill("(14) 99999-9999");
    await page.locator("#customerCep").fill(address.zip);
    await page.locator("#customerStreet").fill(address.street);
    await page.locator("#customerNumber").fill("100");
    await page.locator("#customerDistrict").fill(address.district);
    await page.locator("#customerCity").fill(address.city);
    await page.locator("#customerState").fill(address.state);
    await page.locator("#customerReviewButton").click();
    await page.locator("#customerReview:not([hidden])").waitFor({ state: "visible" });
    return page.locator("#customerMessagePreview").textContent();
  }

  const tibiricaPreview = await revisarRegiao("tibirica", {
    zip: "17030-290", street: "Estrada de Tibiriçá", district: "Tibiriçá",
    city: "Bauru", state: "SP"
  });
  const tibiricaText = tibiricaPreview.replace(/\u00A0/g, " ");
  assert.match(tibiricaText, /Frete: R\$ 20,00/, "Tibiriçá deve usar a tarifa específica.");
  assert.match(tibiricaText, /Pedido mínimo: R\$ 50,00 em produtos\./,
    "O pedido mínimo de Tibiriçá deve ser R$ 50,00, mesmo quando o município informado é Bauru.");

  const otherPreview = await revisarRegiao("other", {
    zip: "17500-000", street: "Rua de Teste", district: "Centro",
    city: "Marília", state: "SP"
  });
  assert.ok(otherPreview.includes("Frete: a confirmar com a equipe"));
  assert.ok(!otherPreview.includes("Pedido mínimo:"),
    "Localidades sob consulta não devem receber um pedido mínimo inventado.");

  console.log("Checkout WhatsApp sem conta: PASS. Mensagem aberta foi interceptada; nada foi enviado.");
} finally {
  await browser.close();
}
