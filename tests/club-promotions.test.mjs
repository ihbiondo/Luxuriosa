import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const catalog = JSON.parse(read("data/produtos.json"));
const catalogScript = read("js/catalogo.js");
const cart = read("js/carrinho.js");
const clubPrices = read("js/clube-precos.js");
const productDetail = read("js/produto-detalhe.js");
const home = read("index.html");
const store = read("catalogo/index.html");
const lingerie = read("catalogo/lingerie/index.html");
const delivery = read("entregas/index.html");
const service = read("atendimento.html");
const faq = read("faq.html");
const oldClubPage = read("clube.html");
const oldClubLanding = read("clube/index.html");
const cartOrders = read("supabase/functions/cart-orders/index.ts");
const paymentOrder = read("supabase/functions/create-payment-order/index.ts");
const membershipMigration = read(
  "supabase/migrations/20261122190000_club_membership_requires_complete_profile.sql"
);

const publicPromotions = catalog.produtos.filter(
  product => Number(product.precoAntigo) > Number(product.preco)
);

test("a vitrine pública não oferece adesão e concentra informações de frete", () => {
  for (const page of [home, store, lingerie, delivery, service, faq]) {
    assert.doesNotMatch(page, /href=["'][^"']*clube(?:\.html|\/)?["']/i);
    assert.doesNotMatch(page, /Clube de Vantagens|Conhecer o Clube|Quero participar|Faça parte do Clube/i);
  }
  for (const oldPage of [oldClubPage, oldClubLanding]) {
    assert.match(oldPage, /noindex,nofollow/);
    assert.match(oldPage, /entregas\//);
    assert.match(oldPage, /descontinuad[ao]/i);
  }
  assert.equal(existsSync("js/clube.js"), false);
});

test("as tarifas padrão e especiais permanecem publicadas com valores intactos", () => {
  assert.match(delivery, /Tarifa padrão/);
  assert.match(delivery, /Tarifa especial/);
  const expectedRows = [
    ["Bauru", "R$ 15,00", "R$ 10,00"],
    ["Tibiriçá", "R$ 20,00", "R$ 15,00"],
    ["Agudos", "R$ 25,00", "R$ 20,00"],
    ["Piratininga", "R$ 25,00", "R$ 20,00"],
    ["Pederneiras", "R$ 25,00", "R$ 20,00"],
    ["Lençóis Paulista", "R$ 50,00", "R$ 40,00"],
    ["Borebi", "R$ 50,00", "R$ 40,00"],
  ];
  for (const [city, standard, special] of expectedRows) {
    const row = delivery.split("\n").find(line => line.includes(city) && line.includes("<tr>"));
    assert.ok(row, "Localidade ausente: " + city);
    assert.ok(row.includes(standard), "Tarifa padrão incorreta para " + city + ": " + row);
    assert.ok(row.includes(special), "Tarifa especial incorreta para " + city + ": " + row);
  }
  assert.match(delivery, /o pedágio já está incluído/i);
  assert.match(faq, /tarifas padrão e especiais por localidade/i);
});

test("a elegibilidade especial continua sendo verificada apenas para calcular o frete", () => {
  assert.match(clubPrices, /client\.rpc\("get_club_membership_state"\)/);
  assert.match(clubPrices, /membership\.is_member === true && membership\.profile_complete === true/);
  assert.match(cart, /membroClubeVerificado = detail\.loaded === true/);
  assert.match(cart, /detail\.authenticated === true/);
  assert.match(cart, /var membroClube = membroClubeVerificado && membroClubeAtivo/);
  assert.match(cart, /tarifa\.member/);
  assert.match(cart, /tarifa\.standard/);
  assert.match(cart, /Tarifa especial de entrega aplicada automaticamente/);
  assert.match(cart, /cartDeliveryInfo/);
  assert.doesNotMatch(cart, /cartClubInfo|cartClubJoinLink|Frete especial do Clube aplicado automaticamente|Benefício de frete do Clube aplicado automaticamente/);
  for (const page of [home, store]) {
    assert.match(page, /id="cartDeliveryInfo"/);
    assert.doesNotMatch(page, /cartClubInfo|cartClubJoinLink/);
  }
});

test("todas as promoções de produto continuam públicas e sem bloqueio de adesão", () => {
  assert.equal(publicPromotions.length, 11);
  assert.match(catalogScript, /Oferta disponível para todos/);
  assert.match(catalogScript, /formatarPreco\(produto\.preco\)/);
  assert.match(catalogScript, /formatarPreco\([\s\S]*?produto\.precoAntigo/);
  assert.match(productDetail, /Oferta disponível para todos/);
  assert.equal((home.match(/home-kit-static-club-label/g) || []).length, 4);
  assert.match(clubPrices, /O preço promocional é público/);
});

test("o servidor continua aplicando preço público e cálculo de frete sem desconto adicional", () => {
  assert.doesNotMatch(cartOrders, /cleanItems\(body\.items \|\| \[\], catalog, isClubMember\)/);
  assert.match(cartOrders, /const price = clubPrice/);
  assert.match(cartOrders, /const clubDiscountCents = 0/);
  assert.match(cartOrders, /const totalCents = subtotalCents \+ \(shippingCents \|\| 0\)/);
  assert.match(paymentOrder, /userClient\.rpc\("get_club_membership_state"\)/);
  assert.match(paymentOrder, /data\?\.is_member === true && data\?\.profile_complete === true/);
  assert.match(paymentOrder, /const clubDiscountCents = 0/);
  assert.match(paymentOrder, /const totalCents = subtotalCents \+ shippingCents/);
});

test("regras históricas de elegibilidade continuam no banco, sem script público de adesão", () => {
  assert.match(membershipMigration, /username/);
  assert.match(membershipMigration, /full_name/);
  assert.match(membershipMigration, /birth_date/);
  assert.match(membershipMigration, /phone/);
  assert.match(membershipMigration, /email/);
  assert.match(membershipMigration, /interval '18 years'/);
  assert.match(membershipMigration, /Endereço não é obrigatório/);
  assert.equal(existsSync("js/clube-precos.js"), true);
});
