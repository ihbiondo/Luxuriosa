import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync("js/inteligencia.js", "utf8");
const CONSENT_KEY = "lux_cookie_consent_v1";
const BASE_TIME = Date.parse("2026-11-23T14:00:00-03:00");
let harnessUuidCount = 0;

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(String(key), String(value)); },
    removeItem(key) { values.delete(String(key)); },
    clear() { values.clear(); },
    _values: values
  };
}

function consent(analytics = true, at = BASE_TIME) {
  return JSON.stringify({
    version: 2,
    updatedAt: new Date(at).toISOString(),
    necessary: true,
    analytics,
    marketing: false
  });
}

function createHarness({
  now = BASE_TIME,
  url = "https://luxuriosa.com.br/",
  referrer = "",
  title = "Luxuriosa | Lingerie & Intimidade",
  analytics = true,
  localStorage = createStorage({ [CONSENT_KEY]: consent(analytics, now) }),
  sessionStorage = createStorage(),
  fetchResponse = null
} = {}) {
  let currentTime = now;
  const requests = [];
  const timeouts = new Map();
  let timeoutId = 0;
  const windowListeners = new Map();
  const documentListeners = new Map();
  let intervalCallback = null;
  let intervalDelay = null;
  let intervalId = 0;
  let clearedInterval = false;

  class ControlledDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [currentTime]));
    }
    static now() { return currentTime; }
  }

  const window = {
    location: new URL(url),
    crypto: {
      randomUUID() {
        harnessUuidCount += 1;
        return "00000000-0000-4000-8000-" + String(harnessUuidCount).padStart(12, "0");
      }
    },
    addEventListener(name, callback) {
      const callbacks = windowListeners.get(name) || [];
      callbacks.push(callback);
      windowListeners.set(name, callbacks);
    },
    setTimeout: scheduleTimeout,
    clearTimeout: clearScheduledTimeout,
    setInterval(callback, delay) {
      intervalCallback = callback;
      intervalDelay = delay;
      intervalId += 1;
      return intervalId;
    },
    clearInterval(id) {
      if (id === intervalId) {
        intervalCallback = null;
        clearedInterval = true;
      }
    },
    _listeners: windowListeners
  };

  const appendedScripts = [];
  const rootAttributes = new Map();
  const documentElement = {
    setAttribute(name, value) { rootAttributes.set(name, String(value)); },
    getAttribute(name) { return rootAttributes.has(name) ? rootAttributes.get(name) : null; }
  };
  const document = {
    title,
    referrer,
    visibilityState: "visible",
    documentElement,
    head: { appendChild(element) { appendedScripts.push(element); } },
    createElement(tagName) {
      const attributes = new Map();
      return {
        tagName: String(tagName).toUpperCase(),
        src: "",
        async: false,
        setAttribute(name, value) { attributes.set(name, String(value)); },
        getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null; }
      };
    },
    addEventListener(name, callback) {
      const callbacks = documentListeners.get(name) || [];
      callbacks.push(callback);
      documentListeners.set(name, callbacks);
    },
    querySelector() { return null; },
    _listeners: documentListeners
  };

  const navigator = {
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/155.0.0.0 Safari/537.36",
    platform: "Win32",
    maxTouchPoints: 0
  };

  const fetch = async (urlValue, options = {}) => {
    const body = JSON.parse(options.body || "{}");
    const request = { url: String(urlValue), body, options };
    requests.push(request);
    const customResponse = fetchResponse ? await fetchResponse(request) : null;
    const status = customResponse && customResponse.status ? customResponse.status : 200;
    const responseBody = customResponse && customResponse.body
      ? customResponse.body
      : {
          ok: true,
          cart_instance_id: body.cart_instance_id,
          cart_cleared: body.action === "cart_snapshot" && Array.isArray(body.items) && body.items.length === 0
        };
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => responseBody
    };
  };

  function scheduleTimeout(callback) {
    timeoutId += 1;
    timeouts.set(timeoutId, callback);
    return timeoutId;
  }

  function clearScheduledTimeout(id) {
    timeouts.delete(id);
  }

  vm.runInNewContext(source, {
    window,
    document,
    navigator,
    localStorage,
    sessionStorage,
    fetch,
    URL,
    URLSearchParams,
    Date: ControlledDate,
    console,
    setTimeout: scheduleTimeout,
    clearTimeout: clearScheduledTimeout
  }, { filename: "js/inteligencia.js" });

  return {
    window,
    document,
    documentElement,
    appendedScripts,
    localStorage,
    sessionStorage,
    requests,
    get intervalCallback() { return intervalCallback; },
    get intervalDelay() { return intervalDelay; },
    get clearedInterval() { return clearedInterval; },
    async flushTimeouts() {
      for (let i = 0; i < 5 && timeouts.size > 0; i += 1) {
        const callbacks = [...timeouts.values()];
        timeouts.clear();
        callbacks.forEach(callback => callback());
        await this.settle();
      }
    },
    async settle() {
      for (let i = 0; i < 5; i += 1) {
        await new Promise(resolve => setImmediate(resolve));
      }
    }
  };
}

