import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("digital/index.html");
const client = read("digital/digital-purchase.js");
const css = read("digital/digital.css");

test("a página apresenta acessos de 30 e 365 dias com preços cadastrados", () => {
  assert.match(page, /id="planos"/);
  assert.match(page, /data-digital-buy="digital-mensal-2026"/);
  assert.match(page, /data-digital-buy="digital-anual-2026"/);
  assert.match(page, /R\$ 14,90/);
  assert.match(page, /R\$ 119,00/);
});

test("as duas rotas da coleção exibem um caminho direto para os acessos", () => {
  const main = read("digital/index.html");
  const illustrated = read("digital/kama-sutra/index.html");
  assert.ok(main.includes('href="#planos">Ver opções de acesso</a>'));
  assert.ok(illustrated.includes('href="/digital/#planos">Ver opções de acesso</a>'));
  assert.ok(illustrated.includes('<a href="/digital/#planos">Acessos</a>'));
});

test("a página explica pagamento avulso e ausência de renovação automática", () => {
  assert.match(page, /Pagamento único por período, sem renovação automática/);
  assert.doesNotMatch(page, /cobrança recorrente|renovação mensal automática/i);
});

test("o cliente só inicia checkout depois de sessão autenticada", () => {
  assert.match(client, /supabase\.auth\.getSession\(\)/);
  assert.match(client, /digital-payment-checkout/);
  assert.match(client, /session\?\.access_token/);
  assert.match(client, /Authorization: "Bearer " \+ token/);
});

test("a confirmação consulta o status do servidor e não confia no retorno do navegador", () => {
  assert.match(client, /digital-payment-status/);
  assert.match(client, /purchase\.status === "paid"/);
  assert.match(client, /purchase\.status === "pending"/);
  assert.match(client, /O conteúdo será liberado somente após a validação/);
});

test("compras seguem desativadas até a aprovação comercial e operacional", () => {
  assert.match(client, /PURCHASES_ENABLED = false/);
  assert.match(page, /data-digital-buy="digital-mensal-2026"[^>]*disabled/);
  assert.match(page, /data-digital-buy="digital-anual-2026"[^>]*disabled/);
});

test("a interface usa a paleta quente e mantém alvos de toque confortáveis", () => {
  assert.match(css, /#B83A49/);
  assert.match(css, /min-height: 46px/);
  assert.match(css, /@media\(max-width:760px\)/);
});

test("o navegador não contém chave de serviço", () => {
  assert.doesNotMatch(client, /SERVICE_ROLE_KEY|SUPABASE_SERVICE_ROLE_KEY/);
});
