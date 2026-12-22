import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
(function(){
"use strict";
const supabase=createClient("https://byiykxfugvxuowueuxca.supabase.co","sb_publishable_LaMbeWQ1PNANEQ85SD_35Q_wDzswy8y",{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
const DATA_URL="/digital/content.json", labels={individual:"INDIVIDUAL",duplas:"DUPLAS",trios:"TRIOS",quartetos:"QUARTETOS",quintetos:"QUINTETOS",sextetos:"SEXTETOS","grupo-de-sete":"7 PARTICIPANTES"};
const $=s=>document.querySelector(s), ageKey="lux_digital_age_confirmed_v1", loginUrl="/minha-conta/?next=%2Fdigital%2F";
let data,active="todos",query="",session=null,isClubMember=false,progress={};
if(localStorage.getItem(ageKey)!=="yes")$("#ageGate").classList.add("show");
$("#ageConfirm").addEventListener("click",()=>{localStorage.setItem(ageKey,"yes");$("#ageGate").classList.remove("show")});
function goLogin(){window.location.href=loginUrl}
async function loadAccount(){
 const {data,error}=await supabase.auth.getSession();if(error)throw error;session=data.session;
 $("#accountLink").textContent=session?"Minha conta ↗":"Entrar na conta ↗";
 if(!session){progress={};isClubMember=false;renderCards();return}
 const [p,m]=await Promise.all([
  supabase.from("digital_user_progress").select("card_id,is_favorite,last_opened_at,completed_at"),
  supabase.rpc("get_club_membership_state")
 ]);
 if(!p.error){progress={};for(const row of p.data||[])progress[row.card_id]=row}
 if(!m.error)isClubMember=!!m.data?.is_member;
 renderCards();
}
supabase.auth.onAuthStateChange(()=>{setTimeout(()=>loadAccount().catch(console.error),0)});
fetch(DATA_URL).then(r=>{if(!r.ok)throw Error("content");return r.json()}).then(d=>{data=d;renderFilters();renderCards();loadAccount().catch(e=>console.error("Conta Digital:",e))}).catch(()=>{$("#count").textContent="Não foi possível carregar a coleção. Atualize a página."});
function renderFilters(){$("#filters").innerHTML=data.categories.map(c=>'<button class="filter '+(c.id===active?"active":"")+'" data-filter="'+c.id+'">'+c.label+"</button>").join("")}
$("#filters").addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(!b)return;active=b.dataset.filter;renderFilters();renderCards()});
function renderCards(){
 if(!data)return;
 const list=data.cards.filter(c=>(active==="todos"||c.category===active)&&(c.title+" "+c.summary).toLocaleLowerCase("pt-BR").includes(query));
 $("#count").textContent=list.length+" "+(list.length===1?"experiência":"experiências");
 $("#cards").innerHTML=list.length?list.map(c=>{const fav=!!progress[c.id]?.is_favorite;return '<article class="experience-card" data-card="'+c.id+'" tabindex="0" role="button" aria-label="Abrir '+c.title+'"><div class="card-meta"><span>'+labels[c.category]+'</span><span>'+c.participants+' '+(c.participants===1?"PESSOA":"PESSOAS")+'</span></div><h3>'+c.title+'</h3><p>'+c.summary+'</p><div class="card-actions"><span class="card-open">ABRIR PRÉVIA ↗</span><button class="favorite-btn '+(fav?"is-favorite":"")+'" data-favorite="'+c.id+'" aria-label="'+(fav?"Remover dos favoritos":"Adicionar aos favoritos")+'" title="'+(fav?"Remover dos favoritos":"Adicionar aos favoritos")+'">'+(fav?"★":"☆")+'</button></div></article>'}).join(""):'<p>Nenhuma experiência encontrada.</p>';
}
$("#search").addEventListener("input",e=>{query=e.target.value.toLocaleLowerCase("pt-BR");renderCards()});
$("#cards").addEventListener("click",e=>{
 const fav=e.target.closest("[data-favorite]");if(fav){e.stopPropagation();toggleFavorite(fav.dataset.favorite);return}
 const card=e.target.closest("[data-card]");if(card)open(card.dataset.card)
});
$("#cards").addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-card]")){e.preventDefault();open(e.target.dataset.card)}});
async function toggleFavorite(id){
 if(!session){goLogin();return}
 const next=!progress[id]?.is_favorite;
 const {error}=await supabase.from("digital_user_progress").upsert({user_id:session.user.id,card_id:id,is_favorite:next,updated_at:new Date().toISOString()},{onConflict:"user_id,card_id"});
 if(error){alert("Não foi possível salvar seu favorito. Tente novamente.");return}
 progress[id]={...(progress[id]||{}),card_id:id,is_favorite:next};renderCards();
}
async function open(id){
 const c=data.cards.find(x=>x.id===id);if(!c)return;
 $("#dialogMeta").textContent=labels[c.category]+" · "+c.participants+" "+(c.participants===1?"PESSOA":"PESSOAS");
 $("#dialogTitle").textContent=c.title;$("#dialogSummary").textContent=c.summary;
 $("#cardDialog").hidden=false;document.body.style.overflow="hidden";$(".dialog-close").focus();
 if(session){supabase.from("digital_user_progress").upsert({user_id:session.user.id,card_id:id,last_opened_at:new Date().toISOString(),updated_at:new Date().toISOString()},{onConflict:"user_id,card_id"}).then(({error})=>{if(error)console.warn("Não foi possível salvar o acesso:",error)})}
 updateGate();
}
function updateGate(){
 const status=$("#accessStatus"),cta=$("#lockedAccess");
 if(!session){status.textContent="Você está vendo a demonstração pública. Entre na sua conta para salvar favoritos e continuar.";cta.textContent="Entrar na minha conta";cta.href=loginUrl;return}
 if(!isClubMember){status.textContent="Sua conta está conectada. Para avançar para a área reservada, consulte a adesão ao Clube Luxuriosa.";cta.textContent="Acessar cadastro e Clube";cta.href="/minha-conta/";return}
 status.textContent="Clube reconhecido nesta conta. O conteúdo integral desta coleção ainda está em produção.";cta.textContent="Acesso reconhecido · conteúdo em produção";cta.href="/portal/";cta.classList.add("access-recognized");
}
function close(){$("#cardDialog").hidden=true;document.body.style.overflow=""}
$("#cardDialog").addEventListener("click",e=>{if(e.target.hasAttribute("data-close"))close()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#cardDialog").hidden)close()});
$("#previewTwo").addEventListener("click",()=>{alert("A segunda camada é uma prévia parcial. O conteúdo final será publicado após revisão editorial e visual.")});
})();