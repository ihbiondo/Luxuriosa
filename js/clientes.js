/* =========================================================
   LUXURIOSA — DADOS DO CLIENTE E REVISÃO DO PEDIDO
   Checkout manual e revisão do pedido via WhatsApp.
   ========================================================= */
(function () {
  "use strict";

  var overlay, dialog, form, review, statusBox, messagePreview;
  var focusBeforeOpen = null;
  var dadosAtuais = null;
  var mensagemAtual = "";
  var cepConsultaId = 0;
  var ultimoEnderecoViaCep = "";
  var registroPedidoTentado = false;
  var freteAtual = null;
  var cotacaoFreteId = 0;
  var SUPABASE_URL = "https://byiykxfugvxuowueuxca.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_LaMbeWQ1PNANEQ85SD_35Q_wDzswy8y";

  function $(id) { return document.getElementById(id); }
  function texto(id) { var el = $(id); return el ? String(el.value || "").trim() : ""; }
  function definirValor(id, value) { var el = $(id); if (el) el.value = value == null ? "" : String(value); }

  function obterTokenAcesso() {
    try {
      var raw = localStorage.getItem("sb-byiykxfugvxuowueuxca-auth-token");
      var parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.access_token ? parsed.access_token : "";
    } catch (_) { return ""; }
  }

  function obterCotacaoFrete(address, fulfillmentType) {
    var token = obterTokenAcesso();
    var headers = {
      "content-type": "application/json",
      "apikey": SUPABASE_PUBLISHABLE_KEY
    };
    if (token) headers.authorization = "Bearer " + token;
    return fetch(SUPABASE_URL + "/rest/v1/rpc/get_checkout_delivery_quote", {
      method: "POST",
      headers: headers,
      body: JSON.stringify({
        p_city: String(address && address.city || ""),
        p_district: String(address && address.district || ""),
        p_state: String(address && address.state || "").toUpperCase(),
        p_fulfillment_type: fulfillmentType || "express"
      })
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) throw new Error(data && data.message || "Não foi possível calcular o frete.");
        if (!data || typeof data !== "object") throw new Error("Cotação de frete inválida.");
        return {
          fee: data.fee_cents === null || data.fee_cents === undefined
            ? null : Number(data.fee_cents) / 100,
          locality: String(data.locality || address.city || ""),
          tollIncluded: data.toll_included === true,
          requiresConfirmation: data.requires_confirmation === true
        };
      });
    });
  }

  function formatarPreco(value) {
    return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function normalizarLocalidade(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  }

  function minimoEntregaPorEndereco(address) {
    var cidade = normalizarLocalidade(address && address.city);
    var distrito = normalizarLocalidade(address && address.district);
    var estado = String(address && address.state || "").trim().toUpperCase();

    if (estado !== "SP") return 0;
    if ((cidade === "bauru" && distrito === "tibirica") || cidade === "tibirica") return 50;
    if (cidade === "bauru") return 20;
    if (["agudos", "piratininga", "pederneiras", "lencois paulista", "borebi"].indexOf(cidade) !== -1) return 50;
    return 0;
  }

  function obterTarifasOficiais(address) {
    var cidade = normalizarLocalidade(address && address.city);
    var distrito = normalizarLocalidade(address && address.district);
    if ((cidade === "bauru" && distrito === "tibirica") || cidade === "tibirica") {
      return { nome: "Tibiriçá", comum: 20, pedagio: false };
    }
    var tarifas = {
      "bauru": { nome: "Bauru", comum: 15, pedagio: false },
      "agudos": { nome: "Agudos", comum: 25, pedagio: false },
      "piratininga": { nome: "Piratininga", comum: 25, pedagio: false },
      "pederneiras": { nome: "Pederneiras", comum: 25, pedagio: false },
      "lencois paulista": { nome: "Lençóis Paulista", comum: 50, pedagio: true },
      "borebi": { nome: "Borebi", comum: 50, pedagio: true }
    };
    return tarifas[cidade] || null;
  }

  function obterResumoFretePedido(data, subtotal, quote) {
    if (data.fulfillmentType === "pickup") {
      return {
        fee: 0,
        total: subtotal,
        minimum: 0,
        tollIncluded: false,
        locality: "Retirada agendada em Bauru"
      };
    }

    var address = data.address || {};
    var tarifa = obterTarifasOficiais(address);
    var estado = String(address.state || "").trim().toUpperCase();
    var minimum = minimoEntregaPorEndereco(address);

    if (quote) {
      return {
        fee: quote.fee,
        total: quote.fee === null ? null : subtotal + quote.fee,
        minimum: minimum,
        tollIncluded: quote.tollIncluded === true,
        locality: quote.locality || [address.city, estado].filter(Boolean).join("/")
      };
    }

    if (!tarifa || estado !== "SP") {
      return {
        fee: null,
        total: null,
        minimum: minimum,
        tollIncluded: false,
        locality: [address.city, estado].filter(Boolean).join("/")
      };
    }

    return {
      fee: tarifa.comum,
      total: subtotal + tarifa.comum,
      minimum: minimum,
      tollIncluded: tarifa.pedagio,
      locality: tarifa.nome
    };
  }

  function avisar(message, kind) {
    if (!statusBox) return;
    var tipo = kind || "info";
    statusBox.textContent = message;
    statusBox.dataset.kind = tipo;
    statusBox.setAttribute("role", tipo === "error" ? "alert" : "status");
    statusBox.setAttribute("aria-live", tipo === "error" ? "assertive" : "polite");
    statusBox.hidden = false;
  }

  function limparAviso() {
    if (!statusBox) return;
    statusBox.textContent = "";
    statusBox.hidden = true;
    delete statusBox.dataset.kind;
  }

  function modalidadeRetirada() { return texto("customerFulfillmentMode") === "pickup"; }

  function atualizarCamposPagador() {
    var terceiro = texto("customerPayerType") === "third_party";
    var fields = $("customerThirdPartyPayerFields");
    var name = $("customerPayerName");
    var phone = $("customerPayerPhone");
    if (fields) fields.hidden = !terceiro;
    if (name) name.required = terceiro;
    if (phone) phone.required = terceiro;
    if (!terceiro) {
      if (name) { name.value = ""; name.removeAttribute("aria-invalid"); }
      if (phone) { phone.value = ""; phone.removeAttribute("aria-invalid"); }
    }
  }

  function atualizarRegiaoSelecionada() {
    var info = $("customerSelectedRegionInfo");
    if (!info) return;
    if (modalidadeRetirada()) {
      info.hidden = true;
      info.textContent = "";
      return;
    }
    info.hidden = false;
    info.textContent = "O frete será calculado automaticamente pelo CEP informado nesta etapa. Para localidades fora da rota habitual, a equipe confirma o valor pelo WhatsApp.";
  }

  function atualizarModalidade() {
    var pickup = modalidadeRetirada();
    var addressFields = document.querySelector("#customerForm .customer-address-fields");
    var pickupFields = $("customerPickupFields");
    if (addressFields) addressFields.hidden = pickup;
    if (pickupFields) pickupFields.hidden = !pickup;
    var campoCep = $("customerCep");
    if (campoCep) {
      campoCep.required = !pickup;
      campoCep.setAttribute("aria-required", pickup ? "false" : "true");
    }
    atualizarRegiaoSelecionada();
    atualizarAvisoFrete();
  }

  function dadosDoFormulario() {
    var pickup = modalidadeRetirada();
    var date = texto("customerPickupDate");
    var time = texto("customerPickupTime");
    return {
      fulfillmentType: pickup ? "pickup" : "express",
      pickupRequestedAt: pickup && date && time ? new Date(date + "T" + time + ":00-03:00").toISOString() : null,
      name: texto("customerName"),
      phone: texto("customerPhone"),
      paymentPayerType: texto("customerPayerType") === "third_party" ? "third_party" : "account_holder",
      paymentPayerName: texto("customerPayerName"),
      paymentPayerPhone: texto("customerPayerPhone"),
      address: {
        zip: texto("customerCep"),
        street: texto("customerStreet"),
        number: texto("customerNumber"),
        complement: texto("customerComplement"),
        district: texto("customerDistrict"),
        city: texto("customerCity"),
        state: texto("customerState").toUpperCase(),
        reference: texto("customerReference")
      },
      marketingWhatsappOptIn: !!$("customerMarketingWhatsAppOptIn")?.checked
    };
  }

  function preencherFormulario(data) {
    data = data || {};
    var address = data.address || {};
    if (typeof address !== "object" || !address) {
      /* Preserva o endereço antigo para que o cliente possa reorganizá-lo nos novos campos. */
      address = { street: String(address || "") };
    }
    definirValor("customerName", data.name);
    definirValor("customerPhone", formatarTelefone(data.phone));
    definirValor("customerPayerType", data.paymentPayerType === "third_party" ? "third_party" : "account_holder");
    definirValor("customerPayerName", data.paymentPayerName || "");
    definirValor("customerPayerPhone", data.paymentPayerPhone || "");
    atualizarCamposPagador();
    definirValor("customerCep", address.zip || "");
    definirValor("customerStreet", address.street || "");
    definirValor("customerNumber", address.number || "");
    definirValor("customerComplement", address.complement || "");
    definirValor("customerDistrict", address.district || "");
    definirValor("customerCity", address.city || "");
    definirValor("customerState", address.state || "");
    definirValor("customerReference", address.reference || "");
    ultimoEnderecoViaCep = "";
    mostrarStatusCep("", "info");
  }

  function mostrarStatusCep(message, kind) {
    var status = $("customerCepStatus");
    if (!status) return;
    var tipo = kind || "info";
    status.textContent = message || "";
    status.hidden = !message;
    status.dataset.kind = tipo;
    status.setAttribute("role", tipo === "error" ? "alert" : "status");
    status.setAttribute("aria-live", tipo === "error" ? "assertive" : "polite");
  }

  function formatarCep(value) {
    var digits = String(value || "").replace(/\D/g, "").slice(0, 8);
    return digits.length > 5 ? digits.slice(0, 5) + "-" + digits.slice(5) : digits;
  }

  function consultarCep() {
    var campoCep = $("customerCep");
    if (!campoCep) return;

    var cep = campoCep.value.replace(/\D/g, "");
    if (cep.length !== 8) {
      campoCep.setAttribute("aria-invalid", "true");
      mostrarStatusCep("Informe um CEP válido com 8 números.", "error");
      campoCep.focus();
      return;
    }

    campoCep.removeAttribute("aria-invalid");
    var consultaAtual = ++cepConsultaId;
    mostrarStatusCep("Consultando CEP…", "info");

    fetch("https://viacep.com.br/ws/" + cep + "/json/")
      .then(function (response) {
        if (!response.ok) throw new Error("Falha na consulta de CEP.");
        return response.json();
      })
      .then(function (dados) {
        if (consultaAtual !== cepConsultaId || $("customerCep").value.replace(/\D/g, "") !== cep) return;
        if (!dados || dados.erro) {
          $("customerCep").setAttribute("aria-invalid", "true");
          mostrarStatusCep("CEP não encontrado. Confira os números ou preencha o endereço manualmente.", "error");
          return;
        }

        var valoresCep = [
          String(dados.logradouro || "").trim(),
          String(dados.bairro || "").trim(),
          String(dados.localidade || "").trim(),
          String(dados.uf || "").trim().toUpperCase()
        ];
        if (!valoresCep.some(Boolean)) {
          mostrarStatusCep("O CEP foi localizado, mas não retornou endereço completo. Preencha os dados manualmente.", "error");
          return;
        }

        var idsEndereco = ["customerStreet", "customerDistrict", "customerCity", "customerState"];
        var valoresAtuais = idsEndereco.map(function (id) { return texto(id); });
        var enderecoAtual = JSON.stringify(valoresAtuais);
        if (valoresAtuais.some(Boolean) && enderecoAtual !== ultimoEnderecoViaCep) {
          var substituir = window.confirm("A consulta vai substituir rua, bairro, cidade e estado pelos dados encontrados. Deseja continuar?");
          if (!substituir) {
            mostrarStatusCep("Consulta concluída. Os campos digitados foram mantidos.", "info");
            return;
          }
        }

        $("customerCep").removeAttribute("aria-invalid");
        definirValor("customerStreet", valoresCep[0]);
        definirValor("customerDistrict", valoresCep[1]);
        definirValor("customerCity", valoresCep[2]);
        definirValor("customerState", valoresCep[3]);
        idsEndereco.forEach(function (id) {
          var campo = $(id);
          if (campo) campo.removeAttribute("aria-invalid");
        });
        ultimoEnderecoViaCep = JSON.stringify(valoresCep);
        mostrarStatusCep("Endereço localizado. Confira os campos e complete o número antes de continuar.", "success");
        atualizarAvisoFrete();
          })
      .catch(function () {
        if (consultaAtual !== cepConsultaId) return;
        mostrarStatusCep("Não foi possível consultar o CEP agora. Verifique sua conexão ou preencha o endereço manualmente.", "error");
      });
  }

  function atualizarAvisoFrete() {
    var aviso = $("customerFreightInfo");
    if (!aviso) return;
    if (modalidadeRetirada()) {
      cotacaoFreteId += 1;
      freteAtual = { fee: 0, locality: "Retirada agendada em Bauru", tollIncluded: false };
      aviso.textContent = "Retirada gratuita em Bauru. Sem cobrança de frete.";
      return;
    }

    var address = {
      city: texto("customerCity"),
      state: texto("customerState").toUpperCase(),
      district: texto("customerDistrict")
    };
    var api = window.LuxuriosaCarrinho;
    var subtotal = api && typeof api.obterTotal === "function" ? Number(api.obterTotal()) : 0;

    if (!address.city || !address.state) {
      cotacaoFreteId += 1;
      freteAtual = null;
      aviso.textContent = "Informe o CEP para preencher a cidade e o bairro e conferir o valor de entrega.";
      return;
    }

    var tarifa = obterTarifasOficiais(address);
    if (!tarifa || address.state !== "SP") {
      cotacaoFreteId += 1;
      freteAtual = null;
      aviso.textContent = "Entrega para " + address.city + "/" + address.state + ": frete sob consulta pelo atendimento.";
      return;
    }

    var requestId = ++cotacaoFreteId;
    aviso.textContent = "Calculando o frete...";
    obterCotacaoFrete(address, "express").then(function (quote) {
      if (requestId !== cotacaoFreteId || overlay && overlay.hidden) return;
      freteAtual = quote;
      var fee = quote && quote.fee !== null ? quote.fee : null;
      if (fee === null) {
        aviso.textContent = "Entrega para " + address.city + "/" + address.state + ": frete sob consulta pelo atendimento.";
        return;
      }
      var textoFrete = "Frete estimado em " + (quote.locality || tarifa.nome) + ": " + formatarPreco(fee) + ".";
      if (quote.tollIncluded || tarifa.pedagio) textoFrete += " Pedágio já incluído.";
      var pedidoMinimo = minimoEntregaPorEndereco(address);
      var textoMinimo = pedidoMinimo > 0
        ? " Pedido mínimo: " + formatarPreco(pedidoMinimo) + " em produtos."
        : "";
      if (pedidoMinimo > 0 && subtotal > 0 && subtotal < pedidoMinimo) {
        textoMinimo += " Faltam " + formatarPreco(pedidoMinimo - subtotal) + " para atingir o mínimo.";
      }
      aviso.textContent = textoFrete + textoMinimo;
    }).catch(function () {
      if (requestId !== cotacaoFreteId || overlay && overlay.hidden) return;
      freteAtual = null;
      var fee = tarifa.comum;
      var textoFrete = "Frete estimado em " + tarifa.nome + ": " + formatarPreco(fee) + ".";
      if (tarifa.pedagio) textoFrete += " Pedágio já incluído.";
      var pedidoMinimo = minimoEntregaPorEndereco(address);
      var textoMinimo = pedidoMinimo > 0
        ? " Pedido mínimo: " + formatarPreco(pedidoMinimo) + " em produtos."
        : "";
      if (pedidoMinimo > 0 && subtotal > 0 && subtotal < pedidoMinimo) {
        textoMinimo += " Faltam " + formatarPreco(pedidoMinimo - subtotal) + " para atingir o mínimo.";
      }
      aviso.textContent = textoFrete + textoMinimo;
    });
  }

  function formatarTelefone(value) {
    var digits = String(value || "").replace(/\D/g, "");
    if (digits.length >= 12 && digits.slice(0, 2) === "55") digits = digits.slice(2);
    if (digits.length !== 10 && digits.length !== 11) return String(value || "");
    return "(" + digits.slice(0, 2) + ") " +
      (digits.length === 11
        ? digits.slice(2, 7) + "-" + digits.slice(7)
        : digits.slice(2, 6) + "-" + digits.slice(6));
  }

  function validarTelefone(value) {
    var digits = String(value || "").replace(/\D/g, "");
    if (digits.length === 10 || digits.length === 11) return true;
    return (digits.length === 12 || digits.length === 13) && digits.slice(0, 2) === "55";
  }

  function validarDados({ exigirEndereco }) {
    var data = dadosDoFormulario();
    var primeiroErro = null;
    var exigirEnderecoEntrega = exigirEndereco && !modalidadeRetirada();
    var required = exigirEnderecoEntrega
      ? ["customerName", "customerPhone", "customerCep", "customerStreet", "customerNumber", "customerDistrict", "customerCity", "customerState"]
      : ["customerName", "customerPhone"];
    if (data.paymentPayerType === "third_party") {
      required.push("customerPayerName", "customerPayerPhone");
    }

    document.querySelectorAll("#customerForm [aria-invalid='true']").forEach(function (field) { field.removeAttribute("aria-invalid"); });
    required.forEach(function (id) {
      var field = $(id);
      if (field && !String(field.value || "").trim()) {
        field.setAttribute("aria-invalid", "true");
        if (!primeiroErro) primeiroErro = field;
      }
    });

    var campoCep = $("customerCep");
    var cepDigits = texto("customerCep").replace(/\D/g, "");
    if (!modalidadeRetirada() && cepDigits.length !== 8) {
      if (campoCep) {
        campoCep.setAttribute("aria-invalid", "true");
        primeiroErro = primeiroErro || campoCep;
      }
      mostrarStatusCep("Informe um CEP válido com 8 números para entrega.", "error");
      if (campoCep) campoCep.focus();
      return false;
    }

    var campoEstado = $("customerState");
    var estado = texto("customerState");
    if (exigirEnderecoEntrega && estado && !/^[A-Za-z]{2}$/.test(estado)) {
      if (campoEstado) {
        campoEstado.setAttribute("aria-invalid", "true");
        campoEstado.focus();
      }
      avisar("Informe o estado usando a sigla de duas letras, por exemplo: SP.", "error");
      return false;
    }
    if (campoEstado && estado) campoEstado.value = estado.toUpperCase();


    var phone = $("customerPhone");
    if (data.phone && !validarTelefone(data.phone)) {
      phone.setAttribute("aria-invalid", "true");
      if (!primeiroErro) primeiroErro = phone;
      avisar("Confira o telefone/WhatsApp. Informe DDD e número.", "error");
      phone.focus();
      return false;
    }
    if (data.paymentPayerType === "third_party" && data.paymentPayerPhone && !validarTelefone(data.paymentPayerPhone)) {
      var payerPhone = $("customerPayerPhone");
      if (payerPhone) {
        payerPhone.setAttribute("aria-invalid", "true");
        payerPhone.focus();
      }
      avisar("Confira o telefone/WhatsApp de quem fará o pagamento. Informe DDD e número.", "error");
      return false;
    }
    if (primeiroErro) {
      avisar(
        exigirEnderecoEntrega
          ? "Preencha nome, telefone/WhatsApp, CEP, rua, número, bairro, cidade e estado para entrega."
          : "Preencha nome e telefone/WhatsApp.",
        "error"
      );
      primeiroErro.focus();
      return false;
    }
    limparAviso();
    return true;
  }

  function validarIntegridadePedido(items) {
    var api = window.LuxuriosaCarrinho;
    if (!api || typeof api.obterTotal !== "function" || !Array.isArray(items) || !items.length) {
      return { valido: false, motivo: "Não foi possível confirmar os itens do carrinho. Feche esta janela, atualize a página e tente novamente." };
    }

    var subtotalCalculado = 0;
    for (var i = 0; i < items.length; i += 1) {
      var item = items[i];
      var preco = Number(item && item.preco);
      var quantidade = Number(item && item.quantidade);
      if (!item || item.indisponivel) {
        return { valido: false, motivo: "Há produtos indisponíveis no carrinho. Volte ao carrinho e remova esses itens antes de continuar." };
      }
      var kitsComDadoVariavel = ["22","23","24","27","28","29"];
      if (kitsComDadoVariavel.indexOf(String(item.id)) !== -1 &&
          ["1","2","3"].indexOf(String(item.kit_variant_id || "")) === -1) {
        return { valido: false, motivo: "Escolha o Dado do Prazer incluído em cada kit variável. Remova o kit do carrinho e adicione-o novamente para selecionar a variante." };
      }
      if (item.preco === null || item.preco === undefined || item.preco === "" ||
          !Number.isFinite(preco) || preco <= 0 ||
          !Number.isInteger(quantidade) || quantidade < 1 || quantidade > 99) {
        return { valido: false, motivo: "O preço ou a quantidade de um produto não pôde ser confirmado. Feche esta janela, atualize a página e revise o carrinho." };
      }
      if (typeof api.obterResumoPrecoItem !== "function") {
        return { valido: false, motivo: "Não foi possível calcular os descontos do carrinho. Atualize a página e tente novamente." };
      }
      var resumoPreco = api.obterResumoPrecoItem(item);
      if (!resumoPreco || !Number.isFinite(Number(resumoPreco.total))) {
        return { valido: false, motivo: "Não foi possível confirmar o preço progressivo do pedido. Atualize o carrinho." };
      }
      subtotalCalculado += Number(resumoPreco.total);
    }

    var subtotalCarrinho = Number(api.obterTotal());
    if (!Number.isFinite(subtotalCarrinho) || subtotalCarrinho <= 0 ||
        Math.abs(subtotalCalculado - subtotalCarrinho) > 0.009) {
      return { valido: false, motivo: "O subtotal do pedido não confere com os itens. Feche esta janela, atualize a página e revise o carrinho." };
    }

    return { valido: true, subtotal: subtotalCalculado };
  }

  function preencherMensagem(data, quote) {
    var api = window.LuxuriosaCarrinho;
    var items = api && typeof api.obterItens === "function" ? api.obterItens() : [];
    var integridade = validarIntegridadePedido(items);
    if (!integridade.valido) {
      avisar(integridade.motivo, "error");
      return "";
    }
    if (!items.length) return "";

    var subtotal = integridade.subtotal;
    var freight = obterResumoFretePedido(data, subtotal, quote);
    var lines = [
      "\u{2764}\u{FE0F} *PEDIDO | LUXURIOSA*",
      "",
      "\u{1F6CD} *ITENS DO PEDIDO*"
    ];

    items.forEach(function (item, index) {
      var quantity = Number(item.quantidade) || 0;
      var price = Number(item.preco) || 0;
      var number = String(index + 1).padStart(2, "0");
      var resumoPrecoItem = window.LuxuriosaCarrinho.obterResumoPrecoItem(item);
      lines.push("   " + number + ". " + item.nome);
      if (String(item.id) === "11" && resumoPrecoItem) {
        lines.push("       " + quantity + "x — " + formatarPreco(resumoPrecoItem.total));
        var faixaProgressiva = "       Oferta: 1ª " + formatarPreco(resumoPrecoItem.unitPrices[0]) +
          " · 2ª " + formatarPreco(resumoPrecoItem.baseUnitPrice - 2) +
          " · 3ª+ " + formatarPreco(resumoPrecoItem.baseUnitPrice - 4) + " cada";
        if (resumoPrecoItem.quantity >= 2) {
          faixaProgressiva += " · Economia " + formatarPreco(resumoPrecoItem.savings);
        }
        lines.push(faixaProgressiva);
      } else {
        lines.push("       " + quantity + "x — " + formatarPreco(price * quantity));
      }
      if (item.kit_variant_name) {
        lines.push("       Variação: " + item.kit_variant_name);
      }
    });

    lines.push("", "\u{1F4B0} *RESUMO DOS VALORES*");
    lines.push("   Produtos: " + formatarPreco(subtotal));

    if (data.fulfillmentType === "pickup") {
      lines.push(
        "   Recebimento: retirada agendada",
        "   Frete: grátis",
        "   *TOTAL ESTIMADO: " + formatarPreco(subtotal) + "*"
      );
    } else if (freight.fee === null) {
      lines.push(
        "   Região: " + (freight.locality || "A confirmar"),
        "   Frete: a confirmar com a equipe",
        "   *TOTAL ESTIMADO: a confirmar*"
      );
    } else {
      lines.push(
        "   Região: " + freight.locality,
        "   Frete: " + formatarPreco(freight.fee),
        "   *TOTAL ESTIMADO: " + formatarPreco(freight.total) + "*"
      );
    }

    if (freight.minimum > 0 && subtotal < freight.minimum) {
      lines.push("   \u{26A0}\u{FE0F} Pedido mínimo: " + formatarPreco(freight.minimum) + " em produtos.");
    }
    if (freight.tollIncluded) {
      lines.push("   Pedágio incluído no valor do frete.");
    }

    lines.push("", "\u{1F464} *DADOS DE CONTATO*");
    lines.push("   Nome: " + data.name);
    lines.push("   WhatsApp: " + data.phone);

    if (data.fulfillmentType === "pickup") {
      lines.push(
        "",
        "\u{1F4CD} *RETIRADA*",
        "   Retirada agendada em Bauru.",
        "   Local: Rua Madre Clélia, nº 5-44, Jardim Cruzeiro do Sul, Bauru/SP.",
        "   Data pretendida: " + texto("customerPickupDate"),
        "   Horário pretendido: " + texto("customerPickupTime")
      );
    } else {
      var address = data.address || {};
      var street = [address.street, address.number].filter(Boolean).join(", ");
      if (address.complement) street += " — " + address.complement;
      lines.push(
        "",
        "\u{1F6F5} *ENDEREÇO DE ENTREGA*",
        "   " + street,
        "   " + [address.district, address.city].filter(Boolean).join(" — ") + (address.state ? "/" + address.state : "")
      );
      if (address.zip) lines.push("   CEP: " + address.zip);
      if (address.reference) lines.push("   Referência: " + address.reference);
    }

    lines.push(
      "",
      "\u{1F4AC} *PRÓXIMOS PASSOS*",
      "   A equipe confirmará a disponibilidade, o prazo e o valor final.",
      "   As instruções de pagamento serão enviadas após essa confirmação.",
      "",
      "\u{1F512} _O pedido será confirmado após a identificação do pagamento._"
    );

    return lines.join("\n");
  }

  function abrir() {
    if (!overlay) return;
    /* Invalida qualquer consulta de CEP pendente de uma etapa anterior. */
    cepConsultaId += 1;
    focusBeforeOpen = document.activeElement;
    registroPedidoTentado = false;
    freteAtual = null;
    cotacaoFreteId += 1;
    limparAviso();
    review.hidden = true;
    form.hidden = false;
    var paymentMinimumInfo = $("customerPaymentMinimumInfo");
    if (paymentMinimumInfo) {
      paymentMinimumInfo.hidden = true;
      paymentMinimumInfo.textContent = "";
    }
    preencherFormulario(null);
    var modoCarrinho = texto("cartFulfillmentMethod");
    definirValor("customerFulfillmentMode", modoCarrinho === "pickup" ? "pickup" : "delivery");
    atualizarModalidade();
    var marketingOptIn = $("customerMarketingWhatsAppOptIn");
    if (marketingOptIn) marketingOptIn.checked = false;
    overlay.hidden = false;
    atualizarAvisoFrete();
    if (window.LuxuriosaInteligencia && typeof window.LuxuriosaInteligencia.registrarEtapa === "function") {
      window.LuxuriosaInteligencia.registrarEtapa("checkout_started", window.LuxuriosaCarrinho.obterItens()).catch(function () {});
    }
    document.body.classList.add("customer-open");
    dialog.focus();
    $("customerName").focus();
  }

  function fechar() {
    if (!overlay) return;
    /* Uma resposta atrasada do ViaCEP não deve preencher um checkout futuro. */
    cepConsultaId += 1;
    overlay.hidden = true;
    document.body.classList.remove("customer-open");

    /* Limpa dados pessoais temporários ao fechar a etapa do pedido. */
    dadosAtuais = null;
    mensagemAtual = "";
    freteAtual = null;
    cotacaoFreteId += 1;
    ultimoEnderecoViaCep = "";
    if (form) form.reset();
    if (messagePreview) messagePreview.textContent = "";
    var paymentMinimumInfo = $("customerPaymentMinimumInfo");
    if (paymentMinimumInfo) {
      paymentMinimumInfo.hidden = true;
      paymentMinimumInfo.textContent = "";
    }
    if (review) review.hidden = true;
    if (form) form.hidden = false;
    limparAviso();
    mostrarStatusCep("", "info");
    atualizarModalidade();

    if (focusBeforeOpen && typeof focusBeforeOpen.focus === "function") focusBeforeOpen.focus();
    focusBeforeOpen = null;
  }

  async function revisarPedido(event) {
    if (event) event.preventDefault();
    if (!window.LuxuriosaCarrinho || !window.LuxuriosaCarrinho.obterQuantidade()) {
      avisar("Seu carrinho está vazio. Adicione um produto antes de continuar.", "error");
      return;
    }
    var itensCarrinho = window.LuxuriosaCarrinho.obterItens();
    var integridade = validarIntegridadePedido(itensCarrinho);
    if (!integridade.valido) {
      avisar(integridade.motivo, "error");
      return;
    }
    if (!validarDados({ exigirEndereco: true })) return;
    var formData = dadosDoFormulario();
    if (formData.fulfillmentType !== "pickup") {
      var minimoLocalidade = minimoEntregaPorEndereco(formData.address);
      if (minimoLocalidade > 0 && integridade.subtotal < minimoLocalidade) {
        var tarifaLocalidade = obterTarifasOficiais(formData.address);
        var nomeLocalidade = tarifaLocalidade ? tarifaLocalidade.nome : "esta localidade";
        var valorFaltante = minimoLocalidade - integridade.subtotal;
        avisar(
          "Para entrega em " + nomeLocalidade + ", o pedido mínimo é " +
          formatarPreco(minimoLocalidade) + " em produtos. Acrescente " +
          formatarPreco(valorFaltante) + " para continuar ou escolha retirada agendada em Bauru.",
          "error"
        );
        return;
      }
    }
    if (modalidadeRetirada() && !formData.pickupRequestedAt) {
      avisar("Informe a data e o horário pretendidos para a retirada.", "error");
      $("customerPickupDate").focus();
      return;
    }
    if (freteAtual && formData.fulfillmentType === "pickup") freteAtual = null;
    if (formData.fulfillmentType !== "pickup") {
      try {
        freteAtual = await obterCotacaoFrete(formData.address, "express");
      } catch (_) {
        // Falha temporária na cotação: mantém a tarifa pública normal no checkout.
        freteAtual = null;
      }
    } else {
      freteAtual = { fee: 0, locality: "Retirada agendada em Bauru", tollIncluded: false };
    }
    dadosAtuais = formData;
    mensagemAtual = preencherMensagem(dadosAtuais, freteAtual);
    if (!mensagemAtual) {
      avisar("Não foi possível montar o pedido. Confira se ainda há produtos no carrinho.", "error");
      return;
    }
    messagePreview.textContent = mensagemAtual;

    var paymentMinimumInfo = $("customerPaymentMinimumInfo");
    if (paymentMinimumInfo) {
      paymentMinimumInfo.hidden = false;
      if (dadosAtuais.fulfillmentType === "pickup") {
        paymentMinimumInfo.textContent = "Retirada gratuita em Bauru. Não há frete nem pedido mínimo de entrega.";
      } else {
        var minimoLocalidade = minimoEntregaPorEndereco(dadosAtuais.address);
        if (minimoLocalidade > 0) {
          var tarifaLocalidade = obterTarifasOficiais(dadosAtuais.address);
          var nomeLocalidade = tarifaLocalidade ? tarifaLocalidade.nome : "região informada";
          var valorFaltante = Math.max(0, minimoLocalidade - integridade.subtotal);
          paymentMinimumInfo.textContent = valorFaltante > 0
            ? "Atenção: pedido mínimo em " + nomeLocalidade + ": " + formatarPreco(minimoLocalidade) + " em produtos. Seu pedido está em " + formatarPreco(integridade.subtotal) + "; acrescente pelo menos " + formatarPreco(valorFaltante) + "."
            : "Pedido mínimo em " + nomeLocalidade + ": " + formatarPreco(minimoLocalidade) + " em produtos.";
        } else {
          paymentMinimumInfo.textContent = "Frete para esta localidade sob consulta. A equipe confirmará o valor mínimo e o valor final antes de aceitar o pedido.";
        }
      }
    }

    if (window.LuxuriosaMedicao && typeof window.LuxuriosaMedicao.registrar === "function") {
      window.LuxuriosaMedicao.registrar("checkout_review", { step: "dados_validos" });
    }
    if (window.LuxuriosaInteligencia && typeof window.LuxuriosaInteligencia.registrarEtapa === "function") {
      window.LuxuriosaInteligencia.registrarEtapa("checkout_reviewed", itensCarrinho, dadosAtuais).catch(function () {});
    }
    form.hidden = true;
    review.hidden = false;
    limparAviso();
    $("customerEditButton").focus();
  }

  function copiarMensagem() {
    if (!mensagemAtual || !dadosAtuais) {
      avisar("Revise o pedido antes de copiar a mensagem.", "error");
      return;
    }

    var apiCarrinho = window.LuxuriosaCarrinho;
    var itensAtuais = apiCarrinho && typeof apiCarrinho.obterItens === "function" ? apiCarrinho.obterItens() : [];
    if (!itensAtuais.length) {
      avisar("Seu carrinho está vazio. Adicione um produto antes de copiar a mensagem.", "error");
      return;
    }

    var integridade = validarIntegridadePedido(itensAtuais);
    if (!integridade.valido) {
      avisar(integridade.motivo, "error");
      return;
    }

    mensagemAtual = preencherMensagem(dadosAtuais, freteAtual);
    if (!mensagemAtual) {
      avisar("Não foi possível atualizar o resumo do pedido. Revise o carrinho e tente novamente.", "error");
      return;
    }
    messagePreview.textContent = mensagemAtual;

    function copiarComSelecao() {
      var campo = document.createElement("textarea");
      campo.value = mensagemAtual;
      campo.setAttribute("readonly", "");
      campo.style.position = "fixed";
      campo.style.opacity = "0";
      document.body.appendChild(campo);
      campo.select();
      campo.setSelectionRange(0, campo.value.length);
      var copiado = false;
      try {
        copiado = document.execCommand("copy");
      } catch (error) {
        copiado = false;
      }
      document.body.removeChild(campo);
      if (copiado) {
        avisar("Mensagem copiada. Se o WhatsApp não abrir, cole o texto na conversa da Luxuriosa.", "success");
      } else {
        avisar("Não foi possível copiar automaticamente. Selecione e copie o texto exibido nesta revisão.", "error");
        messagePreview.focus();
      }
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(mensagemAtual).then(function () {
        avisar("Mensagem copiada. Se o WhatsApp não abrir, cole o texto na conversa da Luxuriosa.", "success");
      }).catch(copiarComSelecao);
      return;
    }
    copiarComSelecao();
  }

  function continuarWhatsApp() {
    if (!mensagemAtual || !dadosAtuais) {
      avisar("Revise o pedido antes de abrir o WhatsApp.", "error");
      return;
    }
    var apiCarrinho = window.LuxuriosaCarrinho;
    var itensAtuais = apiCarrinho && typeof apiCarrinho.obterItens === "function" ? apiCarrinho.obterItens() : [];
    var integridade = validarIntegridadePedido(itensAtuais);
    if (!integridade.valido || !validarDados({ exigirEndereco: true })) {
      if (!integridade.valido) avisar(integridade.motivo, "error");
      return;
    }
    mensagemAtual = preencherMensagem(dadosAtuais, freteAtual);
    if (!mensagemAtual) return;
    messagePreview.textContent = mensagemAtual;
    var url = "https://api.whatsapp.com/send?phone=5514996355924&text=" + encodeURIComponent(mensagemAtual);
    if (window.LuxuriosaMedicao && typeof window.LuxuriosaMedicao.registrar === "function") {
      window.LuxuriosaMedicao.registrar("checkout_whatsapp", { method: "whatsapp", step: "pedido_encaminhado" });
    }
    var registrarPedidoAgora = !registroPedidoTentado;
    registroPedidoTentado = true;
    var pedidoRegistro = registrarPedidoAgora
      ? (window.LuxuriosaInteligencia &&
        typeof window.LuxuriosaInteligencia.registrarPedido === "function"
          ? window.LuxuriosaInteligencia.registrarPedido(itensAtuais, dadosAtuais)
          : Promise.reject(new Error("Registro de pedidos indisponível.")))
      : null;
    window.open(url, "_blank", "noopener,noreferrer");
    if (!pedidoRegistro) {
      avisar("O WhatsApp foi aberto novamente com a mensagem pronta. Revise e toque em Enviar para encaminhar sua solicitação.", "success");
      return;
    }
    avisar("O WhatsApp foi aberto com a mensagem pronta. Revise o pedido e toque em Enviar para encaminhar sua solicitação.", "success");
    pedidoRegistro.then(function (result) {
      if (!result || result.ok !== true) throw new Error("Pedido não confirmado no painel.");
      var confirmation = result.order_number
        ? "Pedido #" + result.order_number + " registrado no painel. "
        : "Pedido registrado no painel. ";
      avisar(confirmation + "No WhatsApp, revise a mensagem e toque em Enviar para encaminhar sua solicitação.", "success");
    }).catch(function () {
      avisar("O WhatsApp foi aberto, mas não foi possível registrar o pedido no painel. Envie a mensagem normalmente e confirme o recebimento com a equipe.", "error");
    });
  }


  function iniciarFinalizacao() {
    if (!window.LuxuriosaCarrinho || !window.LuxuriosaCarrinho.obterQuantidade()) return;
    abrir();
  }


  function iniciar() {
    overlay = $("customerOverlay");
    dialog = overlay && overlay.querySelector(".customer-dialog");
    form = $("customerForm");
    review = $("customerReview");
    statusBox = $("customerStatus");
    messagePreview = $("customerMessagePreview");
    if (!overlay || !dialog || !form || !review) return;
    atualizarModalidade();
    atualizarCamposPagador();
    var payerType = $("customerPayerType");
    if (payerType) payerType.addEventListener("change", atualizarCamposPagador);
    var fulfillmentMode = $("customerFulfillmentMode");
    if (fulfillmentMode) fulfillmentMode.addEventListener("change", atualizarModalidade);
    ["customerCity", "customerDistrict", "customerState"].forEach(function (id) {
      var field = $(id);
      if (field) field.addEventListener("change", atualizarAvisoFrete);
    });
form.addEventListener("submit", revisarPedido);
    $("customerClose").addEventListener("click", fechar);
    $("customerCancel").addEventListener("click", fechar);
    $("customerEditButton").addEventListener("click", function () { review.hidden = true; form.hidden = false; $("customerName").focus(); });
    var whatsappButton = $("customerWhatsAppButton");
    if (whatsappButton) whatsappButton.addEventListener("click", continuarWhatsApp);
    var copyButton = $("customerCopyButton");
    if (copyButton) copyButton.addEventListener("click", copiarMensagem);
    overlay.addEventListener("click", function (event) { if (event.target === overlay) fechar(); });
    dialog.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { event.preventDefault(); fechar(); }
      if (event.key === "Tab") {
        var focusable = Array.prototype.slice.call(dialog.querySelectorAll("a[href]:not([tabindex='-1']), button:not([disabled]):not([hidden]), input:not([disabled]):not([hidden]), select:not([disabled]):not([hidden]), textarea:not([disabled]):not([hidden]), [tabindex='0']")).filter(function (el) { return el.offsetParent !== null; });
        if (!focusable.length) return;
        var first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    var campoTelefonePagador = $("customerPayerPhone");
    if (campoTelefonePagador) campoTelefonePagador.addEventListener("input", function () {
      var digits = this.value.replace(/\D/g, "").slice(0, 13);
      if (digits.length >= 10) this.value = formatarTelefone(digits);
      this.removeAttribute("aria-invalid");
    });
    var campoTelefone = $("customerPhone");
    if (campoTelefone) campoTelefone.addEventListener("input", function () {
      var digits = this.value.replace(/\D/g, "").slice(0, 13);
      if (digits.length >= 10) this.value = formatarTelefone(digits);
      this.removeAttribute("aria-invalid");
    });
    ["customerName", "customerPhone", "customerPayerName", "customerPayerPhone", "customerStreet", "customerNumber", "customerDistrict", "customerCity", "customerState"].forEach(function (id) {
      var campo = $(id);
      if (!campo) return;
      campo.addEventListener("input", function () {
        this.removeAttribute("aria-invalid");
      });
    });
    ["customerCity", "customerState"].forEach(function (id) {
      var field = $(id);
      if (field) field.addEventListener("input", function () {
        atualizarAvisoFrete();
          });
    });
    var campoEstado = $("customerState");
    if (campoEstado) {
      campoEstado.addEventListener("input", function () {
        this.value = this.value.replace(/[^a-z]/gi, "").slice(0, 2).toUpperCase();
        this.removeAttribute("aria-invalid");
      });
    }
    var campoCep = $("customerCep");
    var botaoCep = $("customerCepSearch");
    if (campoCep && botaoCep) {
      campoCep.addEventListener("input", function () {
        this.value = formatarCep(this.value);
        this.removeAttribute("aria-invalid");
        mostrarStatusCep("", "info");
      });
      campoCep.addEventListener("blur", function () {
        if (this.value.replace(/\D/g, "").length === 8) consultarCep();
      });
      campoCep.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          consultarCep();
        }
      });
      botaoCep.addEventListener("click", consultarCep);
    }
  }

  window.LuxuriosaClientes = {
    iniciarFinalizacao: iniciarFinalizacao
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
