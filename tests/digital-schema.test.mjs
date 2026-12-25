import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const core = read("supabase/migrations/20261222233500_create_digital_access_core.sql");
const progress = read("supabase/migrations/20261222233608_create_luxuriosa_digital_user_progress.sql");
const cards = read("supabase/migrations/20261223011839_create_kama_sutra_card_contents.sql");
const admin = read("supabase/migrations/20261223030013_admin_digital_preview_access.sql");

test("o schema base cria produtos, compras e permissões", () => {
  for (const table of ["digital_products", "digital_purchases", "digital_entitlements"]) {
    assert.ok(core.includes("create table if not exists public." + table));
  }
  assert.ok(core.includes("references auth.users(id) on delete restrict"));
  assert.ok(core.includes("digital_purchases_transaction_nsu_uidx"));
  assert.ok(core.includes("digital_entitlements_user_active_idx"));
});

test("as políticas limitam leitura a produtos ativos e dados da própria conta", () => {
  assert.ok(core.includes("using (active = true)"));
  assert.ok(core.includes("auth.uid()) = user_id"));
  assert.ok(core.includes("enable row level security"));
  assert.ok(core.includes("grant select on table public.digital_products to anon, authenticated"));
});

test("a confirmação exige service_role e confere valores e transação", () => {
  assert.ok(core.includes("service_role is required"));
  assert.ok(core.includes("p_amount_cents <> v_purchase.amount_cents"));
  assert.ok(core.includes("p_paid_amount_cents < p_amount_cents"));
  assert.ok(core.includes("transaction_already_used"));
  assert.ok(core.includes("grant execute on function public.confirm_digital_payment"));
});

test("os produtos são sem renovação automática e permanecem inativos por padrão", () => {
  assert.ok(core.includes("digital-mensal-2026"));
  assert.ok(core.includes("digital-anual-2026"));
  assert.ok(core.includes("1490,30,true,false,1"));
  assert.ok(core.includes("11900,365,true,false,2"));
  assert.ok(core.includes("por 30 dias, mediante pagamento único"));
  assert.ok(core.includes("por 365 dias, mediante pagamento único"));
});

test("favoritos e progresso são privados por usuário", () => {
  assert.ok(progress.includes("primary key (user_id, card_id)"));
  assert.ok(progress.includes("auth.uid() = user_id"));
  assert.ok(progress.includes("grant select, insert, update, delete on table public.digital_user_progress to authenticated"));
});

test("o conteúdo reservado depende de has_digital_access e não vaza pelo migration público", () => {
  assert.ok(cards.includes("public.has_digital_access(product_code)"));
  assert.ok(!cards.toLowerCase().includes("insert into public.digital_card_contents"));
  assert.ok(admin.includes("up.role = 'admin'"));
  assert.ok(admin.includes("grant execute on function public.has_digital_access(text) to authenticated"));
});