test("page views, eventos e heartbeat compartilham o mesmo identificador de visita", async () => {
  const harness = createHarness({
    url: "https://luxuriosa.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=novembro"
  });
  await harness.settle();

  const pageView = harness.requests.find(request => request.body.event_name === "page_view");
  assert.ok(pageView, "A visita deve começar com um page_view após o consentimento.");
  assert.match(pageView.body.visit_id, /^[0-9a-f-]{36}$/i);
  assert.equal(pageView.body.page_path, "/");
  assert.equal(pageView.body.page_title, "Luxuriosa | Lingerie & Intimidade");
  assert.equal(pageView.body.analytics_context.traffic_source, "instagram");
  assert.equal(pageView.body.analytics_context.traffic_medium, "social");
  assert.equal(pageView.body.analytics_context.utm_campaign, "novembro");

  await harness.window.LuxuriosaInteligencia.registrarEvento("add_to_cart", {
    product_id: "31",
    quantity: 2
  });
  await harness.settle();

  const addToCart = harness.requests.find(request => request.body.event_name === "add_to_cart");
  assert.ok(addToCart, "A inclusão no carrinho deve gerar evento.");
  assert.equal(addToCart.body.visit_id, pageView.body.visit_id);
  assert.equal(addToCart.body.product_id, "31");
  assert.equal(addToCart.body.quantity, 2);

  assert.equal(harness.intervalDelay, 30_000, "O heartbeat deve ocorrer a cada 30 segundos.");
  assert.equal(typeof harness.intervalCallback, "function");
  harness.intervalCallback();
  await harness.settle();

  const heartbeat = harness.requests.find(request => request.body.action === "visitor_heartbeat");
  assert.ok(heartbeat, "A página visível deve enviar heartbeats.");
  assert.equal(heartbeat.body.visit_id, pageView.body.visit_id);
  assert.equal(heartbeat.body.page_path, "/");
  assert.equal(heartbeat.body.analytics_consent, true);
});

test("a visita permanece entre páginas e é renovada após 30 minutos sem atividade", async () => {
  const firstPage = createHarness({
    url: "https://luxuriosa.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=novembro"
  });
  await firstPage.settle();
  const firstVisitId = firstPage.requests.find(request => request.body.event_name === "page_view")?.body.visit_id;
  assert.ok(firstVisitId);

  const secondPageTime = BASE_TIME + 2 * 60_000;
  const secondPage = createHarness({
    now: secondPageTime,
    url: "https://luxuriosa.com.br/loja.html",
    referrer: "https://luxuriosa.com.br/",
    localStorage: firstPage.localStorage,
    sessionStorage: firstPage.sessionStorage
  });
  await secondPage.settle();
  const secondPageView = secondPage.requests.find(request => request.body.event_name === "page_view");
  assert.ok(secondPageView);
  assert.equal(secondPageView.body.visit_id, firstVisitId, "Navegar para outra página não deve criar outra visita.");
  assert.equal(secondPageView.body.page_path, "/loja.html");
  assert.equal(secondPageView.body.analytics_context.traffic_source, "instagram");
  assert.equal(secondPageView.body.analytics_context.utm_campaign, "novembro");

  const thirdPageTime = BASE_TIME + 33 * 60_000;
  const thirdPage = createHarness({
    now: thirdPageTime,
    url: "https://luxuriosa.com.br/atendimento.html",
    referrer: "https://luxuriosa.com.br/loja.html",
    localStorage: secondPage.localStorage,
    sessionStorage: secondPage.sessionStorage
  });
  await thirdPage.settle();
  const thirdPageView = thirdPage.requests.find(request => request.body.event_name === "page_view");
  assert.ok(thirdPageView);
  assert.notEqual(thirdPageView.body.visit_id, firstVisitId, "Mais de 30 minutos sem atividade deve iniciar uma nova visita.");
  assert.equal(thirdPageView.body.analytics_context.traffic_source, "direct");
  assert.equal(thirdPageView.body.analytics_context.utm_campaign, null);
});

