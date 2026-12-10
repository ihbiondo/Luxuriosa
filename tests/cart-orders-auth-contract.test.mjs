import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

const cartOrders = read("supabase/functions/cart-orders/index.ts");
const historyClaim = read("supabase/functions/claim-order-history/index.ts");
const orderHistoryPage = read("meus-pedidos/index.html");

// Keep the production parser contract explicit: only an empty header is a guest.
const parserStart = cartOrders.indexOf("const authorizationHeader =");
assert.notEqual(parserStart, -1, "Parser de autorização não encontrado.");
const parserEnd = cartOrders.indexOf("let userId", parserStart);
assert.ok(parserEnd > parserStart, "Bloco de autorização incompleto.");
const parser = cartOrders.slice(parserStart, parserEnd);

assert.ok(
  parser.includes(String.raw`authorizationHeader.match(/^Bearer\\s+(.+)$/i)`),
  "A sessão precisa aceitar o formato Bearer padrão (sem escapar a barra invertida incorretamente)."
);
assert.ok(parser.includes("if (authorizationHeader && !token)"),
  "Cabeçalho presente, mas inválido, deve ser rejeitado.");
assert.ok(parser.includes('code: "invalid_session"') && parser.includes("401"),
  "Cabeçalho inválido deve retornar HTTP 401.");

// Exercise the same regular-expression contract used by the Edge Function.
const parseAuthorization = header => {
  const authorizationHeader = (header || "").trim();
  const tokenMatch = authorizationHeader.match(/^Bearer\\s+(.+)$/i);
  const token = tokenMatch?.[1]?.trim() || "";
  return { token, invalid: Boolean(authorizationHeader && !token) };
};
assert.deepEqual(parseAuthorization("Bearer abc.def.ghi"), { token: "abc.def.ghi", invalid: false });
assert.deepEqual(parseAuthorization("  bEaReR   token-123  "), { token: "token-123", invalid: false });
assert.deepEqual(parseAuthorization(""), { token: "", invalid: false });
assert.deepEqual(parseAuthorization(null), { token: "", invalid: false });
assert.deepEqual(parseAuthorization("Basic abc"), { token: "", invalid: true });
assert.deepEqual(parseAuthorization("Bearer"), { token: "", invalid: true });

const resolverStart = cartOrders.indexOf("async function resolveCartUserId");
const resolverEnd = cartOrders.indexOf("async function rateLimitAndResolveUser", resolverStart);
assert.ok(resolverStart >= 0 && resolverEnd > resolverStart, "Resolução de usuário não encontrada.");
const resolver = cartOrders.slice(resolverStart, resolverEnd);
assert.ok(resolver.includes("if (!token) return null"),
  "Somente a ausência deliberada de token deve permitir checkout visitante.");
assert.ok(resolver.includes("admin.auth.getUser(token)"),
  "O token precisa ser validado pelo Supabase Auth.");
assert.ok(resolver.includes("if (error || !data.user?.id)"),
  "Falha de autenticação não pode ser tratada como visitante.");
assert.ok(resolver.includes("throw new InvalidCartSessionError"),
  "Sessão inválida precisa interromper a criação do pedido.");

assert.ok(cartOrders.includes("rateLimitAndResolveUser(req, sessionKey, false, token)"),
  "O fluxo de criação do pedido precisa validar a sessão recebida.");
assert.ok(cartOrders.includes("userId = guards.userId"),
  "O usuário validado precisa ser propagado até a gravação.");
const orderInsertStart = cartOrders.indexOf('admin.from("orders").insert({');
assert.ok(orderInsertStart >= 0, "Inserção do pedido não encontrada.");
const orderInsert = cartOrders.slice(orderInsertStart, orderInsertStart + 1200);
assert.ok(orderInsert.includes("customer_id: userId"),
  "O pedido precisa receber o ID da conta autenticada.");
assert.ok(cartOrders.includes("error instanceof InvalidCartSessionError ? 401"),
  "Sessão inválida deve retornar 401, não criar pedido anônimo.");

assert.ok(historyClaim.includes("manual_verification_required"),
  "A recuperação de compras antigas precisa exigir conferência manual.");
assert.ok(historyClaim.includes("}, 409, origin)"),
  "A função de recuperação precisa sinalizar que não executa associação automática.");
assert.ok(!historyClaim.includes('.from("orders")') && !historyClaim.includes(".update("),
  "A função de recuperação não pode consultar nem alterar pedidos diretamente.");
assert.ok(orderHistoryPage.includes('.eq("customer_id",user.id)'),
  "A página de compras precisa filtrar pelo usuário autenticado.");
assert.ok(orderHistoryPage.includes('id="historyRecoveryNote"') &&
  orderHistoryPage.includes("mesmo número de WhatsApp"),
  "A recuperação deve orientar o contato pelo mesmo WhatsApp.");
assert.ok(!orderHistoryPage.includes("claimHistoryForm") &&
  !orderHistoryPage.includes("claim-order-history"),
  "A página não deve oferecer associação automática por nome e telefone.");

console.log("PASS: autenticação do carrinho, vínculo de pedidos e recuperação segura do histórico.");
