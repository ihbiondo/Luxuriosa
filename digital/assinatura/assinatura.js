import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const supabase = createClient(
  "https://byiykxfugvxuowueuxca.supabase.co",
  "sb_publishable_LaMBeWQ1PNANEQ85SD_35Q_wDzswy8y",
  { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true } }
);

const $ = (selector) => document.querySelector(selector);
const money = (cents) => (Number(cents || 0) / 100).toLocaleString("pt-BR", {
  style: "currency", currency: "BRL"
});
const loginUrl = "/minha-conta/?next=%2Fdigital%2Fassinatura%2F";
const planNames = {
  "digital-mensal-2026": "Luxuriosa Digital — Mensal",
  "digital-anual-2026": "Luxuriosa Digital — Anual"
};
let session = null;
let currentSubscription = null;
let availablePlans = new Set();

function showNotice(message, isError = false) {
  const notice = $("#notice");
  notice.textContent = message;
  notice.dataset.state = isError ? "error" : "info";
}

function localDate(value) {
  if (!value) return "não informado";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "não informado" : date.toLocaleDateString("pt-BR");
}

function renderPlans() {
  document.querySelectorAll("[data-plan]").forEach((button) => {
    const code = button.dataset.plan;
    if (!session) {
      button.disabled = false;
      button.textContent = "Entrar para assinar";
      button.dataset.login = "true";
      return;
    }
    button.dataset.login = "false";
    button.disabled = !availablePlans.has(code) || Boolean(currentSubscription);
    button.textContent = currentSubscription
      ? "Você já possui uma assinatura"
      : (availablePlans.has(code) ? "Assinar com segurança →" : "Disponível em breve");
  });
}

function renderSubscription() {
  const panel = $("#subscriptionPanel");
  if (!currentSubscription) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const sub = currentSubscription;
  const statusLabels = {
    checkout_pending: "Checkout iniciado",
    awaiting_payment: "Aguardando primeira cobrança",
    active: "Assinatura ativa",
    past_due: "Pagamento pendente",
    paused: "Assinatura pausada",
    canceled: "Renovação cancelada",
    expired: "Checkout expirado",
    failed: "Não foi possível concluir a contratação",
    suspended: "Acesso suspenso",
    review: "Assinatura em análise"
  };
  $("#subscriptionTitle").textContent = statusLabels[sub.status] || "Assinatura";
  const end = sub.current_period_ends_at
    ? "Seu acesso atual vai até " + localDate(sub.current_period_ends_at) + "."
    : "O acesso será liberado após a confirmação do primeiro pagamento.";
  $("#subscriptionDetail").textContent =
    (planNames[sub.product_code] || "Luxuriosa Digital") + " · " + end;
  $("#cancelSubscription").hidden = ![
    "checkout_pending", "awaiting_payment", "active", "past_due", "paused"
  ].includes(sub.status);
}

async function loadPage() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  session = data.session;

  const accountStatus = $("#accountStatus");
  const accountAction = $("#accountAction");
  if (!session) {
    accountStatus.textContent = "Entre na sua conta para contratar e gerenciar seus planos.";
    accountAction.href = loginUrl;
    accountAction.textContent = "Entrar na conta →";
    availablePlans.clear();
    currentSubscription = null;
    renderSubscription();
    renderPlans();
    return;
  }

  accountStatus.textContent = "Conta conectada: " + (session.user.email || "usuário autenticado");
  accountAction.href = "/portal/";
  accountAction.textContent = "Abrir meu portal →";

  const [productsResult, subscriptionsResult] = await Promise.all([
    supabase.from("digital_products").select("code,active").in("code", [
      "digital-mensal-2026", "digital-anual-2026"
    ]),
    supabase.from("digital_subscriptions")
      .select("id,product_code,status,cycle,current_period_ends_at,created_at,canceled_at")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(10)
  ]);

  if (productsResult.error) {
    console.warn("Digital plan availability is not ready.", productsResult.error.message);
    availablePlans.clear();
  } else {
    availablePlans = new Set((productsResult.data || [])
      .filter((row) => row.active === true)
      .map((row) => row.code));
  }

  if (subscriptionsResult.error) {
    console.warn("Digital subscriptions are not available yet.", subscriptionsResult.error.message);
    currentSubscription = null;
    showNotice("A gestão de assinaturas está em implantação. Nenhum pagamento será iniciado por esta página.", true);
  } else {
    const now = Date.now();
    currentSubscription = (subscriptionsResult.data || []).find((row) => {
      if (["checkout_pending", "awaiting_payment", "active", "paused"].includes(row.status)) return true;
      return ["past_due", "canceled"].includes(row.status) && row.current_period_ends_at &&
        new Date(row.current_period_ends_at).getTime() > now;
    }) || null;
  }

  renderSubscription();
  renderPlans();
}