test("sem consentimento analítico não registra eventos nem inicia heartbeat", async () => {
  const harness = createHarness({ analytics: false });
  await harness.settle();
  assert.equal(harness.requests.length, 0);
  assert.equal(harness.intervalCallback, null);

  harness.localStorage.setItem(CONSENT_KEY, consent(true));
  for (const callback of harness.window._listeners.get("lux:consent-updated") || []) callback();
  await harness.settle();

  assert.ok(harness.requests.some(request => request.body.event_name === "page_view"));
  assert.equal(typeof harness.intervalCallback, "function");
});

test("cada carrinho recebe um identificador próprio e eventos só o usam após a criação no backend", async () => {
  const harness = createHarness();
  const items = [{ id: "31", nome: "Produto de teste", quantidade: 1, preco: 29.9 }];
  harness.localStorage.setItem("luxuriosa_carrinho", JSON.stringify(items));

  harness.window.LuxuriosaInteligencia.registrarCarrinho(items);
  const cartInstanceId = harness.localStorage.getItem("luxuriosa_cart_instance_v1");
  assert.match(cartInstanceId || "", /^[0-9a-f-]{36}$/i);

  await harness.flushTimeouts();
  const snapshot = harness.requests.find(request => request.body.action === "cart_snapshot");
  assert.ok(snapshot, "O primeiro snapshot deve criar a tentativa individual no backend.");
  assert.equal(snapshot.body.cart_instance_id, cartInstanceId);
  assert.equal(
    harness.localStorage.getItem("luxuriosa_cart_instance_registered_v1"),
    cartInstanceId
  );

  await harness.window.LuxuriosaInteligencia.registrarEvento("add_to_cart", {
    product_id: "31",
    quantity: 1
  });
  await harness.settle();
  const addToCart = harness.requests.find(request => request.body.event_name === "add_to_cart");
  assert.ok(addToCart);
  assert.equal(addToCart.body.cart_instance_id, cartInstanceId);

  harness.intervalCallback();
  await harness.settle();
  const heartbeat = harness.requests.find(request => request.body.action === "visitor_heartbeat");
  assert.ok(heartbeat);
  assert.equal(heartbeat.body.cart_instance_id, cartInstanceId);
});

test("a identidade da tentativa permanece compartilhada entre páginas e abas", async () => {
  const firstPage = createHarness();
  const items = [{ id: "31", nome: "Produto de teste", quantidade: 1, preco: 29.9 }];
  firstPage.localStorage.setItem("luxuriosa_carrinho", JSON.stringify(items));
  firstPage.window.LuxuriosaInteligencia.registrarCarrinho(items);
  const cartInstanceId = firstPage.localStorage.getItem("luxuriosa_cart_instance_v1");
  await firstPage.flushTimeouts();

  const secondPage = createHarness({
    url: "https://luxuriosa.com.br/loja.html",
    referrer: "https://luxuriosa.com.br/",
    localStorage: firstPage.localStorage
  });
  await secondPage.settle();
  const pageView = secondPage.requests.find(request => request.body.event_name === "page_view");
  assert.ok(pageView);
  assert.equal(pageView.body.cart_instance_id, cartInstanceId);
  assert.equal(secondPage.localStorage.getItem("luxuriosa_cart_instance_v1"), cartInstanceId);
});

