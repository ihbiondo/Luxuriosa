# Mock editorial — cobertura da enciclopédia por produto

**Status:** rascunho de planejamento; não publicado no site e não altera páginas públicas.  
**Base da auditoria:** `data/produtos.json`, 13 páginas da enciclopédia e páginas individuais dos produtos, branch `main`.  
**Objetivo:** cobrir todos os produtos e subtipos relevantes sem criar uma página educativa para cada SKU, cor ou kit.

## 1. Resultado da varredura

- 45 produtos cadastrados no catálogo (IDs 1–27, exceto 28–29, e 30–47).
- 13 páginas de categoria na enciclopédia.
- 38 produtos individuais já aparecem relacionados em uma ou mais páginas educativas.
- 7 produtos são kits (IDs 10 e 22–27). Eles não precisam de artigos exclusivos: seus componentes já pertencem às categorias educativas existentes.
- Não foram encontrados produtos individuais do catálogo sem vínculo com a enciclopédia. A lacuna atual é de **profundidade editorial e validação de especificações**, não de criação em massa de páginas.
- Os IDs 28 e 29 não existem no arquivo atual; não presumir que sejam produtos ativos.

## 2. Mock de cobertura — todos os produtos

| Página educativa | Produtos do catálogo | Tratamento editorial |
|---|---|---|
| Vibradores | #17 Golfinho P rosa; #18 Golfinho P preto | Uma família de produto, duas cores. Explicar formato, alimentação por pilha, acionamento, proteção do compartimento e limpeza. Não criar páginas por cor. |
| Próteses íntimas | #9 Prótese sem vibro com ventosa M | Um modelo; explicar com/sem vibração, ventosa, dimensões, material e fixação segura. Material e medidas precisam ser confirmados no produto/embalagem. |
| Plugs anais | #19 LitePlug P rosa com pedra; #20 LitePlug P vermelho com pedra | Mesma família e tamanho, duas cores. Explicar base de segurança, formato, dimensões, lubrificante compatível, higiene e sinais para interromper. |
| Lingerie | #31–35 bodies; #36, #39 cropped com persex; #37, #38, #40 conjuntos; #41–44 calcinhas | Agrupar por modelagem e construção: body, conjunto/cropped, calcinha fio dental, renda/tule, persex, forro e plus size. Não criar páginas por cor, frase ou SKU. |
| Acessórios sensuais | #30 algemas cromadas; #45 máscara de tecido; #47 venda macia ajustável | Explicar função, ajuste, conforto, comunicação, palavra/sinal de pausa, circulação, visão e respiração. Separar máscara de rosto de venda para olhos. |
| Estimulantes íntimos | #7 gel adstringente; #11 Hot Ball Xana Loka; #12 Gel Xana Loka; #14 Tesão de Vaca; #15 Tesão de Touro | Distinguir cosméticos/itens de uso externo de produtos alimentícios. Sem prometer aumento de libido, desempenho, alteração anatômica ou efeito farmacológico. Rótulo é fonte primária. |
| Perfumes sensuais | #16 Perfume Sensual Melancia 40 ml | Aromatizador para lingerie/tecidos; diferenciar de perfume corporal e explicar teste em área discreta, tecidos permitidos e risco de irritação. |
| Óleos de massagem | #46 Óleo Kama Sutra 120 ml | Óleo corporal/massagem; não presumir que seja lubrificante íntimo. Investigar composição, regiões permitidas e compatibilidade com preservativos e materiais. |
| Anéis penianos | #4 Anel com vibro; #5 Anel comum/Mega Stretch | Comparar modelos com e sem vibração. Confirmar material, elasticidade, alimentação e instruções de uso na embalagem; orientar tempo, ajuste e sinais de alerta. |
| Masturbadores | #8 Egg Magical Kiss — Stepper (linha com Spider e Twister citados no cadastro/página) | Uma família com variações de textura. Descrever somente as variantes comprovadas e deixar disponibilidade sujeita a confirmação. Confirmar material e instruções de limpeza na embalagem. |
| Géis e lubrificantes | #7 Virgem Total; #11 Hot Ball; #12 Xana Loka; #13 Ku Loko | Separar lubrificante de gel funcional/sensorial. Cobrir base aquosa, silicone e óleo como conhecimento geral, sem sugerir que os SKUs atuais pertençam a uma base sem confirmação. |
| Higiene íntima e duchas | #6 Ducha BIG preta 310 ml; #21 Ducha BIG azul 310 ml (cadastrada como indisponível) | Um modelo com variações de cor. Reforçar higiene externa, não recomendar duchas vaginais ou irrigação retal de rotina. Confirmar material e instruções do fabricante. |
| Jogos para casais | #1 Dado do Prazer Gay; #2 Hétero; #3 Lésbico | Três versões temáticas do mesmo formato. Consentimento, adaptação de regras, privacidade e liberdade para pular/encerrar. Não presumir papéis ou práticas. |

