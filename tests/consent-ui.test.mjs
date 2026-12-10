import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, extname } from "node:path";

const consent = readFileSync("js/consentimento.js", "utf8");
const app = readFileSync("js/app.js", "utf8");
const home = readFileSync("index.html", "utf8");
const shop = readFileSync("catalogo/index.html", "utf8");
const checkout = readFileSync("js/clientes.js", "utf8");
const visitorAnalytics = readFileSync("js/inteligencia.js", "utf8");
const areaConsent = readFileSync("js/consentimento-area.js", "utf8");
const account = readFileSync("minha-conta/index.html", "utf8");
const privacy = readFileSync("privacidade.html", "utf8");

test("mantém confirmação 18+ e preferências de cookies", () => {
  assert.match(consent, /function ensureAgeGate/);
  assert.match(consent, /function createConsentPanel/);
  assert.match(consent, /function addPreferencesLink/);
  assert.match(consent, /function saveConsent/);
  assert.match(consent, /function clearOptionalAnalytics/);
  assert.match(consent, /if \(!consent\.analytics\) clearOptionalAnalytics\(\)/);
});

test("não agenda convites em tela cheia para Clube ou autorizações", () => {
  assert.doesNotMatch(consent, /scheduleDataInvitation|scheduleClubInvitation/);
  assert.doesNotMatch(consent, /lux-data-invite|lux-club-invite/);
});

test("remove o convite de cadastro e oculta a divulgação do Clube sem retirar o cálculo de frete", () => {
  assert.doesNotMatch(home, /accountPromo/);
  assert.doesNotMatch(app, /configurarConviteCadastro|accountPromo/);
  assert.ok(!home.includes('href="clube/">Clube de Vantagens'));
  assert.ok(!shop.includes('href="clube/">Clube de Vantagens'));
  assert.doesNotMatch(home, /clube-precos\.js/);
  assert.doesNotMatch(shop, /clube-precos\.js/);
  assert.match(checkout, /function obterTarifasOficiais/);
  assert.match(checkout, /function obterResumoFretePedido/);
  assert.match(checkout, /comum: 15/);
  assert.match(checkout, /comum: 20/);
});

function listPublicHtml(directory = ".") {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if ([".git", "node_modules", "previa"].includes(entry.name)) continue;
      files.push(...listPublicHtml(join(directory, entry.name)));
    } else if (entry.isFile() && extname(entry.name).toLowerCase() === ".html") {
      files.push(join(directory, entry.name));
    }
  }
  return files;
}

test("todas as páginas públicas usam a versão atual do script de privacidade", () => {
  const htmlFiles = listPublicHtml();
  const staleReferences = [];
  for (const path of htmlFiles) {
    const html = readFileSync(path, "utf8");
    const scripts = [...html.matchAll(/<script\b[^>]+src=["']([^"']*consentimento\.js[^"']*)["']/gi)];
    for (const [, source] of scripts) {
      if (!/(?:^|\/)js\/consentimento\.js\?v=\d{8}-[a-z0-9-]+/.test(source)) {
        staleReferences.push(path + " -> " + source);
      }
    }
  }
  assert.deepEqual(staleReferences, [], "Há páginas públicas carregando versão antiga do script de privacidade.");
});

test("disponibiliza preferências de privacidade em Educação e Experiências sem duplicar o gate 18+", () => {
  assert.ok(visitorAnalytics.includes("function ensurePrivacyPreferencesLoaded"));
  assert.ok(visitorAnalytics.includes("data-lux-skip-global-age-gate"));
  assert.ok(visitorAnalytics.includes("/js/consentimento-area.js?v=20261123-area-consent-v1"));
  assert.ok(areaConsent.includes("data-lux-skip-global-age-gate"));
  assert.ok(areaConsent.includes("if (skipGlobalAgeGate)"));
  assert.ok(areaConsent.includes('var gate = document.getElementById("gate");'));
});

test("explica o compartilhamento estatístico separado de dados pessoais na política", () => {
  const normalizedPrivacy = privacy.replace(/\s+/g, " ");
  assert.ok(normalizedPrivacy.includes("autorização opcional de compartilhamento estatístico"));
  assert.ok(normalizedPrivacy.includes("indicadores estatísticos que tenham sido efetivamente agregados e anonimizados"));
  assert.ok(normalizedPrivacy.includes("não inclui nome, e-mail, telefone, endereço, identificador de conta ou sessão"));
  assert.ok(normalizedPrivacy.includes("recusá-la não impede o cadastro, as compras ou o atendimento"));
});

test("explica quando uma autorização antiga precisa ser revisada", () => {
  assert.match(account, /aggregatedConsentNeedsReview/);
  assert.match(account, /versão anterior do aviso/);
  assert.match(account, /marque novamente a opção/);
  assert.match(account, /account_aggregated_consent: \$\("signupAggregatedConsent"\)\.checked === true/);
});

test("explica a medição interna e usa link absoluto para a política de privacidade", () => {
  assert.ok(areaConsent.includes("Medição interna de navegação e Google Analytics 4"));
  assert.ok(areaConsent.includes("/privacidade.html"));
  assert.ok(areaConsent.includes(".footer{flex-wrap:wrap;max-width:100%;box-sizing:border-box}"));
  assert.ok(areaConsent.includes(".footer>.lux-cookie-preferences-link{flex:0 0 100%"));
});


test("oferece adesão explícita ao Clube na área logada e separa o consentimento de marketing", () => {
  assert.ok(account.includes("Quero participar do Clube Luxuriosa"));
  assert.ok(account.includes("indicadores estatísticos agregados e anonimizados"));
  assert.ok(account.includes("Não compartilhamos com parceiros seu nome, e-mail, telefone, endereço"));
  assert.ok(account.includes("Esta escolha é independente da participação no Clube"));
  assert.ok(account.includes("SALVAR MINHAS PREFERÊNCIAS"));
  assert.ok(account.includes('p_purpose: "aggregated_insights_sharing"'));
  assert.ok(account.includes('id="accountWhatsappMarketingConsent"'));
});
