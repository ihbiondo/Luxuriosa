import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const SUPABASE_URL = "https://byiykxfugvxuowueuxca.supabase.co";
const SUPABASE_KEY = "sb_publishable_LaMBeWQ1PNANEQ85SD_35Q_wDzswy8y";
const PURCHASES_ENABLED = false; // Ativar somente depois da aprovação comercial e da correção do fluxo de estorno.
const LOGIN_URL = "/minha-conta/?next=%2Fdigital%2F%23planos";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
});

const statusBox = document.querySelector("#digitalPurchaseStatus");
const purchaseButtons = [...document.querySelectorAll("[data-digital-buy]")];
let session = null;
let activeAccess = false;

function setStatus(message, state = "info") {
  if (!statusBox) return;
  statusBox.textContent = message;
  statusBox.dataset.state = state;
}

async function functionRequest(name, token, body = {}) {
  const response = await fetch(SUPABASE_URL + "/functions/v1/" + name, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_KEY,
      Authorization: "Bearer " + token
    },
    body: JSON.stringify(body),
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Não foi possível consultar o serviço agora.");
  return payload;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("pt-BR");
}

function renderButtons() {
  for (const button of purchaseButtons) {
    button.disabled = !PURCHASES_ENABLED || activeAccess;
    button.textContent = activeAccess ? "Acesso já ativo" : (PURCHASES_ENABLED ? "Adquirir acesso →" : "Em preparação");
  }
}

async function refreshDigitalStatus() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  session = data.session;
  renderButtons();

  const params = new URLSearchParams(window.location.search);
  const isReturn = params.get("pagamento") === "retorno";
  const order = params.get("order");

  if (!session?.access_token) {
    if (isReturn) setStatus("Entre na sua conta Luxuriosa para consultar a confirmação do pagamento.", "warning");
    return;
  }

  const result = await functionRequest("digital-payment-status", session.access_token);
  activeAccess = result.has_access === true;
  renderButtons();

  if (order) {
    const purchase = (result.purchases || []).find(item => item.order_nsu === order);
    if (!purchase) {
      setStatus("Ainda não localizamos esta compra na sua conta. A confirmação do pagamento não é feita pela página de retorno; entre novamente na sua conta ou fale com nosso atendimento.", "warning");
    } else if (purchase.status === "paid" && activeAccess) {
      setStatus("Pagamento confirmado. O acesso à Luxuriosa Digital está ativo nesta conta.", "success");
    } else if (purchase.status === "pending") {
      setStatus("Seu pagamento ainda está aguardando confirmação da InfinitePay. O conteúdo será liberado somente após a validação.", "warning");
    } else if (purchase.status === "review") {
      setStatus("Recebemos uma atualização sobre seu pagamento e a compra está em conferência. O conteúdo permanece protegido até a conclusão da validação.", "warning");
    } else {
      setStatus("Não identificamos um pagamento aprovado para esta compra. Consulte seu comprovante ou fale com nosso atendimento.", "warning");
    }
    return;
  }

  if (activeAccess) {
    const entitlement = (result.entitlements || []).find(item => item.access_scope === "all");
    const expiry = entitlement?.expires_at ? formatDate(entitlement.expires_at) : "";
    setStatus(expiry ? "Seu acesso à Luxuriosa Digital está ativo até " + expiry + "." : "Sua conta possui acesso ativo à Luxuriosa Digital.", "success");
  } else if (isReturn) {
    setStatus("Não encontramos uma confirmação vinculada a esta conta. A liberação depende da validação do pagamento pela InfinitePay.", "warning");
  }
}

async function startCheckout(button) {
  if (!PURCHASES_ENABLED) {
    setStatus("A compra ainda não está disponível. Estamos concluindo a validação dos pagamentos e do atendimento.", "warning");
    return;
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  session = data.session;
  if (!session?.access_token) {
    window.location.assign(LOGIN_URL);
    return;
  }

  const code = button.dataset.digitalBuy;
  button.disabled = true;
  button.textContent = "Preparando pagamento...";
  setStatus("Estamos gerando seu checkout seguro na InfinitePay.");

  try {
    const result = await functionRequest("digital-payment-checkout", session.access_token, { product_code: code });
    const checkoutUrl = new URL(result.checkout_url);
    if (checkoutUrl.protocol !== "https:" || !["checkout.infinitepay.io", "checkout.infinitepay.com.br"].includes(checkoutUrl.hostname)) {
      throw new Error("O endereço de pagamento retornado não é válido.");
    }
    window.location.assign(checkoutUrl.toString());
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Não foi possível iniciar o pagamento.", "warning");
    renderButtons();
  }
}

for (const button of purchaseButtons) {
  button.addEventListener("click", () => {
    startCheckout(button).catch(error => {
      setStatus(error instanceof Error ? error.message : "Não foi possível iniciar o pagamento.", "warning");
      renderButtons();
    });
  });
}

refreshDigitalStatus().catch(error => {
  console.error("Luxuriosa Digital access status:", error);
  setStatus("Não foi possível consultar seu acesso agora. Atualize a página ou entre novamente na sua conta.", "warning");
});

supabase.auth.onAuthStateChange((_event, nextSession) => {
  session = nextSession;
  setTimeout(() => {
    refreshDigitalStatus().catch(error => {
      console.error("Luxuriosa Digital auth refresh:", error);
    });
  }, 0);
});
