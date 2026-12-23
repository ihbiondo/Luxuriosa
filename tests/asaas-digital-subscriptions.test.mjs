import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261223020000_add_asaas_digital_subscriptions.sql");
const checkout = read("supabase/functions/create-asaas-subscription-checkout/index.ts");
const webhook = read("supabase/functions/asaas-digital-subscription-webhook/index.ts");
const cancel = read("supabase/functions/cancel-asaas-digital-subscription/index.ts");
const page = read("digital/assinatura/index.html");
const client = read("digital/assinatura/assinatura.js");
const digitalClient = read("digital/digital.js");

test("cria controle próprio de assinaturas Asaas com RLS e trilha de auditoria", () => {
  assert.match(migration, /create table public\.digital_subscriptions/i);
  assert.match(migration, /create table public\.digital_subscription_payments/i);
  assert.match(migration, /create table public\.digital_subscription_webhook_events/i);
  assert.match(migration, /enable row level security/ig);
  assert.match(migration, /revoke all on table public\.digital_subscriptions from public, anon, authenticated/i);
  assert.match(migration, /grant all on table public\.digital_subscriptions to service_role/i);
  assert.match(migration, /users read own digital subscriptions/i);
  assert.match(migration, /digital-mensal-2026/);
  assert.match(migration, /digital-anual-2026/);
});

test("libera acesso somente dentro de período pago e válido", () => {
  assert.match(migration, /create or replace function public\.has_digital_access/i);
  assert.match(migration, /s\.status in \('active', 'past_due', 'paused', 'canceled'\)/);
  assert.match(migration, /s\.current_period_ends_at > now\(\)/);
  assert.match(migration, /process_asaas_digital_subscription_event/);
  assert.match(migration, /service_role is required/);
  assert.match(migration, /security invoker/i);
  assert.match(migration, /revoke all on function public\.process_asaas_digital_subscription_event/i);
});

test("checkout exige conta autenticada e usa o checkout hospedado do Asaas", () => {
  assert.match(checkout, /admin\.auth\.getUser\(token\)/);
  assert.match(checkout, /billingTypes: \["CREDIT_CARD"\]/);
  assert.match(checkout, /chargeTypes: \["RECURRENT"\]/);
  assert.match(checkout, /subscription:\s*\{\s*cycle,/);
  assert.match(checkout, /externalReference: subscription\.id/);
  assert.match(checkout, /ASAAS_API_KEY/);
  assert.match(checkout, /birth_date/);
  assert.match(checkout, /age >= 18/);
  assert.match(checkout, /nextDay\.toISOString\(\)/);
  assert.match(checkout, /validatedCheckoutUrl\(checkout\?\.link\)/);
  assert.match(checkout, /provider_checkout_url/);
  assert.match(checkout, /"active", "past_due", "paused"/);
  assert.doesNotMatch(checkout, /ASAAS_CHECKOUT_BASE_URL/);
  assert.match(migration, /provider_checkout_url text/);
  assert.doesNotMatch(checkout, /service_role.*(?:html|javascript)/i);
});

test("webhook autentica Asaas, verifica pagamentos aprovados e processa eventos idempotentes", () => {
  assert.match(webhook, /asaas-access-token/);
  assert.match(webhook, /ASAAS_WEBHOOK_AUTH_TOKEN/);
  assert.match(webhook, /retrievePayment\(paymentId\)/);
  assert.match(webhook, /process_asaas_digital_subscription_event/);
  assert.match(webhook, /outcome\.startsWith\("unmatched"\)/);
  assert.match(migration, /provider_event_id text not null unique/i);
});

test("cancelamento encerra recorrência no Asaas sem apagar o período já pago", () => {
  assert.match(cancel, /\/subscriptions\//);
  assert.match(cancel, /\/checkouts\//);
  assert.match(cancel, /status:\s*"canceled"/);
  assert.match(cancel, /accessUntil: row\.current_period_ends_at/);
  assert.match(cancel, /method === "DELETE" && result\.status === 404/);
  assert.match(migration, /s\.status in \('active', 'past_due', 'paused', 'canceled'\)/);
});

test("página de assinatura não coleta cartão nem libera por callback", () => {
  assert.match(page, /digital-mensal-2026/);
  assert.match(page, /digital-anual-2026/);
  assert.match(client, /create-asaas-subscription-checkout/);
  assert.match(client, /window\.location\.assign/);
  assert.match(client, /acesso será atualizado automaticamente após a confirmação/i);
  assert.doesNotMatch(client, /cardNumber|cvv|creditCardNumber/i);
  assert.match(digitalClient, /digital\/assinatura/);
});
