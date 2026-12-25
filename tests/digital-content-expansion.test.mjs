import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync("supabase/migrations/20261225123000_expand_kama_sutra_cards_022_048.sql", "utf8");
const ids = [...sql.matchAll(/"card_id":"(KS-\d{3})"/g)].map(match => match[1]);

test("a revisão editorial contempla exatamente as 27 cartas 22 a 48", () => {
  assert.equal(ids.length, 27);
  assert.deepEqual(ids, Array.from({length:27}, (_, i) => "KS-" + String(i + 22).padStart(3,"0")));
});

test("cada carta revisada contém os seis campos editoriais e versão atualizada", () => {
  const records = [...sql.matchAll(/"card_id":"(KS-\d{3})","content":\{([^}]+)\}/g)];
  assert.equal(records.length, 27);
  for (const [, id, body] of records) {
    for (const field of ["subtitle","intention","preparation","experience","care","adaptation","reflection","updated_version"]) {
      assert.ok(body.includes('"'+field+'"'), id + ": campo " + field + " ausente");
    }
    assert.match(body, /"updated_version":2/, id + ": versão editorial não atualizada");
  }
});

test("os textos revisados aprofundam a experiência sem retirar os cuidados", () => {
  const records = [...sql.matchAll(/"card_id":"(KS-\d{3})","content":\{([^}]+)\}/g)];
  for (const [, id, body] of records) {
    for (const field of ["intention","preparation","experience","care","adaptation","reflection"]) {
      const value = body.match(new RegExp('"'+field+'":"([^"]*)"'));
      assert.ok(value && value[1].length >= (field === "reflection" ? 40 : 100), id + ": " + field + " precisa de mais desenvolvimento");
    }
  }
});
