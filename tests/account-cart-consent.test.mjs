import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = path => fs.readFileSync(path, "utf8");

test("a sincronização de carrinho exige autorização específica e atual", () => {
  const cart = read("js/carrinho.js");
  const account = read("minha-conta/index.html");
  const migration = read("supabase/migrations/20261207214627_account_cart_sync_consent.sql");
  const rlsMigration = read("supabase/migrations/20261207215845_customer_cart_require_explicit_consent.sql");
  const revocationMigration = read("supabase/migrations/20261207220235_customer_cart_revocation_delete.sql");
  const privacy = read("privacidade.html");

  assert.ok(cart.includes('var ACCOUNT_CART_SYNC_CONSENT_VERSION = "luxuriosa-account-cart-sync-v1-2026-12"'));
  assert.ok(cart.includes('purpose=eq.account_cart_sync'));
  assert.ok(cart.includes("latest.granted === true"));
  assert.ok(cart.includes("latest.consent_text_version === ACCOUNT_CART_SYNC_CONSENT_VERSION"));

  const syncStart = cart.indexOf("function sincronizarCarrinhoDaContaInterna()");
  const syncEnd = cart.indexOf("function normalizarItem(", syncStart);
  const sync = cart.slice(syncStart, syncEnd);
  assert.ok(sync.includes("consultarConsentimentoCarrinho(userId)"));
  assert.ok(sync.includes("if (!granted)"));
  assert.ok(sync.includes("return { skipped: true, consentRequired: true }"));

  const scheduleStart = cart.indexOf("function agendarSalvamentoCarrinhoDaConta()");
  const scheduleEnd = cart.indexOf("function buscarCatalogoParaRestauracao()", scheduleStart);
  const schedule = cart.slice(scheduleStart, scheduleEnd);
  assert.ok(schedule.includes("consultarConsentimentoCarrinho(userId)"));
  assert.ok(schedule.includes("if (!granted) return"));

  assert.ok(account.includes('id="accountCartSyncConsent"'));
  assert.ok(account.includes('p_purpose: "account_cart_sync"'));
  assert.ok(account.includes("luxuriosa-account-cart-sync-v1-2026-12"));
  assert.ok(account.includes('supabase.rpc("delete_my_customer_cart")'));
  assert.ok(!account.includes('.from("customer_carts")'));

  assert.ok(migration.includes("'account_cart_sync'::text"));
  assert.ok(migration.includes("luxuriosa-account-cart-sync-v1-2026-12"));
  assert.ok(migration.includes("customer_carts_delete_own"));
  assert.ok(migration.includes("grant delete on table public.customer_carts to authenticated"));

  assert.ok(rlsMigration.includes("customer_carts_select_own"));
  assert.ok(rlsMigration.includes("customer_carts_insert_own"));
  assert.ok(rlsMigration.includes("customer_carts_update_own"));
  assert.ok(rlsMigration.includes("consent.purpose = 'account_cart_sync'"));
  assert.ok(rlsMigration.includes("consent.granted = true"));
  assert.ok(rlsMigration.includes("luxuriosa-account-cart-sync-v1-2026-12"));
  assert.ok(!rlsMigration.includes("drop policy if exists customer_carts_delete_own"));

  assert.ok(revocationMigration.includes("function public.delete_my_customer_cart()"));
  assert.ok(revocationMigration.includes("security definer"));
  assert.ok(revocationMigration.includes("where user_id = v_user_id"));
  assert.ok(revocationMigration.includes("revoke all on function public.delete_my_customer_cart() from public, anon"));
  assert.ok(revocationMigration.includes("grant execute on function public.delete_my_customer_cart() to authenticated"));

  assert.ok(privacy.includes("consentimento específico e destacado"));
  assert.ok(privacy.includes("Você pode revogar essa autorização"));
  assert.ok(privacy.includes("não substitui a autorização específica acima"));
});

test("a autorização para recuperar o carrinho não é confundida com analytics ou marketing", () => {
  const account = read("minha-conta/index.html");
  const cart = read("js/carrinho.js");
  const privacy = read("privacidade.html");

  assert.ok(account.includes("ACCOUNT_CART_SYNC_CONSENT_VERSION"));
  assert.ok(account.includes("CONTACT_MARKETING_CONSENT_VERSION"));
  assert.ok(account.includes("ACCOUNT_CONSENT_VERSION"));
  assert.ok(cart.includes("consultarConsentimentoCarrinho(userId)"));
  assert.match(privacy, /separada do\s+aceite de estatísticas/);
  assert.ok(privacy.includes("autorização para mensagens promocionais"));
});
