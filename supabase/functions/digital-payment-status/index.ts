import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const URL=Deno.env.get("SUPABASE_URL")!,SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
const ORIGINS=new Set(["https://luxuriosa.com.br","https://www.luxuriosa.com.br"]);
function reply(body:unknown,status=200,origin=""){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":ORIGINS.has(origin)?origin:"https://luxuriosa.com.br","access-control-allow-headers":"authorization, x-client-info, apikey, content-type","access-control-allow-methods":"POST, OPTIONS","vary":"Origin","cache-control":"no-store"}});}
async function hash(v:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return Array.from(new Uint8Array(d)).map(x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")||"";
 if(req.method==="OPTIONS")return reply({},204,origin);
 if(req.method!=="POST")return reply({error:"Método não permitido."},405,origin);
 if(!ORIGINS.has(origin))return reply({error:"Origem não autorizada."},403,origin);
 try{
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();
  if(!token)return reply({error:"Entre na sua conta."},401,origin);
  const {data,error}=await admin.auth.getUser(token);if(error||!data.user)return reply({error:"Sessão inválida. Entre novamente."},401,origin);
  const {data:limited,error:limitError}=await admin.rpc("consume_edge_rate_limit",{p_scope:"digital_status_user",p_key_hash:await hash(data.user.id),p_window_seconds:60,p_limit:30});
  if(limitError)throw limitError;if(limited!==true)return reply({error:"Muitas consultas. Aguarde um instante."},429,origin);
  const [{data:entitlements,error:entitlementError},{data:purchases,error:purchaseError}]=await Promise.all([
   admin.from("digital_entitlements").select("access_scope,product_code,starts_at,expires_at,revoked_at").eq("user_id",data.user.id).is("revoked_at",null),
   admin.from("digital_purchases").select("order_nsu,status,amount_cents,created_at,purchased_at,product_id,digital_products(title,code)").eq("user_id",data.user.id).order("created_at",{ascending:false}).limit(10)
  ]);
  if(entitlementError)throw entitlementError;if(purchaseError)throw purchaseError;
  const now=Date.now(),valid=(entitlements||[]).filter((e:any)=>new Date(e.starts_at).getTime()<=now&&(!e.expires_at||new Date(e.expires_at).getTime()>now));
  return reply({ok:true,has_access:valid.some((e:any)=>e.access_scope==="all"),entitlements:valid,purchases:purchases||[]},200,origin);
 }catch(error){console.error("digital-payment-status failed",error);return reply({error:"Não foi possível consultar seu acesso."},500,origin);}
});