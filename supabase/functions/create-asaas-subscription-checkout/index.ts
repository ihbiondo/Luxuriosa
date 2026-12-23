import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY") ?? "";
const ASAAS_ENVIRONMENT = (Deno.env.get("ASAAS_ENVIRONMENT") ?? "sandbox").toLowerCase();
const ASAAS_API_BASE = Deno.env.get("ASAAS_API_BASE_URL") ??
  (ASAAS_ENVIRONMENT === "sandbox" ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");
const SITE_URL = "https://luxuriosa.com.br";

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const corsHeaders = {
  "access-control-allow-origin": SITE_URL,
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
  "content-type": "application/json",
  "cache-control": "no-store",
  "vary": "Origin"
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function clean(value: unknown, max = 180): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function businessDateParts(date = new Date()) {
  return Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date).map((part) => [part.type, part.value]));
}

function isAdultBirthDate(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day) return false;

  const today = businessDateParts();
  const currentYear = Number(today.year);
  const currentMonth = Number(today.month);
  const currentDay = Number(today.day);
  let age = currentYear - year;
  if (currentMonth < month || (currentMonth === month && currentDay < day)) age--;
  return age >= 18;
}

function firstChargeDate(): string {
  const today = businessDateParts();
  const nextDay = new Date(Date.UTC(Number(today.year), Number(today.month) - 1, Number(today.day) + 1));
  return nextDay.toISOString().slice(0, 10) + " 09:00:00";
}

