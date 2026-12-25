import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const URL=Deno.env.get("SUPABASE_URL")!, SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const API_KEY=Deno.env.get("INFINITEPAY_API_KEY")||"", HANDLE=Deno.env.get("INFINITEPAY_HANDLE")||"";
const admin=createClient(URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
const ORIGINS=new Set(["https://luxuriosa.com.br","https://www.luxuriosa.com.br"]);
const CHECKOUT="https://api.checkout.infinitepay.io/links", WEBHOOK=URL+"/functions/v1/digital-infinitepay-webhook";
const RETURN="https://luxuriosa.com.br/digital/?pagamento=retorno";
function reply(body:unknown,status=200,origin=""){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":ORIGINS.has(origin)?origin:"https://luxuriosa.com.br","access-control-allow-headers":"authorization, x-client-info, apikey, content-type","access-control-allow-methods":"POST, OPTIONS","vary":"Origin","cache-control":"no-store"}});}
function validUrl(v:unknown){if(typeof v!=="string")return "";try{const u=new URL(v);return u.protocol==="https:"&&["checkout.infinitepay.io","checkout.infinitepay.com.br"].includes(u.hostname)?u.toString():"";}catch{return "";}}
async function hash(v:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return Array.from(new Uint8Array(d)).map(x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")||"";
 if(req.method==="OPTIONS")return reply({},204,origin);
 if(req.method!=="POST")return reply({error:"Método não permitido."},405,origin);
 if(!ORIGINS.has(origin))return reply({error:"Origem não autorizada."},403,origin);
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")||""))return reply({error:"Formato inválido."},415,origin);
 if(!API_KEY||!HANDLE)return reply({error:"Pagamento indisponível no momento."},503,origin);
 try{
  const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>4096)return reply({error:"Solicitação muito grande."},413,origin);
  const body=JSON.parse(raw),code=typeof body?.product_code==="string"?body.product_code.trim():"";
  if(!/^[a-z0-9][a-z0-9_-]{1,79}$/.test(code))return reply({error:"Produto inválido."},400,origin);
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();
  if(!token)return reply({error:"Entre na sua conta para comprar."},401,origin);
  const {data:auth,error:authError}=await admin.auth.getUser(token);
  if(authError||!auth.user)return reply({error:"Sua sessão expirou. Entre novamente."},401,origin);
  const user=auth.user;
  const {data:allowed,error:limitError}=await admin.rpc("consume_edge_rate_limit",{p_scope:"digital_checkout_user",p_key_hash:await hash(user.id),p_window_seconds:3600,p_limit:5});
  if(limitError)throw limitError;if(allowed!==true)return reply({error:"Muitas tentativas de compra. Aguarde e tente novamente."},429,origin);
  const {data:product,error:productError}=await admin.from("digital_products").select("id,code,title,product_type,price_cents,duration_days,grants_all_access,active").eq("code",code).eq("active",true).maybeSingle();
  if(productError)throw productError;
  if(!product||!Number.isSafeInteger(product.price_cents)||product.price_cents<100)return reply({error:"Este produto ainda não está disponível para compra."},404,origin);
  const {data:entitlements,error:entitlementError}=await admin.from("digital_entitlements").select("id,expires_at").eq("user_id",user.id).eq("access_scope","all").is("revoked_at",null);
  if(entitlementError)throw entitlementError;
  const hasActive=(entitlements||[]).some((e:any)=>!e.expires_at||new Date(e.expires_at).getTime()>Date.now());
  if(product.grants_all_access&&hasActive)return reply({error:"Sua conta já possui acesso anual ativo."},409,origin);
  const orderNsu=crypto.randomUUID(),amount=product.price_cents;
  const {error:insertError}=await admin.from("digital_purchases").insert({user_id:user.id,product_id:product.id,status:"pending",amount_cents:amount,currency:"BRL",provider:"infinitepay",order_nsu:orderNsu});
  if(insertError)throw insertError;
  const validUntil=new Date(Date.now()+24*60*60*1000).toISOString();
  const checkoutPayload={order_nsu:orderNsu,redirect_url:RETURN+"&order="+encodeURIComponent(orderNsu),
   webhook:{url:WEBHOOK,events:["created","paid","settled","refunded","canceled","payment_failed"]},
   customer:{name:String(user.user_metadata?.full_name||user.user_metadata?.name||user.email||"Cliente Luxuriosa").slice(0,160),email:user.email||""},
   items:[{quantity:1,price:amount,description:String(product.title).slice(0,180)}],
   options:{single_payment:true,valid_until:validUntil,require_delivery_address:false,payment_methods_enabled:["credit_card","pix"]}};
  const response=await fetch(CHECKOUT,{method:"POST",headers:{"content-type":"application/json","X-Api-Key":API_KEY},body:JSON.stringify(checkoutPayload)});
  const data:any=await response.json().catch(()=>({})),checkoutUrl=validUrl(data?.url??data?.data?.url);
  const invoiceSlug=typeof data?.invoice_slug==="string"?data.invoice_slug.trim().slice(0,200):"";
  if(!response.ok||!checkoutUrl||!invoiceSlug){
   await admin.from("digital_purchases").update({status:"failed",updated_at:new Date().toISOString()}).eq("order_nsu",orderNsu);
   console.error("Digital checkout creation failed",{status:response.status,hasUrl:!!checkoutUrl,hasSlug:!!invoiceSlug});
   return reply({error:"Não foi possível gerar o pagamento agora. Nenhuma cobrança foi confirmada."},502,origin);
  }
  const {error:saveError}=await admin.from("digital_purchases").update({invoice_slug:invoiceSlug,checkout_url:checkoutUrl,updated_at:new Date().toISOString()}).eq("order_nsu",orderNsu).eq("status","pending");
  if(saveError)throw saveError;
  return reply({ok:true,order_nsu:orderNsu,checkout_url:checkoutUrl,product_title:product.title,amount_cents:amount},200,origin);
 }catch(error){console.error("digital-payment-checkout failed",error);return reply({error:"Não foi possível iniciar a compra. Tente novamente."},500,origin);}
});