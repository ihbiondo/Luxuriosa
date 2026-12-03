import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const catalog = JSON.parse(readFileSync("data/produtos.json", "utf8"));
const products = new Map(catalog.produtos.map(product => [product.id, product]));

test("o catálogo mantém 45 produtos com descrição preenchida", () => {
  assert.equal(catalog.produtos.length, 45);
  for (const product of catalog.produtos) {
    assert.ok(product.descricao && product.descricao.trim().length > 0, "Descrição ausente: " + product.nome);
  }
});

test("as descrições enriquecidas preservam os atributos cadastrados dos sete produtos", () => {
  const checks = [
    [18, ["Vibrador Golfinho", "Preto", "tamanho P", "1 pilha AA"]],
    [30, ["Vipmix", "estrutura metálica", "acabamento cromado", "regulagem ajustável"]],
    [34, ["Body Veneno", "Pimenta Sexy", "Vermelho", "tamanho único"]],
    [35, ["Body Veneno", "Pimenta Sexy", "Branco", "tamanho único"]],
    [37, ["Conjunto Encanto", "Pimenta Sexy", "branca", "tamanho único"]],
    [38, ["Conjunto Laís", "Pimenta Sexy", "branca", "tamanho único"]],
    [45, ["Vipmix", "tecido", "Preta", "tiras para amarrar"]]
  ];

  for (const [id, terms] of checks) {
    const product = products.get(id);
    assert.ok(product, "Produto não encontrado: " + id);
    for (const term of terms) {
      assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
        "A descrição de " + product.nome + " precisa preservar: " + term);
    }
  }
});


test("as variantes de cor, tamanho e detalhe têm descrições próprias", () => {
  const checks = [
    [17, ["Rosa", "tamanho P", "Mega Import", "1 pilha AA"]],
    [32, ["pink", "tamanho GG", "persex", "forro 100% algodão"]],
    [33, ["azul-marinho", "tamanho GG", "persex", "forro 100% algodão"]],
    [36, ["Preto", "tamanho M", "top cropped", "persex"]],
    [39, ["Vinho", "tamanho GG", "top cropped", "persex"]],
    [40, ["Vermelho", "tamanho P", "top rendado", "persex"]],
    [43, ["Amor", "G1", "metal", "strass"]],
    [44, ["Tesão", "G1", "metal", "strass"]]
  ];

  for (const [id, terms] of checks) {
    const product = products.get(id);
    assert.ok(product, "Produto não encontrado: " + id);
    for (const term of terms) {
      assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
        "A descrição de " + product.nome + " precisa destacar: " + term);
    }
  }
});

test("as páginas individuais exibem os mesmos diferenciais das descrições", () => {
  const checks = [
    ["produtos/17-vibrador-golfinho-tamanho-p-rosa.html", "1 pilha AA"],
    ["produtos/32-body-rendado-com-persex-pink.html", "tamanho GG"],
    ["produtos/33-body-rendado-com-persex-azul-marinho.html", "azul-marinho"],
    ["produtos/36-conjunto-cropped-rendado-com-persex-preto.html", "tamanho M"],
    ["produtos/39-conjunto-cropped-rendado-com-persex-vinho.html", "tamanho GG"],
    ["produtos/40-conjunto-top-rendado-com-persex-vermelho.html", "tamanho P"],
    ["produtos/43-calcinha-fio-dental-plus-size-com-strass-amor.html", "palavra"],
    ["produtos/44-calcinha-fio-dental-plus-size-com-strass-tesao.html", "palavra"]
  ];

  for (const [file, term] of checks) {
    const html = readFileSync(file, "utf8").toLocaleLowerCase("pt-BR");
    assert.ok(html.includes(term.toLocaleLowerCase("pt-BR")), "Página sem diferencial atualizado: " + file);
  }
});


test("o óleo de massagem apresenta o nome e o volume identificados no rótulo", () => {
  const product = products.get(46);
  assert.ok(product);
  for (const term of ["Kama Sutra", "Sensual Love", "120 ml", "uso externo"]) {
    assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "A descrição do óleo precisa destacar: " + term);
  }
  const html = readFileSync("produtos/46-oleo-de-massagem-120-ml.html", "utf8");
  assert.ok(html.includes("Kama Sutra"));
  assert.ok(html.includes("120 ml"));
});