test("limpar o carrinho encerra a tentativa e o próximo carrinho recebe outro identificador", async () => {
  const harness = createHarness();
  const items = [{ id: "31", nome: "Produto de teste", quantidade: 1, preco: 29.9 }];
  harness.localStorage.setItem("luxuriosa_carrinho", JSON.stringify(items));
  harness.window.LuxuriosaInteligencia.registrarCarrinho(items);
  const firstId = harness.localStorage.getItem("luxuriosa_cart_instance_v1");
  await harness.flushTimeouts();

  harness.localStorage.setItem("luxuriosa_carrinho", "[]");
  harness.window.LuxuriosaInteligencia.registrarCarrinho([]);
  assert.equal(harness.localStorage.getItem("luxuriosa_cart_instance_v1"), null);
  await harness.settle();

  const clearRequest = harness.requests.find(request =>
    request.body.action === "cart_snapshot" && request.body.items.length === 0
  );
  assert.ok(clearRequest);
  assert.equal(clearRequest.body.cart_instance_id, firstId);

  const nextItems = [{ id: "44", nome: "Outro produto", quantidade: 1, preco: 19.9 }];
  harness.localStorage.setItem("luxuriosa_carrinho", JSON.stringify(nextItems));
  harness.window.LuxuriosaInteligencia.registrarCarrinho(nextItems);
  const secondId = harness.localStorage.getItem("luxuriosa_cart_instance_v1");
  assert.match(secondId || "", /^[0-9a-f-]{36}$/i);
  assert.notEqual(secondId, firstId);
  await harness.flushTimeouts();
  const snapshots = harness.requests.filter(request => request.body.action === "cart_snapshot");
  assert.equal(snapshots.at(-1).body.cart_instance_id, secondId);
});

test("evento de adição aguarda o snapshot para não referenciar uma tentativa ainda inexistente", async () => {
  const harness = createHarness();
  const items = [{ id: "31", nome: "Produto de teste", quantidade: 1, preco: 29.9 }];
  harness.localStorage.setItem("luxuriosa_carrinho", JSON.stringify(items));
  harness.window.LuxuriosaInteligencia.registrarCarrinho(items);

  await harness.window.LuxuriosaInteligencia.registrarEvento("add_to_cart", {
    product_id: "31",
    quantity: 1
  });
  await harness.settle();

  const snapshotIndex = harness.requests.findIndex(request => request.body.action === "cart_snapshot");
  const eventIndex = harness.requests.findIndex(request => request.body.event_name === "add_to_cart");
  assert.ok(snapshotIndex >= 0);
  assert.ok(eventIndex > snapshotIndex, "O snapshot precisa criar a linha antes do evento com chave estrangeira.");
  assert.equal(
    harness.requests[eventIndex].body.cart_instance_id,
    harness.requests[snapshotIndex].body.cart_instance_id
  );
});

test("tentativa encerrada é substituída uma vez após conflito 409", async () => {
  let checkoutConflictReturned = false;
  const harness = createHarness({
    fetchResponse: ({ body }) => {
      if (body.action === "checkout_started" && !checkoutConflictReturned) {
        checkoutConflictReturned = true;
        return {
          status: 409,
          body: { error: "Este carrinho já foi encerrado. Inicie uma nova tentativa de compra." }
        };
      }
      return null;
    }
  });
  const items = [{ id: "31", nome: "Produto de teste", quantidade: 1, preco: 29.9 }];
  harness.localStorage.setItem("luxuriosa_carrinho", JSON.stringify(items));
  harness.window.LuxuriosaInteligencia.registrarCarrinho(items);
  const originalId = harness.localStorage.getItem("luxuriosa_cart_instance_v1");

  const result = await harness.window.LuxuriosaInteligencia.registrarEtapa("checkout_started", items);
  assert.equal(result.ok, true);
  const checkoutRequests = harness.requests.filter(request => request.body.action === "checkout_started");
  assert.equal(checkoutRequests.length, 2);
  assert.equal(checkoutRequests[0].body.cart_instance_id, originalId);
  assert.notEqual(checkoutRequests[1].body.cart_instance_id, originalId);
  assert.equal(
    harness.localStorage.getItem("luxuriosa_cart_instance_v1"),
    checkoutRequests[1].body.cart_instance_id
  );

  await harness.flushTimeouts();
  const snapshot = harness.requests.find(request => request.body.action === "cart_snapshot");
  assert.equal(snapshot.body.cart_instance_id, checkoutRequests[1].body.cart_instance_id);
});

