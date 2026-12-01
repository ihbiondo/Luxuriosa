/* =========================================================
   LUXURIOSA — COMPRA NA PÁGINA DE PRODUTO
   Usa o catálogo e o carrinho oficiais do site.
   ========================================================= */
(function () {
  "use strict";

  /* As páginas individuais passam a usar o mesmo menu público do restante do site. */
  function carregarMenuPublico() {
    if (!document.querySelector("header .navlinks")) return;
    var jaCarregado = Array.prototype.some.call(document.scripts, function (script) {
      return /\/js\/app\.js(?:\?|$)/.test(script.getAttribute("src") || "");
    });
    if (jaCarregado || document.getElementById("luxuriosa-app-menu-loader")) return;
    var script = document.createElement("script");
    script.id = "luxuriosa-app-menu-loader";
    script.src = "/js/app.js?v=20261122-club-promotions-v1";
    script.async = false;
    (document.head || document.body).appendChild(script);
  }
  carregarMenuPublico();

  var botao = document.querySelector("[data-add-to-cart]");
  if (!botao) return;

  var id = String(botao.getAttribute("data-product-id") || "");
  var status = document.getElementById("productCartStatus");

  function informar(mensagem) {
    if (status) status.textContent = mensagem;
  }

  function bloquear(mensagem) {
    botao.disabled = true;
    botao.textContent = mensagem;
    botao.setAttribute("aria-disabled", "true");
  }

  if (!id) {
    bloquear("Compra indisponível");
    informar("Não foi possível identificar este produto. Entre em contato pelo WhatsApp.");
    return;
  }

  if (!window.LuxuriosaCarrinho ||
      typeof window.LuxuriosaCarrinho.adicionar !== "function") {
    bloquear("Carrinho indisponível");
    informar("Não foi possível carregar o carrinho. Atualize a página ou fale com a Luxuriosa.");
    return;
  }

  function carregarStatusClube() {
    if (window.LuxuriosaClubePrecos &&
        typeof window.LuxuriosaClubePrecos.pronto === "function") {
      return window.LuxuriosaClubePrecos.pronto();
    }
    return new Promise(function (resolve) {
      var script = document.createElement("script");
      script.src = "/js/clube-precos.js?v=20261122-club-profile-v2";
      script.onload = function () {
        var clube = window.LuxuriosaClubePrecos;
        if (clube && typeof clube.pronto === "function") {
          clube.pronto().then(resolve).catch(resolve);
        } else {
          resolve();
        }
      };
      script.onerror = resolve;
      document.head.appendChild(script);
    });
  }

  carregarStatusClube().then(function () {
    return fetch("../data/produtos.json", { cache: "no-cache" });
  })
    .then(function (resposta) {
      if (!resposta.ok) throw new Error("Não foi possível consultar o catálogo.");
      return resposta.json();
    })
    .then(function (dados) {
      if (!dados || !Array.isArray(dados.produtos)) {
        throw new Error("O catálogo retornou dados inválidos.");
      }

      var produto = dados.produtos.find(function (item) {
        return item && String(item.id) === id;
      });

      if (!produto) throw new Error("Este produto não foi encontrado no catálogo.");

      /* Mede a visita à página do produto sem enviar ID, nome ou categoria ao Google. */
      function registrarVisualizacaoProduto() {
        try {
          var consentimento = JSON.parse(localStorage.getItem("lux_cookie_consent_v1") || "null");
          var atualizadoEm = consentimento && new Date(consentimento.updatedAt).getTime();
          var consentimentoValido = consentimento &&
            consentimento.version === 2 &&
            consentimento.analytics === true &&
            Number.isFinite(atualizadoEm) &&
            atualizadoEm <= Date.now() &&
            Date.now() - atualizadoEm <= 180 * 24 * 60 * 60 * 1000;
          if (!consentimentoValido ||
              !window.LuxuriosaMedicao ||
              typeof window.LuxuriosaMedicao.registrar !== "function") {
            return false;
          }
          window.LuxuriosaMedicao.registrar("product_detail_view");
          return true;
        } catch (_) {
          return false;
        }
      }

      if (!registrarVisualizacaoProduto()) {
        function aguardarConsentimentoAnalitico() {
          if (registrarVisualizacaoProduto()) {
            window.removeEventListener("lux:consent-updated", aguardarConsentimentoAnalitico);
          }
        }
        window.addEventListener("lux:consent-updated", aguardarConsentimentoAnalitico);
      }

      /* Galeria compartilhada das páginas individuais: usa somente fotos cadastradas no catálogo. */
      var quadroProduto = document.querySelector(".product-detail-image");
      var imagemPrincipal = quadroProduto && quadroProduto.querySelector("img");
      var galeriaLegada = document.querySelector(".product-image-gallery");
      if (galeriaLegada) galeriaLegada.remove();

      if (quadroProduto && imagemPrincipal) {
        var fotosProduto = Array.isArray(produto.imagens)
          ? produto.imagens.filter(function (foto) { return typeof foto === "string" && foto.trim(); })
          : [];
        if (produto.imagem && fotosProduto.indexOf(produto.imagem) === -1) {
          fotosProduto.unshift(produto.imagem);
        }

        function caminhoFotoProduto(caminho) {
          if (caminho.indexOf("http://") === 0 || caminho.indexOf("https://") === 0 || caminho.charAt(0) === "/" || caminho.indexOf("../") === 0) return caminho;
          return "../" + (caminho.indexOf("./") === 0 ? caminho.slice(2) : caminho);
        }

        if (fotosProduto.length) {
          imagemPrincipal.src = caminhoFotoProduto(fotosProduto[0]);
          imagemPrincipal.alt = produto.nome || "Produto Luxuriosa";
        }

        if (fotosProduto.length > 1) {
          var galeria = document.createElement("div");
          galeria.className = "product-detail-gallery";
          galeria.setAttribute("role", "group");
          galeria.setAttribute("aria-label", "Fotos de " + (produto.nome || "produto"));

          fotosProduto.forEach(function (foto, indice) {
            var miniaturaBotao = document.createElement("button");
            miniaturaBotao.type = "button";
            miniaturaBotao.className = "product-detail-gallery-thumb";
            miniaturaBotao.setAttribute("aria-label", "Ver foto " + (indice + 1) + " de " + fotosProduto.length);
            miniaturaBotao.setAttribute("aria-pressed", indice === 0 ? "true" : "false");

            var miniaturaImagem = document.createElement("img");
            miniaturaImagem.src = caminhoFotoProduto(foto);
            miniaturaImagem.alt = "";
            miniaturaImagem.loading = "lazy";
            miniaturaImagem.decoding = "async";
            miniaturaBotao.appendChild(miniaturaImagem);

            miniaturaBotao.addEventListener("click", function () {
              imagemPrincipal.src = caminhoFotoProduto(foto);
              imagemPrincipal.alt = (produto.nome || "Produto Luxuriosa") + " — foto " + (indice + 1);
              galeria.querySelectorAll("button").forEach(function (outro) {
                outro.setAttribute("aria-pressed", "false");
              });
              miniaturaBotao.setAttribute("aria-pressed", "true");
            });

            galeria.appendChild(miniaturaBotao);
          });

          quadroProduto.appendChild(galeria);
        }
      }


      window.LuxuriosaCarrinho.sincronizarCatalogo(dados.produtos);

      var precoDetalhe = document.querySelector(".product-detail-price");
      var precoRegular = Number(produto.precoAntigo);
      var precoClube = Number(produto.preco);
      var temPromocaoClube = Number.isFinite(precoRegular) &&
        Number.isFinite(precoClube) && precoRegular > precoClube;
      if (precoDetalhe && Number.isFinite(precoClube) && precoClube > 0) {
        precoDetalhe.textContent = "";
        var precoAtual = document.createElement("strong");
        precoAtual.textContent = precoClube.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
        precoDetalhe.appendChild(precoAtual);
        if (temPromocaoClube) {
          var precoAntigo = document.createElement("s");
          precoAntigo.textContent = precoRegular.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
          precoDetalhe.appendChild(precoAntigo);
          var avisoClube = document.createElement("span");
          avisoClube.className = "club-promo-note";
          avisoClube.textContent = "🏷️ Oferta disponível para todos";
          avisoClube.style.flexBasis = "100%";
          avisoClube.style.display = "block";
          avisoClube.style.marginTop = "8px";
          avisoClube.style.color = "#D4AF7C";
          avisoClube.style.fontSize = "12px";
          avisoClube.style.fontWeight = "600";
          avisoClube.style.lineHeight = "1.45";
          precoDetalhe.appendChild(avisoClube);
        }
      }

      if (produto.esgotado) {
        bloquear("Produto esgotado");
        informar("Este produto está temporariamente indisponível.");
        return;
      }

      if (produto.sobConsulta) {
        bloquear("Consulte pelo WhatsApp");
        informar("Este produto está disponível somente sob consulta.");
        return;
      }

      if (typeof produto.preco !== "number" || !Number.isFinite(produto.preco) || produto.preco <= 0) {
        bloquear("Consulte pelo WhatsApp");
        informar("Não foi possível confirmar o preço para compra online.");
        return;
      }

      botao.disabled = false;
      botao.textContent = "Adicionar ao carrinho";
      botao.setAttribute("aria-disabled", "false");

      botao.addEventListener("click", function () {
        if (botao.disabled) return;
        botao.disabled = true;
        botao.textContent = "Adicionando…";

        try {
          window.LuxuriosaCarrinho.adicionar(produto, 1);
          botao.textContent = "Adicionado!";
          informar("Produto adicionado. Abrindo seu carrinho…");
          window.location.href = "../loja.html?abrirCarrinho=1#catalogo";
        } catch (erro) {
          botao.disabled = false;
          botao.textContent = "Tentar novamente";
          informar("Não foi possível adicionar o produto. Tente novamente.");
          console.error("Luxuriosa: falha ao adicionar produto ao carrinho.", erro);
        }
      });
    })
    .catch(function (erro) {
      bloquear("Não foi possível carregar");
      informar("Não conseguimos confirmar preço e disponibilidade. Atualize a página ou consulte o atendimento.");
      console.error("Luxuriosa: falha ao preparar compra na página do produto.", erro);
    });
})();