test("a página do óleo mantém SEO, dados estruturados e navegação alinhados ao rótulo", () => {
  const product = products.get(46);
  const html = readFileSync("produtos/46-oleo-de-massagem-120-ml.html", "utf8");
  assert.ok(product);
  assert.ok(html.includes("<title>Óleo de Massagem Kama Sutra — 120 ml | Luxuriosa</title>"));
  assert.ok(html.includes('property="og:title" content="Óleo de Massagem Kama Sutra — 120 ml"'));
  assert.ok(html.includes('name="twitter:title" content="Óleo de Massagem Kama Sutra — 120 ml"'));
  assert.ok(html.includes("Óleo corporal e de massagem Kama Sutra, da Sensual Love, em frasco de 120 ml."));
  assert.ok(html.includes('"name": "Óleo de Massagem — 120 ml"'));
  assert.ok(html.includes("Kama Sutra"));
  assert.ok(html.includes("Sensual Love"));
  assert.ok(html.includes("120 ml"));
  assert.ok(html.includes('https://luxuriosa.com.br/catalogo/'));
  assert.ok(html.includes('../catalogo/'));
  assert.ok(!html.includes('../loja.html'), "Links internos devem apontar para a rota canônica do catálogo.");
  assert.ok(!html.includes("Aromático e de toque suave"), "Não manter atributo sensorial que não foi confirmado no rótulo.");
});


test("Gel Funcional Xana Loka destaca apresentação, proposta sensorial e cuidados confirmados", () => {
  const product = products.get(12);
  const html = readFileSync("produtos/12-gel-funcional-xana-loka.html", "utf8");
  assert.ok(product);
  for (const term of ["15 g", "aquecimento", "refrescância", "pulsação", "vibração", "Não introduza", "Não ingerir"]) {
    assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "Descrição da Xana Loka sem: " + term);
  }
  assert.ok(html.includes("<title>Gel Funcional Xana Loka 15g — Hot Flowers | Luxuriosa</title>"));
  assert.ok(html.includes("Gel funcional íntimo da Hot Flowers em bisnaga de 15 g"));
  assert.ok(html.includes("Como usar e quais cuidados seguir"));
  assert.ok(html.includes("Não introduza o produto"));
  assert.ok(html.includes('"price": "34.90"'));
});


test("Gel Funcional Anal Ku Loko destaca apresentação, proposta sensorial e cuidados", () => {
  const product = products.get(13);
  const html = readFileSync("produtos/13-gel-funcional-anal-ku-loko.html", "utf8");
  const article = readFileSync("educacao/enciclopedia/gels-e-lubrificantes.html", "utf8");
  assert.ok(product);
  for (const term of ["15 g", "refrescante", "pulsante", "uso externo", "Não ingerir", "mascarar dor"]) {
    assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "Descrição do Ku Loko sem: " + term);
  }
  assert.ok(html.includes("<title>Gel Funcional Anal Ku Loko 15g — Hot Flowers | Luxuriosa</title>"));
  assert.ok(html.includes("Gel funcional anal da Hot Flowers, em apresentação de 15 g"));
  assert.ok(html.includes("Como usar e quais cuidados seguir"));
  assert.ok(html.includes("Não utilize o produto para mascarar dor ou desconforto"));
  assert.ok(html.includes('"price": "34.90"'));
  assert.ok(html.includes("../educacao/enciclopedia/gels-e-lubrificantes.html"));
  assert.ok(article.includes('/produtos/13-gel-funcional-anal-ku-loko.html'));
});


test("Perfume Sensual Melancia destaca finalidade para lingerie, volume e cuidados de aplicação", () => {
  const product = products.get(16);
  const html = readFileSync("produtos/16-perfume-sensual-melancia.html", "utf8");
  assert.ok(product);
  for (const term of ["40 ml", "aromatizador em spray", "peças de lingerie", "aguarde alguns segundos", "Não aplique diretamente na pele"]) {
    assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "Descrição do Perfume Sensual sem: " + term);
  }
  assert.ok(html.includes("<title>Perfume Sensual Melancia 40 ml — Apinil | Luxuriosa</title>"));
  assert.ok(html.includes("desenvolvido para perfumar peças de lingerie"));
  assert.ok(html.includes("Como usar e quais cuidados seguir"));
  assert.ok(html.includes('"price": "9.90"'));
  assert.ok(html.includes("../catalogo/perfumes-e-higiene/"));
  assert.ok(!html.includes("../loja.html"));
});


