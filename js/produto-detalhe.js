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
    script.src = "/js/app.js?v=20261201-public-menu-v1";
    script.async = false;
    (document.head || document.body).appendChild(script);
  }
  carregarMenuPublico();


  function injetarEstilosProduto() {
    if (document.getElementById("luxuriosa-product-mobile-styles")) return;
    var estilo = document.createElement("style");
    estilo.id = "luxuriosa-product-mobile-styles";
    estilo.textContent = `
      /* Foto principal preenche o quadro sem ampliação artificial. */
      .product-detail-page .product-detail-image {
        display: flex !important; flex-direction: column !important; align-items: stretch !important;
        justify-content: flex-start !important; gap: 10px !important; height: auto !important;
        min-height: 0 !important; max-height: none !important; padding: 0 !important;
        overflow: hidden !important;
      }
      .product-detail-page .product-detail-image > img {
        display: block !important; flex: 0 0 auto !important; width: 100% !important;
        max-width: none !important; height: clamp(360px, 42vw, 500px) !important;
        max-height: 500px !important; object-fit: cover !important;
        object-position: center center !important; transform: none !important;
        transform-origin: center center !important; cursor: zoom-in;
      }
      .product-detail-page .product-detail-gallery {
        flex: 0 0 auto !important; align-self: stretch !important;
        margin: 0 !important; padding: 0 12px 12px !important;
      }
      @media (max-width: 760px) {
        .product-detail-page { padding-top: 12px !important; padding-bottom: 34px !important; }
        .product-detail-page .product-breadcrumb { margin-bottom: 10px !important; font-size: 10px; }
        .product-detail-page .product-detail-layout { gap: 12px !important; }
        .product-detail-page .product-detail-copy > p:not(.product-detail-note) {
          font-size: 13px !important; line-height: 1.55 !important;
        }
      }

      .lux-product-image-viewer[hidden] { display: none !important; }
      .lux-product-image-viewer {
        position: fixed; inset: 0; z-index: 2147483000;
        display: grid; grid-template-rows: minmax(0, 1fr) auto;
        background: rgba(8, 6, 7, .98); color: #f7d7d9;
        padding: env(safe-area-inset-top) 14px env(safe-area-inset-bottom);
        overscroll-behavior: contain;
      }
      .lux-product-image-viewer-stage {
        position: relative; display: grid; place-items: center;
        min-width: 0; min-height: 0; overflow: hidden;
      }
      .lux-product-image-viewer-image {
        display: block; max-width: 94vw; max-height: 82dvh;
        width: auto; height: auto; object-fit: contain; object-position: center;
        user-select: none; -webkit-user-drag: none; touch-action: none;
        transform: translate3d(0,0,0) scale(1); transform-origin: center; will-change: transform;
      }
      .lux-product-image-viewer[data-orientation="portrait"] .lux-product-image-viewer-image {
        max-height: 80dvh; max-width: 92vw; width: auto; height: auto;
        object-fit: contain; touch-action: pan-y;
      }
      .lux-product-image-viewer[data-orientation="landscape"] .lux-product-image-viewer-image {
        width: 94vw; max-width: 94vw; max-height: 78dvh; height: auto;
      }
      .lux-product-image-viewer-close {
        position: absolute; z-index: 3; top: calc(env(safe-area-inset-top) + 12px); right: 14px;
        display: grid; place-items: center; width: 44px; height: 44px;
        border: 1px solid rgba(212,175,124,.55); border-radius: 50%;
        background: rgba(20,14,17,.86); color: #f7d7d9; font-size: 25px; cursor: pointer;
      }
      .lux-product-image-viewer-toolbar {
        display: flex; justify-content: center; align-items: center; gap: 10px;
        padding: 12px 0 calc(10px + env(safe-area-inset-bottom));
      }
      .lux-product-image-viewer-toolbar[hidden] { display: none !important; }
      .lux-product-image-viewer-tool {
        min-width: 44px; min-height: 44px; padding: 7px 13px;
        border: 1px solid rgba(212,175,124,.55); border-radius: 999px;
        background: rgba(26,16,20,.92); color: #f7d7d9; font: inherit; font-size: 14px; cursor: pointer;
      }
      .lux-product-image-viewer-tool[data-reset] { min-width: 70px; font-size: 11px; }
      .lux-product-image-viewer-hint {
        margin: 0; padding: 0 0 5px; color: rgba(247,215,217,.72);
        text-align: center; font: 11px/1.4 Arial, sans-serif;
      }
      @media (prefers-reduced-motion: reduce) { .lux-product-image-viewer-image { will-change: auto; } }

      /* PADRÃO UNIVERSAL DE PÁGINA DE PRODUTO — MOBILE
         Nome > galeria > preço/compra > informações. */
      @media (max-width: 760px) {
        .product-detail-page .product-detail-layout {
          display: grid !important;
          grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr) !important;
          grid-auto-flow: row !important;
          gap: 14px !important;
          align-items: stretch !important;
        }
        .product-detail-page .product-detail-copy { display: contents !important; }
        .product-detail-page .product-detail-copy > * {
          min-width: 0 !important;
          grid-column: 1 / -1 !important;
          order: 20 !important;
        }
        .product-detail-page .product-detail-copy > .kicker { display: none !important; }
        .product-detail-page .product-detail-copy > h1 {
          grid-column: 1 / -1 !important;
          order: 0 !important;
          margin: 4px 0 0 !important;
          font-size: clamp(27px, 7vw, 34px) !important;
          line-height: 1.12 !important;
        }
        .product-detail-page .product-detail-copy > .tag {
          grid-column: 1 / -1 !important;
          order: 1 !important;
          justify-self: start !important;
          margin: 0 !important;
        }
        .product-detail-page .product-detail-image {
          grid-column: 1 / -1 !important;
          order: 2 !important;
          display: flex !important;
          flex-direction: column !important;
          align-items: stretch !important;
          justify-content: flex-start !important;
          width: 100% !important;
          height: auto !important;
          min-height: 0 !important;
          max-height: none !important;
          gap: 7px !important;
          box-sizing: border-box !important;
          padding: 0 !important;
          border-radius: 14px !important;
          overflow: hidden !important;
        }
        .product-detail-page .product-detail-image > img {
          display: block !important;
          flex: 0 0 auto !important;
          width: 100% !important;
          max-width: none !important;
          height: min(70dvh, 560px) !important;
          min-height: 380px !important;
          max-height: 560px !important;
          object-fit: cover !important;
          object-position: center center !important;
          transform: none !important;
          transform-origin: center center !important;
          cursor: zoom-in;
        }
        .product-detail-page .product-detail-gallery {
          display: flex !important;
          flex: 0 0 auto !important;
          flex-wrap: nowrap !important;
          align-items: center !important;
          justify-content: center !important;
          width: 100% !important;
          height: 54px !important;
          min-height: 54px !important;
          max-height: 54px !important;
          gap: 6px !important;
          margin: 0 !important;
          padding: 0 8px 4px !important;
          overflow-x: auto !important;
          overflow-y: hidden !important;
        }
        .product-detail-page .product-detail-gallery-thumb {
          flex: 0 0 48px !important;
          width: 48px !important;
          height: 48px !important;
          padding: 3px !important;
        }
        .product-detail-page .product-detail-copy > .product-detail-price {
          grid-column: 1 !important;
          order: 3 !important;
          position: static !important;
          display: flex !important;
          flex-direction: column !important;
          align-items: flex-start !important;
          justify-content: center !important;
          align-self: stretch !important;
          width: auto !important;
          height: auto !important;
          min-width: 0 !important;
          margin: 0 !important;
          padding: 10px 4px 10px 2px !important;
          font-size: clamp(22px, 5.8vw, 29px) !important;
          line-height: 1.08 !important;
        }
        .product-detail-page .product-detail-copy > .product-detail-price strong {
          font-size: clamp(24px, 6vw, 30px) !important;
          line-height: 1.05 !important;
        }
        .product-detail-page .product-detail-copy > .product-detail-price s {
          margin: 3px 0 0 !important;
          font-size: 11px !important;
        }
        .product-detail-page .product-detail-copy > .product-detail-actions {
          grid-column: 2 !important;
          order: 4 !important;
          position: static !important;
          display: grid !important;
          grid-template-columns: minmax(0, 1fr) !important;
          align-content: center !important;
          align-items: center !important;
          gap: 6px !important;
          width: 100% !important;
          min-width: 0 !important;
          height: auto !important;
          margin: 0 !important;
          padding: 6px 0 !important;
        }
        .product-detail-page .product-detail-actions .product-detail-add-to-cart {
          position: static !important;
          inset: auto !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          width: 100% !important;
          min-width: 0 !important;
          min-height: 54px !important;
          height: auto !important;
          margin: 0 !important;
          padding: 10px 9px !important;
          border-radius: 10px !important;
          font-size: 12px !important;
          font-weight: 700 !important;
          line-height: 1.2 !important;
          white-space: normal !important;
        }
        .product-detail-page .product-detail-actions > a[href*="wa.me"] {
          width: 100% !important;
          min-height: 44px !important;
          padding: 7px 6px !important;
          font-size: 10px !important;
        }
        .product-detail-page .product-detail-actions a[href*="loja.html"] {
          width: fit-content !important;
          min-height: 44px !important;
          margin: 0 !important;
          padding: 6px 2px !important;
          font-size: 10px !important;
        }
        .product-detail-page .product-detail-copy > .product-detail-note {
          grid-column: 1 / -1 !important;
          order: 5 !important;
          position: static !important;
          margin: 0 !important;
          padding: 0 !important;
          font-size: 11px !important;
          line-height: 1.5 !important;
        }
        .product-detail-page .product-detail-copy > #productCartStatus {
          grid-column: 1 / -1 !important;
          order: 6 !important;
        }
        .product-detail-page .product-detail-copy > .product-progressive-promo {
          grid-column: 1 / -1 !important;
          order: 7 !important;
          margin-top: 6px !important;
        }
        .product-detail-page .product-detail-copy > p:not(.product-detail-note) {
          grid-column: 1 / -1 !important;
          order: 8 !important;
          font-size: 13px !important;
          line-height: 1.58 !important;
        }
        .product-detail-page .product-detail-copy > .product-detail-description {
          grid-column: 1 / -1 !important;
          order: 9 !important;
          margin-top: 4px !important;
        }
        .product-detail-page .product-detail-copy > .product-detail-description p {
          font-size: 13px !important;
          line-height: 1.58 !important;
        }
        body:has(.product-detail-page)::after {
          content: none !important;
          display: none !important;
        }
        body:has(.product-detail-page) .whatsapp {
          bottom: 16px !important;
          z-index: 1000 !important;
        }
      }
    `;
    (document.head || document.documentElement).appendChild(estilo);
  }

  injetarEstilosProduto();

  function criarVisualizadorImagem(imagemPrincipal, nomeProduto) {
    if (document.getElementById("luxProductImageViewer")) {
      return document.getElementById("luxProductImageViewer");
    }

    var visualizador = document.createElement("div");
    visualizador.id = "luxProductImageViewer";
    visualizador.className = "lux-product-image-viewer";
    visualizador.hidden = true;
    visualizador.setAttribute("role", "dialog");
    visualizador.setAttribute("aria-modal", "true");
    visualizador.setAttribute("aria-label", "Imagem ampliada do produto");

    var fechar = document.createElement("button");
    fechar.type = "button";
    fechar.className = "lux-product-image-viewer-close";
    fechar.setAttribute("aria-label", "Fechar imagem ampliada");
    fechar.textContent = "×";

    var palco = document.createElement("div");
    palco.className = "lux-product-image-viewer-stage";

    var imagem = document.createElement("img");
    imagem.className = "lux-product-image-viewer-image";
    imagem.alt = nomeProduto || "Imagem ampliada do produto";
    imagem.draggable = false;
    palco.appendChild(imagem);

    var ferramentas = document.createElement("div");
    ferramentas.className = "lux-product-image-viewer-toolbar";
    ferramentas.hidden = true;

    function criarFerramenta(rotulo, aria, atributo) {
      var controle = document.createElement("button");
      controle.type = "button";
      controle.className = "lux-product-image-viewer-tool";
      controle.textContent = rotulo;
      controle.setAttribute("aria-label", aria);
      if (atributo) controle.setAttribute(atributo, "");
      ferramentas.appendChild(controle);
      return controle;
    }

    var reduzir = criarFerramenta("−", "Reduzir zoom", "data-zoom-out");
    var redefinir = criarFerramenta("1×", "Reajustar imagem", "data-reset");
    var ampliar = criarFerramenta("+", "Ampliar imagem", "data-zoom-in");

    var dica = document.createElement("p");
    dica.className = "lux-product-image-viewer-hint";
    dica.textContent = "Use dois dedos para ampliar e arraste para explorar.";

    var rodape = document.createElement("div");
    rodape.appendChild(ferramentas);
    rodape.appendChild(dica);
    visualizador.appendChild(fechar);
    visualizador.appendChild(palco);
    visualizador.appendChild(rodape);
    document.body.appendChild(visualizador);

    var escala = 1;
    var deslocamentoX = 0;
    var deslocamentoY = 0;
    var ponteiros = new Map();
    var inicioPinch = 0;
    var escalaPinch = 1;
    var pontoArraste = null;
    var scrollAnterior = 0;
    var estilosBody = null;
    var elementoFocoAnterior = null;
    var horizontal = false;

    function limitar(valor, minimo, maximo) {
      return Math.max(minimo, Math.min(maximo, valor));
    }

    /* Mantém a foto ampliada cobrindo o palco, sem permitir que o arraste a esconda. */
    function limitarDeslocamento() {
      if (!horizontal) {
        deslocamentoX = 0;
        deslocamentoY = 0;
        return;
      }

      var larguraImagem = imagem.offsetWidth || imagem.naturalWidth;
      var alturaImagem = imagem.offsetHeight || imagem.naturalHeight;
      var larguraPalco = palco.clientWidth || window.innerWidth;
      var alturaPalco = palco.clientHeight || window.innerHeight;
      /* Reserva alguns pixels para compensar diferenças fracionárias de layout e DPR. */
      var margemSeguranca = 5;
      var limiteX = Math.max(0, (larguraImagem * escala - larguraPalco) / 2 - margemSeguranca);
      var limiteY = Math.max(0, (alturaImagem * escala - alturaPalco) / 2 - margemSeguranca);

      deslocamentoX = limitar(deslocamentoX, -limiteX, limiteX);
      deslocamentoY = limitar(deslocamentoY, -limiteY, limiteY);
    }

    function aplicarTransformacao() {
      limitarDeslocamento();
      imagem.style.transform =
        "translate3d(" + deslocamentoX + "px," + deslocamentoY + "px,0) scale(" + escala + ")";
      imagem.dataset.zoom = escala.toFixed(2);
      redefinir.textContent = escala.toFixed(1) + "×";
      reduzir.disabled = escala <= 1;
      ampliar.disabled = escala >= 4;
    }

    function definirEscala(valor) {
      if (!horizontal) return;
      escala = limitar(valor, 1, 4);
      if (escala === 1) {
        deslocamentoX = 0;
        deslocamentoY = 0;
      }
      aplicarTransformacao();
    }

    function atualizarOrientacao() {
      horizontal = imagem.naturalWidth > imagem.naturalHeight;
      visualizador.dataset.orientation = horizontal ? "landscape" : "portrait";
      ferramentas.hidden = !horizontal;
      dica.hidden = !horizontal;
      definirEscala(1);
    }

    function fecharVisualizador() {
      if (visualizador.hidden) return;
      visualizador.hidden = true;
      visualizador.setAttribute("aria-hidden", "true");
      document.removeEventListener("keydown", tratarTecla);
      window.removeEventListener("resize", tratarRedimensionamento);
      document.body.style.position = estilosBody.position;
      document.body.style.top = estilosBody.top;
      document.body.style.left = estilosBody.left;
      document.body.style.right = estilosBody.right;
      document.body.style.width = estilosBody.width;
      window.scrollTo(0, scrollAnterior);
      ponteiros.clear();
      escala = 1;
      deslocamentoX = 0;
      deslocamentoY = 0;
      imagem.style.transform = "translate3d(0,0,0) scale(1)";
      if (elementoFocoAnterior && typeof elementoFocoAnterior.focus === "function") {
        elementoFocoAnterior.focus({ preventScroll: true });
      }
    }

    function tratarTecla(evento) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        fecharVisualizador();
        return;
      }

      if (evento.key === "Tab") {
        var elementosFocaveis = visualizador.querySelectorAll(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        var controlesVisiveis = Array.prototype.filter.call(elementosFocaveis, function (elemento) {
          return elemento.getClientRects().length > 0 && !elemento.closest("[hidden]");
        });

        if (!controlesVisiveis.length) {
          evento.preventDefault();
          fechar.focus({ preventScroll: true });
          return;
        }

        var primeiroControle = controlesVisiveis[0];
        var ultimoControle = controlesVisiveis[controlesVisiveis.length - 1];
        var focoAtual = document.activeElement;

        if (evento.shiftKey && (focoAtual === primeiroControle || !visualizador.contains(focoAtual))) {
          evento.preventDefault();
          ultimoControle.focus({ preventScroll: true });
        } else if (!evento.shiftKey && (focoAtual === ultimoControle || !visualizador.contains(focoAtual))) {
          evento.preventDefault();
          primeiroControle.focus({ preventScroll: true });
        }
        return;
      }

      if (horizontal && evento.key === "+") {
        definirEscala(escala + .5);
      } else if (horizontal && evento.key === "-") {
        definirEscala(escala - .5);
      }
    }

    function tratarRedimensionamento() {
      if (!visualizador.hidden) aplicarTransformacao();
    }

    function abrirVisualizador() {
      if (!imagemPrincipal || (!imagemPrincipal.currentSrc && !imagemPrincipal.src)) return;
      elementoFocoAnterior = document.activeElement;
      scrollAnterior = window.scrollY || window.pageYOffset || 0;
      estilosBody = {
        position: document.body.style.position,
        top: document.body.style.top,
        left: document.body.style.left,
        right: document.body.style.right,
        width: document.body.style.width
      };
      imagem.onload = atualizarOrientacao;
      imagem.onerror = fecharVisualizador;
      imagem.alt = imagemPrincipal.alt || nomeProduto || "Produto Luxuriosa";
      imagem.src = imagemPrincipal.currentSrc || imagemPrincipal.src;
      visualizador.hidden = false;
      visualizador.setAttribute("aria-hidden", "false");
      document.body.style.position = "fixed";
      document.body.style.top = "-" + scrollAnterior + "px";
      document.body.style.left = "0";
      document.body.style.right = "0";
      document.body.style.width = "100%";
      document.addEventListener("keydown", tratarTecla);
      window.addEventListener("resize", tratarRedimensionamento);
      if (imagem.complete && imagem.naturalWidth > 0) atualizarOrientacao();
      fechar.focus({ preventScroll: true });
    }

    fechar.addEventListener("click", fecharVisualizador);
    visualizador.addEventListener("click", function (evento) {
      if (evento.target === visualizador) fecharVisualizador();
    });
    ampliar.addEventListener("click", function () { definirEscala(escala + .5); });
    reduzir.addEventListener("click", function () { definirEscala(escala - .5); });
    redefinir.addEventListener("click", function () {
      deslocamentoX = 0;
      deslocamentoY = 0;
      definirEscala(1);
    });
    imagem.addEventListener("dblclick", function (evento) {
      if (!horizontal) return;
      evento.preventDefault();
      definirEscala(escala > 1 ? 1 : 2);
    });
    palco.addEventListener("wheel", function (evento) {
      if (!horizontal) return;
      evento.preventDefault();
      definirEscala(escala + (evento.deltaY < 0 ? .25 : -.25));
    }, { passive: false });
    palco.addEventListener("pointerdown", function (evento) {
      if (!horizontal) return;
      palco.setPointerCapture(evento.pointerId);
      ponteiros.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
      if (ponteiros.size === 2) {
        var pontos = Array.from(ponteiros.values());
        inicioPinch = Math.hypot(pontos[0].x - pontos[1].x, pontos[0].y - pontos[1].y);
        escalaPinch = escala;
        pontoArraste = null;
      } else if (ponteiros.size === 1 && escala > 1) {
        pontoArraste = { x: evento.clientX, y: evento.clientY, tx: deslocamentoX, ty: deslocamentoY };
      }
    });
    palco.addEventListener("pointermove", function (evento) {
      if (!horizontal || !ponteiros.has(evento.pointerId)) return;
      ponteiros.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
      if (ponteiros.size >= 2 && inicioPinch > 0) {
        var pontos = Array.from(ponteiros.values());
        var distancia = Math.hypot(pontos[0].x - pontos[1].x, pontos[0].y - pontos[1].y);
        definirEscala(escalaPinch * distancia / inicioPinch);
      } else if (ponteiros.size === 1 && escala > 1 && pontoArraste) {
        deslocamentoX = pontoArraste.tx + (evento.clientX - pontoArraste.x);
        deslocamentoY = pontoArraste.ty + (evento.clientY - pontoArraste.y);
        aplicarTransformacao();
      }
    });

    function encerrarPonteiro(evento) {
      ponteiros.delete(evento.pointerId);
      if (ponteiros.size < 2) inicioPinch = 0;
      if (ponteiros.size === 1 && escala > 1) {
        var restante = Array.from(ponteiros.values())[0];
        pontoArraste = { x: restante.x, y: restante.y, tx: deslocamentoX, ty: deslocamentoY };
      } else if (!ponteiros.size) {
        pontoArraste = null;
      }
    }
    palco.addEventListener("pointerup", encerrarPonteiro);
    palco.addEventListener("pointercancel", encerrarPonteiro);
    palco.addEventListener("lostpointercapture", encerrarPonteiro);

    imagemPrincipal.addEventListener("click", abrirVisualizador);
    imagemPrincipal.addEventListener("keydown", function (evento) {
      if (evento.key === "Enter" || evento.key === " ") {
        evento.preventDefault();
        abrirVisualizador();
      }
    });
    imagemPrincipal.setAttribute("role", "button");
    imagemPrincipal.setAttribute("tabindex", "0");
    imagemPrincipal.setAttribute("aria-haspopup", "dialog");
    imagemPrincipal.setAttribute("aria-controls", "luxProductImageViewer");
    imagemPrincipal.setAttribute("aria-label", "Ampliar foto de " + (nomeProduto || "produto"));
    imagemPrincipal.style.cursor = "zoom-in";

    return visualizador;
  }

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

  fetch("../data/produtos.json", { cache: "no-cache" })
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


      if (quadroProduto && imagemPrincipal) {
        criarVisualizadorImagem(imagemPrincipal, produto.nome || "Produto Luxuriosa");
      }

      window.LuxuriosaCarrinho.sincronizarCatalogo(dados.produtos);

      var precoDetalhe = document.querySelector(".product-detail-price");
      var precoRegular = Number(produto.precoAntigo);
      var precoAtualCatalogo = Number(produto.preco);
      var temDescontoPublico = Number.isFinite(precoRegular) &&
        Number.isFinite(precoAtualCatalogo) && precoRegular > precoAtualCatalogo;
      if (precoDetalhe && Number.isFinite(precoAtualCatalogo) && precoAtualCatalogo > 0) {
        precoDetalhe.textContent = "";
        var precoAtual = document.createElement("strong");
        precoAtual.textContent = precoAtualCatalogo.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
        precoDetalhe.appendChild(precoAtual);
        if (temDescontoPublico) {
          var precoAntigo = document.createElement("s");
          precoAntigo.textContent = precoRegular.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
          precoDetalhe.appendChild(precoAntigo);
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
