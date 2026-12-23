(function () {
  "use strict";

  var FEATURED_IDS = [67, 65, 40, 9, 62, 46, 12, 6, 30];
  var root = document.getElementById("destaques");
  var track = document.getElementById("destaques-grid");
  if (!root || !track) return;

  var previous = root.querySelector("[data-carousel-prev]");
  var next = root.querySelector("[data-carousel-next]");
  var countLabel = document.getElementById("destaques-count");

  function money(value) {
    return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function productPath(value) {
    return "/" + String(value || "").replace(/^\/+/, "");
  }

  function makeCard(product, index) {
    var article = document.createElement("article");
    article.className = "product";
    article.dataset.productId = String(product.id);

    var imageLink = document.createElement("a");
    imageLink.className = "product-image-link";
    imageLink.href = productPath(product.pagina);
    imageLink.setAttribute("aria-label", "Ver " + product.nome);

    var imageFrame = document.createElement("div");
    imageFrame.className = "product-img";

    var image = document.createElement("img");
    image.className = "product-card-main-image";
    var featuredImage = product.imagem;
    if (Number(product.id) === 67 && Array.isArray(product.imagens) && product.imagens[2]) {
      featuredImage = product.imagens[2];
    }
    image.src = productPath(featuredImage);
    image.alt = product.nome;
    image.width = 700;
    image.height = 700;
    image.loading = index < 2 ? "eager" : "lazy";
    image.decoding = "async";
    if (index === 0) image.fetchPriority = "high";

    imageFrame.appendChild(image);
    imageLink.appendChild(imageFrame);

    var body = document.createElement("div");
    body.className = "product-body";

    var badges = document.createElement("div");
    badges.className = "badges";
    if (product.destaque === true) {
      var badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = "Destaque";
      badges.appendChild(badge);
    }
    if (product.novo === true) {
      var fresh = document.createElement("span");
      fresh.className = "badge";
      fresh.textContent = "Novo";
      badges.appendChild(fresh);
    }
    if (badges.childElementCount) imageFrame.appendChild(badges);

    var isMinimalPage = track.classList.contains("featured-page-grid");
    var title = document.createElement("h3");
    if (isMinimalPage) {
      var titleLink = document.createElement("a");
      titleLink.className = "featured-product-title-link";
      titleLink.href = productPath(product.pagina);
      titleLink.textContent = product.nome;
      title.appendChild(titleLink);
    } else {
      title.textContent = product.nome;
    }

    var category = null;
    var details = null;
    if (!isMinimalPage) {
      category = document.createElement("span");
      category.className = "tag";
      category.textContent = product.categoria || product.tipoProduto || "Selecionado";

      details = document.createElement("a");
      details.className = "btn ghost small product-detail-link";
      details.href = productPath(product.pagina);
      details.textContent = "Ver produto";
    }

    var purchaseRow = document.createElement("div");
    purchaseRow.className = "product-purchase-row";
    var price = document.createElement("div");
    price.className = "price";

    var current = document.createElement("span");
    current.className = "price-current";
    current.textContent = money(product.preco);
    price.appendChild(current);

    var oldPrice = Number(product.precoAntigo);
    if (Number.isFinite(oldPrice) && oldPrice > Number(product.preco)) {
      var old = document.createElement("s");
      old.textContent = money(oldPrice);
      price.appendChild(old);
    }

    purchaseRow.appendChild(price);
    if (category) body.appendChild(category);
    body.appendChild(title);
    if (details) body.appendChild(details);
    body.appendChild(purchaseRow);
    article.appendChild(imageLink);
    article.appendChild(body);
    return article;
  }

  function updateButtons() {
    if (!previous || !next) return;
    var max = Math.max(0, track.scrollWidth - track.clientWidth);
    previous.disabled = track.scrollLeft <= 3;
    next.disabled = track.scrollLeft >= max - 3;
  }

  function move(direction) {
    var card = track.querySelector(".product");
    var gap = 16;
    if (card) {
      var style = window.getComputedStyle(track);
      gap = parseFloat(style.columnGap || style.gap) || gap;
    }
    track.scrollBy({
      left: direction * ((card ? card.getBoundingClientRect().width : 250) + gap),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
  }

  async function init() {
    try {
      var response = await fetch("/data/produtos.json", { cache: "no-cache" });
      if (!response.ok) throw new Error("Não foi possível carregar o catálogo.");
      var catalog = await response.json();
      var products = Array.isArray(catalog.produtos) ? catalog.produtos : [];
      var byId = new Map(products.map(function (product) { return [Number(product.id), product]; }));

      var selected = FEATURED_IDS.map(function (id) { return byId.get(id); }).filter(function (product) {
        if (!product) return false;
        if (product.esgotado === true || product.oculto === true) return false;
        if (product.preVenda === true && catalog.config && catalog.config.preVendaVisivel !== true) return false;
        if (product.categoria === "Kits" || /\bkit\b/i.test(product.nome || "")) return false;
        if (typeof product.estoque === "number" && product.estoque <= 0) return false;
        return Boolean(product.imagem && product.pagina && Number.isFinite(Number(product.preco)));
      });

      selected.sort(function (a, b) {
        return Number(b.preco) - Number(a.preco);
      });

      track.replaceChildren();
      selected.forEach(function (product, index) {
        track.appendChild(makeCard(product, index));
      });


      if (countLabel) countLabel.textContent = selected.length + " produtos selecionados";
      if (!selected.length) {
        var empty = document.createElement("p");
        empty.className = "featured-page-loading";
        empty.textContent = "Novos destaques em breve.";
        track.appendChild(empty);
      }

      updateButtons();
      track.addEventListener("scroll", updateButtons, { passive: true });
      window.addEventListener("resize", updateButtons, { passive: true });
      if (previous) previous.addEventListener("click", function () { move(-1); });
      if (next) next.addEventListener("click", function () { move(1); });
    } catch (error) {
      console.error("[Luxuriosa] Falha ao carregar os destaques:", error);
      track.replaceChildren();
      var fallback = document.createElement("p");
      fallback.className = "featured-page-loading";
      fallback.textContent = "Não foi possível carregar os destaques agora. Explore o catálogo completo.";
      track.appendChild(fallback);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
