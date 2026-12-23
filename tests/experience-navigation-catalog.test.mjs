import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const pages = [
  "experiencias/abertas/bingo-pequenos-gestos.html",
  "experiencias/abertas/cartas-de-conversa.html",
  "experiencias/abertas/check-in-do-momento.html",
  "experiencias/abertas/combinados-de-cuidado.html",
  "experiencias/abertas/conversa-em-camadas.html",
  "experiencias/abertas/desafio-7-dias-de-conexao.html",
  "experiencias/abertas/ensaio-de-conversa.html",
  "experiencias/abertas/escuta-que-aproxima.html",
  "experiencias/abertas/gesto-de-cuidado.html",
  "experiencias/abertas/historias-que-aproximam.html",
  "experiencias/abertas/index.html",
  "experiencias/abertas/isso-ou-aquilo.html",
  "experiencias/abertas/jornada-5-dias.html",
  "experiencias/abertas/mapa-de-afinidades.html",
  "experiencias/abertas/mapa-de-conexao.html",
  "experiencias/abertas/pausa-de-presenca.html",
  "experiencias/abertas/planejador-de-encontro.html",
  "experiencias/abertas/radar-de-reciprocidade.html",
  "experiencias/abertas/reparar-e-recomecar.html",
  "experiencias/abertas/ritual-dos-sentidos.html",
  "experiencias/abertas/roleta-de-conexao.html",
  "experiencias/abertas/semaforo-do-conforto.html",
  "experiencias/abertas/trilha-de-conversa.html",
  "experiencias/adultas/cartas-de-intimidade.html",
  "experiencias/adultas/conversa-sobre-desejo.html",
  "experiencias/adultas/encontro-com-intencao.html",
  "experiencias/adultas/index.html",
  "experiencias/adultas/mapa-de-intimidade.html",
  "experiencias/adultas/ritmos-e-vontades.html",
  "experiencias/signos.html",
  "experiencias/signos/aquarius.html",
  "experiencias/signos/aries.html",
  "experiencias/signos/cancer.html",
  "experiencias/signos/capricorn.html",
  "experiencias/signos/gemini.html",
  "experiencias/signos/leo.html",
  "experiencias/signos/libra.html",
  "experiencias/signos/pisces.html",
  "experiencias/signos/sagittarius.html",
  "experiencias/signos/scorpio.html",
  "experiencias/signos/taurus.html",
  "experiencias/signos/virgo.html",
  "experiencias/autocuidado.html",
  "digital/index.html",
  "digital/kama-sutra/index.html"
];

test("45 páginas de Experiências e Digital direcionam o menu para Catálogo", () => {
  assert.equal(pages.length, 45, "A lista de páginas auditadas precisa permanecer explícita.");
  for (const relativePath of pages) {
    const html = readFileSync(new URL("../" + relativePath, import.meta.url), "utf8");
    const navs = [...html.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/gi)].map(match => match[1]);
    const hasCatalogLink = navs.some(nav =>
      /<a\b[^>]*href=["']\/catalogo\/["'][^>]*>\s*Catálogo\s*<\/a>/i.test(nav)
    );
    assert.ok(hasCatalogLink, relativePath + " precisa ter um link Catálogo para /catalogo/ no menu.");
    assert.ok(
      !navs.some(nav =>
        /<a\b[^>]*href=["']\/["'][^>]*>\s*Loja\s*<\/a>/i.test(nav) ||
        /Voltar para Loja/i.test(nav)
      ),
      relativePath + " ainda contém o rótulo antigo Loja no menu."
    );
  }
});
