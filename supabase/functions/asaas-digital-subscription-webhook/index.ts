import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY") ?? "";
const ASAAS_WEBHOOK_AUTH_TOKEN = Deno.env.get("ASAAS_WEBHOOK_AUTH_TOKEN") ?? "";
const ASAAS_ENVIRONMENT = (Deno.env.get("ASAAS_ENVIRONMENT") ?? "sandbox").toLowerCase();
const ASAAS_API_BASE = Deno.env.get("ASAAS_API_BASE_URL") ??
  (ASAAS_ENVIRONMENT === "sandbox" ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
  });
}

function clean(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function sameSecret(received: string, expected: string): boolean {
  if (!received || !expected || received.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= received.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}

function dateOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

async function readLimitedBody(req: Request, maxBytes = 32000): Promise<string | null> {
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return null;
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    try { reader.releaseLock(); } catch { /* fluxo já cancelado */ }
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

async function retrievePayment(paymentId: string) {
  if (!ASAAS_API_KEY) throw new Error("ASAAS_API_KEY is not configured.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const result = await fetch(ASAAS_API_BASE + "/payments/" + encodeURIComponent(paymentId), {
      method: "GET",
      headers: {
        "accept": "application/json",
        "access_token": ASAAS_API_KEY,
        "user-agent": "LuxuriosaDigital/1.0"
      },
      signal: controller.signal
    });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok) throw new Error("Asaas payment lookup HTTP " + result.status);
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);

  if (!ASAAS_WEBHOOK_AUTH_TOKEN) {
    console.error("ASAAS_WEBHOOK_AUTH_TOKEN is not configured.");
    return response({ error: "Webhook ainda não configurado." }, 503);
  }

  const authToken = req.headers.get("asaas-access-token") ?? "";
  if (!sameSecret(authToken, ASAAS_WEBHOOK_AUTH_TOKEN)) {
    return response({ error: "Não autorizado." }, 401);
  }

  const rawBody = await readLimitedBody(req);
  if (rawBody === null) return response({ error: "Notificação inválida ou muito grande." }, 413);

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return response({ error: "JSON inválido." }, 400);
  }

  const eventId = clean(payload?.id, 180);
  const eventName = clean(payload?.event, 80).toUpperCase();
  if (!eventId || !eventName) return response({ error: "Identificação do evento ausente." }, 400);

  const checkout = payload?.checkout ?? {};
  const subscription = payload?.subscription ?? {};
  const paymentNotice = payload?.payment ?? {};

  let verifiedPayment: any = null;
  if (["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"].includes(eventName)) {
    const paymentId = clean(paymentNotice?.id, 100);
    if (!paymentId) return response({ error: "Identificador da cobrança ausente." }, 400);

    try {
      verifiedPayment = await retrievePayment(paymentId);
    } catch (error) {
      console.error("Asaas payment verification failed.", {
        eventId,
        error: error instanceof Error ? error.message : String(error)
      });
      return response({ error: "Não foi possível confirmar a cobrança com o Asaas." }, 503);
    }

    if (verifiedPayment?.id !== paymentId) {
      return response({ error: "A cobrança consultada não corresponde à notificação." }, 409);
    }
    if (verifiedPayment?.subscription &&
        paymentNotice?.subscription &&
        verifiedPayment.subscription !== paymentNotice.subscription) {
      return response({ error: "A assinatura da cobrança não corresponde à notificação." }, 409);
    }
  }

  const payment = verifiedPayment ?? paymentNotice;
  const rawAmount = Number(payment?.value);
  const amountCents = Number.isFinite(rawAmount) && rawAmount >= 0
    ? Math.round(rawAmount * 100)
    : null;
  const dueDate = typeof payment?.dueDate === "string" ? payment.dueDate.slice(0, 10) : null;

  const { data, error } = await admin.rpc("process_asaas_digital_subscription_event", {
    p_event_id: eventId,
    p_event_name: eventName,
    p_checkout_id: clean(checkout?.id, 120) || null,
    p_checkout_external_reference: clean(checkout?.externalReference, 120) || null,
    p_customer_id: clean(
      checkout?.customer || subscription?.customer || payment?.customer,
      120
    ) || null,
    p_subscription_id: clean(
      subscription?.id || payment?.subscription,
      120
    ) || null,
    p_subscription_external_reference: clean(subscription?.externalReference, 120) || null,
    p_subscription_status: clean(subscription?.status, 40).toUpperCase() || null,
    p_payment_id: clean(payment?.id, 120) || null,
    p_payment_status: clean(payment?.status, 40).toUpperCase() || null,
    p_amount_cents: amountCents,
    p_due_date: dueDate,
    p_paid_at: dateOrNull(payment?.confirmedDate || payment?.paymentDate)
  });

  if (error) {
    console.error("Asaas event processing failed.", {
      eventId,
      eventName,
      error: error.message
    });
    return response({ error: "Falha ao processar a notificação." }, 500);
  }

  const outcome = clean(data?.outcome, 60) || "processed";
  if (outcome.startsWith("unmatched") || outcome === "missing_payment_id") {
    return response({ ok: false, outcome, retry: true }, 503);
  }
  return response({ ok: true, outcome });
});
