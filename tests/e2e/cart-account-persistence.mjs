import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const SUPABASE_ORIGIN = "https://byiykxfugvxuowueuxca.supabase.co";
const AUTH_KEY = "sb-byiykxfugvxuowueuxca-auth-token";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const catalog = JSON.parse(fs.readFileSync("data/produtos.json", "utf8"));
const localProduct = catalog.produtos.find(item => String(item.id) === "46");
assert.ok(localProduct, "Produto local para o teste de mesclagem não encontrado.");

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"]
});

const corsHeaders = origin => ({
  "access-control-allow-origin": origin,
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "apikey, authorization, content-type, prefer",
  "access-control-max-age": "600",
  vary: "Origin"
});

function waitUntil(predicate, timeout = 10000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (predicate()) return resolve();
      if (Date.now() - started > timeout) {
        return reject(new Error("Tempo esgotado aguardando a sincronização do carrinho."));
      }
      setTimeout(check, 100);
    };
    check();
  });
}

async function installAccountApiMock(page, state) {
  await page.route(SUPABASE_ORIGIN + "/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const origin = request.headers().origin || new URL(BASE_URL).origin;
    const headers = corsHeaders(origin);

    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }

    if (url.pathname === "/auth/v1/token") {
      state.refreshRequests += 1;
      if (state.refreshFails === true) {
        return route.fulfill({
          status: 400,
          headers,
          contentType: "application/json",
          body: JSON.stringify({ message: "Refresh token inválido." })
        });
      }
      return route.fulfill({
        status: 200,
        headers,
        contentType: "application/json",
        body: JSON.stringify({
          access_token: "fresh-access-token",
          refresh_token: "fresh-refresh-token",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: USER_ID }
        })
      });
    }

    if (url.pathname === "/auth/v1/user") {
      state.userRequests.push(request.headers().authorization || "");
      const authorization = request.headers().authorization || "";
      if (state.requireFreshToken && authorization !== "Bearer fresh-access-token") {
        return route.fulfill({
          status: 401,
          headers,
          contentType: "application/json",
          body: JSON.stringify({ message: "JWT expirado" })
        });
      }
      return route.fulfill({
        status: 200,
        headers,
        contentType: "application/json",
        body: JSON.stringify({ id: USER_ID, email: "teste@luxuriosa.invalid" })
      });
    }

    if (url.pathname === "/rest/v1/account_data_consents" && request.method() === "GET") {
      state.consentReads += 1;
      return route.fulfill({
        status: 200,
        headers,
        contentType: "application/json",
        body: JSON.stringify([{
          granted: state.cartSyncConsent === true,
          consent_text_version: "luxuriosa-account-cart-sync-v1-2026-12",
          created_at: state.updatedAt
        }])
      });
    }

    if (url.pathname === "/rest/v1/customer_carts" && request.method() === "GET") {
      state.readRequests += 1;
      if (state.failCartRead === true) {
        return route.fulfill({
          status: 503,
          headers,
          contentType: "application/json",
          body: JSON.stringify({ message: "Serviço temporariamente indisponível." })
        });
      }
      return route.fulfill({
        status: 200,
        headers,
        contentType: "application/json",
        body: JSON.stringify(state.cart === null ? [] : [{
          user_id: USER_ID,
          items: state.cart,
          updated_at: state.updatedAt
        }])
      });
    }

    if (url.pathname === "/rest/v1/customer_carts" && request.method() === "POST") {
      const payload = request.postDataJSON();
      assert.equal(payload.user_id, USER_ID, "O snapshot precisa estar associado ao usuário autenticado.");
      assert.ok(Array.isArray(payload.items), "A gravação deve conter uma lista de itens.");
      state.cart = payload.items;
      state.updatedAt = new Date().toISOString();
      state.writeRequests.push(payload.items);
      return route.fulfill({
        status: 201,
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify([{
          user_id: USER_ID,
          items: state.cart,
          updated_at: state.updatedAt
        }])
      });
    }

    return route.fulfill({
      status: 404,
      headers,
      contentType: "application/json",
      body: JSON.stringify({ message: "Rota não prevista no teste: " + url.pathname })
    });
  });
}