## 3. Kits — mock de composição, sem artigo exclusivo

Os kits devem funcionar como agrupamentos comerciais que apontam para os artigos das categorias dos seus componentes. Não duplicar explicações educativas dentro de uma página por kit.

| Kit | Componentes identificados no cadastro | Artigos educativos de apoio |
|---|---|---|
| #10 Kit Gel Funcional | #12 Xana Loka + #13 Ku Loko | Géis e lubrificantes; Estimulantes íntimos |
| #22 Kit Descoberta | #16 perfume; #14 e #15 elixires; #12 e #13 géis; #1, #2 ou #3 dado à escolha | Perfumes; Estimulantes; Géis; Jogos para casais |
| #23 Kit Essência | Componentes do #22 + #17/#18 vibrador Golfinho + #11 Hot Ball | Vibradores; Estimulantes; Géis; Perfumes; Jogos |
| #24 Kit Intensidade | #16, #14, #15, #12, #13; #1–3 dado; #19 plug vermelho; #9 prótese | Perfumes; Estimulantes; Géis; Jogos; Plugs; Próteses |
| #25 Kit Ela | #17 vibrador rosa; #11 Hot Ball; #12 gel; #19 plug rosa | Vibradores; Estimulantes; Géis; Plugs |
| #26 Kit Ele | #8 Egg; #13 Ku Loko; #4 anel com vibro; #9 prótese | Masturbadores; Géis; Anéis; Próteses |
| #27 Kit Êxtase | #12, #13; #1–3 dado; #19 plug vermelho; #9 prótese; #17 vibrador rosa; #7 gel adstringente; brindes #16, #14 e #15 | Géis; Jogos; Plugs; Próteses; Vibradores; Estimulantes; Perfumes |

**Regra:** a composição comercial de um kit pode mudar. Antes de publicar ou atualizar uma lista de componentes, conferir a página do kit e o catálogo vigentes.

## 4. Subtipos e aprofundamentos que faltam ou merecem revisão

Prioridade alta = corrigir risco de informação incorreta ou lacuna que afeta a compreensão/segurança.  
Prioridade média = melhorar cobertura de buscas e comparação de produtos sem criar páginas redundantes.

### Prioridade alta — validação documental
1. **Elixires #14 e #15:** a descrição cadastrada não deve ser ampliada com ingredientes ou benefícios até conferir foto legível do rótulo atual. Há descrições divergentes em lojas de terceiros; não reproduzir alegações afrodisíacas ou de desempenho.
2. **Óleo #46:** composição e regiões de aplicação não confirmadas. Não chamar de lubrificante íntimo nem declarar compatibilidade com preservativos sem rótulo/fabricante.
3. **Anel #4 e #5:** confirmar material, elasticidade, dimensões, alimentação e tempo máximo de uso. Não presumir que ambos tenham a mesma composição.
4. **Prótese #9:** confirmar material e dimensões exatas; a ventosa exige superfície compatível e estável.
5. **Ducha #6/#21:** confirmar instruções de limpeza, material e temperatura máxima. #21 azul consta como indisponível; não apresentar como pronta entrega.
6. **Géis #7/#11/#12/#13:** fotografar rótulos e transcrever composição, região permitida, modo de uso e advertências. Não tratar gel funcional como lubrificante por padrão.
7. **Vibradores #17/#18:** confirmar se o compartimento é resistente à água ou apenas lavável externamente, além de pilha e instruções de limpeza.
8. **Egg #8:** confirmar material e variantes realmente fornecidas. O cadastro atual destaca Stepper e cita Spider/Twister; não importar outras texturas de catálogos de terceiros sem confirmação do fornecedor.

