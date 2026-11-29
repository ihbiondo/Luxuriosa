import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("Portal mantém autenticação, sem cartões ou consultas de conquistas", () => {
  const page = read("../portal/index.html");
  const script = read("../js/portal.js");
  assert.match(script, /supabase\.auth\.getSession\(\)/);
  assert.match(script, /supabase\.auth\.signOut\(\)/);
  assert.doesNotMatch(page, /portalAchievements|Minhas conquistas|conquistas/);
  assert.doesNotMatch(script, /configureAchievements|experience_terms_acceptances|Minhas conquistas/);
});

test("Experiências públicas mantêm atividades e favoritos locais, sem salvamento em conta", () => {
  const page = read("../experiencias/index.html");
  assert.match(page, /\/js\/experiencias\.js/);
  assert.match(page, /data-favorite=/);
  assert.match(page, /favoritos ficam somente neste dispositivo/i);
  assert.doesNotMatch(page, /experiencias-salvar\.js|experienceSavePanel|Minhas conquistas|salvamento opcional/i);
  assert.equal(existsSync(new URL("../js/experiencias-salvar.js", import.meta.url)), false);
});

test("rotas antigas de conquistas e termos exibem aviso sem indexação", () => {
  const achievements = read("../portal/conquistas/index.html");
  const terms = read("../termos-experiencias.html");
  for (const page of [achievements, terms]) {
    assert.match(page, /noindex,nofollow/);
    assert.match(page, /descontinuad[ao]/i);
    assert.match(page, /\/experiencias\//);
  }
  assert.equal(existsSync(new URL("../js/conquistas.js", import.meta.url)), false);
  assert.equal(existsSync(new URL("../js/conquistas-core.js", import.meta.url)), false);
  assert.equal(existsSync(new URL("../css/conquistas.css", import.meta.url)), false);
});

test("migrações e testes do histórico antigo permanecem no repositório", () => {
  const migration = read("../supabase/migrations/20261115181510_create_experience_results.sql");
  const dbTest = read("../supabase/tests/database/experience_results.test.sql");
  assert.match(migration, /experience_results/);
  assert.match(migration, /experience_terms_acceptances/);
  assert.match(migration, /enable row level security/i);
  assert.match(dbTest, /experience_results/);
});
