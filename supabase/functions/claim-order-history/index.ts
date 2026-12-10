import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const ALLOWED_ORIGINS = new Set(["https://luxuriosa.com.br", "https://www.luxuriosa.com.br"]);

function reply(body: unknown, status = 200, origin = "") {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": ALLOWED_ORIGINS.has(origin) ? origin : "https://luxuriosa.com.br",
      "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
      "access-control-allow-methods": "POST, OPTIONS",
      "vary": "Origin",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") {
    if (!ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origem não autorizada." }, 403, origin);
    return reply({}, 204, origin);
  }
  if (req.method !== "POST") return reply({ error: "Método não permitido." }, 405, origin);
  if (!ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origem não autorizada." }, 403, origin);
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type") || "")) {
    return reply({ error: "Formato de solicitação inválido." }, 415, origin);
  }

  try {
    const authorization = (req.headers.get("authorization") || "").trim();
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim() || "";
    if (!token) return reply({ error: "Entre na sua conta para continuar." }, 401, origin);

    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return reply({ error: "Sua sessão expirou. Entre novamente." }, 401, origin);
    if (!data.user.email || !data.user.email_confirmed_at) {
      return reply({ error: "Confirme o e-mail da sua conta antes de solicitar a associação." }, 403, origin);
    }

    // Name + phone are not proof that the account holder controls the WhatsApp number.
    // Do not search or mutate orders here; support verifies same-number contact manually.
    return reply({
      code: "manual_verification_required",
      error: "Por segurança, a associação de compras anteriores exige conferência pelo atendimento. Entre em contato pelo mesmo número de WhatsApp usado no pedido."
    }, 409, origin);
  } catch (error) {
    console.error("claim-order-history failed:", error instanceof Error ? error.name : "unknown");
    return reply({ error: "Não foi possível validar a solicitação. Tente novamente." }, 500, origin);
  }
});
