# Padrão de imagens dos produtos — Luxuriosa

Este documento define a fonte única e as regras para manter sincronizadas as imagens do catálogo, da página de produto e das prévias de compartilhamento.

## Fonte de verdade

O arquivo `data/produtos.json` é a referência principal de cada produto:

- `imagem`: capa principal. Deve ser sempre a primeira foto exibida.
- `imagens`: lista ordenada de fotos do produto. Deve incluir a capa na primeira posição e, depois, as imagens adicionais.
- `pagina`: caminho da página de detalhe correspondente ao produto.

Não cadastrar uma foto nova somente no HTML ou somente no JSON. Atualizar as duas partes em conjunto.

## Página de produto

A página deve usar a mesma capa de `imagem` em `.product-detail-image img`.

Para cada item restante de `imagens`, criar uma miniatura dentro de `.product-image-gallery`:

- classe do botão: `.product-gallery-thumb`;
- caminho da foto em `data-image-src`;
- miniatura com largura e altura de 88 px;
- `object-fit: contain`;
- texto alternativo que identifique o produto e a imagem.

A imagem principal deve manter `width="720"`, `height="720"`, texto alternativo descritivo e `fetchpriority="high"`. O clique na miniatura deve atualizar a imagem principal.

## Prévia de WhatsApp e redes sociais

A capa compartilhada deve apontar para a mesma imagem de `data/produtos.json` e da página:

- `og:image`;
- `og:image:secure_url`;
- `twitter:image`.

As três URLs devem ser idênticas e apontar para a capa. Informar também `og:image:type`, `og:image:alt` e `twitter:image:alt`. Usar `twitter:card=summary_large_image`.

Codificar cada segmento do caminho da imagem para URLs com espaços ou caracteres acentuados e atualizar o parâmetro de versão quando a capa for alterada, para facilitar a renovação de cache.

## Dados estruturados

No JSON-LD `Product`, o campo `image` deve listar as mesmas imagens de `imagens`, na mesma ordem. A primeira imagem precisa ser a capa principal.

## Nomes e formatos de arquivo

Para novas imagens, preferir nomes em minúsculas, sem acentos nem espaços, com palavras separadas por hífen e sequência numérica, por exemplo:

`produto-123-nome-do-produto-01.webp`

Os nomes legados não devem ser renomeados isoladamente: primeiro é necessário atualizar todas as referências em `data/produtos.json`, páginas, metadados, dados estruturados e demais componentes. A conversão em lote de JPG/PNG para WebP também exige revisão das referências e validação visual.

## Checklist antes de publicar

1. `imagem` é a primeira entrada de `imagens`.
2. A capa do catálogo e a imagem principal da página são iguais.
3. Todas as imagens de `imagens` aparecem na galeria, na mesma ordem.
4. Cada miniatura abre a imagem correta.
5. OG, Twitter e JSON-LD usam a mesma capa e a mesma lista de imagens.
6. Todos os caminhos dos arquivos existem e os textos alternativos identificam o produto.