### Prioridade média — conteúdo educativo a aprofundar
- **Vibradores:** distinguir vibrador externo, interno, ponto G, bullet, rabbit e formatos anatômicos como conhecimento geral; deixar claro que o catálogo atual tem apenas a família Golfinho P.
- **Plugs:** explicar diferenças entre base larga, joia decorativa, modelos com cauda e tamanhos; não sugerir que todos os formatos sejam equivalentes. Catálogo atual: LitePlug P com pedra, duas cores.
- **Próteses:** explicar modelos com ventosa, sem ventosa, com vibração e sem vibração; indicar que o catálogo atual só confirma um modelo sem vibração com ventosa.
- **Anéis:** aprofundar modelos fechados, ajustáveis/elásticos e com vibrador; evitar instruções universais de tempo sem fonte do fabricante.
- **Masturbadores:** explicar sleeves/eggs, texturas internas e materiais; distinguir textura de material. Não declarar que o Egg é silicone/cyberskin até conferir a embalagem do lote.
- **Géis e lubrificantes:** detalhar diferenças entre lubrificante aquoso, silicone e óleo, compatibilidade com preservativos e materiais de acessórios; destacar que gel funcional não substitui lubrificante automaticamente.
- **Lingerie:** reforçar medidas reais, elasticidade, forro, transparência, regulagem e diferenças entre tamanho único e grade; jamais inferir medidas ausentes.
- **Acessórios:** diferenciar algemas rígidas de acessórios macios; abordar liberação rápida e evitar pressão em nervos/articulações.
- **Higiene:** explicar limpeza externa versus irrigação interna e os limites de duchas reutilizáveis.
- **Perfume e óleo:** separar produto para tecido, cosmético corporal e lubrificante íntimo; nunca inferir aplicação pela palavra “sensual”.
- **Jogos:** apresentar dados como estímulo para conversa, nunca como ordem ou obrigação.

## 5. Pesquisa externa — fontes consultadas e limites

As páginas de fabricantes/fornecedores e fontes oficiais ajudam a validar pontos específicos, mas não substituem o rótulo do lote efetivamente vendido pela Luxuriosa.

- **LitePlug P vermelho:** fabricante Sexy Fantasy informa polipropileno, carga e pedra em acrílico; 17 g; 6,8 × 3,2 cm; diâmetro 2,68 cm; lubrificante à base de água e higienização conforme instrução. Confirmar se a versão rosa cadastrada é exatamente a mesma referência/material. Fonte: https://www.sexyfantasy.com.br/produto/lite-plug-vermelho-p-com-pedra-vermelha
- **Egg Magical Kiss:** revendedor lista Stepper, Spider e Twister para Mega Import; outras texturas aparecem em páginas de terceiros. Usar somente variantes confirmadas no estoque/fornecedor Luxuriosa. Fonte: https://www.sexshopatacadao.com.br/masturbador-egg-magical-kiss-mega-import/p?skuId=705923800
- **Egg — cuidados e material:** uma página de revenda menciona silicone e limpeza com água e sabão, mas não é fonte primária. Não publicar composição/material sem confirmação da embalagem. Fonte secundária: https://vx.facilite.mobi/?id_produto=142&view=produto_page
- **Elixires e alegações:** a Anvisa alerta que alimentos/suplementos não podem prometer melhora do desempenho sexual. Não reproduzir textos promocionais de terceiros como evidência de eficácia. Fonte oficial: https://www.gov.br/anvisa/pt-br/assuntos/alimentos/suplementos-alimentares/cuidado-com-a-propaganda-enganosa
- **Rotulagem de alimentos:** conferir lista de ingredientes, validade e informações obrigatórias diretamente na embalagem. Fonte oficial: https://www.gov.br/anvisa/pt-br/assuntos/alimentos/rotulagem
- **Tesão de Vaca:** buscas em varejistas retornam composições diferentes para produtos com esse nome. Exigir foto do rótulo do lote antes de escrever ingredientes ou instruções específicas.

## 6. Modelo de conteúdo a preencher antes da publicação

Para cada família de produto, completar esta ficha editorial:

