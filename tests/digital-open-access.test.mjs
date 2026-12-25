import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261225120000_open_digital_content_with_account_tracking.sql");
const client = read("digital/digital.js");
const progressMigration = read("supabase/migrations/20261222233608_create_luxuriosa_digital_user_progress.sql");

test("a abertura temporária do conteúdo é reversível e exige conta autenticada", () => {
  assert.match(migration, /open_access boolean not null default false/i);
  assert.match(migration, /values \('global', true\)/i);
  assert.match(migration, /update set open_access = true/i);
  assert.match(migration, /auth\.uid\(\)\) is not null/i);
  assert.match(migration, /where s\.setting_key = 'global'/i);
  assert.match(migration, /update public\.digital_access_settings set open_access = false/i);
});

test("a configuração não pode ser alterada pelo navegador", () => {
  assert.match(migration, /revoke all on table public\.digital_access_settings from public, anon, authenticated/i);
  assert.match(migration, /grant select on table public\.digital_access_settings to authenticated/i);
  assert.match(migration, /grant all on table public\.digital_access_settings to service_role/i);
  assert.doesNotMatch(migration, /grant (insert|update|delete|all).*digital_access_settings.*authenticated/i);
});

test("o progresso individual continua separado por conta", () => {
  assert.match(progressMigration, /primary key \(user_id, card_id\)/i);
  assert.match(progressMigration, /auth\.uid\(\) = user_id/i);
  assert.match(client, /digital_user_progress/);
  assert.match(client, /is_favorite/);
  assert.match(client, /completed_at/);
});

test("a função preserva acesso administrativo e permissões já pagas", () => {
  assert.match(migration, /up\.role = 'admin'/i);
  assert.match(migration, /e\.access_scope = 'all'/i);
  assert.match(migration, /e\.access_scope = 'collection'/i);
  assert.match(migration, /grant execute on function public\.has_digital_access\(text\) to authenticated/i);
});
