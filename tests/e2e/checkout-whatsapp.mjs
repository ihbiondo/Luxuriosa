import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const catalog = JSON.parse(fs.readFileSync("data/produtos.json", "utf8"));
const product = catalog.produtos.find(item => String(item.id) === "31");
assert.ok(
  product &&
  product.categoria === "Lingerie" &&
  typeof product.preco === "number" &&
  !product.esgotado &&
  !product.sobConsulta,
  "Produto de lingerie disponível para o teste não encontrado."
);

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"]
});

const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.setDefaultTimeout(15000);

const openedUrls = [];
const paymentRequests = [];
const orderRequests = [];
const pageErrors = [];

page.on("pageerror", error => pageErrors.push(error.message));
page.on("request", request => {
  if (request.url().includes("/functions/v1/create-payment-order")) {
    paymentRequests.push(request.url());
  }
});

await page.addInitScript(() => {
  try {
    localStorage.setItem("lux18", "1");
    localStorage.removeItem("luxuriosa_carrinho");
    localStorage.removeItem("luxuriosa_recebimento");
    localStorage.removeItem("luxuriosa_checkout_after_login");
    localStorage.setItem("lux_cookie_consent_v1", JSON.stringify({
      version: 2,
      updatedAt: new Date().toISOString(),
      necessary: true,
      analytics: false
    }));
  } catch (_) {}

  window.__luxuriosaOpenedUrls = [];
  window.open = function (url) {
    window.__luxuriosaOpenedUrls.push(String(url || ""));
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
  try {
    body = request.postDataJSON();
  } catch (_) {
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
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(body.cart_instance_id || "")) &&
    body.customer &&
    typeof body.customer.name === "string" && body.customer.name.trim() &&
    typeof body.customer.phone === "string" && body.customer.phone.trim() &&
    Array.isArray(body.items) &&
    body.items.length === 1 &&
    String(body.items[0].id) === String(product.id)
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

await page.route("**/functions/v1/create-payment-order", route => {
  paymentRequests.push(route.request().url());
  return route.fulfill({
    status: 409,
    contentType: "application/json",
    body: JSON.stringify({ error: "Bloqueado pelo teste: pagamento manual via WhatsApp." })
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
  // Reproduz o percurso real: categoria de lingerie → botão do card → carrinho.
  await page.goto(BASE_URL + "/catalogo/lingerie/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() =>
    Boolean(window.LuxuriosaCarrinho && window.LuxuriosaClientes)
  );

  const card = page.locator("#grid article.product")
    .filter({ hasText: product.nome })
    .first();
  await card.waitFor({ state: "visible" });
  const addButton = card.locator("button.product-cart-button");
  assert.equal(await addButton.locator(".product-cart-label").textContent(), "Adicionar",
    "A ação de compra precisa exibir o rótulo Adicionar.");
  await addButton.click();

  await page.locator("#cart.open").waitFor({ state: "visible" });
  await page.waitForFunction(() =>
    document.getElementById("cartCount")?.textContent === "1"
  );
  assert.equal(await page.locator("#cartItems .cart-item").count(), 1,
    "A lingerie selecionada precisa aparecer no carrinho.");
  assert.equal(await page.locator("#cartCheckout").isDisabled(), false,
    "O checkout precisa estar habilitado quando há um produto no carrinho.");

  // A escolha de recebimento só aparece na finalização; o carrinho mantém uma nota compacta.
  assert.equal(await page.locator("#cartFulfillmentMethod").count(), 0,
    "O carrinho não deve antecipar a escolha entre entrega e retirada.");
  const fulfillmentPreview = await page.locator(".cart-fulfillment-preview").textContent();
  assert.ok(fulfillmentPreview.includes("Entrega") && fulfillmentPreview.includes("Retirada agendada"),
    "O carrinho deve informar as duas formas de recebimento de maneira discreta.");

  await page.locator("#cartCheckout").click();
  await page.locator("#customerOverlay:not([hidden])").waitFor({ state: "visible" });
  assert.equal(await page.locator("#customerFulfillmentMode").isVisible(), true,
    "A escolha entre entrega e retirada deve aparecer na finalização.");
  await page.locator("#customerFulfillmentMode").selectOption("pickup");
  assert.equal(await page.locator("#customerPickupFields").isVisible(), true,
    "A opção de retirada deve abrir os detalhes de agendamento.");
  assert.equal(await page.locator("#customerForm .customer-address-fields").isVisible(), false,
    "A retirada não deve solicitar endereço de entrega.");
  await page.locator("#customerFulfillmentMode").selectOption("delivery");
  assert.equal(await page.locator("#customerForm .customer-address-fields").isVisible(), true,
    "A entrega deve solicitar endereço apenas na finalização.");
  assert.equal(await page.locator("#customerEmail").count(), 0,
    "O checkout não deve solicitar e-mail.");
  assert.equal(await page.locator("#customerMarketingWhatsAppOptIn").isChecked(), false,
    "A autorização de mensagens deve começar desmarcada.");

  await page.locator("#customerName").fill("Cliente de Teste");
  await page.locator("#customerPhone").fill("(14) 99999-9999");
  await page.locator("#customerCep").fill("17030-290");
  await page.locator("#customerCepSearch").click();

  await page.waitForFunction(() =>
    document.getElementById("customerStreet")?.value === "Rua Madre Clélia" &&
    document.getElementById("customerDistrict")?.value === "Jardim Cruzeiro do Sul" &&
    document.getElementById("customerCity")?.value === "Bauru" &&
    document.getElementById("customerState")?.value === "SP"
  );

  await page.locator("#customerNumber").fill("5-44");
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
  assert.ok(preview.includes("🛵 Entrega (Bauru): R$"), "O frete deve aparecer em uma única linha com modalidade, região e valor.");
  assert.ok(
    preview.includes((Number(product.preco) + 15).toFixed(2).replace(".", ",")),
    "Total estimado precisa somar produto e frete."
  );

  for (const emoji of ["❤️", "🛵", "🛍", "💰", "👤", "💬"]) {
    assert.ok(preview.includes(emoji), "Emoji ausente na mensagem: " + emoji);
  }

  assert.match(preview, /• 1x .* — R\$/,
    "Cada item deve ficar em uma única linha com quantidade e valor.");
  assert.ok(preview.split("\\n").length <= 19,
    "O resumo de um pedido simples deve permanecer compacto.");
  assert.ok(!preview.includes("PRÓXIMOS PASSOS"),
    "A mensagem compacta não deve repetir um bloco longo de próximos passos.");
  assert.ok(!preview.includes("InfinitePay"));
  assert.ok(!preview.includes("chave PIX"));

  const orderResponsePromise = page.waitForResponse(response => {
    if (!response.url().includes("/functions/v1/cart-orders") ||
        response.request().method() !== "POST") return false;
    try {
      return response.request().postDataJSON().action === "whatsapp_opened";
    } catch (_) {
      return false;
    }
  });

  await page.locator("#customerWhatsAppButton").click();
  const orderResponse = await orderResponsePromise;
  assert.equal(orderResponse.status(), 200, "O pedido precisa ser aceito pelo endpoint interno.");

  const orderPayload = orderResponse.request().postDataJSON();
  assert.equal(orderPayload.action, "whatsapp_opened");
  assert.match(
    String(orderPayload.cart_instance_id || ""),
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    "O pedido precisa carregar o identificador da tentativa, mesmo sem consentimento analítico."
  );
  assert.equal(orderPayload.analytics_consent, false);
  assert.equal(orderPayload.customer.name, "Cliente de Teste");
  assert.equal(orderPayload.customer.phone, "(14) 99999-9999");
  assert.ok(Array.isArray(orderPayload.items) && orderPayload.items.length === 1);
  assert.equal(String(orderPayload.items[0].id), String(product.id));
  assert.equal(orderRequests.length, 1, "O checkout deve criar um único registro de pedido.");

  await page.waitForFunction(() =>
    document.getElementById("customerStatus")?.textContent.includes("Pedido #TESTE-0001")
  );
  await page.waitForFunction(() => window.__luxuriosaOpenedUrls.length === 1);

  // Reabrir o mesmo resumo não pode registrar um segundo pedido no painel.
  await page.locator("#customerWhatsAppButton").click();
  await page.waitForFunction(() => window.__luxuriosaOpenedUrls.length === 2);
  assert.equal(orderRequests.length, 1,
    "Reabrir o WhatsApp não pode duplicar o registro do mesmo pedido.");

  const finalUrls = await page.evaluate(() => window.__luxuriosaOpenedUrls.slice());
  assert.equal(finalUrls.length, 2);
  assert.equal(finalUrls[1], finalUrls[0],
    "A reabertura deve reutilizar exatamente o mesmo resumo.");
  openedUrls.push(...finalUrls);

  // A modalidade de retirada gera um resumo próprio, sem endereço de entrega.
  await page.locator("#customerEditButton").click();
  await page.locator("#customerFulfillmentMode").selectOption("pickup");
  await page.locator("#customerPickupDate").fill("2026-12-12");
  await page.locator("#customerPickupTime").fill("17:30");
  await page.locator("#customerReviewButton").click();
  await page.locator("#customerReview:not([hidden])").waitFor({ state: "visible" });
  const pickupPreview = await page.locator("#customerMessagePreview").textContent();
  assert.ok(pickupPreview.includes("📍 Retirada agendada: grátis"));
  assert.ok(pickupPreview.includes("📍 *RETIRADA AGENDADA*"));
  assert.ok(pickupPreview.includes("Data: 2026-12-12 · Horário: 17:30"));
  assert.ok(pickupPreview.includes("Rua Madre Clélia"));
  assert.ok(!pickupPreview.includes("🛵 *ENDEREÇO DE ENTREGA*"));
  assert.ok(!pickupPreview.includes("CEP "));
  assert.ok(pickupPreview.includes("TOTAL ESTIMADO"));

  const whatsapp = new URL(finalUrls[0]);
  assert.equal(whatsapp.hostname, "api.whatsapp.com");
  assert.equal(whatsapp.pathname, "/send");
  assert.equal(whatsapp.searchParams.get("phone"), "5514996355924");

  const message = whatsapp.searchParams.get("text");
  assert.ok(message && message.includes("PEDIDO | LUXURIOSA"));
  assert.ok(message.includes("❤️ *PEDIDO | LUXURIOSA*"));
  assert.ok(message.includes("🛵 *ENDEREÇO DE ENTREGA*"));
  assert.ok(!message.includes("💗"), "O coração antigo não deve aparecer no pedido.");
  assert.ok(message.includes(product.nome));
  assert.ok(message.includes("Cliente de Teste"));
  for (const emoji of ["❤️", "🛵", "🛍", "💰", "👤", "💬"]) {
    assert.ok(message.includes(emoji), "Emoji corrompido ou ausente no link do WhatsApp: " + emoji);
  }
  assert.ok(!message.includes("\uFFFD"), "A mensagem do WhatsApp não pode conter o caractere de substituição.");

  assert.equal(paymentRequests.length, 0,
    "O fluxo WhatsApp não pode iniciar checkout de pagamento.");
  assert.ok(!page.url().includes("login.html"), "A compra não deve redirecionar para login.");
  assert.ok(!page.url().includes("pagamento"), "A compra não deve abrir pagamento no site.");
  assert.deepEqual(pageErrors, [], "A página de categoria não deve produzir erros JavaScript.");

  console.log("Checkout de lingerie → CEP → WhatsApp: PASS. Mensagem interceptada; nada foi enviado.");
} finally {
  await browser.close();
}
