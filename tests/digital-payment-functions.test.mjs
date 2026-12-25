import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const checkout = read("supabase/functions/digital-payment-checkout/index.ts");
const webhook = read("supabase/functions/digital-infinitepay-webhook/index.ts");
const status = read("supabase/functions/digital-payment-status/index.ts");
const config = read("supabase/config.toml");
const publicDigital = read("digital/digital.js");

test("checkout autentica a conta antes de criar uma compra", () => {
  assert.match(checkout, /admin\.auth\.getUser\(token\)/);
  assert.match(checkout, /digital_products/);
  assert.match(checkout, /\.eq\("active",true\)/);
  assert.match(checkout, /consume_edge_rate_limit/);
  assert.match(checkout, /digital_purchases/);
});

test("checkout usa pagamento avulso e não promete recorrência automática", () => {
  assert.match(checkout, /single_payment:true/);
  assert.match(checkout, /valid_until/);
});

test("webhook confirma o pagamento consultando a InfinitePay", () => {
  const paymentCheck = webhook.indexOf("/payment_check");
  const confirmation = webhook.indexOf('rpc("confirm_digital_payment"');
  assert.ok(paymentCheck >= 0, "payment_check não encontrado");
  assert.ok(confirmation > paymentCheck, "a confirmação deve ocorrer somente depois da verificação");
  assert.match(webhook, /verified\?\.success!==true\s*\|\|\s*verified\?\.paid!==true/);
});

test("consulta de acesso autentica a conta e filtra os dados pelo usuário", () => {
  assert.match(status, /admin\.auth\.getUser\(token\)/);
  assert.match(status, /\.eq\("user_id",data\.user\.id\)/);
  assert.match(status, /has_access/);
});

test("funções com autenticação própria têm verify_jwt desativado no ambiente local", () => {
  for (const name of ["digital-payment-checkout", "digital-infinitepay-webhook", "digital-payment-status"]) {
    const section = config.split("[functions." + name + "]")[1]?.split("\n[")[0] || "";
    assert.match(section, /verify_jwt\s*=\s*false/, name + " sem configuração explícita");
  }
});

test("a chave service role nunca aparece no código público da Digital", () => {
  assert.doesNotMatch(publicDigital, /SERVICE_ROLE_KEY|SUPABASE_SERVICE_ROLE_KEY/);
});