test("sem consentimento analítico preserva o vínculo operacional do pedido sem enviar analytics", async () => {
  const harness = createHarness({ analytics: false });
  const items = [{ id: "31", nome: "Produto de teste", quantidade: 1, preco: 29.9 }];
  harness.localStorage.setItem("luxuriosa_carrinho", JSON.stringify(items));
  harness.window.LuxuriosaInteligencia.registrarCarrinho(items);
  const cartInstanceId = harness.localStorage.getItem("luxuriosa_cart_instance_v1");
  assert.match(cartInstanceId || "", /^[0-9a-f-]{36}$/i);
  await harness.flushTimeouts();
  assert.equal(harness.requests.length, 0);

  await harness.window.LuxuriosaInteligencia.registrarPedido(items, {
    name: "Cliente de teste",
    phone: "14999999999",
    fulfillmentType: "pickup",
    pickupRequestedAt: "2026-12-20T14:00:00.000Z"
  });
  await harness.settle();
  const orderRequest = harness.requests.find(request => request.body.action === "whatsapp_opened");
  assert.ok(orderRequest);
  assert.equal(orderRequest.body.cart_instance_id, cartInstanceId);
  assert.equal(orderRequest.body.analytics_consent, false);
  assert.equal(harness.requests.some(request => request.body.action === "site_event"), false);
});

test("Educação e Experiências registram apenas a seção, sem artigo ou resultado específico", async () => {
  const educationPage = createHarness({
    url: "https://luxuriosa.com.br/educacao/temas/prevencao-de-ist.html",
    title: "Prevenção de IST: informações e cuidados | Educação Luxuriosa"
  });
  await educationPage.settle();
  const educationView = educationPage.requests.find(request => request.body.event_name === "page_view");
  assert.ok(educationPage.appendedScripts.some(script => script.src === "/js/consentimento-area.js?v=20261123-area-consent-v1"));
  assert.equal(educationPage.document.documentElement.getAttribute("data-lux-skip-global-age-gate"), "true");
  assert.ok(educationView);
  assert.equal(educationView.body.page_path, "/educacao/");
  assert.equal(educationView.body.page_title, "Conteúdo educativo | Luxuriosa");
  assert.doesNotMatch(JSON.stringify(educationView.body), /prevencao-de-ist|Prevenção de IST/i);

  const experiencePage = createHarness({
    url: "https://luxuriosa.com.br/experiencias/signos/aries.html",
    title: "Áries: perfil e compatibilidade | Experiências Luxuriosa"
  });
  await experiencePage.settle();
  const experienceView = experiencePage.requests.find(request => request.body.event_name === "page_view");
  assert.ok(experiencePage.appendedScripts.some(script => script.src === "/js/consentimento-area.js?v=20261123-area-consent-v1"));
  assert.equal(experiencePage.document.documentElement.getAttribute("data-lux-skip-global-age-gate"), "true");
  assert.ok(experienceView);
  assert.equal(experienceView.body.page_path, "/experiencias/");
  assert.equal(experienceView.body.page_title, "Experiências | Luxuriosa");
  assert.doesNotMatch(JSON.stringify(experienceView.body), /aries|Áries|compatibilidade/i);
});

test("os quatro scripts compartilhados carregam o rastreador com consentimento", () => {
  const controllers = [
    "js/educacao.js",
    "js/experiencias.js",
    "js/signos.js",
    "js/signo-detalhe.js"
  ];
  for (const controller of controllers) {
    const content = fs.readFileSync(controller, "utf8");
    assert.match(content, /data-luxuriosa-visitor-analytics/);
    assert.match(content, /js\/inteligencia\.js\?v=20261215-cart-instance-v1/);
  }
});
