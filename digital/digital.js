import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
(function(){
"use strict";
const supabase=createClient("https://byiykxfugvxuowueuxca.supabase.co","sb_publishable_LaMBeWQ1PNANEQ85SD_35Q_wDzswy8y",{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
const DATA_URL="/digital/content.json", PRODUCT_CODE="kama-sutra-vol-01";
const labels={individual:"INDIVIDUAL",duplas:"DUPLAS",trios:"TRIOS",quartetos:"QUARTETOS",quintetos:"QUINTETOS",sextetos:"SEXTETOS","grupo-de-sete":"7 PARTICIPANTES"};
const $=s=>document.querySelector(s),ageKey="lux_digital_age_confirmed_v1",loginUrl="/minha-conta/?next="+encodeURIComponent(window.location.pathname+window.location.search);
let data,active="todos",query="",session=null,hasDigitalAccess=false,progress={},currentCard=null,currentSide="front",currentContent=null,currentContentError="",contentCache={};
if(localStorage.getItem(ageKey)!=="yes")$("#ageGate").classList.add("show");
$("#ageConfirm").addEventListener("click",()=>{localStorage.setItem(ageKey,"yes");$("#ageGate").classList.remove("show")});
function escapeHTML(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}
function cardNumber(id){return String(Number(id.split("-")[1])||0).padStart(2,"0")}
function artMarkup(participants,id,view){
 const count=Math.max(1,Math.min(7,Number(participants)||1)),seed=Number(String(id).split("-")[1])||1;
 const code=String(id||"").toUpperCase(),suffix=String(id).toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+(view||"tile");
 let points=[];
 if(count===1){
  const poses=[
   {x:150,y:126,s:.94,r:-5,pose:0},
   {x:150,y:127,s:.94,r:7,pose:1},
   {x:150,y:130,s:.92,r:-10,pose:2},
   {x:150,y:128,s:.90,r:4,pose:3},
   {x:150,y:125,s:.95,r:-2,pose:1}
  ];  points=[poses[(seed-1)%poses.length]];
 }else if(count===2){
  const duos={
   "KS-004":[{x:121,y:124,s:.76,r:17,pose:2},{x:179,y:124,s:.76,r:-17,pose:3}],
   "KS-005":[{x:122,y:124,s:.75,r:-12,pose:1},{x:178,y:124,s:.75,r:12,pose:1}],
   "KS-006":[{x:113,y:123,s:.76,r:-18,pose:2},{x:187,y:123,s:.76,r:18,pose:3}],
   "KS-007":[{x:116,y:128,s:.72,r:-22,pose:3},{x:184,y:128,s:.72,r:22,pose:3}],
   "KS-008":[{x:119,y:133,s:.72,r:-2,pose:0},{x:181,y:133,s:.72,r:2,pose:0}],
   "KS-006":[{x:113,y:123,s:.76,r:-18,pose:2},{x:187,y:123,s:.76,r:18,pose:3}],
   "KS-007":[{x:116,y:128,s:.72,r:-22,pose:3},{x:184,y:128,s:.72,r:22,pose:3}],
   "KS-008":[{x:119,y:133,s:.72,r:-2,pose:0},{x:181,y:133,s:.72,r:2,pose:0}],
   "KS-009":[{x:124,y:139,s:.68,r:-8,pose:3},{x:176,y:139,s:.68,r:8,pose:3}],
   "KS-027":[{x:119,y:131,s:.72,r:-10,pose:0},{x:177,y:132,s:.72,r:-3,pose:3}],
   "KS-028":[{x:120,y:126,s:.73,r:-15,pose:2},{x:180,y:126,s:.73,r:15,pose:2}],
   "KS-029":[{x:120,y:142,s:.66,r:12,pose:3},{x:180,y:142,s:.66,r:-12,pose:3}],
   "KS-030":[{x:121,y:131,s:.71,r:-12,pose:0},{x:179,y:131,s:.71,r:12,pose:0}],
   "KS-031":[{x:123,y:127,s:.74,r:17,pose:1},{x:177,y:127,s:.74,r:-17,pose:1}],
   "KS-032":[{x:118,y:135,s:.70,r:-7,pose:3},{x:182,y:135,s:.70,r:7,pose:3}],
   "KS-033":[{x:123,y:139,s:.67,r:9,pose:3},{x:177,y:139,s:.67,r:-9,pose:3}],
   "KS-034":[{x:115,y:129,s:.73,r:-5,pose:0},{x:185,y:129,s:.73,r:5,pose:2}]
  };
  points=duos[code]||[{x:119,y:126,s:.74,r:-10,pose:1},{x:181,y:126,s:.74,r:10,pose:1}];
 }else if(count===3){
  points=[{x:150,y:83,s:.57,r:0,pose:0},{x:99,y:151,s:.57,r:-18,pose:2},{x:201,y:151,s:.57,r:18,pose:3}];
 }else if(count===4){
  points=[{x:105,y:86,s:.52,r:-12,pose:1},{x:195,y:86,s:.52,r:12,pose:1},{x:105,y:151,s:.52,r:-12,pose:3},{x:195,y:151,s:.52,r:12,pose:3}];
 }else{
  const radius=count===5?65:(count===6?69:74),scale=count===5?.48:(count===6?.44:.40);
  for(let i=0;i<count;i++){
   const angle=-Math.PI/2+(Math.PI*2*i/count)+(seed%5)*.11;
   points.push({x:150+Math.cos(angle)*radius,y:111+Math.sin(angle)*radius*.59,s:scale,r:Math.atan2(111-(111+Math.sin(angle)*radius*.59),150-(150+Math.cos(angle)*radius))*180/Math.PI,pose:(seed+i)%4});
  }
 }
 const figures=points.map((p,i)=>{
  const pose=p.pose??((seed+i)%4),tone=(seed+i)%3,clay=["a","b","c"][tone];
  let leftArm="M-11 -22 C-25 -19 -28 -5 -23 10",rightArm="M11 -22 C25 -19 28 -5 23 10";
  let leftLeg="M-6 18 C-12 36 -13 63 -18 86",rightLeg="M6 18 C12 36 13 63 18 86";
  if(pose===1){leftArm="M-11 -22 C-23 -29 -28 -43 -23 -54";rightArm="M11 -22 C25 -16 28 -2 24 12"}
  if(pose===2){leftArm="M-11 -22 C-26 -12 -25 3 -7 10";rightArm="M11 -22 C24 -11 27 3 17 13"}
  if(pose===3){leftArm="M-11 -22 C-25 -27 -32 -13 -24 2";rightArm="M11 -22 C25 -27 32 -13 24 2";leftLeg="M-6 18 C-26 24 -32 42 -26 56 C-22 67 -12 72 -7 82";rightLeg="M6 18 C26 24 32 42 26 56 C22 67 12 72 7 82"}
  return '<g class="sculpture-figure tone-'+tone+'" transform="translate('+p.x.toFixed(1)+' '+p.y.toFixed(1)+') rotate('+p.r+') scale('+p.s+')">'+
   '<ellipse class="figure-ground" cx="0" cy="88" rx="27" ry="4"/>'+
   '<path class="figure-limb" d="'+leftArm+'"/><path class="figure-limb" d="'+rightArm+'"/>'+

   '<circle class="figure-head" cx="0" cy="-39" r="11.5" style="fill:url(#clay-'+clay+'-'+suffix+')"/>'+
   '<path class="figure-body" style="fill:url(#clay-'+clay+'-'+suffix+')" d="M-11 -28 C-18 -24 -21 -13 -17 -1 C-14 9 -9 14 -10 23 C-11 31 -7 35 0 35 C7 35 11 31 10 23 C9 14 14 9 17 -1 C21 -13 18 -24 8 -28 C3 -31 -5 -31 -11 -28Z"/>'+
   '<path class="figure-highlight" d="M-7 -17 C-12 -7 -7 7 -4 15"/>'+
   '<path class="figure-limb" d="M-4 31 C-9 44 -12 61 -17 84"/><path class="figure-limb" d="M4 31 C9 44 12 61 17 84"/>'+
  '</g>';
 }).join("");
 let connection="";
 if(count===2){
  const link=code==="KS-004"?"M91 90 Q150 22 209 90":(code==="KS-005"?"M104 95 Q150 59 196 95":(code==="KS-006"?"M86 122 Q150 80 214 122":(code==="KS-009"?"M101 158 Q150 177 199 158":"M94 108 Q150 138 206 108")));
  connection='<path class="art-link" d="'+link+'"/>';
 }else if(count>=3){
  connection='<ellipse class="art-link art-link-orbit" cx="150" cy="112" rx="'+(count>=6?82:74)+'" ry="'+(count>=6?49:43)+'" transform="rotate(-18 150 112)"/>';
 }
 return '<svg class="editorial-figure-art" viewBox="0 0 300 220" role="img" aria-label="Composição escultural não explícita com '+count+' '+(count===1?"figura adulta":"figuras adultas")+'">'+
  '<defs>'+
   '<linearGradient id="clay-a-'+suffix+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F9D9D1"/><stop offset=".52" stop-color="#EFAEAA"/><stop offset="1" stop-color="#B85B67"/></linearGradient>'+
   '<linearGradient id="clay-b-'+suffix+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4D7B0"/><stop offset=".55" stop-color="#D4AF7C"/><stop offset="1" stop-color="#98613F"/></linearGradient>'+
   '<linearGradient id="clay-c-'+suffix+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7C5BD"/><stop offset=".55" stop-color="#D98A86"/><stop offset="1" stop-color="#91404E"/></linearGradient>'+
   '<filter id="soft-shadow-'+suffix+'" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>'+
  '</defs>'+
  '<ellipse class="art-aura" cx="150" cy="108" rx="116" ry="82"/>'+
  '<ellipse class="art-orbit" cx="150" cy="108" rx="102" ry="55" transform="rotate(-24 150 108)"/>'+
  connection+figures+
  '<path class="art-plinth" d="M43 192 Q150 171 257 192"/>'+
  '<path class="art-spark" d="M43 62l3 8 8 3-8 3-3 8-3-8-8-3 8-3z M255 42l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>'+
  '</svg>';
}
async function loadAccount(){
 const {data:authData,error:authError}=await supabase.auth.getSession();
 if(authError)throw authError;
 session=authData.session;
 $("#accountLink").textContent=session?"Minha conta ↗":"Entrar na conta ↗";$("#accountLink").href=session?"/minha-conta/":loginUrl;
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
   '<div class="card-cover" data-category="'+escapeHTML(c.category)+'">'+
    '<div class="card-cover-top"><span>KAMA SUTRA DIGITAL</span><span>VOL. 01</span></div>'+
    '<div class="card-cover-art">'+artMarkup(c.participants,c.id,"tile")+'<span class="card-cover-number">'+cardNumber(c.id)+'</span></div>'+
    '<div><h3 class="card-cover-title">'+escapeHTML(c.title)+'</h3><p class="card-cover-subtitle">'+escapeHTML(c.subtitle)+'</p></div>'+
    '<div class="card-cover-bottom"><span>48 ESSENCIAIS</span><span>'+escapeHTML(c.participants+" "+(c.participants===1?"PESSOA":"PESSOAS"))+'</span></div>'+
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
 $("#cardFace").dataset.side=currentSide;$("#cardFace").dataset.category=c.category;
 $("#faceHint").textContent=currentSide==="front"?"FRENTE DA CARTA":(hasDigitalAccess?"VERSO · CONTEÚDO COMPLETO":"VERSO · PRÉVIA");
 $("#flipCard").textContent=currentSide==="front"?"Virar carta ↻":"Ver a frente ↻";
 if(currentSide==="front"){
  $("#cardFace").innerHTML=
   '<div class="card-face-top"><span>LUXURIOSA DIGITAL</span><span>48 ESSENCIAIS · VOL. 01</span></div>'+
   '<div class="card-face-center"><span class="card-face-edition">KAMA SUTRA DIGITAL</span>'+artMarkup(c.participants,c.id,"modal")+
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
 if(!hasDigitalAccess){status.textContent="Sua conta está conectada. Esta é a prévia da coleção; o verso completo exige acesso digital ativo, confirmado pelo sistema.";cta.textContent="Ver opções de acesso →";cta.href="/digital/#planos";return}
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