test("Vibrador Golfinho Rosa destaca formato, tamanho, alimentação e cuidados", () => {
  const product = products.get(17);
  const html = readFileSync("produtos/17-vibrador-golfinho-tamanho-p-rosa.html", "utf8");
  const article = readFileSync("educacao/enciclopedia/vibradores.html", "utf8");
  assert.ok(product);
  for (const term of ["Rosa", "tamanho P", "Mega Import", "1 pilha AA", "compartimento da pilha", "não compartilhe"]) {
    assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "Descrição do Golfinho Rosa sem: " + term);
  }
  assert.ok(html.includes("<title>Vibrador Golfinho Rosa Tamanho P — Mega Import | Luxuriosa</title>"));
  assert.ok(html.includes("Funcionamento, higienização e cuidados"));
  assert.ok(html.includes('"price": "39.90"'));
  assert.ok(html.includes("../educacao/enciclopedia/vibradores.html"));
  assert.ok(article.includes('/produtos/17-vibrador-golfinho-tamanho-p-rosa.html'));
  assert.ok(article.includes('/produtos/18-vibrador-golfinho-tamanho-p-preto.html'));
  assert.ok(!html.includes("../loja.html"));
});


test("Vibrador Golfinho Preto destaca acabamento, tamanho, alimentação e cuidados", () => {
  const product = products.get(18);
  const html = readFileSync("produtos/18-vibrador-golfinho-tamanho-p-preto.html", "utf8");
  const article = readFileSync("educacao/enciclopedia/vibradores.html", "utf8");
  assert.ok(product);
  for (const term of ["Preto", "tamanho P", "Mega Import", "1 pilha AA", "compartimento da pilha", "não compartilhe"]) {
    assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "Descrição do Golfinho Preto sem: " + term);
  }
  assert.ok(html.includes("<title>Vibrador Golfinho Preto Tamanho P — Mega Import | Luxuriosa</title>"));
  assert.ok(html.includes("Funcionamento, higienização e cuidados"));
  assert.ok(html.includes('"price": "39.90"'));
  assert.ok(html.includes("../educacao/enciclopedia/vibradores.html"));
  assert.ok(article.includes('/produtos/18-vibrador-golfinho-tamanho-p-preto.html'));
  assert.ok(article.includes('/produtos/17-vibrador-golfinho-tamanho-p-rosa.html'));
  assert.ok(!html.includes("../loja.html"));
  assert.ok(!html.includes("club-promo-note"));
});


test("Plug Anal LitePlug Rosa P destaca composição, dimensões e cuidados da fabricante", () => {
  const product = products.get(19);
  const html = readFileSync("produtos/19-plug-anal-com-pedra-tamanho-p-rosa.html", "utf8");
  const article = readFileSync("educacao/enciclopedia/plugs-anais.html", "utf8");
  assert.ok(product);
  const description = product.descricao.replace(/\*\*/g, "");
  for (const term of ["polipropileno", "pedra em acrílico", "6,8 × 3,2 cm", "2,68 cm", "17 g", "lubrificante íntimo à base de água", "não compartilhe"]) {
    assert.ok(description.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "Descrição do LitePlug Rosa sem: " + term);
  }
  assert.ok(html.includes("<title>Plug Anal LitePlug Rosa com Pedra — Tamanho P | Luxuriosa</title>"));
  assert.ok(html.includes("Como usar e quais cuidados seguir"));
  assert.ok(html.includes('"price": "49.90"'));
  assert.ok(html.includes("../educacao/enciclopedia/plugs-anais.html"));
  assert.ok(article.includes('/produtos/19-plug-anal-com-pedra-tamanho-p-rosa.html'));
  assert.ok(article.includes('/produtos/20-plug-anal-com-pedra-tamanho-p-vermelho.html'));
  assert.ok(!html.includes("../loja.html"));
});