async function preparePage(page, session, localItems = [], localUpdatedAt = null, localDirty = false, localOwner = null) {
  await page.addInitScript(({ authKey, sessionValue, items, updatedAt, dirty, owner }) => {
    /* addInitScript roda em todo reload: semeia apenas a primeira navegação
       para não restaurar artificialmente o carrinho inicial durante o teste. */
    const seededKey = "__luxuriosa_e2e_cart_seeded";
    if (localStorage.getItem(seededKey) === "1") return;
    localStorage.setItem(seededKey, "1");
    localStorage.setItem("lux18", "1");
    localStorage.setItem("lux_cookie_consent_v1", JSON.stringify({
      version: 2,
      updatedAt: new Date().toISOString(),
      necessary: true,
      analytics: false
    }));
    localStorage.setItem(authKey, JSON.stringify(sessionValue));
    localStorage.setItem("luxuriosa_carrinho", JSON.stringify(items));
    if (updatedAt) localStorage.setItem("luxuriosa_carrinho_updated_at", String(updatedAt));
    else localStorage.removeItem("luxuriosa_carrinho_updated_at");
    if (dirty) localStorage.setItem("luxuriosa_carrinho_account_dirty", "1");
    else localStorage.removeItem("luxuriosa_carrinho_account_dirty");
    if (owner) localStorage.setItem("luxuriosa_carrinho_account_owner", owner);
    else localStorage.removeItem("luxuriosa_carrinho_account_owner");
  }, { authKey: AUTH_KEY, sessionValue: session, items: localItems, updatedAt: localUpdatedAt, dirty: localDirty, owner: localOwner });
}

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  const localCartItem = {
    id: String(localProduct.id),
    nome: localProduct.nome,
    preco: localProduct.preco,
    imagem: localProduct.imagem || "",
    categoria: localProduct.categoria || "",
    tamanhos: localProduct.tamanhos || "",
    quantidade: 1
  };

  const state = {
    cart: [{ id: "11", quantidade: 1 }],
    updatedAt: "2026-12-07T20:00:00.000Z",
    readRequests: 0,
    writeRequests: [],
    refreshRequests: 0,
    userRequests: [],
    requireFreshToken: false,
    cartSyncConsent: true,
    consentReads: 0,
  };
  await installAccountApiMock(page, state);
  await preparePage(page, {
    access_token: "valid-test-access-token",
    refresh_token: "valid-test-refresh-token",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600
  }, [localCartItem]);

  // O carrinho local e o salvo na conta devem ser conciliados sem apagar itens.
  await page.goto(BASE_URL + "/catalogo/?abrirCarrinho=1", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.LuxuriosaCarrinho));
  await page.waitForFunction(() => {
    const items = window.LuxuriosaCarrinho?.obterItens?.() || [];
    return items.some(item => String(item.id) === "11") &&
      items.some(item => String(item.id) === "46");
  });
  let items = await page.evaluate(() => window.LuxuriosaCarrinho.obterItens()
    .map(item => ({ id: String(item.id), quantidade: item.quantidade }))
    .sort((a, b) => a.id.localeCompare(b.id)));
  assert.deepEqual(items, [
    { id: "11", quantidade: 1 },
    { id: "46", quantidade: 1 }
  ], "A recuperação deve mesclar o carrinho da conta e o carrinho local.");

  // Uma alteração posterior precisa ser persistida, mesmo sem consentimento analítico.
  await page.evaluate(product => window.LuxuriosaCarrinho.adicionar(product, 1), localProduct);
  await waitUntil(() => state.writeRequests.some(snapshot =>
    snapshot.some(item => String(item.id) === "46" && Number(item.quantidade) === 2)
  ));
  assert.ok(state.readRequests >= 1, "A conta autenticada deve ser consultada.");
  assert.ok(state.userRequests.some(value => value === "Bearer valid-test-access-token"),
    "A consulta deve usar o token da conta.");

  // A limpeza é persistida. Um reload não pode ressuscitar itens antigos da nuvem.
  await page.evaluate(() => window.LuxuriosaCarrinho.limpar());
  await waitUntil(() => state.writeRequests.some(snapshot => snapshot.length === 0));
  /* Espera o navegador receber a resposta do upsert e confirmar a sincronização
     antes de recarregar; observar o mock receber o POST não basta. */
  await page.waitForFunction(() =>
    localStorage.getItem("luxuriosa_carrinho_account_dirty") !== "1"
  );
  const clearedBeforeReload = await page.evaluate(() => ({
    items: window.LuxuriosaCarrinho.obterItens(),
    storage: localStorage.getItem("luxuriosa_carrinho"),
    owner: localStorage.getItem("luxuriosa_carrinho_account_owner"),
    dirty: localStorage.getItem("luxuriosa_carrinho_account_dirty")
  }));
  console.log("CART_CLEAR_BEFORE_RELOAD", JSON.stringify({
    local: clearedBeforeReload,
    remote: state.cart,
    writes: state.writeRequests,
    reads: state.readRequests
  }));
  await page.reload({ waitUntil: "domcontentloaded" });
  try {
    await page.waitForFunction(() =>
      Boolean(window.LuxuriosaCarrinho) &&
      window.LuxuriosaCarrinho.obterItens().length === 0
    );
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      readyState: document.readyState,
      href: location.href,
      cartApiReady: Boolean(window.LuxuriosaCarrinho),
      items: window.LuxuriosaCarrinho?.obterItens?.() || null,
      cartStorage: localStorage.getItem("luxuriosa_carrinho"),
      owner: localStorage.getItem("luxuriosa_carrinho_account_owner"),
      dirty: localStorage.getItem("luxuriosa_carrinho_account_dirty"),
      updatedAt: localStorage.getItem("luxuriosa_carrinho_updated_at")
    }));
    diagnostic.mockRemote = {
      cart: state.cart,
      writeRequests: state.writeRequests,
      readRequests: state.readRequests,
      userRequests: state.userRequests,
      consentReads: state.consentReads
    };
    throw new Error("Carrinho vazio não foi restaurado após reload: " +
      JSON.stringify(diagnostic) + " | " + error.message);
  }
  assert.equal(await page.locator("#cartCount").textContent(), "0",
    "Um carrinho vazio salvo na conta deve continuar vazio após recarregar.");
  assert.deepEqual(pageErrors, [], "A navegação não deve produzir erros JavaScript.");

  // Uma cópia local já sincronizada não pode ressuscitar um carrinho apagado
  // por outro dispositivo, mesmo que o navegador ainda tenha itens em cache.
  const stalePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  stalePage.setDefaultTimeout(15000);
  const staleState = {
    cart: [],
    updatedAt: new Date().toISOString(),
    readRequests: 0,
    writeRequests: [],
    refreshRequests: 0,
    userRequests: [],
    requireFreshToken: false,
    cartSyncConsent: true,
    consentReads: 0,
  };
  await installAccountApiMock(stalePage, staleState);
  await preparePage(stalePage, {
    access_token: "valid-test-access-token",
    refresh_token: "valid-test-refresh-token",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600
  }, [localCartItem], Date.now() - 60000, false);
  await stalePage.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
  await stalePage.waitForFunction(() =>
    Boolean(window.LuxuriosaCarrinho) &&
    window.LuxuriosaCarrinho.obterItens().length === 0
  );
  assert.equal(staleState.writeRequests.length, 0,
    "Um carrinho vazio mais recente na nuvem deve prevalecer sobre o cache local antigo.");
  await stalePage.close();

  // Sem autorização específica, manter a compra local e não consultar nem
  // gravar o conteúdo do carrinho na conta, mesmo com sessão autenticada.
  const noConsentPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  noConsentPage.setDefaultTimeout(15000);
  const noConsentState = {
    cart: [{ id: "11", quantidade: 3 }],
    updatedAt: "2026-12-07T20:00:00.000Z",
    readRequests: 0,
    writeRequests: [],
    refreshRequests: 0,
    userRequests: [],
    requireFreshToken: false,
    cartSyncConsent: false,
    consentReads: 0
  };
  await installAccountApiMock(noConsentPage, noConsentState);
  await preparePage(noConsentPage, {
    access_token: "valid-test-access-token",
    refresh_token: "valid-test-refresh-token",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600
  }, [localCartItem]);
  await noConsentPage.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
  await noConsentPage.waitForFunction(() =>
    Boolean(window.LuxuriosaCarrinho) &&
    window.LuxuriosaCarrinho.obterItens().some(item => String(item.id) === "46")
  );
  await waitUntil(() => noConsentState.consentReads > 0);
  assert.equal(noConsentState.consentReads > 0, true,
    "O sistema deve consultar a autorização de sincronização.");
  assert.equal(noConsentState.readRequests, 0,
    "Sem autorização específica, não deve ler o carrinho remoto.");
  assert.equal(noConsentState.writeRequests.length, 0,
    "Sem autorização específica, não deve gravar o carrinho remoto.");
  await noConsentPage.close();

  // Ao entrar em outra conta no mesmo navegador, o carrinho da conta anterior
  // não pode ser mesclado nem enviado para o novo usuário.
  const switchedPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  switchedPage.setDefaultTimeout(15000);
  const switchedState = {
    cart: [{ id: "11", quantidade: 2 }],
    updatedAt: "2026-12-07T20:00:00.000Z",
    readRequests: 0,
    writeRequests: [],
    refreshRequests: 0,
    userRequests: [],
    requireFreshToken: false,
    cartSyncConsent: true,
    consentReads: 0
  };
  await installAccountApiMock(switchedPage, switchedState);
  await preparePage(switchedPage, {
    access_token: "valid-test-access-token",
    refresh_token: "valid-test-refresh-token",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600
  }, [localCartItem], null, true, "22222222-2222-4222-8222-222222222222");
  await switchedPage.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
  await switchedPage.waitForFunction(() => {
    const items = window.LuxuriosaCarrinho?.obterItens?.() || [];
    return items.length === 1 && String(items[0].id) === "11";
  });
  assert.equal(switchedState.writeRequests.length, 0,
    "O carrinho da conta anterior não pode ser enviado para a conta atual.");
  await switchedPage.close();

  // Sem sessão, o carrinho marcado como pertencente a uma conta não permanece
  // visível para a próxima pessoa que usar o navegador.
  const signedOutPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  signedOutPage.setDefaultTimeout(15000);
  await signedOutPage.addInitScript(({ items, owner }) => {
    localStorage.setItem("lux18", "1");
    localStorage.setItem("luxuriosa_carrinho", JSON.stringify(items));
    localStorage.setItem("luxuriosa_carrinho_account_owner", owner);
  }, { items: [localCartItem], owner: USER_ID });
  await signedOutPage.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
  await signedOutPage.waitForFunction(() =>
    Boolean(window.LuxuriosaCarrinho) && window.LuxuriosaCarrinho.obterItens().length === 0
  );
  await signedOutPage.close();

  // Se a leitura remota falhar, uma alteração local não pode sobrescrever
  // o snapshot existente sem reconciliação.
  const failedReadPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  failedReadPage.setDefaultTimeout(15000);
  const failedReadState = {
    cart: [{ id: "11", quantidade: 2 }],
    updatedAt: "2026-12-07T20:00:00.000Z",
    readRequests: 0,
    writeRequests: [],
    refreshRequests: 0,
    userRequests: [],
    requireFreshToken: false,
    cartSyncConsent: true,
    consentReads: 0,
    failCartRead: true
  };
  await installAccountApiMock(failedReadPage, failedReadState);
  await preparePage(failedReadPage, {
    access_token: "valid-test-access-token",
    refresh_token: "valid-test-refresh-token",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600
  }, [localCartItem]);
  await failedReadPage.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
  await failedReadPage.waitForFunction(() =>
    Boolean(window.LuxuriosaCarrinho) &&
    window.LuxuriosaCarrinho.obterItens().some(item => String(item.id) === "46")
  );
  await waitUntil(() => failedReadState.readRequests > 0);
  await failedReadPage.waitForTimeout(500);
  await failedReadPage.evaluate(product => window.LuxuriosaCarrinho.adicionar(product, 1), localProduct);
  await failedReadPage.waitForTimeout(1000);
  assert.equal(failedReadState.writeRequests.length, 0,
    "Uma falha de leitura remota não pode causar sobrescrita do carrinho da conta.");
  assert.ok(await failedReadPage.evaluate(() =>
    window.LuxuriosaCarrinho.obterItens().some(item =>
      String(item.id) === "46" && Number(item.quantidade) === 2
    )
  ), "O carrinho local deve continuar funcional quando a nuvem estiver indisponível.");
  await failedReadPage.close();

  // A sessão expirada deve ser renovada antes da leitura do carrinho remoto.
  const expiredPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  expiredPage.setDefaultTimeout(15000);
  const expiredState = {
    cart: [{ id: "11", quantidade: 2 }],
    updatedAt: "2026-12-07T20:00:00.000Z",
    readRequests: 0,
    writeRequests: [],
    refreshRequests: 0,
    userRequests: [],
    requireFreshToken: true,
    cartSyncConsent: true,
    consentReads: 0,
  };
  await installAccountApiMock(expiredPage, expiredState);
  await preparePage(expiredPage, {
    access_token: "expired-access-token",
    refresh_token: "expired-refresh-token",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) - 120
  });
  await expiredPage.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
  await expiredPage.waitForFunction(() =>
    (window.LuxuriosaCarrinho?.obterItens?.() || [])
      .some(item => String(item.id) === "11" && Number(item.quantidade) === 2)
  );
  assert.equal(expiredState.refreshRequests, 1,
    "A sessão expirada deve solicitar renovação.");
  assert.ok(expiredState.userRequests.includes("Bearer fresh-access-token"),
    "A leitura deve prosseguir com o token renovado.");
  await expiredPage.close();

  // Se a sessão expirar e o refresh token for inválido, o carrinho vinculado
  // à conta deve ser retirado do armazenamento visual do navegador.
  const invalidSessionPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  invalidSessionPage.setDefaultTimeout(15000);
  const invalidSessionState = {
    cart: [{ id: "11", quantidade: 2 }],
    updatedAt: "2026-12-07T20:00:00.000Z",
    readRequests: 0,
    writeRequests: [],
    refreshRequests: 0,
    userRequests: [],
    requireFreshToken: true,
    refreshFails: true,
    cartSyncConsent: true,
    consentReads: 0
  };
  await installAccountApiMock(invalidSessionPage, invalidSessionState);
  await preparePage(invalidSessionPage, {
    access_token: "expired-access-token",
    refresh_token: "revoked-refresh-token",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) - 120
  }, [localCartItem], null, false, USER_ID);
  await invalidSessionPage.goto(BASE_URL + "/catalogo/", { waitUntil: "domcontentloaded" });
  await invalidSessionPage.waitForFunction(() =>
    Boolean(window.LuxuriosaCarrinho) &&
    window.LuxuriosaCarrinho.obterItens().length === 0
  );
  assert.equal(invalidSessionState.refreshRequests, 1,
    "A renovação inválida deve ser detectada.");
  assert.equal(invalidSessionState.readRequests, 0,
    "Sem sessão válida, o carrinho remoto não deve ser consultado.");
  assert.equal(invalidSessionState.writeRequests.length, 0,
    "Sem sessão válida, nada deve ser gravado na nuvem.");
  await invalidSessionPage.close();

  console.log(JSON.stringify({
    ok: true,
    checks: [
      "mesclagem entre carrinho local e carrinho da conta",
      "salvamento autenticado sem consentimento analítico",
      "persistência da limpeza sem ressuscitar itens",
      "estado vazio da nuvem prevalece sobre cache local antigo",
      "sem consentimento a sincronização remota é bloqueada",
      "troca de conta não mistura nem transfere carrinhos",
      "sessão encerrada limpa a cópia local vinculada à conta",
      "falha de leitura remota não sobrescreve a cópia da conta",
      "renovação de sessão expirada",
      "sessão sem refresh válido limpa carrinho local vinculado"
    ]
  }, null, 2));
} finally {
  await browser.close();
}
