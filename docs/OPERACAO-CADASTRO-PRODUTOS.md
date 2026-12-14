# Cadastro e geração de páginas de produto

## Objetivo

O catálogo em data/produtos.json continua sendo a fonte dos dados comerciais. Para um produto novo, a página individual pode ser criada automaticamente a partir desse cadastro. As páginas que já existem continuam preservadas e não são regeneradas.

## Preparar o cadastro

- ID numérico exclusivo, nome, categoria, subcategoria e marca;
- preço de venda e descrição baseada nas informações reais do rótulo/fabricante;
- tamanho, cor ou apresentação, quando aplicável;
- caminho da foto principal em imagem e fotos adicionais em imagens, quando existirem;
- caminho exclusivo da página em pagina, por exemplo produtos/48-nome-do-produto.html;
- exigirControleEstoque: true para todo produto físico que não seja kit montado pela Luxuriosa.

Não invente dados ausentes. Produto físico recém-chegado deve permanecer esgotado: true até que custo, quantidade física e controle do estoque sejam registrados no 442. Kits montados pela Luxuriosa continuam na categoria Kits; kits prontos do fornecedor são SKUs físicos individuais em sua categoria própria.

## Gerar a página

Na pasta raiz do repositório, execute:

    node scripts/gerar-pagina-produto.mjs --id 48

Para conferir a saída sem gravar arquivo:

    node scripts/gerar-pagina-produto.mjs --id 48 --dry-run

O comando usa o ID para localizar o produto em data/produtos.json, valida os campos e os arquivos de imagem e cria a página com o layout compartilhado, SEO, dados estruturados, navegação, botão do carrinho e atendimento por WhatsApp.

Proteção: o gerador nunca sobrescreve uma página existente. Se o caminho informado já estiver ocupado, interrompe a operação. Páginas antigas e suas particularidades permanecem intactas.

## Conferência automática

A validação do site verifica IDs duplicados, campos comerciais obrigatórios, página individual existente, canonical correto, botão ligado ao mesmo ID, imagem principal existente, exigência do controle de estoque para produtos físicos e segurança do próprio gerador.

Inclua no mesmo commit o cadastro JSON, as fotos reais e a página recém-gerada. O deploy do site permanece automático após a integração na branch principal.

## Sincronização com o 442

O catálogo público também precisa ser sincronizado com o espelho operacional do 442 e publicado como ativo estático do Worker. A validação dinâmica de estoque dispensa a manutenção de listas fixas de IDs e o redeploy de Edge Functions para cada SKU novo, mas não elimina a publicação dos ativos estáticos do 442.