test("Plug Anal LitePlug Vermelho P destaca composição, dimensões e cuidados da fabricante", () => {
  const product = products.get(20);
  const html = readFileSync("produtos/20-plug-anal-com-pedra-tamanho-p-vermelho.html", "utf8");
  const article = readFileSync("educacao/enciclopedia/plugs-anais.html", "utf8");
  assert.ok(product);
  const description = product.descricao.replace(/\*\*/g, "");
  for (const term of ["Vermelho", "polipropileno", "pedra em acrílico", "6,8 × 3,2 cm", "2,68 cm", "17 g", "lubrificante íntimo à base de água", "não compartilhe"]) {
    assert.ok(description.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "Descrição do LitePlug Vermelho sem: " + term);
  }
  assert.ok(html.includes("<title>Plug Anal LitePlug Vermelho com Pedra — Tamanho P | Luxuriosa</title>"));
  assert.ok(html.includes("Como usar e quais cuidados seguir"));
  assert.ok(html.includes('"price": "49.90"'));
  assert.ok(html.includes("../educacao/enciclopedia/plugs-anais.html"));
  assert.ok(article.includes('/produtos/19-plug-anal-com-pedra-tamanho-p-rosa.html'));
  assert.ok(article.includes('/produtos/20-plug-anal-com-pedra-tamanho-p-vermelho.html'));
  assert.ok(!html.includes("../loja.html"));
});


test("Duchas BIG preta e azul apresentam características e cuidados sem recomendar higiene interna", () => {
  for (const id of [6, 21]) {
    const product = products.get(id);
    assert.ok(product);
    for (const term of ["310 ml", "PVC e ABS", "água e sabão neutro", "Não compartilhe", "higiene vaginal"]) {
      assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
        "Descrição da ducha " + id + " sem: " + term);
    }
  }
  const blue = readFileSync("produtos/21-ducha-higienica-azul.html", "utf8");
  const black = readFileSync("produtos/6-ducha-higienica-unissex.html", "utf8");
  const article = readFileSync("educacao/enciclopedia/higiene-intima-e-duchas.html", "utf8");
  const index = readFileSync("educacao/enciclopedia/index.html", "utf8");
  assert.ok(blue.includes("<title>Ducha Higiênica BIG Azul 310 ml — Mega Import | Luxuriosa</title>"));
  assert.ok(blue.includes("schema.org/OutOfStock"));
  assert.ok(blue.includes("versão azul está esgotada"));
  assert.ok(blue.includes("../educacao/enciclopedia/higiene-intima-e-duchas.html"));
  assert.ok(black.includes("../educacao/enciclopedia/higiene-intima-e-duchas.html"));
  assert.ok(article.includes("A vagina tem um sistema natural de limpeza"));
  assert.ok(article.includes("A irrigação interna do reto não é recomendada como rotina"));
  assert.ok(article.includes("/produtos/6-ducha-higienica-unissex.html"));
  assert.ok(article.includes("/produtos/21-ducha-higienica-azul.html"));
  assert.ok(index.includes("/educacao/enciclopedia/higiene-intima-e-duchas.html"));
});


test("Kit Ela descreve a composição confirmada, especificações e cuidados dos quatro itens", () => {
  const product = products.get(25);
  const html = readFileSync("produtos/25-kit-ela.html", "utf8");
  assert.ok(product);
  for (const term of ["4 produtos", "Vibrador Golfinho", "1 pilha AA", "duas unidades de 3 g", "15 g", "polipropileno", "6,8 × 3,2 cm", "lubrificante íntimo à base de água"]) {
    assert.ok(product.descricao.toLocaleLowerCase("pt-BR").includes(term.toLocaleLowerCase("pt-BR")),
      "Descrição do Kit Ela sem: " + term);
  }
  assert.ok(html.includes("<title>Kit Ela com Vibrador, Hot Ball, Gel e Plug Rosa | Luxuriosa</title>"));
  assert.ok(html.includes('"price": "119.90"'));
  assert.ok(html.includes("Plug Anal LitePlug Rosa com Pedra"));
  assert.ok(html.includes("guia sobre vibradores"));
  assert.ok(html.includes("guia sobre plugs anais"));
  assert.ok(html.includes("guia sobre géis e lubrificantes"));
  assert.ok(html.includes('https://luxuriosa.com.br/catalogo/'));
  assert.ok(!html.includes("../loja.html"));
});
