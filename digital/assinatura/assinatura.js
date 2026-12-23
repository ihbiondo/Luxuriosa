import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const supabase = createClient(
  "https://byiykxfugvxuowueuxca.supabase.co",
  "sb_publishable_LaMBeWQ1PNANEQ85SD_35Q_wDzswy8y",
  { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true } }
);

const AGE_KEY = "lux_digital_age_confirmed_v1";
const LOGIN_URL = "/minha-conta/?next=%2Fdigital%2Fassinatura%2F";
const WHATSAPP_NUMBER = "5514996355924";
const PLAN_NAMES = { mensal: "Luxuriosa Digital Mensal — R$ 14,90/mês", anual: "Luxuriosa Digital Anual — R$ 119,00/ano" };
let session = null;

const ageGate = document.querySelector("#ageGate");
if (localStorage.getItem(AGE_KEY) !== "yes") ageGate.classList.add("show");
document.querySelector("#ageConfirm").addEventListener("click", () => {
  localStorage.setItem(AGE_KEY, "yes");
  ageGate.classList.remove("show");
});

function showAccount() {
  const status = document.querySelector("#accountStatus");
  const email = document.querySelector("#accountEmail");
  const action = document.querySelector("#accountAction");
  const dot = document.querySelector("#accountDot");

  if (!session?.user?.email) {
    status.textContent = "Entre na sua conta antes de assinar.";
    email.textContent = "Assim vinculamos a assinatura ao seu acesso digital.";
    action.href = LOGIN_URL;
    action.textContent = "Entrar na conta →";
    document.querySelectorAll("[data-request]").forEach((button) => { button.disabled = true; });
    return;
  }

  status.textContent = "Conta Luxuriosa conectada";
  email.textContent = session.user.email;
  dot.classList.add("ready");
  action.href = "/portal/";
  action.textContent = "Meu portal →";
  document.querySelectorAll("[data-request]").forEach((button) => { button.disabled = false; });
}

document.querySelectorAll("[data-plan]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (!session?.user?.email) {
      event.preventDefault();
      window.location.href = LOGIN_URL;
      return;
    }
    if (localStorage.getItem(AGE_KEY) !== "yes") {
      event.preventDefault();
      ageGate.classList.add("show");
    }
  });
});

document.querySelectorAll("[data-request]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!session?.user?.email) {
      window.location.href = LOGIN_URL;
      return;
    }
    const plan = button.dataset.request;
    const message = [
      "Olá! Assinei " + (PLAN_NAMES[plan] || "um plano da Luxuriosa Digital") + " pela InfinitePay.",
      "E-mail da minha conta Luxuriosa: " + session.user.email,
      "Nome informado no pagamento: [preencher]",
      "Data aproximada do pagamento: [preencher]",
      "Podem conferir a assinatura e liberar o acesso à minha conta?"
    ].join("\n");
    const url = "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(message);
    window.open(url, "_blank", "noopener,noreferrer");
  });
});

async function init() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  session = data.session;
  showAccount();
}

supabase.auth.onAuthStateChange((_event, nextSession) => {
  session = nextSession;
  showAccount();
});

init().catch((error) => {
  console.error("Luxuriosa Digital account status:", error);
  document.querySelector("#accountStatus").textContent = "Não foi possível consultar sua conta agora.";
  document.querySelector("#accountEmail").textContent = "Atualize a página ou entre novamente.";
  document.querySelectorAll("[data-request]").forEach((button) => { button.disabled = true; });
});