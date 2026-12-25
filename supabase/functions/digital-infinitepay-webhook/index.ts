import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const API_KEY = Deno.env.get("INFINITEPAY_API_KEY") || "";
const HANDLE = Deno.env.get("INFINITEPAY_HANDLE") || "";
const admin = createClient(URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
function response(body:unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});}
function clean(v:unknown,max=200){return typeof v==="string"?v.trim().slice(0,max):"";}
function validUuid(v:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);}
async function hash(v:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return Array.from(new Uint8Array(d)).map(x=>x.toString(16).padStart(2,"0")).join("");}

Deno.serve(async(req:Request)=>{
  if(req.method!=="POST") return response({error:"Método não permitido."},405);
  let raw="";
  try { raw=await req.text(); } catch { return response({error:"Não foi possível ler a notificação."},400); }
  if(raw.length>16000) return response({error:"Notificação muito grande."},413);
  let payload:any; try{payload=JSON.parse(raw);}catch{return response({error:"JSON inválido."},400);}
  const orderNsu=clean(payload?.order_nsu,100), transactionNsu=clean(payload?.transaction_nsu,200);
  const invoiceSlug=clean(payload?.invoice_slug||payload?.slug,200);
  const event=clean(payload?.event||payload?.type||payload?.status||payload?.event_type||payload?.event_name,50).toLowerCase();

  if(event==="refunded"||event==="canceled"||event==="payment_failed"){
    if(validUuid(orderNsu)){
      const {data:purchase}=await admin.from("digital_purchases").select("id,status,transaction_nsu,invoice_slug")
        .eq("order_nsu",orderNsu).maybeSingle();
      if(purchase && (!invoiceSlug || purchase.invoice_slug===invoiceSlug)){
        await admin.from("digital_purchases").update({status:"review",updated_at:new Date().toISOString()})
          .eq("id",purchase.id).in("status",["pending","paid"]);
        console.warn("Digital payment notice requires manual review",{orderNsu,event});
      }
    }
    return response({ok:true,notice_received:true,requires_manual_review:true});
  }
  const paymentNotice=event==="paid"||event==="settled"||(!event&&!!transactionNsu&&!!invoiceSlug);
  if(!paymentNotice) return response({ok:true,ignored:true});
  if(!validUuid(orderNsu)||!transactionNsu||!invoiceSlug) return response({error:"Referências incompletas."},400);
  if(!API_KEY||!HANDLE) return response({error:"Configuração de pagamento indisponível."},503);

  try{
    const {data:purchase,error}=await admin.from("digital_purchases")
      .select("id,status,amount_cents,invoice_slug,order_nsu").eq("order_nsu",orderNsu).maybeSingle();
    if(error) throw error;
    if(!purchase) return response({ok:true,ignored:true,reason:"purchase_not_found"});
    if(purchase.invoice_slug && purchase.invoice_slug!==invoiceSlug) return response({ok:true,ignored:true,reason:"invoice_mismatch"});

    const {data:limited,error:limitError}=await admin.rpc("consume_edge_rate_limit",{
      p_scope:"digital_payment_webhook",p_key_hash:await hash(orderNsu),p_window_seconds:60,p_limit:30
    });
    if(limitError) throw limitError;
    if(limited!==true) return response({error:"Muitas notificações para esta compra."},429);

    const check=await fetch("https://api.checkout.infinitepay.io/payment_check",{
      method:"POST",headers:{"content-type":"application/json","X-Api-Key":API_KEY},
      body:JSON.stringify({handle:HANDLE,order_nsu:orderNsu,transaction_nsu:transactionNsu,slug:invoiceSlug}),
      signal:AbortSignal.timeout(9000)
    });
    const verified:any=await check.json().catch(()=>({}));
    if(!check.ok) throw new Error("payment_check HTTP "+check.status);
    if(verified?.success!==true||verified?.paid!==true) return response({ok:true,verified:false,payment_pending:true});
    const amount=Number(verified.amount),paidAmount=Number(verified.paid_amount);
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(paidAmount)) return response({error:"Valores de pagamento inválidos."},422);
    const {data:settlement,error:settleError}=await admin.rpc("confirm_digital_payment",{
      p_order_nsu:orderNsu,p_transaction_nsu:transactionNsu,p_invoice_slug:invoiceSlug,
      p_amount_cents:amount,p_paid_amount_cents:paidAmount
    });
    if(settleError) throw settleError;
    const outcome=settlement?.outcome;
    console.info("digital payment settlement",{orderNsu,outcome});
    return response({ok:true,verified:true,outcome});
  }catch(error){
    console.error("digital-infinitepay-webhook failed",{orderNsu,error:error instanceof Error?error.message:"unknown"});
    return response({error:"Não foi possível validar o pagamento."},500);
  }
});