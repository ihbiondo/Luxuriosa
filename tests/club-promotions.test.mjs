import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const catalog = JSON.parse(read("data/produtos.json"));
const catalogScript = read("js/catalogo.js");
const productDetail = read("js/produto-detalhe.js");
const checkout = read("js/clientes.js");
const home = read("index.html");
const store = read("catalogo/index.html");
const lingerie = read("catalogo/lingerie/index.html");
const delivery = read("entregas/index.html");
const service = read("atendimento.html");
const faq = read("faq.html");
const oldClubPage = read("clube.html");
const oldClubLanding = read("clube/index.html");

const publicPromotions = catalog.produtos.filter(
  product => Number(product.precoAntigo) > Number(product.preco)
);

test("a navegação pública contém apenas páginas comerciais ativas", () => {
  for (const page of [home, store, lingerie, delivery, service, faq]) {
    assert.doesNotMatch(
      page,
      /href=["'][^"']*clube(?:\.html|\/)?["']|Clube de Vantagens|Conhecer o Clube|Quero participar|Faça parte do Clube/i
    );
  }

  for (const oldPage of [oldClubPage, oldClubLanding]) {
    assert.match(oldPage, /name="robots" content="noindex,nofollow"/);
    assert.match(oldPage, /entregas\//);
    assert.match(oldPage, /Esta página (?:foi descontinuada|não está mais disponível)/i);
    assert.doesNotMatch(oldPage, /<form|type=["']password["']|signupForm|signupEmail|createAccount/i);
  }

  assert.equal(existsSync("js/clube.js"), false);
  assert.equal(existsSync("js/clube-precos.js"), false);
});

test("os valores públicos de entrega coincidem com o cálculo do checkout", () => {
  const expectedRates = [
    ["Bauru", "R$ 15,00", 'comum: 15'],
    ["Tibiriçá", "R$ 20,00", 'comum: 20'],
    ["Agudos", "R$ 25,00", 'comum: 25'],
    ["Piratininga", "R$ 25,00", 'comum: 25'],
    ["Pederneiras", "R$ 25,00", 'comum: 25'],
    ["Lençóis Paulista", "R$ 50,00", 'comum: 50'],
    ["Borebi", "R$ 50,00", 'comum: 50']
  ];

  for (const [city, fee, codeValue] of expectedRates) {
    const row = delivery.split("\n").find(line => line.includes('<th scope="row">' + city + '</th>'));
    assert.ok(row, "Localidade ausente na página de entregas: " + city);
    assert.ok(row.includes(fee), "Frete público incorreto para " + city + ": " + row);
    assert.ok(checkout.includes(codeValue), "Cálculo do checkout sem tarifa para " + city);
  }

  assert.match(checkout, /function obterTarifasOficiais/);
  assert.match(checkout, /function minimoEntregaPorEndereco/);
  assert.match(checkout, /comum: 50, pedagio: true/);
  assert.match(delivery, /pedágio já está incluído/i);
  assert.match(delivery, /R\$ 20,00 em Bauru e R\$ 50,00 nas demais cidades atendidas/i);
});

test("os preços promocionais permanecem públicos nas páginas de catálogo e produto", () => {
  assert.deepEqual(
    publicPromotions.map(product => product.id).sort((a, b) => a - b),
    [9, 10, 11, 17, 18, 22, 23, 24, 25, 26, 27]
  );
  assert.match(catalogScript, /formatarPreco\(produto\.preco\)/);
  assert.match(catalogScript, /formatarPreco\(\s*produto\.precoAntigo\s*\)/);
  assert.match(productDetail, /temDescontoPublico/);
  assert.match(productDetail, /produto\.precoAntigo/);
  assert.match(productDetail, /precoAtualCatalogo/);
  assert.doesNotMatch(catalogScript + "\n" + productDetail, /membership|is_member|clube-precos/i);
});
