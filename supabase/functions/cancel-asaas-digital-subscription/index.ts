import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY") ?? "";
const ASAAS_ENVIRONMENT = (Deno.env.get("ASAAS_ENVIRONMENT") ?? "sandbox").toLowerCase();
const ASAAS_API_BASE = Deno.env.get("ASAAS_API_BASE_URL") ??
  (ASAAS_ENVIRONMENT === "sandbox" ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const headers = {
  "access-control-allow-origin": "https://luxuriosa.com.br",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
  "content-type": "application/json",
  "cache-control": "no-store",
  "vary": "Origin"
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return response({ error: "Entre na sua conta para continuar." }, 401);

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user?.id) return response({ error: "Sua sessão expirou." }, 401);
  if (!ASAAS_API_KEY) return response({ error: "Cancelamento ainda não está configurado." }, 503);

  const { data: rows, error: findError } = await admin.from("digital_subscriptions")
    .select("id, status, provider_checkout_id, provider_subscription_id, current_period_ends_at")
    .eq("user_id", user.id)
    .in("status", ["checkout_pending", "awaiting_payment", "active", "past_due", "paused"])
    .order("created_at", { ascending: false })
    .limit(1);

  if (findError) {
    console.error("Asaas cancellation lookup failed.", findError);
    return response({ error: "Não foi possível localizar sua assinatura." }, 500);
  }

  const row = rows?.[0];
  if (!row) return response({ error: "Não encontramos uma assinatura em andamento." }, 404);

  let path = "";
  let method = "DELETE";
  if (row.provider_subscription_id) {
    path = "/subscriptions/" + encodeURIComponent(row.provider_subscription_id);
  } else if (row.provider_checkout_id) {
    path = "/checkouts/" + encodeURIComponent(row.provider_checkout_id) + "/cancel";
    method = "POST";
  }

  if (path) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const result = await fetch(ASAAS_API_BASE + path, {
        method,
        headers: {
          "accept": "application/json",
          "content-type": "application/json",
          "access_token": ASAAS_API_KEY,
          "user-agent": "LuxuriosaDigital/1.0"
        },
        ...(method === "POST" ? { body: "{}" } : {}),
        signal: controller.signal
      });
      if (!result.ok && !(method === "DELETE" && result.status === 404)) {
        console.error("Asaas cancellation failed.", { status: result.status, subscriptionId: row.id });
        return response({ error: "O Asaas não confirmou o cancelamento. Tente novamente." }, 502);
      }
    } catch (error) {
      console.error("Asaas cancellation request failed.", {
        subscriptionId: row.id,
        error: error instanceof Error ? error.message : String(error)
      });
      return response({ error: "Não foi possível falar com o Asaas. O cancelamento não foi atualizado." }, 502);
    } finally {
      clearTimeout(timeout);
    }
  }

  const { error: updateError } = await admin.from("digital_subscriptions")
    .update({
      status: "canceled",
      canceled_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq("id", row.id)
    .eq("user_id", user.id);

  if (updateError) {
    console.error("Local Asaas cancellation update failed.", updateError);
    return response({ error: "Cancelamento enviado, mas a atualização local falhou." }, 500);
  }

  return response({ ok: true, accessUntil: row.current_period_ends_at ?? null });
});
