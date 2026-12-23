import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
(function(){
"use strict";
const supabase=createClient("https://byiykxfugvxuowueuxca.supabase.co","sb_publishable_LaMBeWQ1PNANEQ85SD_35Q_wDzswy8y",{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
const DATA_URL="/digital/content.json", PRODUCT_CODE="kama-sutra-vol-01";
const labels={individual:"INDIVIDUAL",duplas:"DUPLAS",trios:"TRIOS",quartetos:"QUARTETOS",quintetos:"QUINTETOS",sextetos:"SEXTETOS","grupo-de-sete":"7 PARTICIPANTES"};
const $=s=>document.querySelector(s),ageKey="lux_digital_age_confirmed_v1",loginUrl="/minha-conta/?next=%2Fdigital%2F";
let data,active="todos",query="",session=null,hasDigitalAccess=false,progress={},currentCard=null,currentSide="front",currentContent=null,currentContentError="",contentCache={};
if(localStorage.getItem(ageKey)!=="yes")$("#ageGate").classList.add("show");
$("#ageConfirm").addEventListener("click",()=>{localStorage.setItem(ageKey,"yes");$("#ageGate").classList.remove("show")});
function escapeHTML(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}
function cardNumber(id){return String(Number(id.split("-")[1])||0).padStart(2,"0")}
function symbolMarkup(participants,id){
 const seed=Math.max(1,Math.min(21,Number(id.split("-")[1])||1)),rotation=(seed*17)%360;
 const count=Math.max(1,Math.min(7,Number(participants)||1)),parts=[];
 parts.push('<circle cx="60" cy="53" r="'+(10+(seed%5)*7)+'"/>');
 for(let i=0;i<3+(seed%4);i++){const angle=(i*360/(3+(seed%4))+rotation),rx=16+(i*7)+(seed%3)*3,ry=9+(i*4);parts.push('<ellipse cx="60" cy="53" rx="'+rx+'" ry="'+ry+'" transform="rotate('+angle+' 60 53)"/>')}
 if(seed%3===0)parts.push('<path d="M14 53 Q60 3 106 53 Q60 103 14 53Z"/>');
 if(seed%3===1)parts.push('<path d="M60 8L72 38L104 53L72 68L60 98L48 68L16 53L48 38Z"/>');
 if(seed%3===2)parts.push('<path d="M18 76 Q25 12 60 53 T102 30 M18 30 Q55 95 102 76"/>');
 const nodes=Array.from({length:count},(_,i)=>{const angle=(Math.PI*2*i/count)+(rotation*Math.PI/180),radius=count===1?0:35;return '<circle class="node" cx="'+(60+Math.cos(angle)*radius).toFixed(1)+'" cy="'+(53+Math.sin(angle)*radius).toFixed(1)+'" r="3.8"/>'}).join("");
 return '<svg viewBox="0 0 120 106" data-motif="'+String(seed).padStart(2,"0")+'" aria-hidden="true"><g transform="rotate('+rotation+' 60 53)">'+parts.join("")+'</g>'+nodes+'</svg>';
}
async function loadAccount(){
 const {data:authData,error:authError}=await supabase.auth.getSession();
 if(authError)throw authError;
 session=authData.session;
 $("#accountLink").textContent=session?"Minha conta ↗":"Entrar na conta ↗";
 if(!session){
  progress={};hasDigitalAccess=false;contentCache={};currentContent=null;
  renderCards();updateDialogActions();updateGate();
  if(currentCard&&currentSide==="back")renderCardFace();
  return;
 }
 const [p,a]=await Promise.all([
  supabase.from("digital_user_progress").select("card_id,is_favorite,last_opened_at,completed_at"),
  supabase.rpc("has_digital_access",{p_product_code:PRODUCT_CODE})
 ]);
 if(!p.error){progress={};for(const row of p.data||[])progress[row.card_id]=row}
 hasDigitalAccess=!a.error&&a.data===true;
 if(!hasDigitalAccess){contentCache={};currentContent=null}
 renderCards();updateDialogActions();updateGate();
 if(currentCard&&currentSide==="back"){
  currentContent=contentCache[currentCard.id]||null;
  renderCardFace();
  if(hasDigitalAccess&&!currentContent)loadCardContent(currentCard.id);
 }
}
supabase.auth.onAuthStateChange(()=>{setTimeout(()=>loadAccount().catch(e=>console.error("Conta Digital:",e)),0)});
fetch(DATA_URL).then(r=>{if(!r.ok)throw Error("content");return r.json()}).then(d=>{
 data=d;renderFilters();renderCards();loadAccount().catch(e=>console.error("Conta Digital:",e));
}).catch(()=>{$("#count").textContent="Não foi possível carregar a coleção. Atualize a página."});
function renderFilters(){$("#filters").innerHTML=data.categories.map(c=>'<button class="filter '+(c.id===active?"active":"")+'" data-filter="'+escapeHTML(c.id)+'">'+escapeHTML(c.label)+"</button>").join("")}
$("#filters").addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(!b)return;active=b.dataset.filter;renderFilters();renderCards()});
function renderCards(){
 if(!data)return;
 const list=data.cards.filter(c=>(active==="todos"||c.category===active)&&(c.title+" "+c.summary+" "+c.subtitle).toLocaleLowerCase("pt-BR").includes(query));
 $("#count").textContent=list.length+" "+(list.length===1?"carta":"cartas");
 $("#cards").innerHTML=list.length?list.map(c=>{
  const fav=!!progress[c.id]?.is_favorite,done=hasDigitalAccess&&!!progress[c.id]?.completed_at;
  return '<article class="experience-card" data-card="'+escapeHTML(c.id)+'" tabindex="0" role="button" aria-label="Abrir carta '+escapeHTML(c.title)+'">'+
   '<div class="card-cover" data-category="'+escapeHTML(c.category)+'" data-card-id="'+escapeHTML(c.id)+'">'+
    '<div class="card-cover-top"><span>KAMA SUTRA DIGITAL</span><span>VOL. 01</span></div>'+
    '<div class="card-cover-art">'+symbolMarkup(c.participants,c.id)+'<span class="card-cover-number">'+cardNumber(c.id)+'</span></div>'+
    '<div><h3 class="card-cover-title">'+escapeHTML(c.title)+'</h3><p class="card-cover-subtitle">'+escapeHTML(c.subtitle)+'</p></div>'+
    '<div class="card-cover-bottom"><span>21 ESSENCIAIS</span><span>'+escapeHTML(c.participants+" "+(c.participants===1?"PESSOA":"PESSOAS"))+'</span></div>'+
   '</div><div class="card-body"><div class="card-meta"><span>'+escapeHTML(labels[c.category]||c.category)+'</span><span><i class="card-complete-dot '+(done?"done":"")+'"></i>'+(done?"EXPLORADA":"")+'</span></div>'+
   '<p>'+escapeHTML(c.summary)+'</p><div class="card-actions"><span class="card-open">ABRIR CARTA ↗</span><button class="favorite-btn '+(fav?"is-favorite":"")+'" data-favorite="'+escapeHTML(c.id)+'" aria-pressed="'+(fav?"true":"false")+'" aria-label="'+(fav?"Remover dos favoritos":"Adicionar aos favoritos")+'" title="'+(fav?"Remover dos favoritos":"Adicionar aos favoritos")+'">'+(fav?"★":"☆")+'</button></div></div></article>';
 }).join(""):'<p>Nenhuma carta encontrada.</p>';
}
$("#search").addEventListener("input",e=>{query=e.target.value.toLocaleLowerCase("pt-BR");renderCards()});
$("#cards").addEventListener("click",e=>{
 const fav=e.target.closest("[data-favorite]");if(fav){e.stopPropagation();toggleFavorite(fav.dataset.favorite);return}
 const card=e.target.closest("[data-card]");if(card)open(card.dataset.card)
});
$("#cards").addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-card]")){e.preventDefault();open(e.target.dataset.card)}});
async function toggleFavorite(id){
 if(!session){window.location.href=loginUrl;return}
 const next=!progress[id]?.is_favorite;
 const {error}=await supabase.from("digital_user_progress").upsert({user_id:session.user.id,card_id:id,is_favorite:next,updated_at:new Date().toISOString()},{onConflict:"user_id,card_id"});
 if(error){alert("Não foi possível salvar seu favorito. Tente novamente.");return}
 progress[id]={...(progress[id]||{}),card_id:id,is_favorite:next};renderCards();updateDialogActions();
}
function renderLockedBack(){
 const c=currentCard;
 $("#cardFace").innerHTML=
  '<div class="card-back-top"><span>KAMA SUTRA DIGITAL · '+cardNumber(c.id)+'</span><span>PRÉVIA ABERTA</span></div>'+
  '<div class="card-back-heading"><small>'+escapeHTML(c.participants+" "+(c.participants===1?"participante":"participantes"))+'</small><h3>'+escapeHTML(c.title)+'</h3></div>'+
  '<div class="card-back-content">'+
   '<section class="card-back-section"><h4>O que esta carta explora</h4><p>'+escapeHTML(c.summary)+'</p></section>'+
   '<section class="card-back-section"><h4>No verso completo</h4><p>Intenção, preparação, proposta guiada, adaptações, cuidados e uma reflexão para encerrar a experiência.</p></section>'+
   '<section class="card-back-reflection card-back-locked"><h4><span aria-hidden="true">⌑</span> Conteúdo reservado</h4><p>O verso integral é liberado após a confirmação de acesso digital à coleção.</p></section>'+
  '</div>';
}
function renderCardFace(){
 if(!currentCard)return;
 const c=currentCard,number=cardNumber(c.id);
 $("#cardFace").dataset.side=currentSide;$("#cardFace").dataset.category=c.category;$("#cardFace").dataset.cardId=c.id;
 $("#faceHint").textContent=currentSide==="front"?"FRENTE DA CARTA":(hasDigitalAccess?"VERSO · CONTEÚDO COMPLETO":"VERSO · PRÉVIA");
 $("#flipCard").textContent=currentSide==="front"?"Virar carta ↻":"Ver a frente ↻";
 if(currentSide==="front"){
  $("#cardFace").innerHTML=
   '<div class="card-face-top"><span>LUXURIOSA DIGITAL</span><span>21 ESSENCIAIS · VOL. 01</span></div>'+
   '<div class="card-face-center"><span class="card-face-edition">KAMA SUTRA DIGITAL</span>'+symbolMarkup(c.participants,c.id)+
   '<span class="card-face-num">CARTA '+number+' · '+escapeHTML(labels[c.category]||c.category)+'</span>'+
   '<h3>'+escapeHTML(c.title)+'</h3><p>'+escapeHTML(c.subtitle)+'</p></div>'+
   '<div class="card-face-bottom">RELEITURA ORIGINAL · LUXURIOSA</div>';
  return;
 }
 if(!hasDigitalAccess){renderLockedBack();return}
 if(currentContent){
  const sections=[
   ["Intenção",currentContent.intention],["Preparação",currentContent.preparation],["A proposta",currentContent.experience],
   ["Adaptação",currentContent.adaptation],["Acordo e cuidado",currentContent.care]
  ];
  $("#cardFace").innerHTML=
   '<div class="card-back-top"><span>KAMA SUTRA DIGITAL · '+number+'</span><span>VERSO COMPLETO</span></div>'+
   '<div class="card-back-heading"><small>'+escapeHTML(c.participants+" "+(c.participants===1?"participante":"participantes"))+'</small><h3>'+escapeHTML(c.title)+'</h3></div>'+
   '<div class="card-back-content">'+sections.map(([title,body])=>'<section class="card-back-section"><h4>'+title+'</h4><p>'+escapeHTML(body)+'</p></section>').join("")+
   '<section class="card-back-reflection"><h4>Para refletir</h4><p>'+escapeHTML(currentContent.reflection)+'</p></section></div>';
  return;
 }
 $("#cardFace").innerHTML=
  '<div class="card-back-top"><span>KAMA SUTRA DIGITAL · '+number+'</span><span>CONTEÚDO COMPLETO</span></div>'+
  '<div class="card-back-loading"><span class="loading-mark">L</span><h3>Carregando sua carta</h3><p>'+escapeHTML(currentContentError||"Consultando seu acesso digital.")+'</p></div>';
}
async function loadCardContent(id){
 if(!session||!hasDigitalAccess||!id)return;
 if(contentCache[id]){if(currentCard?.id===id){currentContent=contentCache[id];renderCardFace()}return}
 currentContent=null;currentContentError="";
 if(currentCard?.id===id&&currentSide==="back")renderCardFace();
 const {data:row,error}=await supabase.from("digital_card_contents").select("content").eq("card_id",id).maybeSingle();
 if(error){currentContentError="Não foi possível carregar esta carta. Atualize e tente novamente."}
 else if(!row?.content){currentContentError="Esta carta ainda não está disponível nesta coleção."}
 else{contentCache[id]=row.content;currentContent=row.content}
 if(currentCard?.id===id&&currentSide==="back")renderCardFace();
}
async function open(id){
 const c=data.cards.find(x=>x.id===id);if(!c)return;
 currentCard=c;currentSide="front";currentContent=contentCache[id]||null;currentContentError="";
 $("#dialogMeta").textContent=labels[c.category]+" · "+c.participants+" "+(c.participants===1?"PESSOA":"PESSOAS");
 $("#dialogTitle").textContent=c.title;$("#dialogSummary").textContent=c.summary;
 renderCardFace();updateDialogActions();
 $("#cardDialog").hidden=false;document.body.style.overflow="hidden";$(".dialog-close").focus();
 if(session){
  const now=new Date().toISOString();
  supabase.from("digital_user_progress").upsert({user_id:session.user.id,card_id:id,last_opened_at:now,updated_at:now},{onConflict:"user_id,card_id"}).then(({error})=>{if(error)console.warn("Não foi possível salvar o acesso:",error);else{progress[id]={...(progress[id]||{}),card_id:id,last_opened_at:now};updateDialogActions()}})
 }
 updateGate();
}
async function markComplete(){
 if(!currentCard||!session||!hasDigitalAccess)return;
 const id=currentCard.id,state=progress[id]||{},next=!state.completed_at,now=new Date().toISOString();
 const {error}=await supabase.from("digital_user_progress").upsert({
  user_id:session.user.id,card_id:id,is_favorite:!!state.is_favorite,
  completed_at:next?now:null,updated_at:now
 },{onConflict:"user_id,card_id"});
 if(error){alert("Não foi possível salvar seu progresso. Tente novamente.");return}
 progress[id]={...state,card_id:id,completed_at:next?now:null};renderCards();updateDialogActions();
}
function updateDialogActions(){
 if(!currentCard)return;
 const state=progress[currentCard.id]||{},favorite=$("#dialogFavorite"),complete=$("#markComplete");
 favorite.textContent=state.is_favorite?"★":"☆";favorite.classList.toggle("is-favorite",!!state.is_favorite);
 favorite.setAttribute("aria-label",state.is_favorite?"Remover dos favoritos":"Adicionar aos favoritos");
 complete.textContent=state.completed_at?"Marcar novamente como não explorada":"Marcar como explorada";
 complete.disabled=!session||!hasDigitalAccess;
 $("#progressNote").textContent=!session?"Entre na conta para salvar seu progresso.":(!hasDigitalAccess?"O progresso completo fica disponível com acesso digital ativo.":(state.completed_at?"Progresso salvo nesta conta.":"Seu progresso será salvo nesta conta."));
}
function updateGate(){
 const status=$("#accessStatus"),cta=$("#lockedAccess");
 if(!session){status.textContent="Prévia aberta. Entre na sua conta para salvar favoritos e consultar seu acesso digital.";cta.textContent="Entrar na minha conta →";cta.href=loginUrl;return}
 if(!hasDigitalAccess){status.textContent="Sua conta está conectada. Esta é a prévia da coleção; assine um plano para solicitar a liberação do conteúdo completo.";cta.textContent="Ver planos e assinar →";cta.href="/digital/assinatura/";return}
 status.textContent="Acesso digital reconhecido para esta coleção. Os versos completos e o progresso estão liberados nesta conta.";cta.textContent="Ir para meu portal →";cta.href="/portal/";
}
function close(){$("#cardDialog").hidden=true;document.body.style.overflow="";currentCard=null;currentContent=null;currentContentError=""}
$("#flipCard").addEventListener("click",()=>{
 if(!currentCard)return;
 currentSide=currentSide==="front"?"back":"front";
 renderCardFace();
 if(currentSide==="back"&&hasDigitalAccess&&!contentCache[currentCard.id])loadCardContent(currentCard.id);
});
$("#dialogFavorite").addEventListener("click",()=>{if(currentCard)toggleFavorite(currentCard.id)});
$("#markComplete").addEventListener("click",markComplete);
$("#cardDialog").addEventListener("click",e=>{if(e.target.hasAttribute("data-close"))close()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#cardDialog").hidden)close()});
})();