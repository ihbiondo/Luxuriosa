/* =========================================================
   LUXURIOSA
   CARRINHO.JS
   Carrinho local + resumo + WhatsApp
   ========================================================= */

(function () {
  "use strict";


  /* =======================================================
     CONFIGURAÇÃO
     ======================================================= */

  var STORAGE_KEY =
    "luxuriosa_carrinho";
  var RECEBIMENTO_STORAGE_KEY = "luxuriosa_recebimento";
  var LOCAL_UPDATED_AT_KEY = STORAGE_KEY + "_updated_at";
  var LOCAL_DIRTY_KEY = STORAGE_KEY + "_account_dirty";
  var LOCAL_OWNER_KEY = STORAGE_KEY + "_account_owner";
  var SUPABASE_URL = "https://byiykxfugvxuowueuxca.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_LaMbeWQ1PNANEQ85SD_35Q_wDzswy8y";
  var CUSTOMER_CART_REST_URL = SUPABASE_URL + "/rest/v1/customer_carts";
  var CUSTOMER_AUTH_STORAGE_KEY = "sb-byiykxfugvxuowueuxca-auth-token";
  var ACCOUNT_CART_SYNC_CONSENT_VERSION = "luxuriosa-account-cart-sync-v1-2026-12";
  var accountCartSaveTimer = null;
  var accountCartWriteChain = Promise.resolve();
  var cartMutationVersion = 0;
  var accountCartSyncReady = false;
  var accountCartPendingSave = false;

  var FALLBACK_WHATSAPP =
    "5514996355924";

  var MAX_QUANTIDADE = 99;
  var VARIABLE_DICE_KIT_IDS = new Set(["22","23","24","27","28","29"]);
  var DICE_VARIANTS = {
    "2": { id: "2", name: "Hétero" },
    "1": { id: "1", name: "Gay" },
    "3": { id: "3", name: "Lésbico" }
  };
  var DICE_CHOICE_IDS = { "1": "2", "2": "1", "3": "3" };

  var carrinho = [];
  var catalogoSincronizado = false;
  var catalogoAtual = [];
  var focoAnteriorCarrinho = null;


  /* =======================================================
     UTILITÁRIOS
     ======================================================= */

  function $(id) {
    return document.getElementById(id);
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


  function precoDoCliente(produto) {
    // O preço cadastrado no catálogo é o mesmo para todos os clientes.
    return Number(produto && produto.preco);
  }

  function salvarPreferenciaRecebimento() {
    var metodo = $("cartFulfillmentMethod");
    try {
      localStorage.setItem(RECEBIMENTO_STORAGE_KEY, JSON.stringify({
        method: metodo ? metodo.value : ""
      }));
    } catch (_) {}
  }

  function restaurarPreferenciaRecebimento() {
    try {
      var raw = localStorage.getItem(RECEBIMENTO_STORAGE_KEY);
      if (!raw) return;
      var preference = JSON.parse(raw);
      var metodo = $("cartFulfillmentMethod");
      if (metodo && ["delivery", "pickup"].indexOf(preference.method) !== -1) {
        metodo.value = preference.method;
      }
    } catch (_) {}
  }


  function obterWhatsApp() {

    if (
      window.LuxuriosaCatalogo &&
      typeof window.LuxuriosaCatalogo.obterConfig ===
        "function"
    ) {

      var config =
        window.LuxuriosaCatalogo.obterConfig();


      if (
        config &&
        config.whatsapp
      ) {

        var numero =
          String(
            config.whatsapp
          ).replace(
            /\D/g,
            ""
          );


        if (numero) {
          return numero;
        }

      }

    }


    return FALLBACK_WHATSAPP;

  }


  function abrirWhatsApp(
    mensagem
  ) {

    var numero =
      obterWhatsApp();


    var url =
      "https://api.whatsapp.com/send?phone=" +
      numero +
      "&text=" +
      encodeURIComponent(
        mensagem
      );


    window.open(
      url,
      "_blank",
      "noopener,noreferrer"
    );

  }


  function criarElemento(
    tag,
    classe,
    texto
  ) {

    var elemento =
      document.createElement(
        tag
      );


    if (classe) {
      elemento.className =
        classe;
    }


    if (
      texto !== undefined &&
      texto !== null
    ) {

      elemento.textContent =
        texto;

    }


    return elemento;

  }


  /* =======================================================
     STORAGE
     ======================================================= */

  function salvar(preservarTimestamp) {

    try {

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(carrinho)
      );

      if (preservarTimestamp !== true) {
        cartMutationVersion += 1;
        localStorage.setItem(LOCAL_DIRTY_KEY, "1");
        agendarSalvamentoCarrinhoDaConta();
      }

      if (window.LuxuriosaInteligencia && typeof window.LuxuriosaInteligencia.registrarCarrinho === "function") {
        window.LuxuriosaInteligencia.registrarCarrinho(carrinho);
      }

    } catch (erro) {

      console.warn(
        "Luxuriosa: não foi possível salvar o carrinho.",
        erro
      );

    }

  }


  function lerSessaoConta() {
    try {
      var raw = localStorage.getItem(CUSTOMER_AUTH_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }


  function gravarSessaoConta(session) {
    try {
      localStorage.setItem(CUSTOMER_AUTH_STORAGE_KEY, JSON.stringify(session));
    } catch (erro) {
      console.warn("Luxuriosa: não foi possível atualizar a sessão da conta.", erro);
    }
  }


  function obterProprietarioCarrinhoLocal() {
    try {
      return localStorage.getItem(LOCAL_OWNER_KEY) || "";
    } catch (_) {
      return "";
    }
  }


  function definirProprietarioCarrinhoLocal(userId) {
    try {
      if (userId) localStorage.setItem(LOCAL_OWNER_KEY, userId);
      else localStorage.removeItem(LOCAL_OWNER_KEY);
    } catch (erro) {
      console.warn("Luxuriosa: não foi possível registrar a conta vinculada ao carrinho local.", erro);
    }
  }


  function limparCarrinhoLocalVinculado() {
    carrinho = [];
    try {
      localStorage.removeItem(LOCAL_UPDATED_AT_KEY);
      localStorage.removeItem(LOCAL_DIRTY_KEY);
    } catch (_) {}
    definirProprietarioCarrinhoLocal("");
    salvar(true);
    renderizar();
  }


  function obterTokenAcessoConta() {
    var session = lerSessaoConta();
    return session && session.access_token ? session.access_token : "";
  }


  function cabecalhosConta(token, json) {
    var headers = {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      authorization: "Bearer " + token
    };
    if (json) headers["content-type"] = "application/json";
    return headers;
  }


  function renovarSessaoConta() {
    var session = lerSessaoConta();
    if (!session || !session.refresh_token) return Promise.resolve(null);
    return fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        "content-type": "application/json"
      },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
      cache: "no-store"
    }).then(function (response) {
      if (!response.ok) return null;
      return response.json();
    }).then(function (fresh) {
      if (!fresh || !fresh.access_token || !fresh.refresh_token) return null;
      gravarSessaoConta(Object.assign({}, session, fresh));
      return fresh.access_token;
    }).catch(function () {
      return null;
    });
  }


  function obterTokenValidoConta(forceRefresh) {
    var session = lerSessaoConta();
    if (!session || !session.access_token) return Promise.resolve("");
    var expiresAt = Number(session.expires_at || 0) * 1000;
    var shouldRefresh = forceRefresh === true ||
      (expiresAt > 0 && expiresAt < Date.now() + 60000);
    if (!shouldRefresh) return Promise.resolve(session.access_token);
    return renovarSessaoConta().then(function (token) {
      if (token) return token;
      var stillValid = expiresAt <= 0 || expiresAt > Date.now();
      return forceRefresh || !stillValid ? "" : session.access_token;
    });
  }


  function requisicaoConta(url, options, retry) {
    return obterTokenValidoConta(false).then(function (token) {
      if (!token) return null;
      var requestOptions = Object.assign({}, options, {
        headers: Object.assign({}, options.headers || {}, cabecalhosConta(token, options.json === true))
      });
      delete requestOptions.json;
      return fetch(url, requestOptions).then(function (response) {
        if (response.status !== 401 || retry === false) return response;
        return obterTokenValidoConta(true).then(function (freshToken) {
          if (!freshToken) return response;
          requestOptions.headers = Object.assign({}, options.headers || {}, cabecalhosConta(freshToken, options.json === true));
          return fetch(url, requestOptions);
        });
      });
    });
  }


  function obterUsuarioConta() {
    return requisicaoConta(SUPABASE_URL + "/auth/v1/user", {
      method: "GET",
      cache: "no-store"
    }).then(function (response) {
      if (!response) {
        /* Sem token utilizável após renovação, remove a cópia local privada. */
        if (obterProprietarioCarrinhoLocal()) limparCarrinhoLocalVinculado();
        return null;
      }
      if (!response.ok) {
        if ((response.status === 401 || response.status === 403) && obterProprietarioCarrinhoLocal()) {
          limparCarrinhoLocalVinculado();
        }
        return null;
      }
      return response.json();
    }).then(function (user) {
      return user && typeof user.id === "string" ? user.id : null;
    });
  }


  function consultarConsentimentoCarrinho(userId) {
    if (!userId) return Promise.resolve(false);
    var query = "?select=granted,consent_text_version,created_at" +
      "&user_id=eq." + encodeURIComponent(userId) +
      "&purpose=eq.account_cart_sync&order=created_at.desc&limit=1";
    return requisicaoConta(SUPABASE_URL + "/rest/v1/account_data_consents" + query, {
      method: "GET",
      cache: "no-store"
    }).then(function (response) {
      if (!response || !response.ok) return false;
      return response.json();
    }).then(function (rows) {
      var latest = Array.isArray(rows) && rows.length ? rows[0] : null;
      return Boolean(
        latest &&
        latest.granted === true &&
        latest.consent_text_version === ACCOUNT_CART_SYNC_CONSENT_VERSION
      );
    });
  }


  function itensMinimosDaConta(items) {
    return (Array.isArray(items) ? items : []).slice(0, 80).map(function (item) {
      var id = item && item.id != null ? String(item.id).trim() : "";
      var quantity = Math.floor(Number(item && item.quantidade));
      if (!id || !Number.isFinite(quantity) || quantity < 1) return null;
      var result = {
        id: id.slice(0, 100),
        quantidade: Math.min(quantity, MAX_QUANTIDADE)
      };
      if (VARIABLE_DICE_KIT_IDS.has(result.id) && DICE_VARIANTS[String(item.kit_variant_id || "")]) {
        result.kit_variant_id = String(item.kit_variant_id);
      }
      return result;
    }).filter(Boolean);
  }


  function salvarCarrinhoNaConta(userId, items) {
    var normalizedItems = itensMinimosDaConta(items);
    var snapshotKey = JSON.stringify(normalizedItems);
    var mutationVersionAtSave = cartMutationVersion;
    var payload = {
      user_id: userId,
      items: normalizedItems
    };

    accountCartWriteChain = accountCartWriteChain.catch(function () {}).then(function () {
      /*
       * A preparação do snapshot e o envio podem ficar separados por uma gravação
       * anterior. Se o carrinho mudou nesse intervalo, descarta o snapshot antigo:
       * uma gravação atrasada nunca pode sobrescrever uma limpeza mais recente.
       */
      if (
        cartMutationVersion !== mutationVersionAtSave ||
        JSON.stringify(itensMinimosDaConta(carrinho)) !== snapshotKey
      ) {
        return { ok: true, skipped: true, stale: true };
      }

      return requisicaoConta(CUSTOMER_CART_REST_URL + "?on_conflict=user_id", {
        method: "POST",
        json: true,
        headers: { prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(payload),
        cache: "no-store"
      }).then(function (response) {
        if (!response || !response.ok) {
          if (!response) return null;
          return response.text().then(function (detail) {
            throw new Error("Não foi possível sincronizar o carrinho da conta (" + response.status + "). " + detail.slice(0, 180));
          });
        }
        return response.json().then(function (rows) {
          var updatedAt = Array.isArray(rows) && rows[0] ? Date.parse(rows[0].updated_at || "") : 0;
          if (updatedAt) {
            try { localStorage.setItem(LOCAL_UPDATED_AT_KEY, String(updatedAt)); } catch (_) {}
          }
          if (
            cartMutationVersion === mutationVersionAtSave &&
            JSON.stringify(itensMinimosDaConta(carrinho)) === snapshotKey
          ) {
            try { localStorage.removeItem(LOCAL_DIRTY_KEY); } catch (_) {}
          }
          return { ok: true, updatedAt: updatedAt || 0 };
        });
      });
    });

    return accountCartWriteChain;
  }


  function agendarSalvamentoCarrinhoDaConta() {
    if (!obterTokenAcessoConta()) return;
    if (!accountCartSyncReady) {
      accountCartPendingSave = true;
      return;
    }
    if (accountCartSaveTimer !== null) window.clearTimeout(accountCartSaveTimer);
    accountCartSaveTimer = window.setTimeout(function () {
      accountCartSaveTimer = null;
      obterUsuarioConta().then(function (userId) {
        if (!userId) return;
        var owner = obterProprietarioCarrinhoLocal();
        if (owner && owner !== userId) return sincronizarCarrinhoDaConta();
        return consultarConsentimentoCarrinho(userId).then(function (granted) {
          if (!granted) return { skipped: true, consentRequired: true };
          return salvarCarrinhoNaConta(userId, carrinho.slice()).then(function (result) {
            definirProprietarioCarrinhoLocal(userId);
            return result;
          });
        });
      }).catch(function (erro) {
        console.warn("Luxuriosa: sincronização do carrinho da conta indisponível.", erro);
      });
    }, 650);
  }


  function buscarCatalogoParaRestauracao() {
    return fetch("/data/produtos.json", { cache: "no-cache" }).then(function (response) {
      if (!response.ok) throw new Error("Catálogo indisponível para recuperar o carrinho.");
      return response.json();
    }).then(function (data) {
      if (!data || !Array.isArray(data.produtos)) throw new Error("Formato do catálogo inválido.");
      return data.produtos;
    });
  }


  function montarCarrinhoDaConta(items, products) {
    var acumulados = [];
    (Array.isArray(items) ? items : []).slice(0, 80).forEach(function (raw) {
      if (!raw || raw.id == null) return;
      var id = String(raw.id).trim();
      var quantidade = Math.floor(Number(raw.quantidade));
      if (!id || !Number.isFinite(quantidade) || quantidade < 1) return;
      quantidade = Math.min(quantidade, MAX_QUANTIDADE);

      var existing = acumulados.find(function (item) {
        return item.id === id;
      });
      if (existing) {
        if (!VARIABLE_DICE_KIT_IDS.has(id) ||
            String(existing.kit_variant_id || "") === String(raw.kit_variant_id || "")) {
          existing.quantidade = Math.min(existing.quantidade + quantidade, MAX_QUANTIDADE);
        }
        return;
      }

      var product = products.find(function (candidate) {
        return candidate && String(candidate.id) === id;
      });
      var variantId = String(raw.kit_variant_id || "");
      var item = normalizarItem({
        id: id,
        nome: product ? product.nome : "Produto fora do catálogo",
        preco: product ? product.preco : 0,
        precoRegular: product ? product.precoAntigo : null,
        imagem: product ? product.imagem : "",
        categoria: product ? product.categoria : "",
        tamanhos: product ? product.tamanhos : "",
        quantidade: quantidade,
        kit_variant_id: variantId,
        indisponivel: !product || product.esgotado === true || product.sobConsulta === true,
        motivoIndisponibilidade: !product
          ? "Este produto não está mais no catálogo. Remova-o para continuar."
          : product.esgotado
            ? "Produto marcado como esgotado. Remova-o ou confirme a reposição no WhatsApp."
            : product.sobConsulta
              ? "Produto disponível somente sob consulta. Remova-o e consulte pelo botão do catálogo."
              : ""
      });
      if (item) acumulados.push(item);
    });
    return acumulados;
  }


  function mesclarCarrinhos(localItems, accountItems) {
    var merged = localItems.map(function (item) {
      return Object.assign({}, item);
    });

    accountItems.forEach(function (remoteItem) {
      var existing = merged.find(function (item) {
        return String(item.id) === String(remoteItem.id);
      });
      if (!existing) {
        merged.push(Object.assign({}, remoteItem));
        return;
      }

      var sameVariant = String(existing.kit_variant_id || "") === String(remoteItem.kit_variant_id || "");
      if (!VARIABLE_DICE_KIT_IDS.has(String(existing.id)) || sameVariant) {
        /* O mesmo item presente nas duas cópias não deve dobrar a quantidade. */
        existing.quantidade = Math.max(
          Number(existing.quantidade || 0),
          Number(remoteItem.quantidade || 0)
        );
      }
      /* Variantes diferentes do mesmo kit não são somadas nem misturadas.
         Mantemos a escolha já presente no navegador atual. */
    });

    return merged;
  }


  function sincronizarCarrinhoDaContaInterna() {
    if (!obterTokenAcessoConta()) {
      /* Não deixa o carrinho pessoal exposto depois que a conta sai do navegador. */
      if (obterProprietarioCarrinhoLocal()) limparCarrinhoLocalVinculado();
      return Promise.resolve({ skipped: true });
    }

    return obterUsuarioConta().then(function (userId) {
      if (!userId) return { skipped: true };

      var previousOwner = obterProprietarioCarrinhoLocal();
      if (previousOwner && previousOwner !== userId) {
        /* Em computador compartilhado, nunca transfere itens de uma conta para outra. */
        limparCarrinhoLocalVinculado();
      }

      return consultarConsentimentoCarrinho(userId).then(function (granted) {
        if (!granted) {
          /* O vínculo local evita misturar carrinhos entre contas neste navegador.
             Sem autorização, nenhum conteúdo é lido ou gravado na nuvem. */
          definirProprietarioCarrinhoLocal(userId);
          return { skipped: true, consentRequired: true };
        }

        var query = "?select=user_id,items,updated_at&user_id=eq." +
          encodeURIComponent(userId) + "&limit=1";
        return requisicaoConta(CUSTOMER_CART_REST_URL + query, {
          method: "GET",
          cache: "no-store"
        }).then(function (response) {
          if (!response || !response.ok) {
            if (!response) return { skipped: true };
            return response.text().then(function (detail) {
              throw new Error("Não foi possível consultar o carrinho da conta (" + response.status + "). " + detail.slice(0, 180));
            });
          }
          return response.json();
        }).then(function (rows) {
        if (!Array.isArray(rows)) return { skipped: true };
        var remote = rows.length ? rows[0] : null;
        var localItems = carrinho.slice();
        var localUpdatedAt = 0;
        try {
          localUpdatedAt = Number(localStorage.getItem(LOCAL_UPDATED_AT_KEY)) || 0;
        } catch (_) {}
        var localDirty = false;
        try {
          localDirty = localStorage.getItem(LOCAL_DIRTY_KEY) === "1";
        } catch (_) {}
        /* Carrinhos criados antes da sincronização por conta são tratados como
           carrinhos de visitante e mesclados na primeira autenticação. */
        if (!localDirty && !localUpdatedAt && localItems.length) localDirty = true;

        if (!remote) {
          if (localItems.length) {
            return salvarCarrinhoNaConta(userId, localItems).then(function () {
              definirProprietarioCarrinhoLocal(userId);
              return { restored: false, saved: true };
            });
          }
          definirProprietarioCarrinhoLocal(userId);
          return { restored: false, saved: false };
        }

        if (!Array.isArray(remote.items)) {
          throw new Error("O carrinho salvo na conta possui um formato inválido.");
        }

        var remoteUpdatedAt = Date.parse(remote.updated_at || "") || 0;
        var mutationVersionAtSnapshot = cartMutationVersion;

        return buscarCatalogoParaRestauracao().then(function (products) {
          var accountItems = montarCarrinhoDaConta(remote.items, products);

          if (cartMutationVersion !== mutationVersionAtSnapshot) {
            localItems = carrinho.slice();
            localDirty = true;
          }

          if (localDirty) {
            if (localItems.length) {
              carrinho = mesclarCarrinhos(localItems, accountItems);
            } else {
              /* Uma limpeza local ainda não sincronizada também é uma alteração. */
              carrinho = [];
            }
            definirProprietarioCarrinhoLocal(userId);
            salvar();
            renderizar();
            return {
              restored: accountItems.length > 0,
              merged: localItems.length > 0 && accountItems.length > 0,
              itemCount: quantidadeTotal()
            };
          }

          /* O estado da conta vence cópias locais já sincronizadas, inclusive
             snapshots vazios; assim, uma limpeza noutro dispositivo persiste. */
          carrinho = accountItems;
          definirProprietarioCarrinhoLocal(userId);
          salvar(true);
          try {
            if (remoteUpdatedAt) localStorage.setItem(LOCAL_UPDATED_AT_KEY, String(remoteUpdatedAt));
            localStorage.removeItem(LOCAL_DIRTY_KEY);
          } catch (_) {}
          renderizar();
          return { restored: accountItems.length > 0, itemCount: quantidadeTotal() };
        });
      });
      });
    }).catch(function (erro) {
      console.warn("Luxuriosa: não foi possível recuperar o carrinho da conta.", erro);
      return { error: true };
    });
  }


  function sincronizarCarrinhoDaConta() {
    accountCartSyncReady = false;
    return sincronizarCarrinhoDaContaInterna().then(function (result) {
      if (result && result.error === true) {
        /* Falha na leitura inicial: não grava por cima de um snapshot remoto
           que ainda não foi possível reconciliar. A próxima tentativa reabre a fila. */
        accountCartSyncReady = false;
        return result;
      }
      accountCartSyncReady = true;
      if (accountCartPendingSave) {
        accountCartPendingSave = false;
        agendarSalvamentoCarrinhoDaConta();
      }
      return result;
    }).catch(function (erro) {
      accountCartSyncReady = false;
      throw erro;
    });
  }


  window.addEventListener("online", function () {
    if (!accountCartSyncReady && obterTokenAcessoConta()) {
      sincronizarCarrinhoDaConta();
    }
  });


  function normalizarItem(
    item
  ) {

    if (
      !item ||
      (typeof item.id !== "string" && typeof item.id !== "number") ||
      String(item.id).trim() === ""
    ) {
      return null;
    }

    var idNormalizado = String(item.id).trim();
    var precoNormalizado = Number(item.preco);
    if (!Number.isFinite(precoNormalizado) || precoNormalizado <= 0) {
      precoNormalizado = 0;
    }

    var quantidade =
      Number(
        item.quantidade
      );


    if (
      !Number.isFinite(
        quantidade
      ) ||
      quantidade < 1
    ) {
      quantidade = 1;
    }


    quantidade =
      Math.min(
        Math.floor(
          quantidade
        ),
        MAX_QUANTIDADE
      );


    return {

      id: idNormalizado,

      nome:
        String(
          item.nome ||
          "Produto Luxuriosa"
        ),

      preco:
        precoNormalizado,

      precoRegular:
        Number.isFinite(Number(item.precoRegular)) && Number(item.precoRegular) > 0
          ? Number(item.precoRegular)
          : null,

      imagem:
        String(
          item.imagem ||
          ""
        ),

      categoria:
        String(
          item.categoria ||
          ""
        ),

      tamanhos:
        String(
          item.tamanhos ||
          ""
        ),

      quantidade:
        quantidade,

      kit_variant_id:
        VARIABLE_DICE_KIT_IDS.has(idNormalizado) && DICE_VARIANTS[String(item.kit_variant_id)]
          ? String(item.kit_variant_id)
          : null,

      kit_variant_name:
        VARIABLE_DICE_KIT_IDS.has(idNormalizado) && DICE_VARIANTS[String(item.kit_variant_id)]
          ? DICE_VARIANTS[String(item.kit_variant_id)].name
          : "",

      indisponivel:
        Boolean(item.indisponivel) ||
        (VARIABLE_DICE_KIT_IDS.has(idNormalizado) && !DICE_VARIANTS[String(item.kit_variant_id)]),

      motivoIndisponibilidade:
        String(item.motivoIndisponibilidade || (
          VARIABLE_DICE_KIT_IDS.has(idNormalizado) && !DICE_VARIANTS[String(item.kit_variant_id)]
            ? "Escolha novamente o Dado do Prazer incluído neste kit antes de finalizar."
            : ""
        )),

      avisoPrecoAlterado:
        Boolean(item.avisoPrecoAlterado),

      precoAnteriorCatalogo:
        Number.isFinite(Number(item.precoAnteriorCatalogo)) &&
        Number(item.precoAnteriorCatalogo) > 0
          ? Number(item.precoAnteriorCatalogo)
          : null

    };

  }


  function carregar() {

    try {

      var dados =
        localStorage.getItem(
          STORAGE_KEY
        );


      if (!dados) {

        carrinho = [];

        return;

      }


      var convertido =
        JSON.parse(
          dados
        );


      if (
        !Array.isArray(
          convertido
        )
      ) {

        carrinho = [];

        return;

      }


      var itensNormalizados = convertido
        .map(normalizarItem)
        .filter(function (item) {
          return item !== null;
        });

      /* Consolida IDs repetidos em carrinhos antigos e limita a quantidade total por produto. */
      carrinho = [];
      itensNormalizados.forEach(function (item) {
        var existente = carrinho.find(function (atual) {
          return atual.id === item.id;
        });
        if (!existente) {
          carrinho.push(item);
          return;
        }

        existente.quantidade = Math.min(
          existente.quantidade + item.quantidade,
          MAX_QUANTIDADE
        );
        if (item.indisponivel) {
          existente.indisponivel = true;
          existente.motivoIndisponibilidade = item.motivoIndisponibilidade ||
            existente.motivoIndisponibilidade;
        }
      });

      salvar(true);

    } catch (erro) {

      console.warn(
        "Luxuriosa: carrinho inválido.",
        erro
      );


      carrinho = [];

      try {

        localStorage.removeItem(
          STORAGE_KEY
        );

      } catch (erroStorage) {

        console.warn(
          "Luxuriosa: não foi possível limpar o carrinho inválido.",
          erroStorage
        );

      }

    }

  }


  /* =======================================================
     CARRINHO
     ======================================================= */

  function adicionar(
    produto,
    quantidade
  ) {

    if (
      !produto ||
      produto.esgotado ||
      produto.sobConsulta
    ) {
      return;
    }

    var precoOriginal = precoDoCliente(produto);
    var precoProduto = Number(precoOriginal);
    if (
      precoOriginal === null ||
      precoOriginal === undefined ||
      precoOriginal === "" ||
      !Number.isFinite(precoProduto) ||
      precoProduto <= 0
    ) {
      window.alert("Não foi possível confirmar o preço deste produto. Atualize a página ou consulte o atendimento antes de adicioná-lo ao carrinho.");
      return;
    }


    var idOriginal = produto.id;
    if (
      (typeof idOriginal !== "string" && typeof idOriginal !== "number") ||
      String(idOriginal).trim() === "" ||
      (typeof idOriginal === "number" && !Number.isFinite(idOriginal))
    ) {
      window.alert("Não foi possível identificar este produto com segurança. Atualize a página e tente novamente.");
      return;
    }

    /* Mantém os IDs consistentes entre catálogo, carrinho e armazenamento local. */
    var id = String(idOriginal).trim();
    var kitVariantId = null;
    var kitVariantName = "";

    if (VARIABLE_DICE_KIT_IDS.has(id)) {
      var choice = window.prompt(
        "Escolha o Dado do Prazer incluído neste kit:\n1 — Hétero\n2 — Gay\n3 — Lésbico\n\nO dado é gratuito e acompanha o kit.",
        "1"
      );
      if (choice === null) return;
      var variantId = DICE_CHOICE_IDS[String(choice).trim()];
      var variant = DICE_VARIANTS[variantId];
      if (!variant) {
        window.alert("Escolha inválida. Informe 1, 2 ou 3.");
        return;
      }
      kitVariantId = variant.id;
      kitVariantName = variant.name;
    }

    quantidade =
      Number(
        quantidade
      );


    if (
      !Number.isFinite(
        quantidade
      ) ||
      quantidade < 1
    ) {

      quantidade = 1;

    }


    quantidade =
      Math.min(
        Math.floor(
          quantidade
        ),
        MAX_QUANTIDADE
      );


    var existente =
      carrinho.find(
        function (item) {

          return String(item.id) === String(id);

        }
      );


    if (existente) {
      if (VARIABLE_DICE_KIT_IDS.has(id) && String(existente.kit_variant_id || "") !== kitVariantId) {
        window.alert("Este kit já está no carrinho com o Dado do Prazer — " +
          (existente.kit_variant_name || "ainda não escolhido") +
          ". Remova o kit antes de escolher outra variante.");
        return;
      }

      existente.quantidade =
        Math.min(
          existente.quantidade +
            quantidade,
          MAX_QUANTIDADE
        );

    } else {

      carrinho.push({

        id:
          id,

        nome:
          produto.nome ||
          "Produto Luxuriosa",

        preco:
          Number(precoProduto) || 0,

        precoRegular:
          Number(produto.precoAntigo) || null,

        imagem:
          produto.imagem ||
          "",

        categoria:
          produto.categoria ||
          "",

        tamanhos:
          produto.tamanhos ||
          "",

        quantidade:
          quantidade,

        kit_variant_id:
          kitVariantId,

        kit_variant_name:
          kitVariantName

      });

    }


    salvar();

    renderizar();

    if (window.LuxuriosaMedicao && typeof window.LuxuriosaMedicao.registrar === "function") {
      window.LuxuriosaMedicao.registrar("cart_item_added", { quantity: quantidade });
    }
    if (window.LuxuriosaInteligencia && typeof window.LuxuriosaInteligencia.registrarEvento === "function") {
      window.LuxuriosaInteligencia.registrarEvento("add_to_cart", { product_id: id, quantity: quantidade });
    }

    abrirCarrinho();

  }


  function focarAposRemocao(indiceAnterior) {
    var botoesRemover = $("cartItems")
      ? $("cartItems").querySelectorAll(".cart-remove")
      : [];

    if (botoesRemover.length) {
      botoesRemover[Math.min(indiceAnterior, botoesRemover.length - 1)].focus();
      return;
    }

    var tituloVazio = $("cartEmpty") ? $("cartEmpty").querySelector("h3") : null;
    if (tituloVazio) tituloVazio.focus();
  }


  function remover(
    id
  ) {

    var indiceAnterior = carrinho.findIndex(function (item) {
      return String(item.id) === String(id);
    });

    carrinho =
      carrinho.filter(
        function (item) {

          return (
            String(
              item.id
            ) !==
            String(id)
          );

        }
      );


    salvar();

    renderizar();
    focarAposRemocao(Math.max(0, indiceAnterior));

  }


  function alterarQuantidade(
    id,
    quantidade
  ) {

    var item =
      carrinho.find(
        function (produto) {

          return (
            String(
              produto.id
            ) ===
            String(id)
          );

        }
      );


    if (!item) {
      return;
    }


    quantidade =
      Number(
        quantidade
      );


    if (
      !Number.isFinite(
        quantidade
      )
    ) {
      return;
    }


    quantidade =
      Math.floor(
        quantidade
      );


    if (
      quantidade <= 0
    ) {

      remover(id);

      return;

    }


    var quantidadeAnterior = item.quantidade;
    item.quantidade =
      Math.min(
        Math.max(
          1,
          quantidade
        ),
        MAX_QUANTIDADE
      );


    salvar();

    renderizar();

    /* A lista é reconstruída a cada alteração; devolve o foco ao controle
       equivalente para que a navegação por teclado não se perca. */
    var linhaAtualizada = $("cartItems")
      ? $("cartItems").querySelector('[data-product-id="' + String(id).replace(/"/g, '\\"') + '"]')
      : null;
    if (linhaAtualizada) {
      var botoesQuantidade = linhaAtualizada.querySelectorAll(".cart-qty-btn");
      var diminuirAtual = botoesQuantidade[0];
      var aumentarAtual = botoesQuantidade[1];
      var controlePreferido = item.quantidade > quantidadeAnterior
        ? aumentarAtual
        : diminuirAtual;
      var controleAlternativo = item.quantidade > quantidadeAnterior
        ? diminuirAtual
        : aumentarAtual;
      if (controlePreferido && !controlePreferido.disabled) {
        controlePreferido.focus();
      } else if (controleAlternativo && !controleAlternativo.disabled) {
        controleAlternativo.focus();
      }
    }

  }


  function limpar() {

    carrinho = [];

    salvar();

    renderizar();

    var tituloVazio = $("cartEmpty") ? $("cartEmpty").querySelector("h3") : null;
    if (tituloVazio) tituloVazio.focus();

  }


  /* =======================================================
     CÁLCULOS
     ======================================================= */

  function quantidadeTotal() {

    return carrinho.reduce(
      function (
        total,
        item
      ) {

        return (
          total +
          Number(
            item.quantidade
          )
        );

      },
      0
    );

  }


  function obterResumoPrecoItem(item) {
    var quantidadeInformada = Number(item && item.quantidade);
    var quantidade = Number.isFinite(quantidadeInformada)
      ? Math.min(MAX_QUANTIDADE, Math.max(1, Math.floor(quantidadeInformada)))
      : 1;
    var precoBase = Number(item && item.preco);
    var precoBaseCentavos = Number.isFinite(precoBase) && precoBase > 0
      ? Math.round((precoBase + Number.EPSILON) * 100)
      : 0;
    var progressivo = String(item && item.id) === "11";
    var precosUnitariosCentavos = [];
    var totalCentavos = 0;

    for (var indice = 0; indice < quantidade; indice += 1) {
      var precoUnitario = precoBaseCentavos;
      if (progressivo && indice === 1) {
        precoUnitario = Math.max(1, precoBaseCentavos - 200);
      } else if (progressivo && indice >= 2) {
        precoUnitario = Math.max(1, precoBaseCentavos - 400);
      }
      precosUnitariosCentavos.push(precoUnitario);
      totalCentavos += precoUnitario;
    }

    return {
      progressive: progressivo,
      quantity: quantidade,
      baseUnitPrice: precoBaseCentavos / 100,
      unitPrices: precosUnitariosCentavos.map(function (valor) { return valor / 100; }),
      total: totalCentavos / 100,
      savings: Math.max(0, (precoBaseCentavos * quantidade - totalCentavos) / 100)
    };
  }


  function valorTotal() {
    return carrinho.reduce(function (total, item) {
      return total + obterResumoPrecoItem(item).total;
    }, 0);
  }


  /* =======================================================
     IMAGEM DO CARRINHO
     ======================================================= */

  function preencherImagem(
    container,
    item
  ) {

    container.textContent =
      "";


    if (
      item.imagem
    ) {

      var imagem =
        criarElemento(
          "img"
        );


      imagem.src =
        item.imagem;


      imagem.alt =
        item.nome;


      imagem.loading =
        "lazy";


      imagem.onerror =
        function () {

          this.style.display =
            "none";


          if (
            container.querySelector(
              ".image-fallback"
            )
          ) {
            return;
          }


          container.appendChild(
            criarElemento(
              "span",
              "image-fallback",
              "L"
            )
          );

        };


      container.appendChild(
        imagem
      );


      return;

    }


    container.appendChild(
      criarElemento(
        "span",
        "image-fallback",
        "L"
      )
    );

  }


  /* =======================================================
     RENDERIZAÇÃO
     ======================================================= */

  function renderizar() {

    var lista =
      $("cartItems");

    var vazio =
      $("cartEmpty");

    var rodape =
      $("cartFooter");

    var contador =
      $("cartCount");

    var total =
      $("cartTotal");


    atualizarContador();


    if (!lista) {
      return;
    }


    lista.textContent =
      "";


    if (
      !carrinho.length
    ) {

      if (vazio) {
        vazio.hidden =
          false;
      }


      if (rodape) {
        rodape.hidden =
          true;
      }


      return;

    }


    if (vazio) {
      vazio.hidden =
        true;
    }


    if (rodape) {
      rodape.hidden =
        false;
    }


    carrinho.forEach(
      function (item) {

        var linha =
          criarElemento(
            "article",
            "cart-item"
          );


        linha.setAttribute(
          "data-product-id",
          String(
            item.id
          )
        );


        /* =================================================
           IMAGEM
           ================================================= */

        var imagem =
          criarElemento(
            "div",
            "cart-item-img"
          );


        preencherImagem(
          imagem,
          item
        );


        /* =================================================
           INFORMAÇÕES
           ================================================= */

        var info =
          criarElemento(
            "div",
            "cart-item-info"
          );


        if (
          item.categoria
        ) {

          info.appendChild(
            criarElemento(
              "span",
              "cart-item-category",
              item.categoria
            )
          );

        }


        info.appendChild(
          criarElemento(
            "strong",
            "cart-item-name",
            item.nome
          )
        );


        var resumoPrecoItem = obterResumoPrecoItem(item);
        var textoPrecoItem = formatarPreco(item.preco);

        if (resumoPrecoItem.progressive) {
          if (resumoPrecoItem.quantity === 1) {
            textoPrecoItem = "1ª " + formatarPreco(resumoPrecoItem.unitPrices[0]) +
              " · 2ª " + formatarPreco(resumoPrecoItem.baseUnitPrice - 2) +
              " · 3ª+ " + formatarPreco(resumoPrecoItem.baseUnitPrice - 4);
          } else if (resumoPrecoItem.quantity === 2) {
            textoPrecoItem = "1ª " + formatarPreco(resumoPrecoItem.unitPrices[0]) +
              " + 2ª " + formatarPreco(resumoPrecoItem.unitPrices[1]);
          } else {
            textoPrecoItem = "1ª " + formatarPreco(resumoPrecoItem.unitPrices[0]) +
              " + 2ª " + formatarPreco(resumoPrecoItem.unitPrices[1]) +
              " + " + (resumoPrecoItem.quantity - 2) + "× " +
              formatarPreco(resumoPrecoItem.unitPrices[2]);
          }
        }

        info.appendChild(
          criarElemento("span", "cart-item-price", textoPrecoItem)
        );

        if (resumoPrecoItem.progressive) {
          var mensagemProgressiva = resumoPrecoItem.quantity === 1
            ? "Adicione a 2ª por " + formatarPreco(resumoPrecoItem.baseUnitPrice - 2) +
              "; da 3ª em diante, " + formatarPreco(resumoPrecoItem.baseUnitPrice - 4) + " cada."
            : "Subtotal: " + formatarPreco(resumoPrecoItem.total) +
              " · Economia: " + formatarPreco(resumoPrecoItem.savings);
          info.appendChild(
            criarElemento("span", "cart-item-progressive-note", mensagemProgressiva)
          );
        }

        if (item.kit_variant_name) {
          info.appendChild(
            criarElemento(
              "span",
              "cart-item-category",
              "Dado incluído: " + item.kit_variant_name
            )
          );
        }

        if (item.avisoPrecoAlterado && Number(item.precoAnteriorCatalogo) > 0) {
          info.appendChild(
            criarElemento(
              "span",
              "cart-item-price-changed",
              "Preço atualizado de " + formatarPreco(item.precoAnteriorCatalogo) +
                " para " + formatarPreco(item.preco) + "."
            )
          );
        }

        if (item.indisponivel) {
          info.appendChild(
            criarElemento(
              "span",
              "cart-item-unavailable",
              item.motivoIndisponibilidade || "Confirme a disponibilidade com o atendimento."
            )
          );
        }


        /* =================================================
           CONTROLES
           ================================================= */

        var controles =
          criarElemento(
            "div",
            "cart-item-controls"
          );


        var diminuir =
          criarElemento(
            "button",
            "cart-qty-btn",
            "−"
          );


        diminuir.type =
          "button";


        diminuir.setAttribute(
          "aria-label",
          "Diminuir quantidade de " +
          item.nome
        );


        diminuir.disabled =
          item.quantidade <= 1;


        diminuir.addEventListener(
          "click",
          function () {

            alterarQuantidade(
              item.id,
              item.quantidade - 1
            );

          }
        );


        var quantidade =
          criarElemento(
            "span",
            "cart-qty",
            String(
              item.quantidade
            )
          );


        quantidade.setAttribute(
          "aria-label",
          "Quantidade: " +
          item.quantidade
        );
        quantidade.setAttribute("aria-live", "polite");
        quantidade.setAttribute("aria-atomic", "true");


        var aumentar =
          criarElemento(
            "button",
            "cart-qty-btn",
            "+"
          );


        aumentar.type =
          "button";


        aumentar.setAttribute(
          "aria-label",
          "Aumentar quantidade de " +
          item.nome
        );


        aumentar.disabled =
          item.quantidade >=
          MAX_QUANTIDADE;


        aumentar.addEventListener(
          "click",
          function () {

            alterarQuantidade(
              item.id,
              item.quantidade + 1
            );

          }
        );


        controles.appendChild(
          diminuir
        );


        controles.appendChild(
          quantidade
        );


        controles.appendChild(
          aumentar
        );


        /* =================================================
           REMOVER
           ================================================= */

        var removerBotao =
          criarElemento(
            "button",
            "cart-remove",
            "Remover"
          );


        removerBotao.type =
          "button";


        removerBotao.setAttribute(
          "aria-label",
          "Remover " +
          item.nome +
          " do carrinho"
        );


        removerBotao.addEventListener(
          "click",
          function () {

            remover(
              item.id
            );

          }
        );


        /* =================================================
           LINHA
           ================================================= */

        linha.appendChild(
          imagem
        );


        linha.appendChild(
          info
        );


        linha.appendChild(
          controles
        );


        linha.appendChild(
          removerBotao
        );


        lista.appendChild(
          linha
        );

      }
    );


    if (total) {

      total.textContent =
        formatarPreco(
          valorTotal()
        );

    }

    var finalizar = $("cartCheckout");
    var resumoRecebimento = atualizarResumoRecebimento();

    if (finalizar) {
      /* Mantém o botão acessível; a validação orienta o próximo campo necessário. */
      finalizar.disabled = carrinho.length === 0;
      finalizar.setAttribute("aria-disabled", finalizar.disabled ? "true" : "false");
      finalizar.title = finalizar.disabled
        ? "Adicione produtos para continuar."
        : !resumoRecebimento.valid
          ? "Escolha a forma de recebimento para continuar."
          : "Enviar o resumo do carrinho, frete e total estimado pelo WhatsApp.";
    }

    if (contador) {

      contador.textContent =
        String(
          quantidadeTotal()
        );


      contador.hidden =
        false;

    }

  }


  function atualizarContador() {

    var contador =
      $("cartCount");


    if (!contador) {
      return;
    }


    var quantidade =
      quantidadeTotal();


    contador.textContent =
      String(
        quantidade
      );


    contador.hidden =
      quantidade === 0;

  }


  /* =======================================================
     ABRIR / FECHAR
     ======================================================= */

  function abrirCarrinho() {

    var elemento =
      $("cart");

    var overlay =
      $("cartOverlay");


    if (!elemento) {
      return;
    }


    if (!elemento.classList.contains("open")) {
      focoAnteriorCarrinho = document.activeElement;
      if (window.LuxuriosaMedicao && typeof window.LuxuriosaMedicao.registrar === "function") {
        window.LuxuriosaMedicao.registrar("cart_opened");
      }
    }

    elemento.classList.add(
      "open"
    );


    if (overlay) {

      overlay.classList.add(
        "open"
      );

      overlay.setAttribute(
        "aria-hidden",
        "false"
      );

    }


    elemento.setAttribute(
      "aria-hidden",
      "false"
    );


    document.body.classList.add(
      "cart-open"
    );


    /*
     * Mantém o foco no carrinho
     * para navegação por teclado.
     */

    var fechar =
      $("cartClose");


    if (fechar) {

      setTimeout(
        function () {
          fechar.focus();
        },
        50
      );

    }

  }


  function fecharCarrinho() {

    var elemento =
      $("cart");

    var overlay =
      $("cartOverlay");


    if (!elemento) {
      return;
    }


    elemento.classList.remove(
      "open"
    );


    if (overlay) {

      overlay.classList.remove(
        "open"
      );

      overlay.setAttribute(
        "aria-hidden",
        "true"
      );

    }


    elemento.setAttribute(
      "aria-hidden",
      "true"
    );


    document.body.classList.remove(
      "cart-open"
    );

    if (focoAnteriorCarrinho && typeof focoAnteriorCarrinho.focus === "function") {
      focoAnteriorCarrinho.focus();
    }
    focoAnteriorCarrinho = null;

  }


  /* =======================================================
     WHATSAPP / PEDIDO
     ======================================================= */

  function obterResumoRecebimento() {
    var metodo = $("cartFulfillmentMethod") ? $("cartFulfillmentMethod").value : "";
    var subtotal = valorTotal();

    if (metodo === "pickup") {
      return {
        valid: true, method: "pickup",
        freight: 0, total: subtotal,
        minimum: 0, minimumMet: true
      };
    }

    if (metodo === "delivery") {
      /* A cidade e a tarifa são determinadas pelo CEP na próxima etapa. */
      return {
        valid: true, method: "delivery",
        freight: null, total: null,
        minimum: null, minimumMet: null
      };
    }

    return { valid: false, method: "", freight: null, total: null };
  }

  function atualizarResumoRecebimento() {
    var metodo = $("cartFulfillmentMethod") ? $("cartFulfillmentMethod").value : "";
    var camposEntrega = $("cartDeliveryFields");
    var valorFrete = $("cartFreightValue");
    var valorTotalGeral = $("cartGrandTotal");
    var nota = $("cartFulfillmentNote");
    var resumo = obterResumoRecebimento();

    if (camposEntrega) camposEntrega.hidden = metodo !== "delivery";
    if (valorFrete) valorFrete.textContent = "—";
    if (valorTotalGeral) valorTotalGeral.textContent = "—";
    if (!nota) return resumo;

    if (metodo === "pickup") {
      if (valorFrete) valorFrete.textContent = formatarPreco(0);
      if (valorTotalGeral) valorTotalGeral.textContent = formatarPreco(valorTotal());
      nota.textContent = "📍 Retirada gratuita em Bauru, mediante agendamento. Local e horário combinados pelo WhatsApp.";
      return resumo;
    }

    if (metodo !== "delivery") {
      nota.textContent = "Escolha entrega ou retirada para calcular o valor final estimado.";
      return resumo;
    }

    if (resumo.freight === null) {
      if (valorFrete) valorFrete.textContent = "Calculado pelo CEP";
      if (valorTotalGeral) valorTotalGeral.textContent = "Calculado pelo CEP";
      nota.textContent = "📍 Na próxima etapa, informe seu CEP e endereço. O frete e o total estimado serão calculados antes de enviar o pedido pelo WhatsApp.";
      return resumo;
    }

    if (valorFrete) valorFrete.textContent = formatarPreco(resumo.freight);
    if (valorTotalGeral) valorTotalGeral.textContent = formatarPreco(resumo.total);

    var notas = [];
    if (resumo.minimumMet === false) {
      notas.push("⚠️ Pedido mínimo nesta localidade: " + formatarPreco(resumo.minimum) + " em produtos.");
    } else {
      notas.push("Pedido mínimo: " + formatarPreco(resumo.minimum) + " em produtos.");
    }
    if (resumo.tollIncluded) notas.push("🛣️ Pedágio já incluído no valor do frete.");
    nota.textContent = notas.join(" ");
    return resumo;
  }

  function enviarPedidoWhatsApp() {
    var checkout = window.LuxuriosaClientes;
    if (!checkout || typeof checkout.iniciarFinalizacao !== "function") {
      window.alert("Não foi possível abrir os dados do pedido. Atualize a página e tente novamente.");
      return false;
    }
    checkout.iniciarFinalizacao();
    return true;
  }

  function finalizarPedido() {
    if (!carrinho.length) return;
    var resumoRecebimento = obterResumoRecebimento();
    if (!resumoRecebimento.valid) {
      var metodo = $("cartFulfillmentMethod");
      var nota = $("cartFulfillmentNote");
      if (!metodo || !metodo.value) {
        if (nota) nota.textContent = "Para continuar, escolha Entrega ou Retirada agendada.";
        if (metodo) metodo.focus();
        return;
      }
      if (nota) nota.textContent = "Confira a forma de recebimento antes de continuar.";
      return;
    }
    if (window.LuxuriosaMedicao && typeof window.LuxuriosaMedicao.registrar === "function") {
      window.LuxuriosaMedicao.registrar("checkout_started");
    }
    enviarPedidoWhatsApp();
  }

  /* =======================================================
     EVENTOS
     ======================================================= */

  function configurarEventos() {

    var abrir =
      $("cartOpen");

    var fechar =
      $("cartClose");

    var overlay =
      $("cartOverlay");

    var finalizar =
      $("cartCheckout");

    var limparCarrinho =
      $("cartClear");


    if (abrir) {

      abrir.addEventListener(
        "click",
        abrirCarrinho
      );

    }


    if (fechar) {

      fechar.addEventListener(
        "click",
        fecharCarrinho
      );

    }


    var painelCarrinho = $("cart");
    if (painelCarrinho) {
      painelCarrinho.addEventListener("keydown", function (event) {
        if (!painelCarrinho.classList.contains("open")) return;

        if (event.key === "Escape") {
          event.preventDefault();
          fecharCarrinho();
          return;
        }

        if (event.key !== "Tab") return;

        var focaveis = Array.prototype.slice.call(
          painelCarrinho.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter(function (el) {
          return !el.hidden && el.getAttribute("aria-hidden") !== "true" && el.offsetParent !== null;
        });

        if (!focaveis.length) {
          event.preventDefault();
          painelCarrinho.setAttribute("tabindex", "-1");
          painelCarrinho.focus();
          return;
        }

        var primeiro = focaveis[0];
        var ultimo = focaveis[focaveis.length - 1];

        if (event.shiftKey && (document.activeElement === primeiro || !painelCarrinho.contains(document.activeElement))) {
          event.preventDefault();
          ultimo.focus();
        } else if (!event.shiftKey && (document.activeElement === ultimo || !painelCarrinho.contains(document.activeElement))) {
          event.preventDefault();
          primeiro.focus();
        }
      });
    }

    if (overlay) {

      overlay.addEventListener(
        "click",
        fecharCarrinho
      );

    }


    var metodoRecebimento = $("cartFulfillmentMethod");
    [metodoRecebimento].forEach(function (controle) {
      if (controle) controle.addEventListener("change", function () {
        salvarPreferenciaRecebimento();
        renderizar();
      });
    });

    if (finalizar) {

      finalizar.addEventListener(
        "click",
        finalizarPedido
      );

    }


    if (limparCarrinho) {

      limparCarrinho.addEventListener(
        "click",
        function () {

          if (
            !carrinho.length
          ) {
            return;
          }


          if (
            window.confirm(
              "Deseja limpar o carrinho?"
            )
          ) {

            limpar();

          }

        }
      );

    }


    document.addEventListener(
      "keydown",
      function (evento) {
        if (evento.key !== "Escape") return;

        /* Se a revisão do pedido estiver aberta, o Esc pertence a ela.
           Não fecha também o carrinho que está por trás do diálogo. */
        var cadastroAberto = $("customerOverlay") &&
          !$("customerOverlay").hidden;

        var carrinhoAberto = $("cart") &&
          $("cart").classList.contains("open");

        if (carrinhoAberto && !cadastroAberto) {
          fecharCarrinho();
        }
      }
    );

  }


  /* =======================================================
     SINCRONIZAÇÃO COM O CATÁLOGO ATUAL
     Atualiza preços e nomes de itens persistidos no navegador.
     ======================================================= */

  function sincronizarCatalogo(listaProdutos) {
    if (!Array.isArray(listaProdutos)) {
      return;
    }

    catalogoSincronizado = true;
    catalogoAtual = listaProdutos.slice();

    if (!carrinho.length) {
      return;
    }

    var alterado = false;

    carrinho.forEach(function (item) {
      if (!listaProdutos.length) {
        var motivoCatalogoIndisponivel = "Não foi possível confirmar a disponibilidade no catálogo. Recarregue a página antes de continuar.";
        if (!item.indisponivel || item.motivoIndisponibilidade !== motivoCatalogoIndisponivel) {
          item.indisponivel = true;
          item.motivoIndisponibilidade = motivoCatalogoIndisponivel;
          alterado = true;
        }
        return;
      }

      var produtoAtual = listaProdutos.find(function (produto) {
        return produto && String(produto.id) === String(item.id);
      });

      if (!produtoAtual) {
        if (!item.indisponivel || item.motivoIndisponibilidade !== "Este produto não está mais no catálogo. Remova-o para continuar.") {
          item.indisponivel = true;
          item.motivoIndisponibilidade = "Este produto não está mais no catálogo. Remova-o para continuar.";
          alterado = true;
        }
        return;
      }

      if (VARIABLE_DICE_KIT_IDS.has(String(item.id)) && !DICE_VARIANTS[String(item.kit_variant_id || "")]) {
        var motivoVariante = "Escolha novamente o Dado do Prazer incluído neste kit antes de finalizar.";
        if (!item.indisponivel || item.motivoIndisponibilidade !== motivoVariante) {
          item.indisponivel = true;
          item.motivoIndisponibilidade = motivoVariante;
          alterado = true;
        }
        return;
      }

      if (produtoAtual.esgotado || produtoAtual.sobConsulta) {
        var motivo = produtoAtual.esgotado
          ? "Produto marcado como esgotado. Remova-o ou confirme a reposição no WhatsApp."
          : "Produto disponível somente sob consulta. Remova-o e consulte pelo botão do catálogo.";

        if (!item.indisponivel || item.motivoIndisponibilidade !== motivo) {
          item.indisponivel = true;
          item.motivoIndisponibilidade = motivo;
          alterado = true;
        }
        return;
      }

      var precoAtual = precoDoCliente(produtoAtual);
      var precoValido = Number.isFinite(precoAtual) && precoAtual > 0;

      if (!precoValido) {
        var motivoPrecoInvalido = "Não foi possível confirmar o preço deste produto. Remova-o e consulte o atendimento antes de continuar.";
        if (!item.indisponivel || item.motivoIndisponibilidade !== motivoPrecoInvalido) {
          item.indisponivel = true;
          item.motivoIndisponibilidade = motivoPrecoInvalido;
          alterado = true;
        }
        return;
      }

      if (item.indisponivel || item.motivoIndisponibilidade) alterado = true;
      item.indisponivel = false;
      item.motivoIndisponibilidade = "";

        var precoRegularAtual = Number(produtoAtual.precoAntigo) || null;
      var nomeAtual = String(produtoAtual.nome || item.nome);
      var imagemAtual = String(produtoAtual.imagem || item.imagem || "");
      var categoriaAtual = String(produtoAtual.categoria || item.categoria || "");
      var tamanhosAtual = String(produtoAtual.tamanhos || "");

      if (item.preco !== precoAtual &&
          Number.isFinite(Number(item.preco)) &&
          Number(item.preco) > 0) {
        item.precoAnteriorCatalogo = Number(item.preco);
        item.avisoPrecoAlterado = true;
        alterado = true;
      }

      if (item.nome !== nomeAtual ||
          item.preco !== precoAtual ||
          item.precoRegular !== precoRegularAtual ||
          item.imagem !== imagemAtual ||
          item.categoria !== categoriaAtual ||
          item.tamanhos !== tamanhosAtual) {
        item.nome = nomeAtual;
        item.preco = precoAtual;
        item.precoRegular = precoRegularAtual;
        item.imagem = imagemAtual;
        item.categoria = categoriaAtual;
        item.tamanhos = tamanhosAtual;
        alterado = true;
      }
    });

    if (alterado) {
      salvar();
    }

    /* Atualiza o botão mesmo quando os dados do carrinho já estavam corretos. */
    renderizar();
  }



  /* =======================================================
     EXPOSIÇÃO PÚBLICA
     ======================================================= */

  window.LuxuriosaCarrinho = {

    adicionar:
      adicionar,

    remover:
      remover,

    alterarQuantidade:
      alterarQuantidade,

    abrir:
      abrirCarrinho,

    fechar:
      fecharCarrinho,

    limpar:
      limpar,

    obterItens:
      function () {

        return carrinho.slice();

      },

    obterTotal:
      valorTotal,

    obterResumoPrecoItem:
      obterResumoPrecoItem,

    obterQuantidade:
      quantidadeTotal,

    enviarPedidoWhatsApp:
      enviarPedidoWhatsApp,

    sincronizarCatalogo:
      sincronizarCatalogo

  };


  /* =======================================================
     INICIALIZAÇÃO
     ======================================================= */

  function iniciar() {

    carregar();
    restaurarPreferenciaRecebimento();

    configurarEventos();
    renderizar();
    if (window.LuxuriosaInteligencia && typeof window.LuxuriosaInteligencia.registrarCarrinho === "function") {
      window.LuxuriosaInteligencia.registrarCarrinho(carrinho);
    }

    /* Primeiro recupera o carrinho da conta; só depois abre o painel por URL. */
    sincronizarCarrinhoDaConta().then(function () {
      renderizar();
      try {
        if (new URLSearchParams(window.location.search).get("abrirCarrinho") === "1") {
          abrirCarrinho();
        }
      } catch (erro) {
        console.warn("Luxuriosa: não foi possível interpretar a abertura automática do carrinho.", erro);
      }
    });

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