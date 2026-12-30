/* =========================================================
   LUXURIOSA
   CATALOGO.JS
   Catálogo, filtros, produtos, modal e WhatsApp
   Integração com carrinho
   ========================================================= */

(function () {
  "use strict";


  /* =======================================================
     CONFIGURAÇÃO
     ======================================================= */

  var FALLBACK_WHATSAPP = "5514996355924";

  var CATEGORIAS = [
    "Todos",
    "Lingerie",
    "Géis, lubrificantes e estimulantes",
    "Vibradores e masturbadores",
    "Jogos eróticos",
    "Sado",
    "Perfumes e higiene íntima",
    "Óleos para massagem",
    "Kits",
    "Ofertas"
  ];

  /*
   * Curadoria da vitrine: alterna categorias e mantém acessórios de
   * descoberta entre os primeiros produtos, sem mexer no cadastro.
   */
  var ORDEM_VITRINE = [45, 7, 46, 17, 30, 10, 31, 47, 11, 1, 6, 22, 16, 4, 32, 12, 8, 23, 2, 19, 13, 33, 24, 3, 14, 18, 5, 34, 9, 15, 20, 35, 25, 36, 26, 37, 38, 39, 40, 41, 42, 43, 44, 21, 27];

  var GRUPOS_CATEGORIAS = {
    "Óleos para massagem": ["Óleos para massagem"],
    "Géis, lubrificantes e estimulantes": [
      "Géis e estimulantes íntimos",
      "Géis e lubrificantes íntimos",
      "Estimulantes",
      "Géis e cremes íntimos"
    ],
    "Vibradores e masturbadores": [
      "Vibradores",
      "Anéis penianos",
      "Plugs anais",
      "Próteses",
      "Masturbadores"
    ],
    "Jogos eróticos": [
      "Jogos eróticos"
    ],
    "Perfumes e higiene íntima": [
      "Perfumes sensuais",
      "Higiene íntima",
    ],
    "Sado": ["Sado"]
  };

  /* Filtros complementares, separados das categorias principais. */
  var FILTROS_CARACTERISTICAS_VIBRADORES = [
    { value: "Todos", label: "Todos" },
    { value: "golfinho", label: "Golfinho" },
    { value: "ponto-g", label: "Ponto G" },
    { value: "para-casal", label: "Para casal" },
    { value: "controle-por-aplicativo", label: "Por aplicativo" },
    { value: "baleia-para-casal", label: "Baleia para casal" },
    { value: "tipo-aneis-penianos", label: "Anéis penianos", tipoProduto: "Anéis penianos" },
    { value: "tipo-plugs-anais", label: "Plugs anais", tipoProduto: "Plugs anais" },
    { value: "tipo-proteses", label: "Próteses", tipoProduto: "Próteses" },
    { value: "tipo-masturbadores", label: "Masturbadores", tipoProduto: "Masturbadores" },
    { value: "estimulo-clitoriano", label: "Estimulação clitoriana" }
  ];

  var FILTROS_MODELOS_LINGERIE = [
    { value: "Todos", label: "Todos" },
    { value: "modelo-body", label: "Bodies", subcategorias: ["Body"] },
    { value: "modelo-conjunto", label: "Conjuntos", subcategorias: ["Conjunto", "Conjunto Cropped"] },
    { value: "modelo-calcinha", label: "Calcinhas", subcategorias: ["Calcinha"] }
  ];

  var FILTROS_CARACTERISTICAS_GELS = [
    { value: "Todos", label: "Todos" },
    { value: "gel-e-creme", label: "Géis e cremes" },
    { value: "lubrificante", label: "Lubrificantes" },
    { value: "sache-lubrificante", label: "Sachês" },
    { value: "estimulante", label: "Estimulantes" },
    { value: "dessensibilizante", label: "Dessensibilizantes" }
  ];

  function produtoCombinaOpcaoCaracteristica(produto, opcao) {
    if (!produto || !opcao) return false;

    if (opcao.tipoProduto) {
      return normalizarTexto(produto.tipoProduto || produto.categoria) === normalizarTexto(opcao.tipoProduto);
    }

    if (Array.isArray(opcao.subcategorias)) {
      return opcao.subcategorias.indexOf(produto.subcategoria) !== -1;
    }

    var tags = Array.isArray(produto.tags) ? produto.tags : [];
    return tags.indexOf(opcao.value) !== -1;
  }

  function produtoPertenceCategoria(produto, categoria) {
    // Itens sem estoque não devem aparecer em nenhuma vitrine pública.
    if (!produto || obterEstadoDisponibilidade(produto) === "esgotado") return false;
    if (produto.preVenda && config.preVendaVisivel !== true) return false;
    if (categoria === "Todos") return true;
    if (categoria === "Ofertas") {
      return produtoEmOferta(produto) || produto.categoria === "Ofertas";
    }
    var subcategorias = GRUPOS_CATEGORIAS[categoria];
    if (subcategorias) {
      return subcategorias.indexOf(produto.tipoProduto) !== -1 ||
        subcategorias.indexOf(produto.categoria) !== -1;
    }
    return produto.categoria === categoria || produto.tipoProduto === categoria;
  }

  var config = {
    whatsapp: FALLBACK_WHATSAPP,
    preVendaVisivel: false
  };

  var produtos = [];

  var filtroAtual = "Todos";
  var termoPesquisa = "";
  var ordenarAtual = "relevancia";
  var tamanhoAtual = "Todos";
  var filtrosCategoriaAbertos = false;
  var filtroCaracteristicaAtual = "Todos";
  var ORDEM_TAMANHOS = ["P", "M", "U", "G", "GG", "G1"];
  var elementoQueAbriuModal = null;


  /* =======================================================
     UTILITÁRIOS
     ======================================================= */

  function $(id) {
    return document.getElementById(id);
  }


  function criarElemento(tag, classe, texto) {
    var elemento = document.createElement(tag);

    if (classe) {
      elemento.className = classe;
    }

    if (
      texto !== undefined &&
      texto !== null
    ) {
      elemento.textContent = texto;
    }

    return elemento;
  }


  function formatarPreco(valor) {
    return Number(valor).toLocaleString(
      "pt-BR",
      {
        style: "currency",
        currency: "BRL"
      }
    );
  }


  function produtoEmOferta(produto) {
    return (
      typeof produto.precoAntigo === "number" &&
      typeof produto.preco === "number" &&
      produto.precoAntigo > produto.preco
    );
  }

  // Prioridade: esgotado > pré-venda > sob consulta > disponível.
  function obterEstadoDisponibilidade(produto) {
    if (!produto) return "disponivel";
    if (produto.esgotado === true) return "esgotado";
    if (produto.preVenda === true) return "pre-venda";
    if (produto.sobConsulta === true) return "sob-consulta";
    return "disponivel";
  }


  function numeroWhatsApp() {
    return String(
      config.whatsapp || FALLBACK_WHATSAPP
    ).replace(/\D/g, "");
  }


  function abrirWhatsApp(mensagem) {
    var numero = numeroWhatsApp();

    var texto =
      mensagem ||
      "Olá! Conheci a Luxuriosa pelo site e gostaria de saber mais.";

    var url =
      "https://api.whatsapp.com/send?phone=" +
      numero +
      "&text=" +
      encodeURIComponent(texto);

    if (window.LuxuriosaMedicao && typeof window.LuxuriosaMedicao.registrar === "function") {
      window.LuxuriosaMedicao.registrar("whatsapp_contact", { method: "whatsapp" });
    }

    window.open(
      url,
      "_blank",
      "noopener,noreferrer"
    );
  }


  function mensagemProduto(produto) {

    var mensagem =
      "Olá! Tenho interesse em: " +
      produto.nome;

    if (
      typeof produto.preco === "number"
    ) {
      mensagem +=
        " (" +
        formatarPreco(produto.preco) +
        ")";
    }

    return mensagem;
  }


  function mensagemConsulta(produto) {
    if (produto.preVenda) {
      return "Olá! Tenho interesse neste item da pré-venda Luxuriosa: " +
        produto.nome +
        ". Poderiam me informar as condições e a disponibilidade?";
    }

    return "Olá! Tenho interesse em " +
      produto.nome +
      ". Poderiam me informar a composição, o preço e a disponibilidade?";
  }


  /* =======================================================
     CARRINHO
     ======================================================= */

  function adicionarAoCarrinho(produto) {

    if (!produto || obterEstadoDisponibilidade(produto) !== "disponivel") {
      return;
    }

    var carrinho = window.LuxuriosaCarrinho;

    if (
      carrinho &&
      typeof carrinho.adicionar === "function"
    ) {
      carrinho.adicionar(produto, 1);
      return;
    }

    /*
     * Não desvia a compra para uma conversa isolada no WhatsApp.
     * Sem a API do carrinho, o fluxo de pedido não pode ser concluído
     * com segurança; o cliente recebe uma orientação explícita.
     */
    console.error("Luxuriosa: API do carrinho indisponível nesta página.");
    window.alert(
      "O carrinho não ficou disponível agora. Atualize a página e tente novamente. Nenhum pedido foi enviado."
    );
  }


  /* =======================================================
     IMAGEM
     ======================================================= */

  function preencherImagem(
    container,
    produto,
    permitirGaleria
  ) {
    if (!container) return;
    container.textContent = "";

    var imagens = [];
    if (Array.isArray(produto.imagens)) {
      imagens = produto.imagens.filter(function (caminho) {
        return typeof caminho === "string" && caminho.trim();
      });
    }
    if (produto.imagem && imagens.indexOf(produto.imagem) === -1) {
      imagens.unshift(produto.imagem);
    }
    if (!imagens.length && produto.imagem) imagens = [produto.imagem];

    if (!imagens.length) {
      container.appendChild(criarElemento("span", "image-fallback", obterSimboloProduto(produto)));
      return;
    }

    var imagemCard = !permitirGaleria &&
      typeof produto.imagemCard === "string" &&
      produto.imagemCard.trim();
    var caminhoPrincipal = imagemCard ? produto.imagemCard : imagens[0];
    var imagemPrincipal = criarElemento("img");
    imagemPrincipal.className = permitirGaleria
      ? "product-detail-main-image"
      : "product-card-main-image";
    imagemPrincipal.src = caminhoPrincipal;
    imagemPrincipal.alt = produto.nome || "Produto Luxuriosa";
    imagemPrincipal.loading = "lazy";
    imagemPrincipal.decoding = "async";

    if (!permitirGaleria) {
      /* Estes produtos têm fotos verticais ou muito aproximadas:
         mostrar a imagem inteira sem alterar o quadro quadrado do catálogo. */
      var fotoVerticalSemCorte = [62, 63, 64, 65, 66, 67, 68].indexOf(Number(produto.id)) !== -1;
      if (fotoVerticalSemCorte) {
        container.classList.add("product-img--reduced-zoom");
        container.style.setProperty(
          "--product-img-backdrop",
          'url("' + imagemPrincipal.src + '")'
        );
      }

      imagemPrincipal.style.width = "100%";
      imagemPrincipal.style.maxWidth = "100%";
      imagemPrincipal.style.height = "100%";
      /*
       * Lingeries 41–44 usam fotos fechadas no quadril/traseiro:
       * mantêm o enquadramento em zoom. Nas demais lingeries,
       * a imagem inteira deve aparecer, sem cortes ou distorção.
       * Os três itens verticais também exibem a foto inteira,
       * sobre um fundo preenchido pela própria imagem suavizada.
       */
      var produtoEhLingerie = produto.categoria === "Lingerie" ||
        produto.tipoProduto === "Lingerie";
      var lingerieComFotoFechada = produtoEhLingerie &&
        [41, 42, 43, 44, 55].indexOf(Number(produto.id)) !== -1;

      imagemPrincipal.style.objectFit =
        fotoVerticalSemCorte || (produtoEhLingerie && !lingerieComFotoFechada)
          ? "contain"
          : "cover";
      imagemPrincipal.style.objectPosition = "center center";
      container.appendChild(imagemPrincipal);
      imagemPrincipal.onerror = function () {
        this.style.display = "none";
        if (!container.querySelector(".image-fallback")) {
          container.appendChild(criarElemento("span", "image-fallback", obterSimboloProduto(produto)));
        }
      };
      return;
    }

    /*
     * No modal, a imagem principal tem seu próprio quadro.
     * A galeria fica fora dele para não disputar altura com fotos verticais.
     */
    var quadroImagem = criarElemento("div", "product-detail-image-frame");
    quadroImagem.appendChild(imagemPrincipal);
    container.appendChild(quadroImagem);

    imagemPrincipal.onerror = function () {
      this.style.display = "none";
      if (!quadroImagem.querySelector(".image-fallback")) {
        quadroImagem.appendChild(criarElemento("span", "image-fallback", obterSimboloProduto(produto)));
      }
    };

    if (imagens.length < 2) return;

    var miniaturas = criarElemento("div", "product-gallery-thumbnails");
    imagens.forEach(function (caminho, indice) {
      var botaoMiniatura = criarElemento("button", "product-gallery-thumb");
      botaoMiniatura.type = "button";
      botaoMiniatura.setAttribute(
        "aria-label",
        "Ver imagem " + (indice + 1) + " de " + (produto.nome || "produto")
      );
      botaoMiniatura.setAttribute("aria-pressed", indice === 0 ? "true" : "false");

      var miniatura = criarElemento("img");
      miniatura.src = caminho;
      miniatura.alt = "";
      miniatura.loading = "eager";
      miniatura.decoding = "async";
      botaoMiniatura.appendChild(miniatura);

      miniatura.onerror = function () {
        botaoMiniatura.remove();
      };

      botaoMiniatura.addEventListener("click", function (evento) {
        evento.stopPropagation();
        imagemPrincipal.src = caminho;
        imagemPrincipal.alt = (produto.nome || "Produto Luxuriosa") +
          " — imagem " + (indice + 1);

        Array.prototype.forEach.call(
          miniaturas.querySelectorAll("button"),
          function (outroBotao) {
            outroBotao.setAttribute("aria-pressed", "false");
          }
        );
        botaoMiniatura.setAttribute("aria-pressed", "true");
      });

      miniaturas.appendChild(botaoMiniatura);
    });
    container.appendChild(miniaturas);
  }

  function obterSimboloProduto(
    produto
  ) {
    var categoria = produto.tipoProduto || produto.categoria || "";

    if (categoria === "Kits") {
      return "✦";
    }

    if (categoria === "Lingerie") {
      return "♛";
    }

    if (categoria && categoria !== "Ofertas") {
      return "♡";
    }

    return "L";
  }


  /* =======================================================
     PREÇO
     ======================================================= */

  function preencherPreco(
    container,
    produto
  ) {

    if (!container) {
      return;
    }

    container.textContent = "";


    if (
      typeof produto.preco ===
      "number"
    ) {

      var precoAtual = criarElemento(
        "span",
        "price-current",
        formatarPreco(produto.preco)
      );

      container.appendChild(precoAtual);


      if (
        produtoEmOferta(
          produto
        )
      ) {

        var antigo =
          criarElemento(
            "s",
            null,
            formatarPreco(
              produto.precoAntigo
            )
          );


        container.appendChild(
          antigo
        );

      }


      return;
    }


    container.textContent = produto.preVenda
      ? "Disponibilidade sob consulta"
      : "Consulte valores";
  }


  /* =======================================================
     FILTRAGEM
     ======================================================= */

  function normalizarTexto(valor) {
    return String(valor || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR")
      .trim();
  }

  function produtoEhLingerie(produto) {
    return produto && (
      produto.categoria === "Lingerie" ||
      produto.tipoProduto === "Lingerie"
    );
  }

  function obterTamanhosProduto(produto) {
    if (!produto || !produto.tamanhos) return [];

    var valores = Array.isArray(produto.tamanhos)
      ? produto.tamanhos
      : String(produto.tamanhos).split(/[,;/|]+/);

    return valores.map(function (valor) {
      return String(valor || "").trim().toUpperCase();
    }).filter(function (valor, indice, lista) {
      return ORDEM_TAMANHOS.indexOf(valor) !== -1 && lista.indexOf(valor) === indice;
    });
  }

  function produtoCombinaTamanho(produto, tamanho) {
    if (!tamanho || tamanho === "Todos") return true;
    if (!produtoEhLingerie(produto)) return false;

    var tamanhosProduto = obterTamanhosProduto(produto);
    if (tamanhosProduto.indexOf(tamanho) !== -1) return true;

    /*
     * U é tamanho único e, conforme a modelagem da Luxuriosa,
     * veste do P ao G. Por isso entra nesses três filtros.
     */
    return tamanhosProduto.indexOf("U") !== -1 &&
      ["P", "M", "G"].indexOf(tamanho) !== -1;
  }

  function produtoCombinaPesquisa(produto, termo) {
    if (!termo) return true;
    var campos = [
      produto.nome,
      produto.tipoProduto,
      produto.categoria,
      produto.descricao,
      produto.marca,
      produto.subtitulo,
      Array.isArray(produto.tags) ? produto.tags.join(" ") : ""
    ];
    var texto = normalizarTexto(campos.filter(Boolean).join(" "));
    return termo.split(/\s+/).every(function (palavra) {
      return texto.indexOf(palavra) !== -1;
    });
  }

  function produtoCombinaCaracteristica(produto) {
    if (filtroCaracteristicaAtual === "Todos") return true;
    var opcoes = filtroAtual === "Lingerie"
      ? FILTROS_MODELOS_LINGERIE
      : filtroAtual === "Géis, lubrificantes e estimulantes"
        ? FILTROS_CARACTERISTICAS_GELS
        : FILTROS_CARACTERISTICAS_VIBRADORES;
    var opcao = opcoes.find(function (item) {
      return item.value === filtroCaracteristicaAtual;
    });
    return opcao ? produtoCombinaOpcaoCaracteristica(produto, opcao) : true;
  }

  function obterProdutosFiltrados() {

    var lista =
      produtos.filter(
        function (produto) {

          return produtoPertenceCategoria(produto, filtroAtual) &&
            produtoCombinaCaracteristica(produto) &&
            produtoCombinaPesquisa(produto, termoPesquisa) &&
            produtoCombinaTamanho(produto, tamanhoAtual);
        }
      );


    /*
     * "Mais relevantes" preserva a curadoria atual:
     * destaques primeiro e, depois, a ordem do catálogo.
     * Os modos de preço mantêm a ordem original em caso de empate
     * e deixam itens sem preço ao final.
     */
    var itensOrdenados = lista.map(function (produto, indice) {
      return { produto: produto, indice: indice };
    });

    itensOrdenados.sort(function (a, b) {
      if (ordenarAtual === "alfabetica") {
        var nomeA = normalizarTexto(a.produto.nome);
        var nomeB = normalizarTexto(b.produto.nome);
        var comparacaoNome = nomeA.localeCompare(nomeB, "pt-BR");
        if (comparacaoNome) return comparacaoNome;
      }

      if (ordenarAtual === "categoria") {
        var categoriaA = normalizarTexto(a.produto.categoria || a.produto.tipoProduto);
        var categoriaB = normalizarTexto(b.produto.categoria || b.produto.tipoProduto);
        var comparacaoCategoria = categoriaA.localeCompare(categoriaB, "pt-BR");
        if (comparacaoCategoria) return comparacaoCategoria;

        var nomeCategoriaA = normalizarTexto(a.produto.nome);
        var nomeCategoriaB = normalizarTexto(b.produto.nome);
        var comparacaoNomeCategoria = nomeCategoriaA.localeCompare(nomeCategoriaB, "pt-BR");
        if (comparacaoNomeCategoria) return comparacaoNomeCategoria;
      }

      if (ordenarAtual === "menor-preco" || ordenarAtual === "maior-preco") {
        var precoA = typeof a.produto.preco === "number" ? a.produto.preco : null;
        var precoB = typeof b.produto.preco === "number" ? b.produto.preco : null;

        if (precoA === null && precoB !== null) return 1;
        if (precoB === null && precoA !== null) return -1;
        if (precoA !== null && precoB !== null && precoA !== precoB) {
          return ordenarAtual === "menor-preco" ? precoA - precoB : precoB - precoA;
        }
      }

      /* Empates e modo padrão respeitam a curadoria manual da vitrine. */
      var ordemA = ORDEM_VITRINE.indexOf(Number(a.produto.id));
      var ordemB = ORDEM_VITRINE.indexOf(Number(b.produto.id));
      if (ordemA === -1) ordemA = ORDEM_VITRINE.length + a.indice;
      if (ordemB === -1) ordemB = ORDEM_VITRINE.length + b.indice;
      return ordemA - ordemB || a.indice - b.indice;
    });

    return itensOrdenados.map(function (item) {
      return item.produto;
    });
  }


  /* =======================================================
     FILTROS
     ======================================================= */

  function atualizarFiltroTamanho() {
    var linha = $("catalogSizeFilterWrap");
    var seletor = $("catalogSizeFilter");
    if (!linha || !seletor) return;

    var caminho = window.location.pathname.replace(/\/+$/, "") || "/";
    var paginaLingerie = caminho === "/catalogo/lingerie";
    var filtroDeLingerie = paginaLingerie || filtroAtual === "Lingerie";

    linha.hidden = !filtroDeLingerie;
    if (!filtroDeLingerie) {
      tamanhoAtual = "Todos";
      seletor.value = "Todos";
      return;
    }

    var tamanhosDisponiveis = [];
    produtos.filter(produtoEhLingerie).forEach(function (produto) {
      obterTamanhosProduto(produto).forEach(function (tamanho) {
        if (tamanhosDisponiveis.indexOf(tamanho) === -1) {
          tamanhosDisponiveis.push(tamanho);
        }
      });
    });

    tamanhosDisponiveis.sort(function (a, b) {
      return ORDEM_TAMANHOS.indexOf(a) - ORDEM_TAMANHOS.indexOf(b);
    });

    var opcoesValidas = ["Todos"].concat(tamanhosDisponiveis);
    if (opcoesValidas.indexOf(tamanhoAtual) === -1) {
      tamanhoAtual = "Todos";
    }

    seletor.textContent = "";
    [
      { value: "Todos", label: "Todos os tamanhos" }
    ].concat(tamanhosDisponiveis.map(function (tamanho) {
      return { value: tamanho, label: tamanho };
    })).forEach(function (opcao) {
      var elemento = document.createElement("option");
      elemento.value = opcao.value;
      elemento.textContent = opcao.label;
      seletor.appendChild(elemento);
    });

    seletor.value = tamanhoAtual;
  }

  function configurarFiltroTamanho() {
    var seletor = $("catalogSizeFilter");
    if (!seletor) return;

    seletor.addEventListener("change", function () {
      tamanhoAtual = seletor.value || "Todos";
      renderizarProdutos();
    });
  }

  function renderizarFiltrosCaracteristicas() {
    var linha = $("catalogAttributeFilters");
    var container = $("catalogAttributeChips");
    if (!linha || !container) return;

    var ehLingerie = filtroAtual === "Lingerie";
    var ehVibrador = filtroAtual === "Vibradores e masturbadores";
    var ehGels = filtroAtual === "Géis, lubrificantes e estimulantes";
    if (!ehLingerie && !ehVibrador && !ehGels) {
      linha.hidden = true;
      container.textContent = "";
      filtroCaracteristicaAtual = "Todos";
      return;
    }

    var configuracao = ehLingerie
      ? {
          opcoes: FILTROS_MODELOS_LINGERIE,
          titulo: "Filtrar por modelo",
          ariaLabel: "Modelos de lingerie"
        }
      : ehGels
        ? {
            opcoes: FILTROS_CARACTERISTICAS_GELS,
            titulo: "Filtrar por tipo",
            ariaLabel: "Tipos de géis e estimulantes"
          }
        : {
            opcoes: FILTROS_CARACTERISTICAS_VIBRADORES,
            titulo: "Filtrar por tipo ou característica",
            ariaLabel: "Tipos e características dos produtos"
          };

    var titulo = linha.querySelector(".catalog-attribute-filter-copy strong");
    if (titulo) titulo.textContent = configuracao.titulo;
    container.setAttribute("aria-label", configuracao.ariaLabel);

    var produtosDaCategoria = produtos.filter(function (produto) {
      return produtoPertenceCategoria(produto, filtroAtual);
    });
    var opcoes = configuracao.opcoes.filter(function (opcao) {
      return opcao.value === "Todos" || produtosDaCategoria.some(function (produto) {
        return produtoCombinaOpcaoCaracteristica(produto, opcao);
      });
    });

    if (!opcoes.some(function (opcao) { return opcao.value === filtroCaracteristicaAtual; })) {
      filtroCaracteristicaAtual = "Todos";
    }

    linha.hidden = false;
    container.textContent = "";

    opcoes.forEach(function (opcao) {
      var ativo = opcao.value === filtroCaracteristicaAtual;
      var botao = criarElemento("button", "chip" + (ativo ? " active" : ""), opcao.label);
      botao.type = "button";
      botao.setAttribute("data-caracteristica", opcao.value);
      botao.setAttribute("aria-pressed", ativo ? "true" : "false");
      botao.setAttribute("aria-controls", "grid");
      botao.addEventListener("click", function () {
        filtroCaracteristicaAtual = opcao.value;
        renderizarFiltrosCaracteristicas();
        renderizarProdutos();
        var atual = $("catalogAttributeChips");
        var selecionado = atual && atual.querySelector('[data-caracteristica="' + opcao.value + '"]');
        if (selecionado) selecionado.focus();
      });
      container.appendChild(botao);
    });
  }

  function categoriaTemProdutos(categoria) {
    return produtos.some(function (produto) {
      return produtoPertenceCategoria(produto, categoria);
    });
  }

  function obterCategoriasDisponiveis() {
    return CATEGORIAS.filter(function (categoria) {
      return categoria === "Todos" || categoriaTemProdutos(categoria);
    });
  }

  function atualizarCategoriasVisiveis() {
    document.querySelectorAll(".categories [data-filtro]").forEach(function (botao) {
      var categoria = botao.getAttribute("data-filtro");
      botao.style.display = categoriaTemProdutos(categoria) ? "" : "none";
    });
  }

  function atualizarControleFiltrosCategoria() {
    var botao = $("catalogFilterToggle");
    var rotulo = $("catalogFilterToggleLabel");
    var container = $("chips");
    if (!botao || !container) return;
    container.classList.toggle("is-open", filtrosCategoriaAbertos);
    botao.setAttribute("aria-expanded", filtrosCategoriaAbertos ? "true" : "false");
    var marca = botao.querySelector(".catalog-filter-toggle-mark");
    if (marca) marca.textContent = filtrosCategoriaAbertos ? "−" : "＋";
    if (rotulo) rotulo.textContent = "Categorias: " + (filtroAtual === "Todos" ? "Todas" : filtroAtual);
  }

  function configurarControleFiltrosCategoria() {
    var botao = $("catalogFilterToggle");
    if (!botao) return;
    botao.addEventListener("click", function () {
      filtrosCategoriaAbertos = !filtrosCategoriaAbertos;
      atualizarControleFiltrosCategoria();
    });
  }

  function renderizarFiltros() {

    var container =
      $("chips");


    if (!container) {
      return;
    }


    container.textContent =
      "";

    atualizarControleFiltrosCategoria();


    obterCategoriasDisponiveis().forEach(
      function (categoria) {

        var botao =
          criarElemento(
            "button",
            "chip" +
              (
                categoria ===
                filtroAtual
                  ? " active"
                  : ""
              ),
            categoria
          );


        botao.type =
          "button";
        botao.setAttribute("data-categoria", categoria);
        botao.setAttribute("aria-pressed", categoria === filtroAtual ? "true" : "false");
        botao.setAttribute("aria-controls", "grid");


        botao.addEventListener(
          "click",
          function () {

            filtroAtual =
              categoria;
            filtrosCategoriaAbertos = false;

            renderizarFiltros();

            renderizarProdutos();

            /* Recriar os filtros não deve perder o foco do teclado. */
            var filtrosAtualizados = $("chips");
            if (filtrosCategoriaAbertos && filtrosAtualizados) {
              var botoes = filtrosAtualizados.querySelectorAll("button[data-categoria]");
              for (var i = 0; i < botoes.length; i++) {
                if (botoes[i].getAttribute("data-categoria") === categoria) {
                  botoes[i].focus();
                  break;
                }
              }
            }
          }
        );


        container.appendChild(
          botao
        );
      }
    );
  }


  /* =======================================================
     BADGES
     ======================================================= */

  function criarBadges(produto, imagemContainer) {
    var badges = criarElemento("div", "badges");
    var estadoDisponibilidade = obterEstadoDisponibilidade(produto);
    var pertenceAoLoteDeNovidades = Number(produto.id) >= 48 && Number(produto.id) <= 68;

    if (estadoDisponibilidade === "esgotado") {
      badges.appendChild(criarElemento("span", "badge sold", "Esgotado"));
    } else if (estadoDisponibilidade === "pre-venda") {
      badges.appendChild(criarElemento("span", "badge pre-sale", "Pré-venda"));
    } else if (estadoDisponibilidade === "sob-consulta") {
      badges.appendChild(criarElemento("span", "badge inquiry", "Sob consulta"));
    } else if (produto.novo && !pertenceAoLoteDeNovidades) {
      badges.appendChild(criarElemento("span", "badge", "Novo"));
    }

    /* O lote recém-cadastrado mantém a etiqueta de novidade mesmo
       quando também precisa exibir um status de disponibilidade. */
    if (pertenceAoLoteDeNovidades) {
      badges.appendChild(criarElemento("span", "badge badge-new-arrival", "Novidade"));
    }

    if (estadoDisponibilidade === "disponivel" && produtoEmOferta(produto)) {
      badges.appendChild(criarElemento("span", "badge", "Oferta"));
    }

    if (badges.children.length) imagemContainer.appendChild(badges);
  }

  /* =======================================================
     CARD DO PRODUTO
     ======================================================= */

  function criarCardProduto(
    produto
  ) {

    var urlDetalhesProduto = null;
    if (produto.pagina) {
      try {
        urlDetalhesProduto = new URL(produto.pagina, document.baseURI).href;
      } catch (erro) {
        urlDetalhesProduto = null;
      }
    }

    var estadoDisponibilidade = obterEstadoDisponibilidade(produto);
    var classeEstadoDisponibilidade = estadoDisponibilidade === "esgotado"
      ? " out"
      : estadoDisponibilidade === "pre-venda"
        ? " product-pre-venda"
        : estadoDisponibilidade === "sob-consulta"
          ? " product-sob-consulta"
          : "";

    var card = criarElemento("article", "product" + classeEstadoDisponibilidade);
    card.dataset.availabilityState = estadoDisponibilidade;


    card.tabIndex =
      0;


    /* O card inteiro navega para a página individual; controles internos preservam suas ações. */


    card.setAttribute(
      "aria-label",
      "Ver detalhes de " +
      (
        produto.nome ||
        "produto Luxuriosa"
      )
    );


    /* =====================================================
       IMAGEM
       ===================================================== */

    /* Todas as categorias usam a mesma moldura quadrada.
       O enquadramento diferente da lingerie é aplicado somente à foto. */
    var imagem = criarElemento("div", "product-img");


    preencherImagem(
      imagem,
      produto
    );


    criarBadges(
      produto,
      imagem
    );

    /*
     * A foto principal leva à mesma página do link "Mais detalhes".
     * O restante do card continua abrindo o modal como antes.
     */
    var imagemParaExibir = imagem;
    if (produto.pagina) {
      var linkImagem = criarElemento(
        "a",
        "product-image-link"
      );
      linkImagem.href = urlDetalhesProduto;
      linkImagem.setAttribute("aria-label", "Ver detalhes de " + (produto.nome || "produto"));
      linkImagem.addEventListener("click", function (evento) {
        evento.stopPropagation();
      });
      linkImagem.appendChild(imagem);
      imagemParaExibir = linkImagem;
    }


    /* =====================================================
       CORPO
       ===================================================== */

    var corpo =
      criarElemento(
        "div",
        "product-body"
      );


    /* CATEGORIA */

    corpo.appendChild(
      criarElemento(
        "span",
        "tag",
        produto.categoria ||
        "Produto"
      )
    );


    /* NOME */

    corpo.appendChild(
      criarElemento(
        "h3",
        null,
        produto.nome ||
        "Produto Luxuriosa"
      )
    );

    /* Tamanho visível no card: ajuda a pessoa a decidir sem abrir cada peça. */
    if (produtoEhLingerie(produto)) {
      var tamanhosCard = obterTamanhosProduto(produto);
      if (tamanhosCard.length) {
        var textoTamanhoCard = tamanhosCard.indexOf("U") !== -1
          ? "Tamanho único (U) · veste do P ao G"
          : "Tamanho " + tamanhosCard.join(", ");
        corpo.appendChild(
          criarElemento("p", "product-size-info", textoTamanhoCard)
        );
      }
    }

    if (String(produto.id) === "11") {
      corpo.appendChild(
        criarElemento(
          "p",
          "product-progressive-offer",
          "2 por R$ 12,50 cada · 3+ por R$ 9,90"
        )
      );
    }

    if (produto.pagina) {
      var linkDetalhes = criarElemento("a", "btn ghost small product-detail-link", "Mais detalhes");
      linkDetalhes.href = urlDetalhesProduto;
      linkDetalhes.setAttribute("aria-label", "Ver detalhes de " + (produto.nome || "produto"));
      linkDetalhes.addEventListener("click", function (evento) {
        evento.stopPropagation();
      });
      corpo.appendChild(linkDetalhes);
    }


    /* PREÇO */

    var preco =
      criarElemento(
        "div",
        "price"
      );


    preencherPreco(
      preco,
      produto
    );


    /* A linha de compra mantém preço e ação visualmente juntos. */
    var linhaCompra = criarElemento("div", "product-purchase-row");
    linhaCompra.appendChild(preco);


    /* =====================================================
       BOTÃO
       ===================================================== */

    var podeAdicionarAoCarrinho = estadoDisponibilidade === "disponivel";
    var textoBotao = estadoDisponibilidade === "esgotado"
      ? "Avise-me quando voltar"
      : estadoDisponibilidade === "pre-venda"
        ? "Consultar disponibilidade"
        : estadoDisponibilidade === "sob-consulta"
          ? "Consultar no WhatsApp"
          : "Adicionar ao carrinho";

    var classeBotao = "btn ghost small";
    if (podeAdicionarAoCarrinho) {
      classeBotao += " product-cart-button";
    } else {
      classeBotao += " product-state-button product-state-button--" + estadoDisponibilidade;
    }

    var botao = criarElemento(
      "button",
      classeBotao,
      podeAdicionarAoCarrinho ? "" : textoBotao
    );
    botao.type = "button";

    if (podeAdicionarAoCarrinho) {
      var iconeCarrinho = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      iconeCarrinho.setAttribute("viewBox", "0 0 24 24");
      iconeCarrinho.setAttribute("width", "22");
      iconeCarrinho.setAttribute("height", "22");
      iconeCarrinho.setAttribute("aria-hidden", "true");
      iconeCarrinho.setAttribute("focusable", "false");
      iconeCarrinho.setAttribute("fill", "none");
      iconeCarrinho.setAttribute("stroke", "currentColor");
      iconeCarrinho.setAttribute("stroke-width", "1.7");
      iconeCarrinho.setAttribute("stroke-linecap", "round");
      iconeCarrinho.setAttribute("stroke-linejoin", "round");

      [
        { tag: "circle", attrs: { cx: "9", cy: "21", r: "1" } },
        { tag: "circle", attrs: { cx: "20", cy: "21", r: "1" } },
        { tag: "path", attrs: { d: "M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" } }
      ].forEach(function (item) {
        var forma = document.createElementNS("http://www.w3.org/2000/svg", item.tag);
        Object.keys(item.attrs).forEach(function (chave) {
          forma.setAttribute(chave, item.attrs[chave]);
        });
        iconeCarrinho.appendChild(forma);
      });

      botao.appendChild(iconeCarrinho);
      botao.appendChild(criarElemento("span", "product-cart-label", "Adicionar"));
    }

    var rotuloAcessivelBotao = estadoDisponibilidade === "esgotado"
      ? "Avise-me quando voltar: " + produto.nome
      : estadoDisponibilidade === "pre-venda"
        ? "Consultar disponibilidade de " + produto.nome
        : estadoDisponibilidade === "sob-consulta"
          ? "Consultar no WhatsApp sobre " + produto.nome
          : "Adicionar " + produto.nome + " ao carrinho";
    botao.setAttribute("aria-label", rotuloAcessivelBotao);
    botao.title = rotuloAcessivelBotao;

    botao.addEventListener(
      "click",
      function (evento) {

        evento.stopPropagation();


        /*
         * Produto esgotado:
         * continua usando WhatsApp
         * para aviso de reposição.
         */

        if (estadoDisponibilidade === "esgotado") {

          abrirWhatsApp(
            "Olá! Quero ser avisada quando voltar: " +
            produto.nome
          );

          return;
        }


        if (estadoDisponibilidade === "sob-consulta" || estadoDisponibilidade === "pre-venda") {
          abrirWhatsApp(mensagemConsulta(produto));
          return;
        }


        /*
         * Produto disponível:
         * adiciona ao carrinho.
         */

        adicionarAoCarrinho(
          produto
        );
      }
    );


    linhaCompra.appendChild(botao);
    corpo.appendChild(linhaCompra);


    /* =====================================================
       MONTA CARD
       ===================================================== */

    card.appendChild(
      imagemParaExibir
    );

    card.appendChild(
      corpo
    );


    /* =====================================================
       NAVEGAÇÃO UNIFICADA DO CARD
       ===================================================== */

    function abrirPaginaDetalhes() {
      if (!urlDetalhesProduto) return;
      window.location.assign(urlDetalhesProduto);
    }

    card.addEventListener(
      "click",
      abrirPaginaDetalhes
    );


    card.addEventListener(
      "keydown",
      function (evento) {

        if (evento.target !== card) {
          return;
        }

        if (
          evento.key ===
            "Enter" ||
          evento.key ===
            " "
        ) {

          evento.preventDefault();

          abrirPaginaDetalhes();
        }
      }
    );


    return card;
  }


  /* =======================================================
     RENDERIZAÇÃO DO CATÁLOGO
     ======================================================= */

  function renderizarColecao(idGrid, propriedade) {

    var grid = $(idGrid);

    if (!grid) {
      return;
    }

    grid.textContent = "";

    var lista = produtos.filter(function (produto) {
      return produto[propriedade] === true &&
        obterEstadoDisponibilidade(produto) !== "esgotado";
    });

    if (!lista.length) {
      var mensagemVazia = propriedade === "preVenda"
        ? "Estamos preparando novidades especiais para a pré-venda."
        : propriedade === "destaque"
          ? "Estamos preparando nossa seleção especial."
          : "Nossa seleção de mais vendidos será atualizada em breve.";
      var vazio = criarElemento("div", "empty", mensagemVazia);

      grid.appendChild(vazio);
      return;
    }

    lista.forEach(function (produto) {
      grid.appendChild(criarCardProduto(produto));
    });
  }

  function renderizarColecaoPorIds(idGrid, ids) {
    var grid = $(idGrid);

    if (!grid) {
      return;
    }

    grid.textContent = "";

    var lista = (Array.isArray(ids) ? ids : []).map(function (id) {
      return produtos.find(function (produto) {
        return String(produto.id) === String(id);
      });
    }).filter(Boolean).filter(function (produto) {
      return obterEstadoDisponibilidade(produto) !== "esgotado";
    });

    if (!lista.length) {
      grid.appendChild(criarElemento("div", "empty", "Estamos preparando nossa seleção de kits especiais."));
      return;
    }

    lista.forEach(function (produto) {
      grid.appendChild(criarCardProduto(produto));
    });
  }

  function renderizarProdutos() {

    var grid =
      $("grid");


    if (!grid) {
      return;
    }

    atualizarFiltroTamanho();
    renderizarFiltrosCaracteristicas();

    grid.textContent =
      "";


    var lista =
      obterProdutosFiltrados();

    var statusCatalogo = $("catalogoStatus");
    if (statusCatalogo) {
      statusCatalogo.textContent = lista.length
        ? lista.length + (lista.length === 1 ? " produto encontrado." : " produtos encontrados.") +
          (termoPesquisa ? " Pesquisa: " + termoPesquisa + "." : "")
        : (termoPesquisa
          ? "Nenhum produto encontrado para \"" + termoPesquisa + "\"."
          : "Nenhum produto encontrado.");
    }
    atualizarControlesPesquisa();


    /* =====================================================
       NENHUM PRODUTO
       ===================================================== */

    if (
      !lista.length
    ) {

      var vazio =
        criarElemento(
          "div",
          "empty"
        );


      var mensagem = termoPesquisa
        ? "Tente outro termo ou limpe a pesquisa para ver todos os produtos."
        : produtos.length
          ? "Nenhum produto nesta categoria por enquanto."
          : "Catálogo em montagem.";


      vazio.appendChild(
        document.createTextNode(
          mensagem + " "
        )
      );


      vazio.appendChild(
        document.createElement(
          "br"
        )
      );


      var botao =
        criarElemento(
          "button",
          "btn ghost small",
          "Perguntar no WhatsApp"
        );


      botao.type =
        "button";


      botao.addEventListener(
        "click",
        function () {
          abrirWhatsApp();
        }
      );


      vazio.appendChild(
        botao
      );


      grid.appendChild(
        vazio
      );


      return;
    }


    /* =====================================================
       PRODUTOS
       ===================================================== */

    lista.forEach(
      function (produto) {

        grid.appendChild(
          criarCardProduto(
            produto
          )
        );
      }
    );
  }


  /* =======================================================
     MODAL
     ======================================================= */

  function abrirModalProduto(
    produto
  ) {

    var modal =
      $("modal");


    if (!modal) {
      return;
    }

    /* Mede interesse sem enviar ID, nome, imagem ou categoria do produto ao Google. */
    if (window.LuxuriosaMedicao && typeof window.LuxuriosaMedicao.registrar === "function") {
      window.LuxuriosaMedicao.registrar("product_detail_view");
    }

    if (window.LuxuriosaInteligencia && typeof window.LuxuriosaInteligencia.registrarEvento === "function") {
      window.LuxuriosaInteligencia.registrarEvento("product_view", { product_id: produto.id });
    }

    /* =====================================================
       IMAGEM
       ===================================================== */

    preencherImagem(
      $("mImg"),
      produto,
      true
    );


    /* =====================================================
       INFORMAÇÕES
       ===================================================== */

    var categoria =
      $("mCat");

    if (categoria) {

      categoria.textContent =
        produto.subcategoria ||
        produto.categoria ||
        "Produto";
    }


    var nome =
      $("mNome");

    if (nome) {

      nome.textContent =
        produto.nome ||
        "Produto Luxuriosa";
    }


    preencherPreco(
      $("mPreco"),
      produto
    );


    var descricao =
      $("mDesc");

    if (descricao) {

      descricao.textContent = "";
      descricao.style.whiteSpace = "normal";

      // Renderiza **negrito** e quebras de linha sem interpretar HTML.
      // Limita sequências de linhas vazias a um único espaço entre parágrafos.
      String(produto.descricao || "").replace(/\n{3,}/g, "\n\n").split("\n").forEach(function (linha, indiceLinha) {
        if (indiceLinha > 0) {
          descricao.appendChild(document.createElement("br"));
        }

        if (linha === "") return;

        linha.split("**").forEach(function (parte, indiceParte) {
          if (!parte) return;
          if (indiceParte % 2 === 1) {
            var forte = document.createElement("strong");
            forte.textContent = parte;
            descricao.appendChild(forte);
          } else {
            descricao.appendChild(document.createTextNode(parte));
          }
        });
      });
    }


    var tamanhos =
      $("mSizes");


    if (tamanhos) {
      tamanhos.hidden = produto.preVenda === true;

      if (produto.preVenda) {
        tamanhos.textContent = "";
        tamanhos.style.whiteSpace = "";
        tamanhos.style.textAlign = "";
      } else if (Array.isArray(produto.itens) && produto.itens.length) {

        tamanhos.textContent =
          "Itens incluídos:\n" +
          produto.itens.map(function (item) {
            return "• " + item;
          }).join("\n");

        tamanhos.style.whiteSpace = "pre-line";
        tamanhos.style.textAlign = "left";

      } else if (produto.tamanhos) {

        tamanhos.textContent =
          "Tamanhos/opções: " +
          produto.tamanhos;

        tamanhos.style.whiteSpace = "";
        tamanhos.style.textAlign = "";

      } else {

        tamanhos.textContent = "";
        tamanhos.style.whiteSpace = "";
        tamanhos.style.textAlign = "";
      }
    }


    /* =====================================================
       BOTÃO DO MODAL
       ===================================================== */

    var botao =
      $("mBtn");


    if (botao) {

      botao.textContent =
        produto.esgotado
          ? "Avise-me quando voltar"
          : produto.preVenda
            ? "Consultar disponibilidade"
            : produto.sobConsulta
              ? "Consultar no WhatsApp"
              : "Adicionar ao carrinho";


      botao.onclick =
        function () {

          if (
            produto.esgotado
          ) {

            abrirWhatsApp(
              "Olá! Quero ser avisada quando voltar: " +
              produto.nome
            );

            return;
          }

          if (produto.sobConsulta || produto.preVenda) {
            fecharModal();
            abrirWhatsApp(mensagemConsulta(produto));
            return;
          }


          /*
           * Fecha o modal antes de
           * abrir o carrinho.
           */

          fecharModal();


          adicionarAoCarrinho(
            produto
          );
        };
    }


    /* =====================================================
       ABRE MODAL
       ===================================================== */

    modal.classList.add(
      "open"
    );


    modal.setAttribute(
      "aria-hidden",
      "false"
    );


    document.body.classList.add(
      "modal-open"
    );

    /* Leva o teclado para dentro do modal ao abrir. */
    var botaoFechar = $("mClose");
    if (botaoFechar) {
      botaoFechar.focus();
    }
  }


  function fecharModal() {

    var modal =
      $("modal");


    if (!modal) {
      return;
    }


    var estavaAberto = modal.classList.contains("open");

    modal.classList.remove(
      "open"
    );


    modal.setAttribute(
      "aria-hidden",
      "true"
    );


    document.body.classList.remove(
      "modal-open"
    );

    /* Devolve a navegação ao produto que abriu o modal. */
    if (estavaAberto && elementoQueAbriuModal && document.contains(elementoQueAbriuModal)) {
      elementoQueAbriuModal.focus();
    }
  }


  /* =======================================================
     LINKS / BOTÕES WHATSAPP
     ======================================================= */

  function configurarWhatsApp() {

    document
      .querySelectorAll(
        "[data-wa]"
      )
      .forEach(
        function (elemento) {

          /*
           * Evita que o mesmo elemento
           * receba o evento duas vezes.
           */

          if (
            elemento.dataset
              .whatsappConfigured ===
            "true"
          ) {
            return;
          }


          elemento.dataset
            .whatsappConfigured =
            "true";


          elemento.addEventListener(
            "click",
            function () {

              abrirWhatsApp(
                elemento.dataset.waMsg
              );
            }
          );
        }
      );
  }


  /* =======================================================
     FILTROS EXTERNOS
     ======================================================= */

  function configurarFiltrosExternos() {

    document
      .querySelectorAll(
        "[data-filtro]"
      )
      .forEach(
        function (botao) {

          /*
           * Evita configuração duplicada.
           */

          if (
            botao.dataset
              .filtroConfigured ===
            "true"
          ) {
            return;
          }


          botao.dataset
            .filtroConfigured =
            "true";


          botao.addEventListener(
            "click",
            function () {

              var filtro =
                botao.getAttribute(
                  "data-filtro"
                );


              if (
                obterCategoriasDisponiveis().indexOf(
                  filtro
                ) === -1
              ) {
                return;
              }


              filtroAtual =
                filtro;


              renderizarFiltros();

              renderizarProdutos();


              var catalogo =
                $("catalogo");


              if (catalogo) {

                catalogo.scrollIntoView({
                  behavior:
                    "smooth",
                  block:
                    "start"
                });
              }
            }
          );
        }
      );
  }


  /* =======================================================
     EVENTOS DO MODAL
     ======================================================= */

  function configurarModal() {

    var modal =
      $("modal");


    var fechar =
      $("mClose");


    if (fechar) {

      fechar.addEventListener(
        "click",
        fecharModal
      );
    }


    if (modal) {

      modal.addEventListener(
        "click",
        function (evento) {

          if (
            evento.target ===
            modal
          ) {

            fecharModal();
          }
        }
      );
    }


    /*
     * Escape é tratado aqui.
     * O app.js não precisa duplicar
     * essa responsabilidade.
     */

    document.addEventListener(
      "keydown",
      function (evento) {

        if (
          evento.key ===
            "Escape" &&
          $("modal") &&
          $("modal").classList.contains("open")
        ) {

          fecharModal();
        }
      }
    );
  }


  /* =======================================================
     CARREGAR PRODUTOS
     ======================================================= */

  function carregarCatalogo() {

    /*
     * Caminho relativo ao index.html:
     *
     * index.html
     * └── data/
     *     └── produtos.json
     */

    fetch(
      "data/produtos.json",
      {
        cache:
          "no-cache"
      }
    )

      .then(
        function (resposta) {

          if (
            !resposta.ok
          ) {

            throw new Error(
              "Erro HTTP " +
              resposta.status
            );
          }


          return resposta.json();
        }
      )


      .then(
        function (dados) {
          if (!dados || !Array.isArray(dados.produtos) || dados.produtos.length === 0) {
            throw new Error("O arquivo do catálogo não contém uma lista válida de produtos.");
          }

          /*
           * Configuração
           */

          if (dados && dados.config) {
            if (dados.config.whatsapp) {
              config.whatsapp = dados.config.whatsapp;
            }
            config.preVendaVisivel = dados.config.preVendaVisivel === true;
          }


          /*
           * Produtos
           */

          if (
            dados &&
            Array.isArray(
              dados.produtos
            )
          ) {

            produtos =
              dados.produtos.filter(function (produto) {
                return produto.oculto !== true && (!produto.preVenda || config.preVendaVisivel === true);
              });

          } else {

            produtos = [];
          }


          /* Permite abrir a loja já com uma categoria ou busca selecionada. */
          var parametrosLoja = new URLSearchParams(window.location.search);
          var caminhoLoja = window.location.pathname.replace(/\/+$/, "") || "/";
          var categoriasPorRota = {
            "/loja/lingerie": "Lingerie",
            "/catalogo/lingerie": "Lingerie",
            "/catalogo/kits": "Kits",
            "/catalogo/sado": "Sado",
            "/catalogo/vibradores-e-masturbadores": "Vibradores e masturbadores",
            "/catalogo/gels-e-estimulantes": "Géis, lubrificantes e estimulantes",
            "/catalogo/jogos-e-acessorios": "Jogos eróticos",
            "/catalogo/perfumes-e-higiene": "Perfumes e higiene íntima"
          };
          var categoriasLegadas = {
            "Géis e estimulantes": "Géis, lubrificantes e estimulantes",
            "Jogos e acessórios": "Jogos eróticos",
            "Perfumes e higiene": "Perfumes e higiene íntima"
          };
          var categoriaInformada = parametrosLoja.get("categoria");
          var categoriaSolicitada = categoriasLegadas[categoriaInformada] ||
            categoriaInformada || categoriasPorRota[caminhoLoja];
          if (categoriaSolicitada && CATEGORIAS.indexOf(categoriaSolicitada) !== -1 &&
              categoriaTemProdutos(categoriaSolicitada)) {
            filtroAtual = categoriaSolicitada;
          }

          var buscaSolicitada = parametrosLoja.get("q");
          if (buscaSolicitada) {
            termoPesquisa = normalizarTexto(buscaSolicitada);
            var campoPesquisa = $("catalogSearch");
            if (campoPesquisa) campoPesquisa.value = buscaSolicitada;
          }

          if (window.LuxuriosaCarrinho && typeof window.LuxuriosaCarrinho.sincronizarCatalogo === "function") {
            window.LuxuriosaCarrinho.sincronizarCatalogo(produtos);
          }

          atualizarCategoriasVisiveis();
          renderizarFiltros();
          renderizarProdutos();
          renderizarColecaoPorIds("destaques-grid", [25, 26]);
          renderizarColecao("mais-vendidos-grid", "maisVendido");
          var secaoPreVenda = $("pre-venda");
          if (config.preVendaVisivel === true) {
            renderizarColecao("pre-venda-grid", "preVenda");
          } else {
            var gradePreVenda = $("pre-venda-grid");
            if (gradePreVenda) gradePreVenda.textContent = "";
          }
          if (secaoPreVenda) {
            secaoPreVenda.hidden = config.preVendaVisivel !== true ||
              !produtos.some(function (produto) { return produto.preVenda === true; });
          }
        }
      )


      .catch(
        function (erro) {

          console.error(
            "Luxuriosa: erro ao carregar catálogo.",
            erro
          );

          /* Sem catálogo confirmado, não permitimos finalizar com preços antigos. */
          if (window.LuxuriosaCarrinho && typeof window.LuxuriosaCarrinho.sincronizarCatalogo === "function") {
            window.LuxuriosaCarrinho.sincronizarCatalogo([]);
          }

          var grid =
            $("grid");

          ["destaques-grid", "mais-vendidos-grid"].forEach(function (id) {
            var colecao = $(id);
            if (colecao) {
              colecao.textContent = "";
              colecao.appendChild(criarElemento("div", "empty", "Não foi possível carregar esta seleção."));
            }
          });

          if (!grid) {
            return;
          }

          grid.textContent = "";

          var erroBox =
            criarElemento(
              "div",
              "empty"
            );


          erroBox.appendChild(
            document.createTextNode(
              "Não foi possível carregar o catálogo agora. Tente novamente ou fale com a Luxuriosa. "
            )
          );

          erroBox.appendChild(document.createElement("br"));

          var tentarNovamente = criarElemento("button", "btn ghost small", "Tentar novamente");
          tentarNovamente.type = "button";
          tentarNovamente.addEventListener("click", function () {
            tentarNovamente.disabled = true;
            tentarNovamente.textContent = "Carregando…";
            carregarCatalogo();
          });
          erroBox.appendChild(tentarNovamente);

          var botao = criarElemento("button", "btn ghost small", "Chamar no WhatsApp");
          botao.type = "button";
          botao.style.marginLeft = "8px";
          botao.addEventListener("click", function () {
            abrirWhatsApp();
          });
          erroBox.appendChild(botao);


          grid.appendChild(
            erroBox
          );
        }
      );
  }


  /* =======================================================
     EXPÕE FUNÇÕES
     ======================================================= */

  window.LuxuriosaCatalogo = {

    abrirWhatsApp:
      abrirWhatsApp,

    abrirModalProduto:
      abrirModalProduto,

    fecharModal:
      fecharModal,

    renderizarProdutos:
      renderizarProdutos,

    obterProdutos:
      function () {
        return produtos;
      },

    obterConfig:
      function () {
        return config;
      }

  };


  /* =======================================================
     INICIALIZAÇÃO
     ======================================================= */

  function configurarPesquisaCatalogo() {
    var campo = $("catalogSearch");
    var formulario = $("catalogSearchForm");
    var limpar = $("clearCatalogSearch");
    if (!campo || !formulario || !limpar) return;

    campo.addEventListener("input", function () {
      termoPesquisa = normalizarTexto(campo.value);
      renderizarProdutos();
    });

    formulario.addEventListener("submit", function (evento) {
      evento.preventDefault();
      /* Registra somente que houve uma pesquisa; nunca envia o termo digitado. */
      if (String(campo.value || "").trim() &&
          window.LuxuriosaMedicao &&
          typeof window.LuxuriosaMedicao.registrar === "function") {
        window.LuxuriosaMedicao.registrar("catalog_search");
      }
      termoPesquisa = normalizarTexto(campo.value);
      renderizarProdutos();
      var catalogo = $("catalogo");
      if (catalogo) catalogo.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    limpar.addEventListener("click", function () {
      campo.value = "";
      termoPesquisa = "";
      renderizarProdutos();
      campo.focus();
    });
  }

  function atualizarControlesPesquisa() {
    var campo = $("catalogSearch");
    var limpar = $("clearCatalogSearch");
    if (campo && limpar) {
      limpar.hidden = !campo.value;
    }
  }

  function configurarOrdenacaoCatalogo() {
    var seletor = $("catalogSort");
    if (!seletor) return;

    seletor.value = ordenarAtual;
    seletor.addEventListener("change", function () {
      ordenarAtual = seletor.value;
      renderizarProdutos();
    });
  }

  function iniciar() {

    configurarControleFiltrosCategoria();
    configurarPesquisaCatalogo();
    configurarOrdenacaoCatalogo();
    configurarFiltroTamanho();
    renderizarFiltros();

    configurarWhatsApp();

    configurarFiltrosExternos();

    configurarModal();

    /*
     * A página inicial e as páginas institucionais não possuem a grade
     * dinâmica do catálogo. Nelas, baixar todos os produtos é desnecessário.
     * A loja mantém o carregamento normal porque possui o elemento #grid.
     */
    if ($("grid")) {
      carregarCatalogo();
    }
  }


  if (
    document.readyState ===
    "loading"
  ) {

    document.addEventListener(
      "DOMContentLoaded",
      iniciar
    );

  } else {

    iniciar();
  }

})();