function validatedCheckoutUrl(value: unknown): string | null {
  const candidate = clean(value, 1000);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    const expectedHost = ASAAS_ENVIRONMENT === "sandbox" ? "sandbox.asaas.com" : "asaas.com";
    if (url.protocol !== "https:" || url.hostname !== expectedHost ||
        !url.pathname.startsWith("/checkoutSession/show")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function normalizePhone(value: unknown): string | null {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 13 ? digits : null;
}

async function asaasRequest(path: string, body: unknown) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const result = await fetch(ASAAS_API_BASE + path, {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "access_token": ASAAS_API_KEY,
        "user-agent": "LuxuriosaDigital/1.0"
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok) {
      const message = clean(payload?.errors?.[0]?.description || payload?.message, 240);
      throw new Error("Asaas HTTP " + result.status + (message ? ": " + message : ""));
    }
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return response({ error: "Entre na sua conta para continuar." }, 401);

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user?.id) return response({ error: "Sua sessão expirou. Entre novamente." }, 401);
  if (!user.email || !user.email_confirmed_at) {
    return response({ error: "Confirme seu e-mail antes de contratar a assinatura." }, 403);
  }

  if (!["sandbox", "production"].includes(ASAAS_ENVIRONMENT) || !ASAAS_API_KEY) {
    return response({ error: "O checkout de assinaturas ainda está em configuração." }, 503);
  }

  let input: { productCode?: unknown };
  try {
    input = await req.json();
  } catch {
    return response({ error: "Solicitação inválida." }, 400);
  }

  const productCode = clean(input?.productCode, 80);
  const allowedPlans = new Set(["digital-mensal-2026", "digital-anual-2026"]);
  if (!allowedPlans.has(productCode)) return response({ error: "Plano não encontrado." }, 400);

  const { data: product, error: productError } = await admin
    .from("digital_products")
    .select("id, code, title, product_type, price_cents, active")
    .eq("code", productCode)
    .maybeSingle();

  if (productError) {
    console.error("Asaas product lookup failed.", productError);
    return response({ error: "Não foi possível consultar o plano." }, 500);
  }
  if (!product || product.product_type !== "subscription" || product.active !== true ||
      !Number.isInteger(product.price_cents) || product.price_cents <= 0) {
    return response({ error: "Este plano ainda não está disponível para contratação." }, 409);
  }

  const now = new Date();
  const { data: currentRows, error: currentError } = await admin
    .from("digital_subscriptions")
    .select("id, status, provider_checkout_id, provider_checkout_url, current_period_ends_at, created_at")
    .eq("user_id", user.id)
    .in("status", ["checkout_pending", "awaiting_payment", "active", "past_due", "paused", "canceled"])
    .order("created_at", { ascending: false })
    .limit(10);

  if (currentError) {
    console.error("Asaas subscription lookup failed.", currentError);
    return response({ error: "Não foi possível consultar sua assinatura." }, 500);
  }

  const existing = (currentRows ?? []).find((row) =>
    ["checkout_pending", "awaiting_payment", "active", "past_due", "paused"].includes(row.status) ||
    (row.status === "canceled" && row.current_period_ends_at &&
      new Date(row.current_period_ends_at) > now)
  );

  if (existing) {
    if (existing.status === "checkout_pending" && existing.provider_checkout_id &&
        now.getTime() - new Date(existing.created_at).getTime() < 55 * 60 * 1000) {
      const checkoutUrl = validatedCheckoutUrl(existing.provider_checkout_url);
      if (!checkoutUrl) {
        return response({
          error: "Seu checkout anterior não tem um link válido. Entre em contato com o atendimento para continuar."
        }, 409);
      }
      return response({ checkoutUrl, reused: true });
    }
    return response({
      error: "Você já possui uma contratação ou assinatura em andamento. Consulte sua área de assinaturas antes de iniciar outra."
    }, 409);
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("full_name, display_name, phone, birth_date")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Asaas profile lookup failed.", profileError);
    return response({ error: "Não foi possível carregar seus dados de cadastro." }, 500);
  }

  if (!isAdultBirthDate(profile?.birth_date)) {
    return response({
      error: "Confirme sua maioridade nos dados da conta antes de contratar um plano digital."
    }, 403);
  }

  const customerName = clean(profile?.full_name || profile?.display_name, 120);
  if (!customerName) {
    return response({ error: "Preencha seu nome no cadastro antes de contratar." }, 403);
  }
  const customerPhone = normalizePhone(profile?.phone);
  const cycle = productCode === "digital-mensal-2026" ? "MONTHLY" : "YEARLY";

  const { data: subscription, error: insertError } = await admin
    .from("digital_subscriptions")
    .insert({
      user_id: user.id,
      product_code: product.code,
      cycle,
      amount_cents: product.price_cents,
      status: "checkout_pending"
    })
    .select("id")
    .single();

  if (insertError || !subscription?.id) {
    console.error("Asaas checkout intent could not be created.", insertError);
    return response({ error: "Não foi possível iniciar a contratação. Tente novamente." }, 500);
  }

  try {
    const checkoutBody = {
      billingTypes: ["CREDIT_CARD"],
      chargeTypes: ["RECURRENT"],
      minutesToExpire: 60,
      externalReference: subscription.id,
      callback: {
        successUrl: SITE_URL + "/digital/assinatura/?retorno=sucesso",
        cancelUrl: SITE_URL + "/digital/assinatura/?retorno=cancelado",
        expiredUrl: SITE_URL + "/digital/assinatura/?retorno=expirado"
      },
      items: [{
        name: product.title,
        description: "Assinatura recorrente da biblioteca Luxuriosa Digital.",
        quantity: 1,
        value: product.price_cents / 100
      }],
      subscription: {
        cycle,
        nextDueDate: firstChargeDate()
      },
      customerData: {
        name: customerName,
        email: user.email,
        ...(customerPhone ? { phone: customerPhone } : {})
      }
    };

    const checkout = await asaasRequest("/checkouts", checkoutBody);
    if (typeof checkout?.id !== "string" || !checkout.id.trim()) {
      throw new Error("Asaas não retornou o identificador do Checkout.");
    }

    const checkoutUrl = validatedCheckoutUrl(checkout?.link);
    if (!checkoutUrl) {
      throw new Error("Asaas não retornou um link válido para o ambiente configurado.");
    }

    const { error: updateError } = await admin
      .from("digital_subscriptions")
      .update({
        provider_checkout_id: checkout.id,
        provider_checkout_url: checkoutUrl,
        updated_at: new Date().toISOString()
      })
      .eq("id", subscription.id)
      .eq("user_id", user.id);

    if (updateError) throw updateError;

    return response({ checkoutUrl, reused: false });
  } catch (error) {
    await admin.from("digital_subscriptions")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", subscription.id);

    console.error("Asaas checkout creation failed.", {
      subscriptionId: subscription.id,
      error: error instanceof Error ? error.message : String(error)
    });
    return response({ error: "Não foi possível abrir o checkout do Asaas. Nenhuma assinatura foi ativada." }, 502);
  }
});