- **Nome da categoria/subtipo:**
- **Produtos do catálogo relacionados (IDs):**
- **O que é / para que serve:**
- **Formatos e variações realmente existentes:**
- **Materiais e medidas confirmados:**
- **Como comparar / escolher:**
- **Uso e cuidados confirmados pelo fabricante:**
- **Higienização e armazenamento:**
- **Compatibilidade (preservativos, lubrificantes e acessórios):**
- **O que não afirmar / informações ausentes:**
- **Links dos produtos e páginas educativas:**
- **Fonte primária e data de conferência:**

## 7. Ordem sugerida para a próxima etapa

1. Conferir fotos de rótulos/embalagens e dados do fornecedor dos itens sinalizados na prioridade alta.
2. Corrigir as divergências documentais antes de ampliar textos.
3. Aprofundar uma página por vez, começando por **Géis e lubrificantes**, **Vibradores**, **Plugs anais** e **Próteses**.
4. Fazer revisão final de SEO, links de produto, segurança e consistência entre catálogo, páginas de produto e enciclopédia.
5. Só então publicar os blocos de conteúdo revisados.

**Este documento é apenas o mock editorial. Nenhuma nova página educativa foi publicada nesta etapa.**

## 8. Execução do conteúdo — atualização de 2 de dezembro de 2026

**Conteúdo carregado nas páginas existentes:**
- Géis e lubrificantes: diferenciação dos SKUs #7, #11, #12 e #13.
- Vibradores: família Golfinho P, cores rosa/preta, pilha AA e limites de limpeza/vedação.
- Plugs anais: LitePlug P rosa/vermelho, polipropileno, acrílico, medidas publicadas e cuidados.
- Próteses íntimas: modelo #9 sem vibração com ventosa; material e dimensões continuam sem confirmação.
- Lingerie: agrupamento dos 14 SKUs por modelagem e exemplos de composição/tamanho confirmados.
- Acessórios sensuais: distinção entre algemas, máscara de tecido e venda para olhos.
- Estimulantes íntimos: diferenciação entre géis tópicos, Hot Ball, gel adstringente e elixires; sem promessas de eficácia.
- Perfumes sensuais: #16 Melancia 40 ml, aromatizador de tecidos.
- Óleos de massagem: #46 Kama Sutra 120 ml, uso externo e ressalvas de compatibilidade.
- Higiene íntima e duchas: Ducha BIG #6/#21, capacidade, materiais informados e higiene externa.
- Anéis penianos: conteúdo de comparação já atualizado e relacionado aos SKUs #4 e #5.
- Masturbadores: conteúdo atualizado para a família Egg e variantes confirmadas no cadastro/página.
- Jogos para casais: três versões Dado do Prazer, com consentimento e adaptação das regras.

**Verificação estática da enciclopédia:**
- 13/13 páginas aparecem no índice.
- 38/38 produtos individuais do catálogo têm link em uma página educativa.
- Os 7 kits estão mapeados por componentes; não receberam artigos duplicados.
- As 13 páginas mantêm canonical, Article Schema e estrutura balanceada de article/main.
- A página de higiene íntima e duchas é uma página informativa geral e não utiliza o mesmo bloqueio etário explícito das demais; isso foi mantido conforme a implementação original.
- Não foram executadas GitHub Actions e não foi feita validação de deploy/Google.

**Pendências que dependem de evidência física do lote:** rótulos dos elixires #14/#15 e dos géis #7/#11/#12/#13; material e dimensões da prótese #9; composição/compatibilidade do óleo #46; dados completos dos anéis #4/#5 e do Egg #8. Não publicar especificações não confirmadas.

## 9. Descoberta e sitemap — 2 de dezembro de 2026

A auditoria do sitemap encontrou apenas 6 das 13 páginas de categoria listadas (além do índice). Foram incluídas as 7 páginas que faltavam: próteses íntimas, lingerie, acessórios sensuais, estimulantes íntimos, perfumes sensuais, óleos de massagem e higiene íntima e duchas.

- Sitemap agora contém 14 URLs da enciclopédia (índice + 13 categorias).
- Todas as 13 páginas de categoria têm `lastmod` de 2026-12-02.
- O índice também recebeu `lastmod` de 2026-12-02.
- Nenhuma URL duplicada foi encontrada.
- `robots.txt` já aponta para `https://luxuriosa.com.br/sitemap.xml`.
- O hub `/educacao/` já contém link para a enciclopédia.
- Verificação feita no conteúdo da branch `main`; não confirma publicação, rastreamento ou indexação pelo Google.

