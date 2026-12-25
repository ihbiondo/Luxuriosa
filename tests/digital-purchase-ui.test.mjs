import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("digital/index.html");
const client = read("digital/digital.js");
const css = read("digital/digital.css");
const accessMigration = read("supabase/migrations/20261225120000_open_digital_content_with_account_tracking.sql");

test("a página apresenta acesso temporariamente aberto e exige login", () => {
  assert.match(page, /id="acesso"/);
  assert.match(page, /ACESSO TEMPORARIAMENTE ABERTO/);
  assert.match(page, /href="\/minha-conta\/\?next=%2Fdigital%2F"/);
  assert.match(page, /48 cartas estão disponíveis para contas autenticadas/);
});

test("os links de navegação e do hero levam à seção de acesso", () => {
  assert.match(page, /href="#acesso">Acessos/);
  assert.match(page, /href="#acesso">Ver opções de acesso/);
  assert.doesNotMatch(page, /href="#planos"/);
});

test("a página pública não carrega o módulo de checkout durante a etapa editorial", () => {
  assert.doesNotMatch(page, /digital-purchase\.js/);
  assert.doesNotMatch(page, /data-digital-buy=/);
  assert.match(page, /não cria compra nem assinatura/);
});

test("a autorização de conteúdo continua no servidor e usa a sessão", () => {
  assert.match(client, /rpc\("has_digital_access",\{p_product_code:PRODUCT_CODE\}\)/);
  assert.match(client, /from\("digital_card_contents"\)/);
  assert.match(client, /if\(!session\|\|!hasDigitalAccess\|\|!id\)return/);
  assert.match(accessMigration, /auth\.uid\(\)\) is not null/i);
});

test("o progresso e os favoritos continuam associados à conta", () => {
  assert.match(client, /digital_user_progress/);
  assert.match(client, /is_favorite/);
  assert.match(client, /completed_at/);
  assert.match(accessMigration, /grant select on table public\.digital_access_settings to authenticated/i);
});

test("a interface mantém a identidade quente e a responsividade", () => {
  assert.match(css, /#B83A49/);
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /digital-open-access/);
});