async function startCheckout(productCode) {
  if (!session) {
    window.location.href = loginUrl;
    return;
  }
  if (currentSubscription) {
    showNotice("Você já possui uma contratação ou assinatura em andamento. Consulte o painel abaixo.", true);
    return;
  }
  const button = document.querySelector('[data-plan="' + productCode + '"]');
  button.disabled = true;
  button.textContent = "Preparando checkout...";
  try {
    const { data, error } = await supabase.functions.invoke(
      "create-asaas-subscription-checkout",
      { body: { productCode } }
    );
    if (error) throw error;
    if (!data?.checkoutUrl) throw new Error(data?.error || "O checkout não retornou um endereço válido.");
    const url = new URL(data.checkoutUrl);
    if (url.protocol !== "https:" || !["asaas.com", "sandbox.asaas.com"].includes(url.hostname)) {
      throw new Error("O endereço de pagamento retornado não é válido.");
    }
    window.location.assign(url.toString());
  } catch (error) {
    console.error("Asaas checkout:", error);
    showNotice(error.message || "Não foi possível iniciar a assinatura. Tente novamente.", true);
    await loadPage().catch(() => {});
  }
}

async function cancelSubscription() {
  if (!currentSubscription) return;
  const confirmed = window.confirm(
    "Deseja realmente cancelar a renovação? O acesso já pago permanece até o fim do período vigente."
  );
  if (!confirmed) return;

  const button = $("#cancelSubscription");
  button.disabled = true;
  button.textContent = "Cancelando...";
  try {
    const { data, error } = await supabase.functions.invoke("cancel-asaas-digital-subscription", {
      body: {}
    });
    if (error) throw error;
    if (!data?.ok) throw new Error(data?.error || "Não foi possível confirmar o cancelamento.");
    showNotice(data.accessUntil
      ? "Renovação cancelada. Seu acesso permanece até " + localDate(data.accessUntil) + "."
      : "Contratação cancelada.");
    await loadPage();
  } catch (error) {
    console.error("Asaas cancellation:", error);
    showNotice(error.message || "Não foi possível cancelar agora.", true);
    button.disabled = false;
    button.textContent = "Cancelar renovação";
  }
}

document.querySelectorAll("[data-plan]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.login === "true") {
      window.location.href = loginUrl;
      return;
    }
    startCheckout(button.dataset.plan);
  });
});
$("#cancelSubscription").addEventListener("click", cancelSubscription);

const returnStatus = new URLSearchParams(window.location.search).get("retorno");
if (returnStatus === "sucesso") {
  showNotice("Checkout finalizado. O acesso será atualizado automaticamente após a confirmação do pagamento pelo Asaas.");
} else if (returnStatus === "cancelado") {
  showNotice("A jornada de pagamento foi cancelada. Nenhuma assinatura foi ativada.");
} else if (returnStatus === "expirado") {
  showNotice("O checkout expirou. Escolha um plano disponível para iniciar novamente.");
}

supabase.auth.onAuthStateChange(() => {
  setTimeout(() => loadPage().catch((error) => {
    console.error("Digital subscription account:", error);
    showNotice("Não foi possível carregar sua conta agora.", true);
  }), 0);
});

loadPage().catch((error) => {
  console.error("Digital subscriptions:", error);
  $("#accountStatus").textContent = "Não foi possível consultar a assinatura nesta sessão.";
  showNotice("A área de assinaturas está em implantação. Nenhum pagamento foi iniciado.", true);
  renderPlans();
});