## 10. Revisão inicial de SEO on-page — 2 de dezembro de 2026

Auditoria estática das 13 páginas de categoria, com ajustes feitos diretamente na branch `main`.

### Verificações
- 13/13 páginas com canonical correspondente ao próprio endereço.
- 13/13 com exatamente um H1.
- 13/13 com dados estruturados JSON-LD do tipo `Article` em JSON válido.
- 13/13 com meta description exclusiva, entre 120 e 160 caracteres.
- Links internos para produtos existentes e para conteúdos relacionados da enciclopédia foram identificados.
- Não foram encontradas meta descriptions duplicadas.

### Ajustes feitos
- Encurtados os títulos de vibradores, próteses íntimas, acessórios sensuais, óleos de massagem e masturbadores.
- Reescritas as descrições de estimulantes íntimos, perfumes sensuais, óleos de massagem, higiene íntima e duchas, masturbadores e jogos para casais.
- Títulos e descrições foram mantidos fiéis ao conteúdo das páginas, sem inserir promessas de eficácia ou alegações não verificadas.

### Observação
A contagem de caracteres é uma triagem editorial, não uma garantia de exibição integral no Google. A auditoria foi feita sobre os arquivos da branch `main`; não confirma deploy, rastreamento, indexação ou desempenho orgânico.

## 11. Conexão entre páginas de produto e enciclopédia — 2 de dezembro de 2026

Foi feita auditoria das páginas de produto cadastradas em `data/produtos.json`. A revisão identificou que diversos produtos não apontavam para o conteúdo educativo correspondente, apesar de já estarem mapeados na enciclopédia.

### Correções
- Adicionados links educativos contextuais às 31 páginas de produtos individuais que ainda não tinham essa ligação.
- As 7 páginas individuais que já possuíam link educativo foram preservadas.
- Os 6 kits sem guias dos componentes receberam links para as categorias relevantes.
- O Kit Ela já tinha links educativos e foi preservado.
- Os links foram colocados no bloco “Explore também”, sem alterar preço, descrição comercial, disponibilidade, carrinho ou checkout.
- Atualizado o `lastmod` no sitemap para as 37 páginas de produto efetivamente alteradas.

### Verificação
- 38/38 produtos individuais possuem ao menos um link para sua categoria educativa.
- 7/7 kits possuem links para guias de seus componentes.
- Foram conferidos os destinos principais em todas as páginas: 45 páginas de produto verificadas, sem falhas nos links educativos esperados.

A verificação foi feita nos arquivos da branch `main`. Não confirma publicação no domínio, rastreamento ou indexação pelo Google. Nenhuma GitHub Action foi executada.

## 12. Auditoria SEO das páginas individuais de produto — 2 de dezembro de 2026

Revisão estática das 45 páginas de produto cadastradas no catálogo. Todas as páginas analisadas apresentaram JSON-LD Product e BreadcrumbList válidos, exatamente um H1 e imagens com atributo alt. Os metadados de título e canonical foram inspecionados durante o levantamento; esta rodada concentrou correções nas descrições e na consistência editorial.

### Correções realizadas
- Reescritas as meta descriptions dos produtos 2, 11, 15, 21, 26, 32 e 47 para melhorar clareza, especificidade e evitar informação promocional ou disponibilidade que pode mudar.
- Diferenciadas as descrições dos produtos 41 e 42, que antes compartilhavam o mesmo texto apesar de terem frases diferentes na peça.
- Atualizadas também as descrições do Product JSON-LD nos produtos 11, 21, 41 e 42, preservando dados de preço, SKU, marca, imagem e disponibilidade.
- As nove meta descriptions alteradas foram verificadas individualmente e ficaram entre 139 e 156 caracteres.
- Atualizado o `lastmod` no sitemap das nove páginas modificadas.

### Observações para próxima rodada
- Preço e disponibilidade no Product/Offer são dados sensíveis a mudanças de estoque e preço; precisam de sincronização com a fonte comercial para evitar divergência entre schema e página.
- Não foram adicionadas alegações de composição, desempenho, compatibilidade ou resistência sem documentação do fabricante.
- A revisão foi estática nos arquivos da branch `main`; não substitui validação do HTML publicado, teste de rich results ou confirmação de indexação no Google.
- Nenhuma GitHub Action foi executada.
