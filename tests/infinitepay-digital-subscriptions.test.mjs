import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("digital/assinatura/index.html");
const css = read("digital/assinatura/assinatura.css");
const client = read("digital/assinatura/assinatura.js");
const digitalPage = read("digital/index.html");
const digitalClient = read("digital/digital.js");

test("exibe os dois planos recorrentes já criados na InfinitePay", () => {
  assert.match(page, /https:\/\/invoice\.infinitepay\.io\/plans\/luxuriosa\/9mST82D2iW/);
  assert.match(page, /https:\/\/invoice\.infinitepay\.io\/plans\/luxuriosa\/xrAkySL3yl/);
  assert.match(page, /R\$ 14,90/);
  assert.match(page, /R\$ 119,00/);
  assert.match(page, /rel="noopener noreferrer"/);
});

test("vincula a solicitação de ativação à conta autenticada e orienta conferência manual", () => {
  assert.match(client, /supabase\.auth\.getSession/);
  assert.match(client, /session\.user\.email/);
  assert.ok(client.includes("https://wa.me/"));
  assert.match(client, /Podem conferir a assinatura e liberar o acesso/);
  assert.match(page, /A liberação ainda é manual/);
  assert.match(page, /não libera o conteúdo/);
});

test("protege a área adulta e não coleta dados de cartão", () => {
  assert.match(client, /lux_digital_age_confirmed_v1/);
  assert.match(page, /maiores de 18 anos/);
  assert.doesNotMatch(page + client, /cardNumber|creditCardNumber|cvv/i);
});

test("a coleção aponta para a página de assinatura quando não há acesso digital", () => {
  assert.match(digitalPage, /href="\/digital\/assinatura\/"/);
  assert.match(digitalClient, /cta\.href="\/digital\/assinatura\/"/);
  assert.match(digitalClient, /Ver planos e assinar/);
  assert.doesNotMatch(digitalClient, /asaas/i);
});
