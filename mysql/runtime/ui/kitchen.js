import {addDemoMeal,removeDemoMeal,demoWeek} from './catalog-plan.js';
import {personalWeekSummary,personalWeekStart,personalRecipeFacts,personalPortionInput,personalCatalogPath,personalCatalogDefaults,personalCatalogQuery,personalCatalogPage,personalCatalogDetail,personalCatalogCategories,personalSourceUrl,personalCatalogError,addPersonalMeal,editPersonalMeal,removePersonalMeal,personalWeek,personalPortions,unifiedLibraryQueries,unifiedLibraryActiveFilters,personalCookingPreview,personalShoppingPreview,emptyPersonalCollections,createPersonalBook,renamePersonalBook,removePersonalBook,togglePersonalFavorite,addPersonalBookRecipe,removePersonalReference,personalCollectionPage,rankPersonalRecommendations,personalRecommendationModes,personalRecommendationReferences,personalWorkspacePath,personalWorkspaceSnapshot} from './personal-catalog-state.js';
import {managementTab,managementTabs,managementSummary} from './management-state.js';
import {homeyPanel} from './homey-panel.js';
import {receiptEditor} from './receipt-editor.js';
import {eventEditor} from './event-editor.js';
import {mountWorkspace} from './cook-workspace.js';
import {mountRecipeEditor} from './recipe-editor.js';
import {mountCooking} from './cook-center.js';
import {navigationIcon} from './navigation-icons.js';
import {shortcutOptions,defaultShortcuts,maxShortcuts,normalizeShortcuts,addShortcut,removeShortcut,moveShortcut} from './shortcut-state.js';
// Local pilot. DOM text nodes only; no HTML interpolation or browser-stored credentials.
const $=id=>document.getElementById(id);
const el=(tag,cls='',value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const brandMark=className=>{const img=el('img',className);img.src='/assets/brand-mark.svg';img.alt='';img.setAttribute('aria-hidden','true');img.width=64;img.height=64;return img;};
const append=(parent,...nodes)=>{parent.append(...nodes.filter(Boolean));return parent;};
const button=(text,fn,cls='secondary')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const fmtDate=d=>new Intl.DateTimeFormat('da-DK',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
const dateAt=d=>d.toISOString().slice(0,10);
function localToday(){const d=new Date();return dateAt(new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())));}
function monday(offset=0){const d=new Date(localToday()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7)+offset*7);return d;}
const dates=(offset=0)=>Array.from({length:7},(_,i)=>{const d=monday(offset);d.setUTCDate(d.getUTCDate()+i);return dateAt(d);});
const currency=ore=>new Intl.NumberFormat('da-DK',{style:'currency',currency:'DKK'}).format(ore/100);
const qty=(q,u)=>q==null?(u||'Efter behov'):Number(q).toLocaleString('da-DK',{maximumFractionDigits:4})+(u?' '+u:'');
const roleNames={owner:'Ejer',admin:'Administrator',member:'Medlem',viewer:'Læser'};
const slots={breakfast:'Morgenmad',lunch:'Frokost',dinner:'Aftensmad',snack:'Mellemmåltid'};
let homes=[],home=null,page='home',seq=0,controller=null,week=0,noticeTimer,cookCleanup=null;
let editorDirty=false,demoMeals=[],personalMeals=[],personalWeekOffset=0,libraryView=null,personalCollections=emptyPersonalCollections();
let personalShortcuts=[...defaultShortcuts],shortcutsAvailable=false;
const shortcutsPath='/api/account/shortcuts';
function leaveEditor(){if(editorDirty&&!confirm('Forlad opskriftseditoren uden at gemme?'))return false;editorDirty=false;return true;}
window.addEventListener('beforeunload',e=>{if(editorDirty){e.preventDefault();e.returnValue='';}});
function closeCooking(){cookCleanup?.();cookCleanup=null;$('layout').classList.remove('cooking');}
const pages=[['home','home','Overblik'],['recipes','recipes','Opskrifter'],['workspace','workspace','Cooking Center'],['events','events','Arrangementer'],['plan','plan','Madplan'],['shopping','shopping','Indkøb'],['offers','offers','Tilbud'],['pantry','pantry','Køkkenlager'],['books','books','Mine kogebøger'],['heritage','heritage','Madarv'],['media','media','Mediebibliotek'],['economy','economy','Madøkonomi'],['assistant','assistant','Køkkenassistent'],['homey','homey','Homey'],['settings','settings','Husstand'],['account','account','Min konto']];
const path=(h,s)=>'/api/households/'+encodeURIComponent(h)+s;
class ApiError extends Error{constructor(status,code){super(code);this.status=status;}}
async function api(url,method='GET',data,signal){
 const res=await fetch(url,{method,credentials:'same-origin',cache:'no-store',signal,...(data===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
 const body=await res.json();if(!res.ok)throw new ApiError(res.status,body.error||'request_failed');return body.data??body;
}
function notify(text){const n=$('notice');n.textContent=text;n.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{n.hidden=true;},4500);}
function message(e){if(e?.status===401)return 'Din session er udløbet. Log ind igen.';if(e?.status===403)return 'Du har ikke adgang til denne handling.';if(e?.status===409)return 'Ændringen kunne ikke gemmes. Opdatér siden og prøv igen.';if(e?.status===400)return 'Kontrollér oplysningerne.';if(e?.status===503)return 'Funktionen er ikke tilgængelig lige nu.';return 'Der opstod en fejl. Prøv igen.';}
function welcome(text,login=false){personalShortcuts=[...defaultShortcuts];shortcutsAvailable=false;closeSearch();demoMeals=[];personalMeals=[];personalWeekOffset=0;personalCollections=emptyPersonalCollections();libraryView=null;closeCooking();controller?.abort();seq++;home=null;$('layout').hidden=true;$('welcome').hidden=false;$('welcome-message').textContent=text;$('login').hidden=!login;$('retry').hidden=login;}
function canWrite(h=home){return h&&['owner','admin','member'].includes(h.role);}
function heading(title,sub,action){return append(el('div','page-head'),append(el('div','stack'),el('h1','',title),el('p','muted',sub)),action);}
function card(title,...children){return append(el('section','card'),el('h2','',title),...children);}
function empty(text){return el('p','empty',text);}
function item(name,detail,right){return append(el('div','listrow'),append(el('div',''),el('strong','',name),detail?el('p','subtle',detail):null),right);}
function list(rows,render,none){return rows.length?append(el('div','list'),...rows.map(render)):empty(none);}
function field(label,type='text',value='',opts={}){const input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=value??'';Object.assign(input,opts);return {input,node:append(el('label','',label),input)};}
function form(fields,submit,text='Gem'){const f=append(el('form','form'),...fields);const error=el('p','error');error.setAttribute('role','alert');const b=el('button','primary',text);b.type='submit';append(f,error,b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;error.textContent='';try{await submit();}catch(e){if(e?.status===401)welcome(message(e),true);else error.textContent=message(e);}finally{b.disabled=false;}});return f;}
const navGroups=[['Overblik',['home']],['Opskrifter',['recipes','books','heritage','media']],['Planlægning',['plan','events']],['Mit køkken',['workspace','pantry','assistant','homey']],['Indkøb',['shopping','offers','economy']],['Husstand',['settings','account']]];
function navLink(id,mobile=false){
 const entry=pages.find(p=>p[0]===id);if(!entry)return null;
 const b=button(entry[2],()=>{closeMenus();go(id);},'nav-link');
 b.replaceChildren(navigationIcon(entry[1]),el('span',mobile?'mobile-nav-label':'nav-label',entry[2]));
 if(id===page)b.setAttribute('aria-current','page');return b;
}
function closeMenus(except){for(const d of document.querySelectorAll('.app-header details[open]'))if(d!==except)d.open=false;}
function navGroup(label,ids,mobile=false){
 if(ids.length===1)return navLink(ids[0],mobile);
 const d=el('details','nav-group'),summary=el('summary','',label);
 if(mobile){summary.replaceChildren(navigationIcon('more'),el('span','mobile-nav-label',label));}
 if(ids.includes(page))summary.classList.add('nav-active');
 const panel=append(el('div','menu-panel'),...ids.map(id=>navLink(id)));

 return append(d,summary,panel);
}
function nav(){
 $('nav').replaceChildren(...navGroups.map(([label,ids])=>navGroup(label,ids)));
 $('mobile-nav').replaceChildren(navLink('home',true),navLink('recipes',true),navLink('plan',true),navLink('shopping',true),navGroup('Mere',pages.map(p=>p[0]).filter(id=>!['home','recipes','plan','shopping'].includes(id)),true));
 $('breadcrumb').textContent=pages.find(p=>p[0]===page)?.[2]||'Mit køkken';
}
const themeModes=['system','light','dark'],themeLabels={system:'System',light:'Lys',dark:'Mørk'};
let theme='system';try{const saved=localStorage.getItem('vk-theme');if(themeModes.includes(saved))theme=saved;}catch{}
function applyTheme(){document.documentElement.dataset.theme=theme;$('theme').textContent='Tema: '+themeLabels[theme];$('theme').setAttribute('aria-label','Farvetema: '+themeLabels[theme]+'. Skift tema');}
$('theme').addEventListener('click',()=>{theme=themeModes[(themeModes.indexOf(theme)+1)%themeModes.length];try{localStorage.setItem('vk-theme',theme);}catch{}applyTheme();});
$('profile').addEventListener('click',()=>{closeMenus();go('account');});
// Close siblings synchronously before native summary activation, including the static profile.
document.addEventListener('click',e=>{
 const disclosure=e.target.closest('.app-header details');
 if(!disclosure){closeMenus();return;}
 if(e.target.closest('summary')?.parentElement===disclosure&&!disclosure.open)closeMenus(disclosure);
});
document.querySelector('.app-header').addEventListener('toggle',e=>{
 if(e.target.matches('details')&&e.target.open)closeMenus(e.target);
},true);
window.matchMedia('(max-width: 900px)').addEventListener('change',()=>closeMenus());
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const opened=document.querySelector('.app-header details[open]');if(opened){e.preventDefault();closeMenus();opened.querySelector('summary')?.focus();}}});
applyTheme();
// Global search: only existing authenticated reads; no persisted search history.
const searchDialog=$('search-dialog'),searchInput=$('search-query'),searchResults=$('search-results'),searchStatus=$('search-status');
let searchController=null,searchTicket=0;
function resetSearch(){searchController?.abort();searchController=null;searchTicket++;searchResults.replaceChildren();searchStatus.textContent='';searchInput.value='';}
function closeSearch(){resetSearch();if(searchDialog.open)searchDialog.close();}
function searchDestination(target,detail){closeSearch();void go(target,detail);}
function searchGroup(title,rows){return append(el('section','search-group'),el('h3','',title),...rows);}
function searchResult(label,subtitle,target,detail){return append(button('',()=>searchDestination(target,detail),'search-result'),append(el('span','search-result-copy'),el('strong','',label),el('span','subtle',subtitle)),el('span','search-arrow','→'));}
function searchFunctions(q){
 const normalize=s=>s.normalize('NFC').toLocaleLowerCase('da-DK');
 const terms=normalize(q).split(/\s+/).filter(Boolean);
 const extra={recipes:'opskrift mambeno favoritter inspiration',plan:'kalender uge måltider',shopping:'indkøbsliste varer shopping',books:'samlinger favoritter',workspace:'tilberedning timer madlavning',settings:'medlemmer invitationer',account:'profil tema integrationer'};
 const matches=pages.filter(([id,,label])=>terms.every(t=>normalize(label+' '+(extra[id]??'')).includes(t)));
 return searchGroup(q?'Funktioner':'Genveje',matches.slice(0,8).map(([id,,label])=>searchResult(label,'Gå til funktion',id)));
}
function openSearch(){
 if(!home||$('layout').classList.contains('cooking')||searchDialog.open)return;
 closeMenus();resetSearch();searchResults.append(searchFunctions(''));searchDialog.showModal();searchInput.focus();
}
$('global-search').addEventListener('click',openSearch);
$('search-close').addEventListener('click',closeSearch);
searchDialog.addEventListener('cancel',e=>{e.preventDefault();closeSearch();});
searchDialog.addEventListener('close',()=>{if(!searchDialog.open)resetSearch();});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&!e.altKey&&e.key.toLowerCase()==='k'&&home&&!$('layout').classList.contains('cooking')){e.preventDefault();openSearch();}});
searchInput.addEventListener('input',()=>{
 searchController?.abort();searchTicket++;searchResults.replaceChildren(searchFunctions(searchInput.value.trim()));searchStatus.textContent='Tryk Enter for at søge i opskrifter.';
});
$('search-form').addEventListener('submit',async e=>{
 e.preventDefault();if(!home||!searchDialog.open)return;
 const q=searchInput.value.trim();searchController?.abort();const ticket=++searchTicket;
 searchResults.replaceChildren(searchFunctions(q));searchStatus.textContent='';
 if(!q)return;
 if(q.length>100||/[\u0000-\u001f\u007f]/.test(q)){searchStatus.textContent='Kontrollér søgeteksten.';return;}
 const h=home,scope=seq,abort=new AbortController();searchController=abort;
 const active=()=>searchDialog.open&&searchTicket===ticket&&home?.id===h.id&&seq===scope;
 searchStatus.textContent='Søger i dine opskrifter…';
 const results=await Promise.allSettled([
  api(path(h.id,'/recipe-library?'+new URLSearchParams({q,sort:'title',page:'1'})),'GET',undefined,abort.signal),
  api(personalCatalogPath+'?'+personalCatalogQuery({q,sort:'title',page:1}),'GET',undefined,abort.signal)
 ]);
 if(!active())return;
 if(results.some(r=>r.status==='rejected'&&r.reason?.status===401)){welcome(message(new ApiError(401,'authentication_required')),true);return;}
 const [saved,personal]=results;
 const savedRows=saved.status==='fulfilled'&&Array.isArray(saved.value?.items)?saved.value.items.slice(0,6):null;
 searchResults.append(searchGroup('Gemte opskrifter',savedRows?savedRows.length?savedRows.map(r=>searchResult(r.title,'Gemt opskrift','recipes',r.id)):[empty('Ingen match.')]:[empty('Gemte opskrifter kunne ikke hentes.')]));
 try{
  if(personal.status==='rejected')throw personal.reason;
  const data=personalCatalogPage(personal.value,1);
  searchResults.append(searchGroup('Mambeno · personligt katalog',data.items.length?data.items.slice(0,6).map(r=>searchResult(r.title,'Mambeno','personal-catalog',{key:r.key})):[empty('Ingen match.')]));
 }catch(e){searchResults.append(searchGroup('Mambeno',[empty(personalCatalogError(e.status))]));}
 searchResults.append(button('Se alle opskriftsresultater',()=>{closeSearch();libraryView={filters:{tab:'all',q,ingredient:'',max_minutes:'',sort:'title',source:'all',category:'',favorite:false},pages:{saved:1,mambeno:1}};void go('recipes');},'secondary'));
 searchStatus.textContent='Søgning afsluttet · op til seks forslag pr. opskriftskilde.';
});
async function go(next,detail){
 if(!home||!leaveEditor())return;closeMenus();closeSearch();closeCooking();page=next==='management'?'account':next==='catalog-cook'||next==='personal-cook'||next==='cook'||next==='edit-recipe'||next==='catalog-demo'||next==='personal-catalog'||next==='provider-admin'?'recipes':next==='edit-event'?'events':next==='planner'?'plan':next;nav();controller?.abort();controller=new AbortController();const ticket=++seq,h=home,signal=controller.signal;
 const root=$('view');root.className='stack';root.setAttribute('aria-busy','true');
 const loadingText=el('p','muted','Henter dit køkken…');loadingText.setAttribute('role','status');
 const skeleton=append(el('div','route-skeleton'),el('div','skeleton-heading'),el('div','skeleton-line'),append(el('div','grid'),...Array.from({length:3},()=>append(el('div','skeleton-card'),el('div','skeleton-line'),el('div','skeleton-line')))));
 skeleton.setAttribute('aria-hidden','true');root.replaceChildren(loadingText,skeleton);
 signal.addEventListener('abort',()=>{if(root.contains(skeleton))root.removeAttribute('aria-busy');},{once:true});
 const call=(s,m='GET',data)=>api(path(h.id,s),m,data,m==='GET'?signal:undefined);
 const current=()=>ticket===seq&&home?.id===h.id;
 async function loadShortcuts(){try{const result=await api(shortcutsPath,'GET',undefined,signal);if(current()){personalShortcuts=normalizeShortcuts(result.shortcuts);shortcutsAvailable=true;}}catch(e){if(!current())return;if(e.status===401)throw e;personalShortcuts=[...defaultShortcuts];shortcutsAvailable=false;}}
 const refresh=()=>{if(current())void go(next,detail);};
 const homeyOptions={load:()=>call('/homey'),emit:input=>call('/homey/emit','POST',input),alive:current,onError:e=>welcome(message(e),true)};
 const save=async(s,m,data)=>{await call(s,m,data);if(current())notify('Gemt i dit køkken');};
 try{
 let nodes=[];
 if(next==='workspace'){
  const recipes=await call('/recipes');const event=detail?await call('/events/'+detail):null;if(!current())return;
  $('layout').classList.add('cooking');
  cookCleanup=mountWorkspace(root,recipes,{load:id=>call('/recipes/'+encodeURIComponent(id)),scale:(id,target)=>call('/recipes/'+encodeURIComponent(id)+'?servings='+encodeURIComponent(target)),exit:()=>go(detail?'events':'recipes',detail),initial:event?{serve:event.event_date+'T'+event.serving_time,menu:event.plan.menu}:undefined,onError:e=>{if(e.status===401)welcome(message(e),true);else notify(message(e));}});
  if(h.role==='owner')root.querySelector('.cooking-shell')?.append(homeyPanel(homeyOptions));
  return;
 }else if(next==='catalog-cook'){
  if(h.role!=='owner')throw new ApiError(403,'forbidden');
  const key=detail?.key,target=detail?.target??null;
  if(typeof key!=='string'||!/^fixture:[1-9]\d{0,9}$/.test(key)||target!==null&&(!Number.isInteger(target)||target<1||target>1000))throw new ApiError(400,'invalid_catalog_query');
  const endpoint='/recipe-provider/catalog-demo/'+key;
  async function loadCooking(servings){
   const data=await call(endpoint+(servings===null?'':'?'+new URLSearchParams({servings:String(servings)})));
   const r=data.cooking_preview;
   if(data.synthetic!==true||data.live_integration_enabled!==false||r?.format!=='vk-catalog-cooking-preview-v1'||r.synthetic!==true||r.source!=='fixture'||r.live_integration_enabled!==false||r.id!==key||servings!==null&&r.servings!==servings||detail?.expectedVersion&&r.version!==detail.expectedVersion)throw Error('invalid_cooking_preview');
   return r;
  }
  const recipe=await loadCooking(target);if(!current())return;
  $('layout').classList.add('cooking');
  cookCleanup=mountCooking(root,recipe,{scale:loadCooking,exit:()=>detail?.returnPlan?go('plan'):go('catalog-demo',{key,browse:detail?.browse}),contextLabel:'COOKING CENTER · TESTOPSKRIFT',onError:e=>{if(!current())return;if(e.status===401)welcome(message(e),true);else if(e.status===403||e.status===404){demoMeals=[];personalMeals=[];personalWeekOffset=0;personalCollections=emptyPersonalCollections();libraryView=null;closeCooking();void go('recipes');notify('Testopskriften er ikke længere tilgængelig.');}else notify(message(e));}});
  return;
 }else if(next==='personal-cook'){
  const key=detail?.key,target=detail?.target??null,expected=detail?.expectedRevision??null;
  const get=async()=>personalCatalogDetail(await api(personalCatalogPath+'/'+encodeURIComponent(key).replace('%3A',':'),'GET',undefined,signal),key);
  const initial=personalCookingPreview(await get(),target,expected);if(!current())return;
  $('layout').classList.add('cooking');
  let checking=false,closed=false;
  const exit=()=>go('personal-catalog',{key,browse:detail?.browse,fromPersonalPlan:detail?.fromPersonalPlan,fromLibrary:detail?.fromLibrary,fromCollection:detail?.fromCollection,fromRecommend:detail?.fromRecommend,target:initial.servings});
  const denied=e=>{
   if(!current()||closed)return;
   if(e?.status===401){welcome(message(e),true);return;}
   if(e?.status===403||e?.status===404){personalMeals=[];personalWeekOffset=0;personalCollections=emptyPersonalCollections();}
   closeCooking();void go('recipes');notify(e?.message==='personal_recipe_changed'?'Opskriften er ændret. Åbn den igen.':'Mambeno-opskriften kan ikke længere verificeres.');
  };
  const dispose=mountCooking(root,initial,{scale:async n=>personalCookingPreview(await get(),n,initial.version),exit,contextLabel:'COOKING CENTER · MAMBENO',onError:denied});
  // Recheck the authorized detail during a long cooking session; discard on denial or revision change.
  const check=async()=>{
   if(checking||closed||!current())return;checking=true;
   try{personalCookingPreview(await get(),null,initial.version);}catch(e){if(!closed)denied(e);}finally{checking=false;}
  };
  const interval=setInterval(check,60000),visibility=()=>{if(document.visibilityState==='visible')void check();};
  document.addEventListener('visibilitychange',visibility);
  cookCleanup=()=>{closed=true;clearInterval(interval);document.removeEventListener('visibilitychange',visibility);dispose();};
  return;
 }else if(next==='cook'){
  const recipe=await call('/recipes/'+encodeURIComponent(detail));
  if(!current())return;
  $('layout').classList.add('cooking');
  cookCleanup=mountCooking(root,recipe,{scale:target=>call('/recipes/'+encodeURIComponent(detail)+'?servings='+encodeURIComponent(target)),exit:()=>go('recipes',detail),onError:e=>{if(e.status===401)welcome(message(e),true);else notify(message(e));}});
  if(h.role==='owner')root.querySelector('.cooking-shell')?.append(homeyPanel(homeyOptions));
  return;
 }else if(next==='homey'){
  nodes=[append(el('section','heritage-hero'),el('p','eyebrow','DET FORBUNDNE KØKKEN'),el('h1','','Vores Kok møder Homey.'),el('p','','Send manuelle signaler fra køkkenet til godkendte Flows.')),homeyPanel(homeyOptions),card('Om forbindelsen',el('p','copy','Hændelser sendes kun efter manuel bekræftelse. Ingen opskrifter, gæstelister, lagerdata eller brugeroplysninger overføres.'),el('p','subtle','Homey-konfigurationen administreres lokalt på serveren. Brug kun lys og notifikationer. Ingen apparatstyring, elprisdata eller virtuelle enheder i denne version.'))];
 }else if(next==='events'||next==='edit-event'){
  if(next==='edit-event'||detail==='new'){
   if(!canWrite(h))throw new ApiError(403,'forbidden');
   const event=detail==='new'?null:await call('/events/'+detail),recipes=await call('/recipes');
   nodes=[heading(event?'Redigér arrangement':'Nyt arrangement','Planlæg menu, gæster og forberedelse.'),eventEditor(event,recipes,{today:localToday(),save:async payload=>{const result=await call(event?'/events/'+event.id:'/events',event?'PUT':'POST',payload);if(current()){editorDirty=false;notify('Arrangement gemt');void go('events',result.id);}},cancel:()=>go('events',event?.id),onDirty:value=>{if(current())editorDirty=value;},onError:e=>welcome(message(e),true)})];
  }else if(detail){
   const event=await call('/events/'+detail),p=event.plan,contribution=event.contribution_ore===null?null:event.guest_count*event.contribution_ore;
   nodes=[heading(event.title,fmtDate(event.event_date)+' · '+event.serving_time+' · '+event.guest_count+' deltagere',append(el('div','row'),button('Tilbage',()=>go('events')),canWrite(h)?button('Redigér',()=>go('edit-event',event.id)):null,p.menu.some(m=>m.recipe_id)?button('Åbn Cooking Center',()=>go('workspace',event.id),'primary'):null)),append(el('div','grid'),card('Budget',el('strong','metric',event.budget_ore===null?'Ikke angivet':currency(event.budget_ore))),card('Forventet deltagerbidrag',el('strong','metric',contribution===null?'Ikke angivet':currency(contribution))),card('Forberedelse',el('strong','metric',p.tasks.filter(t=>t.done).length+'/'+p.tasks.length))),card('Menu',list(p.menu,m=>item(m.title,[m.course,m.servings?m.servings+' portioner':'',m.minutes!==null?m.minutes+' min.':'',m.offset+' min. forskydning'].filter(Boolean).join(' · ')),'Ingen retter.')),card('Gæster',list(p.guests,g=>item(g),'Ingen navne registreret.')),card('Opgaver',list(p.tasks,t=>item((t.done?'✓ ':'')+t.title,t.date?fmtDate(t.date):'Ingen dato'),'Ingen opgaver.')),p.notes?card('Program og noter',el('p','copy',p.notes)):null,canWrite(h)?card('Arkivering',button('Arkivér arrangement',async()=>{if(!confirm('Arkivér arrangementet?'))return;try{await save('/events/'+event.id+'/archive','POST',{version:event.version});if(current())go('events');}catch(e){if(current())notify(message(e));}})):null];
  }else{
   let events;try{events=await call('/events');}catch(e){if(e.status!==503)throw e;nodes=[heading('Arrangementer','Modulet kræver den nye staging-tabel.'),card('Installation afventer',el('p','muted','Eksisterende funktioner er uændrede. Installér den godkendte arrangementmigration før brug.'))];events=null;}
   if(events){
    const today=localToday(),upcoming=events.filter(e=>e.event_date>=today).sort((a,b)=>a.event_date.localeCompare(b.event_date)),past=events.filter(e=>e.event_date<today).sort((a,b)=>b.event_date.localeCompare(a.event_date));
    const eventTile=e=>append(button('',()=>go('events',e.id),'event-tile'),append(el('div','event-date-block'),el('strong','',Number(e.event_date.slice(-2))),el('span','',new Intl.DateTimeFormat('da-DK',{month:'short',timeZone:'UTC'}).format(new Date(e.event_date+'T00:00:00Z')))),append(el('div','event-tile-copy'),el('p','eyebrow',fmtDate(e.event_date)),el('h2','',e.title),el('p','subtle',e.guest_count+' deltagere'),el('span','library-tile-link','Åbn arrangement →')));
    nodes=[append(el('section','heritage-hero'),el('p','eyebrow','OMKRING BORDET'),el('h1','','Middage og særlige anledninger'),el('p','','Saml menu, gæster og forberedelser på ét sted.'),canWrite(h)?button('Nyt arrangement',()=>go('events','new'),'primary'):null),append(el('section','editorial-section'),el('h2','','Kommende arrangementer'),upcoming.length?append(el('div','grid event-grid'),...upcoming.map(eventTile)):empty('Ingen kommende arrangementer.')),append(el('section','editorial-section'),el('h2','','Tidligere arrangementer'),past.length?append(el('div','grid event-grid'),...past.map(eventTile)):empty('Ingen tidligere arrangementer.'))];
   }
  }
 }else if(next==='home'){
  const d=dates(0),today=localToday();
  const settled=await Promise.allSettled([call('/recipes'),call('/meal-plan?from='+d[0]+'&to='+d[6]),call('/shopping-lists'),call('/pantry'),loadShortcuts()]);
  if(!current())return;
  if(settled.some(x=>x.status==='rejected'&&x.reason?.status===401))throw new ApiError(401,'authentication_required');
  const [recipes,plan,shopping,pantry]=settled.map(x=>x.status==='fulfilled'&&Array.isArray(x.value)?x.value:null);
  const todayMeals=plan?.filter(p=>p.plan_date===today)??[];
  const dayLabel=new Intl.DateTimeFormat('da-DK',{weekday:'long',day:'numeric',month:'long'}).format(new Date());
  const section=(kicker,title,description,action,...children)=>append(el('section','editorial-section'),append(el('div','editorial-heading'),append(el('div','stack'),el('p','eyebrow',kicker),el('h2','',title),description?el('p','muted',description):null),action),...children);
  const tile=(r,n,open,meta)=>append(button('',open,'editorial-tile'),append(el('div','editorial-art tone-'+n%3),brandMark('editorial-art-mark'),el('span','editorial-art-label','Opskrift')),append(el('div','editorial-tile-body'),el('p','eyebrow',meta),el('h3','',r.title),el('span','subtle','Se opskrift →')));
  const rail=(items,render)=>append(el('div','editorial-rail'),...items.map(render));
  const hero=append(el('section','editorial-hero'),append(el('div','editorial-hero-copy'),el('p','eyebrow',dayLabel+' · '+h.name),el('h1','','Et godt måltid begynder her.'),el('p','','Find inspiration, saml dine yndlingsopskrifter og gør plads til gode stunder omkring bordet.'),append(el('div','editorial-actions'),button('Udforsk opskrifter',()=>go('recipes'),'primary'),button('Se ugens madplan',()=>go('plan'),'secondary'))),append(el('div','editorial-hero-art'),brandMark('editorial-hero-monogram'),el('span','eyebrow','MAD · MINDER · MENNESKER')));
  const menu=append(el('section','editorial-today'),el('p','eyebrow','I DIT KØKKEN I DAG'),el('h2','','På menuen'),plan?list(todayMeals,p=>item(p.title,slots[p.slot]+' · '+(p.servings??'–')+' portioner'),'Ingen måltider planlagt i dag.'):empty('Madplanen kunne ikke hentes.'),button('Åbn madplan',()=>go('plan'),'secondary'));
  const explore=section('FRA DIT KØKKEN','Opskrifter til inspiration','Et udvalg fra dine gemte opskrifter.',button('Alle opskrifter',()=>go('recipes'),'linkbutton'),recipes?recipes.length?rail(recipes.slice(0,8),(r,n)=>tile(r,n,()=>go('recipes',r.id),r.total_minutes==null?'Gemt opskrift':r.total_minutes+' min.')):empty('Dit opskriftsbibliotek er tomt.'):empty('Opskrifter kunne ikke hentes.'));
  const shortcutDescriptions={plan:plan?plan.length+' måltider denne uge':'Status utilgængelig',shopping:shopping?shopping.length+' aktive lister':'Status utilgængelig',pantry:pantry?pantry.length+' registrerede poster':'Status utilgængelig',books:'Dine personlige samlinger',recipes:'Dit opskriftsbibliotek',workspace:'Tilberedning og timere',events:'Planlæg arrangementer',offers:'Registrerede tilbud',economy:'Køkkenets indkøb og økonomi',assistant:'Hjælp til køkkenet',heritage:'Familiens madarv',media:'Gemte medier'};
  const quick=section('DIN HVERDAG','Mine genveje',shortcutsAvailable?'Vælg de funktioner, du bruger mest.':'Viser standardgenveje · kontoindstillinger kan ikke hentes.',button('Tilpas genveje',()=>go('account','shortcuts'),'linkbutton'),personalShortcuts.length?append(el('div','editorial-tools'),...personalShortcuts.map(target=>{
   const entry=pages.find(p=>p[0]===target);
   return append(button('',()=>go(target),'editorial-tool'),navigationIcon(target),el('h3','',entry[2]),el('p','muted',shortcutDescriptions[target]),el('span','subtle','Åbn →'));
  })):empty('Ingen genveje valgt. Tilpas dit overblik for at tilføje genveje.'));
  const inspiration=el('div','stack');inspiration.setAttribute('aria-live','polite');
  const personalSection=section('PERSONLIG INSPIRATION','Udvalgt til dig','Et lokalt udvalg fra dit personlige Mambeno-katalog.',button('Tilpas forslag',()=>go('personal-catalog',{recommend:true}),'linkbutton'),inspiration);
  inspiration.append(el('p','muted','Henter personlige forslag…'));
  nodes=[hero,menu,explore,personalSection,quick];
  // Render the household dashboard first; personal authorization failure must not block it.
  root.replaceChildren(...nodes);
  try{
   const workspace=personalWorkspaceSnapshot(await api(personalWorkspacePath,'GET',undefined,signal));if(!current())return;
   const pageData=personalCatalogPage(await api(personalCatalogPath+'?'+personalCatalogQuery({sort:'time',max_minutes:'30',page:1}),'GET',undefined,signal),1);if(!current())return;
   const ranked=rankPersonalRecommendations(pageData.items,{maxMinutes:30,servings:4,excludeKeys:workspace.workspace.meals.map(m=>m.key),favoriteKeys:workspace.workspace.collections.favorites,mode:'quick',collectionKeys:[]}).slice(0,6);
   inspiration.replaceChildren(el('p','subtle','Lokalt regelbaseret udvalg · vurderet '+pageData.items.length+' opskrifter · 4 portioner som udgangspunkt'),ranked.length?rail(ranked,(r,n)=>tile(r,n,()=>go('personal-catalog',{key:r.key,target:4,fromRecommend:true}),r.reasons[0]??'Personligt forslag')):empty('Ingen forslag matcher lige nu.'));
  }catch(e){if(!current())return;if(e.status===401){welcome(message(e),true);return;}inspiration.replaceChildren(empty(personalCatalogError(e.status)),button('Min konto',()=>go('account'),'secondary'));}
  return;
 }else if(next==='edit-recipe'||(next==='recipes'&&detail==='new')){
  if(!canWrite(h))throw new ApiError(403,'forbidden');
  const editing=next==='edit-recipe';
  const [recipe,people]=await Promise.all([editing?call('/recipes/'+encodeURIComponent(detail)):Promise.resolve(null),call('/people')]);
  const editor=mountRecipeEditor(recipe,{units:["mg","g","kg","ml","cl","dl","l","tsk","spsk","knsp","stk","fed","skive","bundt","dåse","pose","pakke","glas","håndfuld","drys","cup","oz","lb"],people,save:async payload=>{const saved=await call(editing?'/recipes/'+detail:'/recipes',editing?'PUT':'POST',payload);if(current()){editorDirty=false;notify('Opskrift gemt');void go('recipes',saved.id);}},cancel:()=>go('recipes',editing?detail:undefined),onError:e=>welcome(message(e),true),onDirty:value=>{if(current())editorDirty=value;}});
  nodes=[heading(editing?'Redigér opskrift':'Ny opskrift',editing?'Version '+recipe.version+' · Ændringer gemmes som en ny version.':'Opret en struktureret opskrift med ingredienser og tilberedningstrin.'),editor];
 }else if(next==='recipes'&&detail){
  root.classList.add('recipe-detail-view');
  const recipePath='/recipes/'+encodeURIComponent(detail);
  const [r,versions]=await Promise.all([call(recipePath),call(recipePath+'/versions')]);
  const ingredients=el('div','list'),checked=new Set(),progress=el('p','subtle'),portionLabel=el('p','subtle');
  progress.setAttribute('role','status');let displayedServings=r.servings,ingredientCount=r.ingredients.length;
  function showProgress(){progress.textContent=checked.size+' af '+ingredientCount+' ingredienser klar';}
  function showIngredients(result){
   ingredientCount=result.ingredients.length;displayedServings=result.scaled_servings??result.servings;
   portionLabel.textContent=displayedServings==null?'Grundportion ukendt':'Viser '+displayedServings+' portioner';
   ingredients.replaceChildren();let lastSection=null;
   for(const [index,i] of result.ingredients.entries()){
    if(i.section&&i.section!==lastSection)ingredients.append(el('h3','recipe-ingredient-section',i.section));lastSection=i.section;
    const ck=el('input');ck.type='checkbox';ck.checked=checked.has(index);
    const label=append(el('label','recipe-check'+(ck.checked?' done':'')),ck,append(el('span','stack'),el('strong','',i.name),i.preparation?el('span','subtle',i.preparation):null));
    ck.addEventListener('change',()=>{if(ck.checked)checked.add(index);else checked.delete(index);label.classList.toggle('done',ck.checked);showProgress();});
    const amount=i.quantity_max!=null&&i.quantity!=null?qty(i.quantity,null)+'–'+qty(i.quantity_max,i.unit||i.unit_code):qty(i.quantity,i.unit||i.unit_code);
    ingredients.append(append(el('div','recipe-ingredient-row'),label,append(el('div','recipe-amount'),el('strong','',amount),i.is_optional?el('span','subtle','Valgfri'):null,i.original_text?el('span','subtle',i.original_text):null)));
   }
   if(!ingredientCount)ingredients.append(empty('Ingen ingredienser registreret.'));showProgress();
  }
  showIngredients(r);
  const portion=field('Antal portioner','number',r.servings??'',{min:1,max:1000,required:true});
  const scale=r.servings==null?null:form([portion.node],async()=>{const result=await call(recipePath+'?servings='+encodeURIComponent(portion.input.value));if(current()){if(result.version!==r.version){notify('Opskriften er ændret. Åbn den igen.');return;}showIngredients(result);}},'Beregn portioner');
  const personal=el('div','stack'),gallery=el('div','recipe-gallery'),favorite=button('Henter favoritstatus…',async()=>{});favorite.disabled=true;
  const reportError=e=>{if(current()){if(e.status===401)welcome(message(e),true);else notify(message(e));}};
  async function loadPersonal(){
   try{
    const state=await call(recipePath+'/personal-state');if(!current())return;
    favorite.textContent=state.favorite?'♥ Gemt som favorit':'♡ Gem som favorit';favorite.setAttribute('aria-pressed',String(state.favorite));favorite.disabled=false;
    const boxes=state.collections.map(c=>{
     const ck=el('input');ck.type='checkbox';ck.checked=c.saved;
     ck.addEventListener('change',async()=>{const desired=ck.checked;ck.disabled=true;try{await call('/collections/'+c.id+'/items/'+r.id,desired?'PUT':'DELETE');if(current())notify(desired?'Tilføjet til kogebog':'Fjernet fra kogebog');}catch(e){ck.checked=!desired;reportError(e);}finally{ck.disabled=false;}});
     return append(el('label','editor-check'),ck,el('span','',c.name));
    });
    personal.replaceChildren(...boxes,...(boxes.length?[]:[empty('Du har endnu ingen kogebøger.')]),button('Administrér mine kogebøger',()=>go('books')));
   }catch(e){if(current()){favorite.disabled=true;favorite.textContent='Favoritstatus ikke tilgængelig';personal.replaceChildren(el('p','subtle','Kogebøger kunne ikke hentes.'),button('Prøv igen',loadPersonal));if(e.status===401)reportError(e);}}
  }
  favorite.addEventListener('click',async()=>{const was=favorite.getAttribute('aria-pressed')==='true';favorite.disabled=true;try{await call('/favorites/'+r.id,was?'DELETE':'PUT');if(current()){favorite.textContent=was?'♡ Gem som favorit':'♥ Gemt som favorit';favorite.setAttribute('aria-pressed',String(!was));notify(was?'Fjernet fra favoritter':'Gemt som favorit');}}catch(e){reportError(e);}finally{favorite.disabled=false;}});
  async function loadGallery(){
   try{
    const media=await call(recipePath+'/media');if(!current())return;
    const photos=media.filter(m=>m.local_file&&['image/jpeg','image/png','image/webp'].includes(m.mime_type));
    gallery.replaceChildren(...photos.map((m,i)=>{
     const link=el('a',i===0?'recipe-cover':'recipe-photo');link.href=path(h.id,recipePath+'/media/'+m.id+'/file');link.target='_blank';link.rel='noopener noreferrer';
     const img=el('img');img.alt=m.caption||r.title;img.loading='lazy';img.src=link.href;img.addEventListener('error',()=>{img.hidden=true;link.append(el('span','subtle','Billedet kunne ikke vises'));});
     return append(link,img,m.caption?el('span','subtle',m.caption):null);
    }));if(!photos.length)gallery.append(empty('Intet lokalt opskriftsbillede endnu.'));
   }catch(e){if(current()){gallery.replaceChildren(el('p','subtle','Billeder kunne ikke hentes.'));if(e.status===401)reportError(e);}}
  }
  personal.append(el('p','subtle','Henter dine kogebøger…'));gallery.append(el('p','subtle','Henter opskriftsbilleder…'));
  const day=field('Dato','date',localToday(),{required:true,min:'2000-01-01',max:'2100-12-31'}),mealPortion=field('Portioner til måltidet','number',r.servings??'',{min:1,max:1000}),mealSlot=el('select');
  for(const [v,t] of Object.entries(slots)){const o=el('option','',t);o.value=v;mealSlot.append(o);}mealSlot.value='dinner';
  const plan=canWrite(h)?card('Tilføj til madplan',el('p','subtle','Tilføjer en reference til denne opskrift. Eksisterende måltider bevares.'),form([day.node,append(el('label','','Måltidstype'),mealSlot),mealPortion.node,button('Brug viste portioner',()=>{mealPortion.input.value=displayedServings??'';})],async()=>{
    if(!confirm('Tilføj '+r.title+' til madplanen '+fmtDate(day.input.value)+'?'))return;
    await call('/meal-plan','POST',{recipe_id:r.id,plan_date:day.input.value,slot:mealSlot.value,servings:mealPortion.input.value?Number(mealPortion.input.value):null});
    if(current())notify('Opskriften er tilføjet til madplanen');
   },'Tilføj måltid')):null;
  const shoppingResult=el('div','stack'),stockCheck=el('input'),optionalCheck=el('input'),shoppingPortions=field('Portioner til indkøb','number',r.servings??'',{min:1,max:1000,required:r.servings!==null}),shoppingDate=field('Dato for brug af lager','date',localToday(),{required:true,min:'2000-01-01',max:'2100-12-31'});
  stockCheck.type='checkbox';stockCheck.checked=true;optionalCheck.type='checkbox';if(r.servings===null)shoppingPortions.input.disabled=true;
  const shoppingPanel=card('Køkkenlager og indkøb',el('p','subtle','Beregn behov ud fra opskriften og registrerede lagermængder. Lageret ændres ikke. Match kræver samme råvarenavn og kompatible enheder.'),
   form([shoppingPortions.node,shoppingDate.node,button('Brug viste portioner',()=>{shoppingPortions.input.value=displayedServings??'';}),append(el('label','editor-check'),stockCheck,el('span','','Fratræk registreret lager, som ikke er udløbet på datoen')),append(el('label','editor-check'),optionalCheck,el('span','','Medtag valgfrie ingredienser'))],async()=>{
    shoppingResult.replaceChildren(el('p','subtle','Beregner behov…'));
    const options={version:r.version,servings:shoppingPortions.input.value?Number(shoppingPortions.input.value):null,as_of:shoppingDate.input.value,subtract_pantry:stockCheck.checked,include_optional:optionalCheck.checked};
    let p;try{p=await call(recipePath+'/shopping/preview','POST',options);}catch(e){if(current())shoppingResult.replaceChildren(el('p','subtle','Beregningen kunne ikke gennemføres.'));throw e;}if(!current())return;
    const name=field('Indkøbslistens navn','text',r.title.slice(0,100),{required:true,maxLength:100}),unknown=el('input');unknown.type='checkbox';const listId=crypto.randomUUID(),operationId=crypto.randomUUID();
    const itemText=i=>item(i.name,qty(i.quantity,i.unit||i.unit_code));
    const destination=el('select'),newOption=el('option','','Opret ny indkøbsliste');newOption.value='';destination.append(newOption);
    let listNote=null;
    if(canWrite(h)&&p.items.length){
      try{const lists=await call('/shopping-lists');if(!current())return;for(const l of lists){const o=el('option','',l.name);o.value=l.id;destination.append(o);}}
      catch(e){if(!current())return;if(e.status===401)throw e;listNote=el('p','subtle','Eksisterende lister kunne ikke hentes. Du kan stadig oprette en ny liste.');}
    }
    destination.addEventListener('change',()=>{name.node.hidden=Boolean(destination.value);name.input.required=!destination.value;name.input.disabled=Boolean(destination.value);});
    const create=canWrite(h)&&p.items.length?form([append(el('label','','Vælg indkøbsliste'),destination),name.node,listNote,p.unknown_count?append(el('label','editor-check'),unknown,el('span','','Accepter varer med ukendt mængde')):null,el('p','subtle','Ved tilføjelse bevares eksisterende varer og afkrydsninger. Nye varer oprettes som særskilte linjer. Lagerfradrag gælder kun denne opskrift, ikke andre måltider på listen.')],async()=>{
      if(p.unknown_count&&!unknown.checked){notify('Godkend ukendte mængder først.');return;}
      const target=destination.value,common={...options,expected_preview:p.signature,allow_unknown:unknown.checked};
      if(!confirm(target?'Tilføj '+p.items.length+' varelinjer til '+destination.selectedOptions[0].textContent+'?':'Opret en ny indkøbsliste ud fra denne beregning?'))return;
      try{
       const result=await call(recipePath+'/shopping/'+(target?'append':'generate'),'POST',target?{...common,list_id:target,operation_id:operationId}:{...common,id:listId,name:name.input.value});
       if(current()){notify(target?'Varer tilføjet til indkøbslisten':'Indkøbsliste oprettet');go('shopping',result.id);}
      }catch(e){if(e.status===409&&current())notify('Beregningen er ændret, eller handlingen er allerede gennemført. Kontrollér listen inden et nyt forsøg.');throw e;}
     },'Gem på indkøbsliste'):null;
    shoppingResult.replaceChildren(card('Samlet behov',el('p','subtle',(p.servings??'Ukendt antal')+' portioner · '+p.optional_skipped+' valgfrie linjer fravalgt'),list(p.required,itemText,'Ingen ingredienser')),card('Mangler ifølge lageret',list(p.items,itemText,'Ingen beregnede mangler'),p.covered.length?el('p','subtle','Dækket: '+p.covered.join(', ')):el('p','subtle','Ingen fuldt dækkede råvaregrupper.'),p.unknown_count?el('p','subtle',p.unknown_count+' råvaregrupper med ukendt mængde. Kontrollér manuelt.'):null,...(create?[create]:[])),el('p','subtle','Gemning kontrollerer beregningen igen. Lageret reserveres eller ændres ikke.'));
   },'Beregn lager og indkøb'),shoppingResult);
  const sourceNames={manual:'Manuel opskrift',legacy_import:'Migreret opskrift',url:'Importeret fra link',text:'Importeret tekst',image:'Importeret billede',pdf:'Importeret PDF',scan:'Scannet opskrift',other:'Anden kilde'};
  const header=append(el('section','recipe-header card'),append(el('div','recipe-intro stack'),el('span','eyebrow','OPSKRIFT · VERSION '+r.version),el('h1','',r.title),r.description?el('p','copy',r.description):null,append(el('div','row recipe-facts'),...[[r.servings,'Portioner'],[r.prep_minutes,'Forberedelse, min.'],[r.cook_minutes,'Tilberedning, min.'],[r.total_minutes,'I alt, min.']].map(([value,label])=>append(el('div','recipe-fact'),el('strong','',value??'–'),el('span','subtle',label)))),append(el('div','row'),favorite,button('Start madlavning',()=>go('cook',r.id),'primary'),canWrite(h)?button('Redigér',()=>go('edit-recipe',r.id)):null)),gallery);
  const steps=card('Fremgangsmåde',...r.steps.map((s,i)=>append(el('div','step'),el('span','number',i+1),append(el('div',''),el('p','copy',s.body),s.timer_seconds?el('p','subtle',Math.round(s.timer_seconds/60)+' min.'):null))),r.steps.length?null:empty('Ingen trin registreret.'));
  const archive=canWrite(h)?card('Arkivering',el('p','subtle','Opskriften fjernes fra det aktive bibliotek, men slettes ikke.'),button('Arkivér opskrift',async e=>{if(!confirm('Arkivér opskrift?'))return;const b=e.currentTarget;b.disabled=true;try{await save(recipePath+'/archive','POST',{version:r.version});if(current())go('recipes');}catch(e){reportError(e);}finally{b.disabled=false;}})):null;
  nodes=[append(el('div','row recipe-navigation'),button('Tilbage til bibliotek',()=>go('recipes')),button('Billeder og dokumenter',()=>go('media',r.id)),button('Udskriv opskrift',()=>window.print())),header,append(el('div','recipe-work-area'),card('Ingredienser',portionLabel,scale,progress,ingredients,button('Nulstil afkrydsning',()=>{checked.clear();for(const ck of ingredients.querySelectorAll('input[type=checkbox]')){ck.checked=false;ck.closest('label').classList.remove('done');}showProgress();})),steps),r.notes?card('Noter',el('p','copy',r.notes)):null,append(el('div','detail recipe-extra'),card('Mine kogebøger',personal),plan),shoppingPanel,card('Kilde og kategorisering',el('p','',r.source_name||sourceNames[r.source_type]||'Ukendt kilde'),el('p','subtle',r.category_name||'Ingen kategori'),r.cuisine?el('p','subtle',r.cuisine):null,append(el('div','row'),...(r.tags??[]).map(t=>el('span','pill',t.name))),r.origin_text?el('p','copy',r.origin_text):null,r.origin_year?el('p','subtle',(r.origin_year_approx?'Ca. ':'')+r.origin_year):null),card('Versionshistorik',el('p','subtle','Op til 100 seneste versioner · historik, ikke gendannelse.'),list(versions,v=>item('Version '+v.version,(v.author||'Ukendt')+' · '+new Date(v.created_at).toLocaleString('da-DK')),'Ingen registreret historik.')),archive];
  if(current()){void loadPersonal();void loadGallery();}
 }else if(next==='provider-admin'){
  if(h.role!=='owner')throw new ApiError(403,'forbidden');
  const base='/recipe-provider/administration',historyPath='/recipe-provider/history',data=await call(base),initialHistory=await call(historyPath);
  if(!current())return;
  const connection=el('div','stack', 'Ikke kontrolleret i denne visning.'),results=el('div','stack','Vælg et scenarie for at se resultatet.');
  connection.setAttribute('role','status');results.setAttribute('role','status');
  const names={initial:'Første katalog',changes:'Nye og ændrede opskrifter',partial:'Ufuldstændigt katalog',conflict:'Versionskonflikt'};
  const requirements={active_paid_membership:'Aktivt betalt medlemskab',authorized_access_method:'Tilladt adgangsmetode',permitted_copy_and_retention:'Tilladelse til lokal kopi og opbevaring',private_noncommercial_scope:'Privat, ikke-kommerciel anvendelse',revocation_and_attribution:'Tilbagekaldelse og kildeangivelse'};
  const labels={added:'Nye',updated:'Opdaterede',unchanged:'Uændrede',conflicts:'Konflikter',missing:'Manglende'};
  const journal=el('div','stack');journal.setAttribute('role','status');
  const issues={partial_catalog:'Ufuldstændigt katalog',version_conflict:'Versionskonflikt',missing_entries:'Manglende registreringer'};
  const renderHistory=r=>journal.replaceChildren(el('p','muted',r.summary.runs+' testkørsler · '+r.summary.review_required+' kræver gennemgang'),list(r.history,e=>item(names[e.scenario]+' · '+(e.status==='review_required'?'Kræver gennemgang':'Gennemført'),[new Date(e.checked_at).toLocaleString('da-DK'),...Object.entries(labels).map(([k,label])=>label+': '+e.counts[k]),...e.issues.map(i=>issues[i])].join(' · ')),'Ingen testkørsler endnu.'));
  renderHistory(initialHistory);
  const select=el('select');for(const s of data.scenarios){const o=el('option','',names[s]);o.value=s;select.append(o);}
  const check=button('Kontrollér lokal forbindelse',async e=>{const b=e.currentTarget;b.disabled=true;connection.textContent='Kontrollerer…';try{
   const r=await call('/recipe-provider/mambeno/status');if(!current())return;
   connection.replaceChildren(el('strong','',r.state==='verified_empty'?'Verificeret · tomt katalog':'Utilgængelig eller blokeret'),item('Opskrifter',r.recipes==null?'Ukendt':String(r.recipes)),item('Kategorier',r.categories==null?'Ukendt':String(r.categories)),el('p','subtle','Seneste kontrol: '+new Date(r.checked_at).toLocaleString('da-DK')));
  }catch(e){if(current()){if(e.status===401)welcome(message(e),true);else connection.textContent=message(e);}}finally{b.disabled=false;}});
  const run=form([append(el('label','','Testscenarie'),select)],async()=>{results.textContent='Beregner syntetisk afstemning…';try{
   const r=await call(historyPath,'POST',{scenario:select.value});if(!current())return;const t=r.rehearsal;renderHistory(r);
   results.replaceChildren(el('strong','',t.status==='review_required'?'Kræver gennemgang':'Test gennemført'),append(el('div','grid'),...Object.entries(labels).map(([k,label])=>card(label,el('strong','metric',t.counts[k])))),list(t.actions,a=>item(a.key,labels[a.kind]),'Ingen ændringer.'),el('p','subtle','Skrivninger: '+t.writes+' · Sletninger: '+t.deletions+' · Importeret: '+t.content_imported));
  }catch(e){if(current()){results.textContent='Testen kunne ikke gennemføres.';throw e;}}},'Kør syntetisk test');
  nodes=[heading('Administration af opskriftskilder','Mambeno · lokal test og driftsoverblik',button('Tilbage til opskrifter',()=>go('recipes'))),
   append(el('div','grid'),card('Indholdstilladelse',el('strong','metric','Afventer'),el('p','subtle','Ikke verificeret')),card('Synkronisering',el('strong','metric','Deaktiveret i Vores Kok'),el('p','subtle','Ingen aktiveringsfunktion')),card('Synkroniseringshistorik',el('strong','metric','Midlertidig'),el('p','subtle','Kun syntetiske testkørsler'))),
   card('Forbindelsesstatus',connection,check),card('Krav før indholdsaktivering',...data.requirements.map(k=>item(requirements[k],'Afventer dokumentation')),el('p','subtle','Ingen medlemsoplysninger eller tilladelser registreres her.')),
   card('Synkroniseringstest · DEMO',el('p','copy','Scenarierne bruger kun syntetiske metadata og ændrer ikke noget.'),run,results),card('Testjournal',el('p','subtle','Op til 20 testkørsler pr. ejer og husstand · højst 24 timer · nulstilles ved servergenstart.'),journal,button('Opdatér journal',async e=>{const b=e.currentTarget;b.disabled=true;try{const r=await call(historyPath);if(current())renderHistory(r);}catch(e){if(current())notify(message(e));}finally{b.disabled=false;}})),card('Katalog',button('Åbn testkatalog',()=>go('catalog-demo')))];
 }else if(next==='catalog-demo'){
  if(h.role!=='owner')throw new ApiError(403,'forbidden');
  const back=button('Tilbage til opskrifter',()=>go('recipes'));
  const key=typeof detail==='string'?detail:detail?.key,browse=detail?.browse??null;
  if(key){
   const endpoint='/recipe-provider/catalog-demo/'+key;
   const data=await call(endpoint),r=data.recipe;
   let selectedPortions=r.servings??null;
   const portions=field('Ønskede portioner','number',r.servings??'',{min:1,max:1000,step:1,required:true}),portionResult=el('div','stack');
   portionResult.setAttribute('role','status');
   const portionPanel=r.servings?card('Beregn portioner',el('p','subtle','Kun forhåndsvisning. Ukendte mængder og enheder bevares til manuel kontrol.'),form([portions.node],async()=>{
    portionResult.replaceChildren(el('p','muted','Beregner portioner…'));
    try{
     const result=await call(endpoint+'?'+new URLSearchParams({servings:portions.input.value}));if(!current())return;
     const p=result.portion_preview;if(p?.format!=='vk-catalog-portion-preview-v1'||!p.synthetic||p.live_integration_enabled!==false)throw Error('invalid_preview');
     selectedPortions=p.target_servings;
     portionResult.replaceChildren(el('p','copy',p.base_servings+' → '+p.target_servings+' portioner'),list(p.items,i=>item(i.name,[i.section,i.status==='manual_review'?[i.original_amount,i.unit].filter(Boolean).join(' '):(i.quantity_max===null?qty(i.quantity,i.unit):qty(i.quantity,'')+'–'+qty(i.quantity_max,i.unit)),i.status==='manual_review'?'Original mængde · kontrollér manuelt':i.status==='fixed'?'Uændret mængde':'Beregnet mængde'].filter(Boolean).join(' · ')),'Ingen ingredienser.'),p.manual_review_count?el('p','subtle',p.manual_review_count+' ingredienser kræver manuel kontrol.'):null);
    }catch(e){if(current()){portionResult.replaceChildren();throw e;}}
   },'Beregn mængder'),portionResult):card('Portionsberegning',el('p','subtle','Grundportionerne er ukendte. Beregning er ikke tilgængelig.'));
   const planDate=field('Dato','date',localToday(),{required:true,min:'2000-01-01',max:'2100-12-31'}),planSlot=el('select'),planPortions=field('Portioner til måltidet','number',selectedPortions??'',{required:true,min:1,max:1000,step:1});
   for(const [v,t] of Object.entries(slots)){const o=el('option','',t);o.value=v;planSlot.append(o);}planSlot.value='dinner';
   const planPanel=r.servings?card('Tilføj til testmadplan',el('p','subtle','Midlertidig kladde. Gemmes ikke i din rigtige madplan eller indkøbsliste.'),form([planDate.node,append(el('label','','Måltidstype'),planSlot),planPortions.node],async()=>{
    if(!current())return;const date=planDate.input.value,slot=planSlot.value,target=Number(planPortions.input.value);
    try{
     const fresh=await call(endpoint+'?'+new URLSearchParams({servings:String(target)}));if(!current())return;
     if(fresh.cooking_preview?.id!==key||fresh.cooking_preview?.version!==data.cooking_preview?.version)throw new ApiError(409,'recipe_changed');
     try{demoMeals=addDemoMeal(demoMeals,fresh,date,slot,target);}catch(e){if(e.message==='duplicate_demo_meal'){notify('Opskriften er allerede tilføjet dette måltid.');return;}throw new ApiError(400,'invalid_demo_plan');}
     week=Math.floor((Date.parse(date+'T00:00:00Z')-monday(0).getTime())/(7*86400000));notify('Tilføjet til midlertidig testmadplan');go('plan');
    }catch(e){if(current()&&(e.status===403||e.status===404)){demoMeals=[];go('recipes');notify('Testkataloget er ikke længere tilgængeligt.');return;}throw e;}
   },'Tilføj testmåltid')):null;
   nodes=[heading(r.title,'Syntetisk testopskrift · ikke Mambeno-indhold',append(el('div','row'),button('Tilbage til testkatalog',()=>go('catalog-demo',{browse})),button('Start Cooking Center',()=>go('catalog-cook',{key,target:selectedPortions,browse}),'primary'))),card('Om opskriften',el('p','copy',r.description||''),el('p','subtle',[r.servings?r.servings+' portioner':'',r.timing.first_minutes==null?'':r.timing.first_minutes+' min. køkkentid',r.timing.second_minutes==null?'':r.timing.second_minutes+' min. ventetid'].filter(Boolean).join(' · '))),card('Ingredienser',list(r.ingredients,i=>item(i.name,[i.section,i.original_amount,i.unit].filter(Boolean).join(' · ')),'Ingen ingredienser.')),portionPanel,planPanel,card('Fremgangsmåde',...r.steps.map((s,i)=>item('Trin '+(i+1),s.body))),card('Kilde og adgang',el('p','copy','Syntetiske testdata. Kan ikke importeres, gemmes eller deles fra dette katalog.'),back)];
  }else{
   const defaults={q:'',ingredient:'',category:'',max_minutes:'',sort:'title',page:1};
   let applied={...defaults,...browse},busy=false;
   const q=field('Søg i testkatalog','search',applied.q,{maxLength:100}),ingredient=field('Ingredienser – alle søgeord','search',applied.ingredient,{maxLength:100}),minutes=field('Maks. minutter','number',applied.max_minutes,{min:1,max:40320}),category=el('select'),sort=el('select'),grid=el('div','grid'),summary=el('p','muted'),facets=el('div','row'),active=el('p','subtle');
   summary.setAttribute('role','status');
   for(const [v,t] of [['title','Titel A–Å'],['time','Korteste tid'],['recent','Senest opdateret']]){const o=el('option','',t);o.value=v;sort.append(o);}sort.value=applied.sort;
   const initialCategory=el('option','','Alle kategorier');initialCategory.value=applied.category;category.append(initialCategory);
   const fields=[q.input,ingredient.input,minutes.input,category,sort];
   const draft=()=>({q:q.input.value,ingredient:ingredient.input.value,category:category.value,max_minutes:minutes.input.value,sort:sort.value,page:1});
   const previous=button('Forrige',()=>load({...applied,page:applied.page-1})),following=button('Næste',()=>load({...applied,page:applied.page+1}));
   previous.disabled=following.disabled=true;
   async function load(requested){
    if(busy||!current())return;busy=true;previous.disabled=following.disabled=true;fields.forEach(f=>f.disabled=true);summary.textContent='Søger i testkatalog…';grid.replaceChildren();facets.replaceChildren();active.textContent='';
    try{
     const params=new URLSearchParams({...requested,page:String(requested.page),page_size:'12'});
     const data=await call('/recipe-provider/catalog-demo?'+params);if(!current())return;
     if(data.synthetic!==true||data.live_integration_enabled!==false)throw Error('invalid_catalog');
     applied={...requested,page:data.page};
     q.input.value=applied.q;ingredient.input.value=applied.ingredient;minutes.input.value=applied.max_minutes;sort.value=applied.sort;
     category.replaceChildren();for(const [v,t] of [['','Alle kategorier ('+data.category_candidate_count+')'],...data.categories.map(c=>[c.id,c.name+' ('+c.count+')'])]){const o=el('option','',t);o.value=v;category.append(o);}category.value=applied.category;
     facets.replaceChildren(...[['','Alle · '+data.category_candidate_count],...data.categories.map(c=>[c.id,c.name+' · '+c.count])].map(([value,label])=>{const b=button(label,()=>load({...applied,category:value,page:1}),value===applied.category?'primary':'secondary');b.setAttribute('aria-pressed',String(value===applied.category));return b;}));
     previous.disabled=applied.page<=1;following.disabled=!data.has_more;
     summary.textContent=(data.items.length?((data.page-1)*data.page_size+1)+'–'+((data.page-1)*data.page_size+data.items.length):'0')+' af '+data.total+' match · '+data.total_available+' testopskrifter i alt';
     active.textContent=[applied.q?'Søgning: '+applied.q:'',applied.ingredient?'Ingredienser: '+applied.ingredient:'',applied.max_minutes?'Højst '+applied.max_minutes+' min.':''].filter(Boolean).join(' · ')||'Ingen søge- eller tidsfiltre';
     grid.replaceChildren(...data.items.map(r=>{const b=button('',()=>go('catalog-demo',{key:r.key,browse:{...applied}}),'recipe-card');return append(b,el('span','tag','DEMO'),el('h2','',r.title),el('p','subtle',[r.category,r.servings?r.servings+' portioner':'Portioner ukendt',r.total_minutes==null?'Tid ukendt':r.total_minutes+' min.'].filter(Boolean).join(' · ')),el('p','copy',r.description||''),el('span','subtle','Åbn opskrift'));}));
     if(!data.items.length)grid.append(card('Ingen match',el('p','muted','Prøv færre søgeord, en anden kategori eller en længere tilberedningstid.'),button('Nulstil filtre',()=>load({...defaults}))));
    }catch(e){if(current()){if(e.status===401)welcome(message(e),true);else summary.textContent=message(e);}}finally{busy=false;fields.forEach(f=>f.disabled=false);}
   }
   const filters=form([append(el('div','library-filters'),q.node,ingredient.node,minutes.node,append(el('label','','Kategori'),category),append(el('label','','Sortér'),sort))],()=>load(draft()),'Søg og filtrér');
   await load(applied);
   nodes=[heading('Eksternt opskriftskatalog','Testvisning · udelukkende syntetiske opskrifter',back),card('Mambeno afventer tilladelse',el('p','copy','Den virkelige kilde er ikke aktiveret. Du kan afprøve katalogets søgning og detaljer med Vores Koks egne testdata.')),card('Find en testopskrift',filters,append(el('div','row'),...['15','30','60'].map(n=>button('Højst '+n+' min.',()=>load({...applied,max_minutes:n,page:1}))),button('Nulstil filtre',()=>load({...defaults}))),facets,active,summary),grid,append(el('div','row'),previous,following)];
  }
 }else if(next==='personal-catalog'){
  const back=button('Tilbage til opskrifter',()=>go('recipes'));
  const account=button('Min konto',()=>go('account'));
  const key=detail?.key,browse=detail?.browse??null;
  const get=path=>api(personalCatalogPath+path,'GET',undefined,signal);
  const title=heading('Mambeno','Dit personlige, skrivebeskyttede opskriftskatalog.',back);
  const blocked=e=>{if(e?.status===403||e?.status===404){personalMeals=[];personalWeekOffset=0;personalCollections=emptyPersonalCollections();}return [title,card('Katalogadgang',el('p','copy',personalCatalogError(e?.status)),el('p','subtle','Din Vores Kok-godkendelse er ikke i sig selv en aktiv Mambeno-forbindelse.'),append(el('div','row'),account,button('Prøv igen',refresh)))];};
  let workspaceVersion=0,workspaceBusy=false;
  async function loadWorkspace(){
   const snapshot=personalWorkspaceSnapshot(await api(personalWorkspacePath,'GET',undefined,signal));
   if(!current())return false;
   workspaceVersion=snapshot.version;personalMeals=snapshot.workspace.meals;personalCollections=snapshot.workspace.collections;return true;
  }
  async function persistWorkspace(meals,collections){
   if(!current()||workspaceBusy)return false;
   workspaceBusy=true;
   try{
    const snapshot=personalWorkspaceSnapshot(await api(personalWorkspacePath,'PUT',{expected_version:workspaceVersion,workspace:{meals,collections}}));
    if(!current())return false;
    workspaceVersion=snapshot.version;personalMeals=snapshot.workspace.meals;personalCollections=snapshot.workspace.collections;return true;
   }catch(e){
    if(!current())return false;
    if(e.status===401)welcome(message(e),true);
    else if(e.status===403||e.status===404)root.replaceChildren(...blocked(e));
    else if(e.status===409){notify('Din plan eller samling er ændret i en anden fane. Henter seneste version.');refresh();}
    else notify('Ændringen kunne ikke gemmes. Prøv igen.');
    return false;
   }finally{workspaceBusy=false;}
  }
  try{
   if(!await loadWorkspace())return;
   if(detail?.collections){
    personalCatalogCategories(await get('/categories'));if(!current())return;
    const book=detail.book?personalCollections.books.find(b=>b.id===detail.book):null;
    const collection=detail.book?book?.keys??[]:personalCollections.favorites;
    const selectedPage=Math.max(1,Math.min(detail.page??1,Math.ceil(collection.length/12)||1)),details=new Map();
    for(const recipeKey of collection.slice((selectedPage-1)*12,selectedPage*12)){
     try{details.set(recipeKey,personalCatalogDetail(await get('/'+recipeKey),recipeKey));}catch(e){if(e.status===401||e.status===403)throw e;}
     if(!current())return;
    }
    const result=personalCollectionPage(collection,selectedPage,details),name=field('Navn på kogebog','text','',{required:true,maxLength:80});
    const navBook=(id,page=1)=>go('personal-catalog',{collections:true,book:id,page});
    const newBook=form([name.node],async()=>{if(!current())return;try{const id=crypto.randomUUID();if(await persistWorkspace(personalMeals,createPersonalBook(personalCollections,id,name.input.value)))navBook(id);}catch{notify('Vælg et unikt navn. Maksimalt 20 kogebøger.');}},'Opret kogebog');
    const renameName=book?field('Nyt navn','text',book.name,{required:true,maxLength:80}):null;
    const renameForm=book?form([renameName.node],async()=>{
     if(!current())return;
     try{
      const changed=renamePersonalBook(personalCollections,book.id,renameName.input.value);
      if(changed===personalCollections)return;
      if(await persistWorkspace(personalMeals,changed)){notify('Kogebogen er omdøbt');navBook(book.id,selectedPage);}
     }catch{notify('Vælg et gyldigt, unikt navn til kogebogen.');}
    },'Gem navn'):null;
    nodes=[heading('Mine Mambeno-kogebøger','Personlige favoritter og samlinger · gemt på din konto',button('Find opskrifter',()=>go('recipes'),'primary')),card('Mine samlinger',button('Favoritter ('+personalCollections.favorites.length+')',()=>navBook(null),!book?'primary':'secondary'),...personalCollections.books.map(b=>item(b.name,b.keys.length+' opskrifter',button('Åbn',()=>navBook(b.id),b.id===book?.id?'primary':'secondary'))),newBook),card(book?.name??'Mine Mambeno-favoritter',renameForm,el('p','subtle',result.total+' referencer · side '+result.page+' af '+result.pages),list(result.items,row=>item(row.title??'Opskrift ikke tilgængelig',[row.servings?row.servings+' portioner':'',row.total_minutes==null?'':row.total_minutes+' min.'].filter(Boolean).join(' · '),append(el('div','row'),row.status==='ready'?button('Åbn',()=>go('personal-catalog',{key:row.key,fromCollection:book?.id??'favorites'})):null,button('Fjern',async()=>{if(current()&&await persistWorkspace(personalMeals,removePersonalReference(personalCollections,book?.id??null,row.key)))navBook(book?.id??null,selectedPage);}))),'Ingen opskrifter i samlingen.'),append(el('div','row'),button('Forrige',()=>{if(selectedPage>1)navBook(book?.id??null,selectedPage-1);}),button('Næste',()=>{if(selectedPage<result.pages)navBook(book?.id??null,selectedPage+1);}),book?button('Slet kogebog',async()=>{if(current()&&confirm('Fjern denne personlige kogebog?')&&await persistWorkspace(personalMeals,removePersonalBook(personalCollections,book.id)))navBook(null);}):null)),card('Om dine samlinger',el('p','subtle','Kun personlige opskriftsreferencer gemmes på serveren. Ved logout eller adgangsafvisning skjules de, og opskrifter hentes igen efter godkendt login.'))];
   }else if(detail?.recommend){
    const query=field('Hvad har du lyst til?','search','',{maxLength:100,placeholder:'Fx pasta'}),ingredient=field('Ingrediens (valgfri)','search','',{maxLength:100}),minutes=field('Højst minutter','number','30',{min:1,max:40320,step:1}),portion=field('Portioner','number','4',{min:1,max:1000,step:1}),skip=el('input');skip.type='checkbox';skip.checked=true;
    const result=el('div','stack recommendation-results'),mode=el('select');result.setAttribute('aria-live','polite');
    for(const [value,m] of Object.entries(personalRecommendationModes)){const o=el('option','',m.label);o.value=value;mode.append(o);}
    mode.addEventListener('change',()=>{minutes.input.value=personalRecommendationModes[mode.value].minutes??'';const saved=mode.value==='collections';query.input.disabled=ingredient.input.disabled=saved;result.replaceChildren();});
    const find=form([append(el('label','','Inspiration'),mode),query.node,ingredient.node,minutes.node,portion.node,append(el('label','library-favorite'),skip,el('span','','Undgå opskrifter allerede i min madplan'))],async()=>{
     result.replaceChildren(el('p','muted','Finder forslag i dit personlige katalog…'));
     try{
      const selectedMode=mode.value,limit=minutes.input.value?Number(minutes.input.value):null,target=Number(portion.input.value),exclude=skip.checked?[...new Set(personalMeals.map(e=>e.key))]:[];
      const candidates=[],collectionKeys=selectedMode==='collections'?personalRecommendationReferences(personalCollections):[],params={q:query.input.value,ingredient:ingredient.input.value,max_minutes:minutes.input.value,sort:personalRecommendationModes[selectedMode].sort};
      let total=0;
      if(selectedMode==='collections'){
       total=new Set([...personalCollections.favorites,...personalCollections.books.flatMap(b=>b.keys)]).size;
       for(const recipeKey of collectionKeys){try{candidates.push(personalCatalogDetail(await get('/'+recipeKey),recipeKey));}catch(e){if(e.status===401||e.status===403)throw e;}if(!current())return;}
      }else{
       for(let page=1;page<=3;page++){
        const data=personalCatalogPage(await get('?'+personalCatalogQuery({...params,page})),page);if(!current())return;
        candidates.push(...data.items);total=data.total;if(!data.hasMore)break;
       }
      }
      const ranked=rankPersonalRecommendations(candidates,{maxMinutes:limit,servings:target,excludeKeys:exclude,favoriteKeys:personalCollections.favorites,mode:selectedMode,collectionKeys});
      result.replaceChildren(card('Dine forslag',el('p','subtle','Vurderet '+candidates.length+' af '+total+' opskrifter. Lokalt regelbaseret udvalg – ikke generativ AI.'),ranked.length?append(el('div','grid recommendation-grid'),...ranked.map(r=>append(button('',()=>go('personal-catalog',{key:r.key,target,fromRecommend:true}),'recipe-card recommendation-card'),el('span','tag','Personligt forslag'),el('h2','',r.title),append(el('div','recommendation-reasons'),...r.reasons.map(reason=>el('span','pill',reason))),el('span','subtle','Åbn opskrift →')))):empty('Ingen forslag matcher dine valg.')));
     }catch(e){if(!current())return;result.replaceChildren();if(e.status===401)throw e;if(e.status===403||e.status===404){root.replaceChildren(...blocked(e));return;}result.append(empty('Forslagene kunne ikke hentes. Kontrollér dine valg og forbindelsen.'));}
    },'Find forslag');
    nodes=[heading('Find din næste ret','Mambeno · lokale anbefalinger',button('Tilbage til opskrifter',()=>go('recipes'))),card('Dine ønsker',find),result,card('Sådan vælges forslag',el('p','subtle','Vælg hverdagsmad, weekendinspiration eller dine egne samlinger. Højst 36 opskrifter vurderes ad gangen. Forslag rangeres lokalt efter dine valg, portionsmatch og tid. Intet sendes til en ekstern AI-tjeneste.'))];
   }else if(detail?.personalPlan){
    // Reauthorize the personal catalog even for an empty week; never display saved content after denial.
    personalCatalogCategories(await get('/categories'));if(!current())return;
    const d=dates(personalWeekOffset),details=new Map(),keys=[...new Set(personalMeals.filter(e=>e.date>=d[0]&&e.date<=d[6]).map(e=>e.key))];
    for(const recipeKey of keys){
     try{details.set(recipeKey,personalCatalogDetail(await get('/'+recipeKey),recipeKey));}
     catch(e){if(e.status===401||e.status===403)throw e;}
     if(!current())return;
    }
    const planned=personalWeek(personalMeals,d[0],d[6],details);
    const shopping=el('div','stack'),optional=el('input');optional.type='checkbox';
    shopping.setAttribute('aria-live','polite');
    const checked=new Set(),shoppingProgress=el('p','subtle');shoppingProgress.setAttribute('role','status');
    function renderShopping(report){
     checked.clear();
     const progress=()=>{shoppingProgress.textContent=checked.size+' af '+report.items.length+' varer afkrydset';};
     progress();
     const rows=report.items.map(i=>{
      const check=el('input');check.type='checkbox';check.checked=checked.has(i.id);
      const label=append(el('label','recipe-check'),check,el('strong','',i.name));
      check.addEventListener('change',()=>{if(check.checked)checked.add(i.id);else checked.delete(i.id);label.classList.toggle('done',check.checked);progress();});
      return append(el('div','listrow personal-shopping-row'),label,el('strong','',qty(i.quantity,i.unit)+(i.upper_bound?' (øvre mængde)':'')));
     });
     shopping.replaceChildren(...[el('p','subtle',report.calculated_meals+' af '+report.meal_count+' måltider beregnet · '+report.items.length+' samlede varelinjer · '+report.optional_skipped+' valgfrie poster udeladt'),shoppingProgress,report.items.length?null:empty('Ingen automatisk beregnede varer.'),report.complete?null:el('p','warning','Listen er ikke komplet. Kontrollér de manuelle og manglende poster.'),...rows,report.manual.length?card('Tilpas manuelt',list(report.manual,i=>item(i.name,[fmtDate(i.date),i.original_amount,i.unit].filter(Boolean).join(' · ')),'Ingen manuelle poster.')):null,report.unavailable.length?card('Måltider uden beregning',list(report.unavailable,i=>item(fmtDate(i.date),i.reason==='changed'?'Opskriften er ændret.':'Opskriften eller portionsgrundlaget mangler.'),'Ingen mangler.')):null].filter(Boolean));
    }
    const calculate=button('Beregn ugens indkøb',async()=>{
     if(!current())return;calculate.disabled=true;optional.disabled=true;checked.clear();const includeOptional=optional.checked;shopping.replaceChildren(el('p','muted','Kontrollerer opskrifter og beregner indkøb…'));
     try{
      personalCatalogCategories(await get('/categories'));if(!current())return;
      const fresh=new Map();
      for(const recipeKey of keys){try{fresh.set(recipeKey,personalCatalogDetail(await get('/'+recipeKey),recipeKey));}catch(e){if(e.status===401||e.status===403)throw e;}if(!current())return;}
      renderShopping(personalShoppingPreview(personalMeals,d[0],d[6],fresh,includeOptional));
     }catch(e){if(!current())return;shopping.replaceChildren();if(e.status===401)welcome(message(e),true);else if(e.status===403||e.status===404)root.replaceChildren(...blocked(e));else shopping.append(empty('Indkøbsberegningen kunne ikke gennemføres.'));}
     finally{calculate.disabled=false;optional.disabled=false;}
    },'primary');
    optional.addEventListener('change',()=>{checked.clear();shopping.replaceChildren(el('p','subtle','Beregn igen for at anvende dit valg.'));});
    function mealEditor(e){
     const date=field('Dato','date',e.date,{required:true,min:'2000-01-01',max:'2100-12-31'});
     const servings=field('Portioner','number',String(e.servings),{required:true,min:1,max:1000,step:1});
     const slot=el('select');
     for(const [value,label] of Object.entries(slots)){const o=el('option','',label);o.value=value;slot.append(o);}
     slot.value=e.slot;
     const copy=el('input');copy.type='checkbox';
     const panel=el('details','personal-meal-editor');panel.append(el('summary','','Rediger eller kopiér'));
     panel.append(form([date.node,append(el('label','','Måltid'),slot),servings.node,append(el('label','library-favorite'),copy,el('span','','Behold originalen (kopiér)'))],async()=>{
      if(!current())return;
      try{
       const fresh=personalCatalogDetail(await get('/'+e.key),e.key);
       if(!current())return;
       const next=editPersonalMeal(personalMeals,e.id,fresh,date.input.value,slot.value,Number(servings.input.value),copy.checked);
       if(await persistWorkspace(next,personalCollections)){
        notify(copy.checked?'Måltidet er kopieret':'Måltidet er opdateret');refresh();
       }
      }catch(err){
       if(!current())return;
       if(err.status===401)welcome(message(err),true);
       else if(err.status===403||err.status===404)root.replaceChildren(...blocked(err));
       else notify(err.message==='duplicate_personal_meal'?'Opskriften er allerede planlagt på det tidspunkt.':err.message==='personal_recipe_changed'?'Opskriften er ændret. Fjern og tilføj den igen.':err.message==='personal_meal_limit'?'Madplanens grænse er nået.':'Måltidet kunne ikke ændres. Kontrollér dato og portioner.');
      }
     },'Gem ændring'));
     return panel;
    }
    const shoppingPanel=card('Min Mambeno-indkøbsliste',el('p','subtle','Beregnes fra ugens aktuelle opskrifter og portioner. Kun privat visning; ingen lagerændringer eller deling.'),append(el('label','library-favorite'),optional,el('span','','Medtag valgfrie ingredienser')),calculate,shopping);
    const renderMeal=e=>item(e.title??'Opskrift ikke tilgængelig',[slots[e.slot],e.servings+' portioner',e.status==='changed'?'Ændret – fjern og tilføj igen':e.status==='unavailable'?'Kan ikke hentes':'Mambeno'].join(' · '),append(el('div','row'),e.status==='ready'?button('Åbn',()=>go('personal-catalog',{key:e.key,browse,fromPersonalPlan:true,target:e.servings})):null,e.status==='ready'?button('Lav mad',()=>go('personal-cook',{key:e.key,browse,fromPersonalPlan:true,target:e.servings,expectedRevision:e.revision})):null,e.status==='ready'?mealEditor(e):null,button('Fjern',async()=>{if(current()&&await persistWorkspace(removePersonalMeal(personalMeals,e.id),personalCollections))refresh();})));
    const today=localToday();
    const counts=new Map();
    for(const entry of planned){
     const day=counts.get(entry.date)??[];
     day.push(entry);
     counts.set(entry.date,day);
    }
    const weekday=new Intl.DateTimeFormat('da-DK',{weekday:'long',timeZone:'UTC'});
    const dayMonth=new Intl.DateTimeFormat('da-DK',{day:'numeric',month:'long',timeZone:'UTC'});
    const weekLabel='Uge '+fmtDate(d[0])+' – '+fmtDate(d[6]);
    const setWeek=offset=>{try{personalWeekStart(dates(offset)[0]);}catch{notify('Ugen ligger uden for madplanens datointerval.');return;}personalWeekOffset=offset;refresh();};
    const weekControls=append(el('div','row personal-week-controls'),
     button('Forrige uge',()=>setWeek(personalWeekOffset-1)),
     button('Denne uge',()=>setWeek(0)),
     button('Næste uge',()=>setWeek(personalWeekOffset+1)));
    const jump=field('Gå til dato','date',d[0],{required:true,min:'2000-01-03',max:'2100-12-26'});
    const jumpForm=form([jump.node],async()=>{try{const selected=personalWeekStart(jump.input.value);const offset=(Date.parse(selected.from+'T00:00:00Z')-Date.parse(dates(0)[0]+'T00:00:00Z'))/604800000;setWeek(offset);}catch{notify('Vælg en dato i en gyldig uge.');}},'Vis uge');jumpForm.classList.add('personal-week-jump');
    const summary=personalWeekSummary(planned);
    const metrics=append(el('div','personal-week-metrics'),...[['Planlagte måltider',summary.total],['Klar til madlavning',summary.ready],['Portioner klar',summary.portions],['Dage med klar mad',summary.days+'/7']].map(([label,value])=>append(el('div','recipe-fact'),el('span','subtle',label),el('strong','',value))));
    const weekSummary=card(weekLabel,metrics,summary.unavailable?el('p','warning',summary.unavailable+' måltider kræver opmærksomhed. Opskriftsindhold vises ikke, hvis det ikke kan verificeres.'):null,weekControls,jumpForm);
    const weekDays=d.map(date=>{
     const day=new Date(date+'T00:00:00Z');
     const dayHeading=append(el('h2','personal-day-title'),el('span','',weekday.format(day)),el('time','subtle',dayMonth.format(day)));
     dayHeading.querySelector('time').dateTime=date;
     const entries=counts.get(date)??[];
     const dayHeader=append(el('header','row personal-day-heading'),dayHeading,append(el('div','stack'),date===today?el('span','pill','I dag'):null,el('span','subtle',entries.length+' måltider')));
     const groups=Object.entries(slots).filter(([slot])=>entries.some(e=>e.slot===slot)).map(([slot,label])=>append(el('div','personal-slot-group'),el('h3','eyebrow',label),list(entries.filter(e=>e.slot===slot),renderMeal,'Ingen måltider.')));
     return append(el('section',date===today?'card personal-plan-day personal-plan-today':'card personal-plan-day'),dayHeader,...(groups.length?groups:[empty('Ingen måltider.')]));
    });
    nodes=[
     heading('Min Mambeno-madplan','Personlig plan · gemt på din konto',append(el('div','row'),button('Fælles madplan',()=>go('plan')),button('Find opskrifter',()=>go('personal-catalog',{browse}),'primary'))),
     weekSummary,append(el('div','personal-week-grid'),...weekDays),shoppingPanel,
     card('Om din plan',el('p','subtle','Opskriftsreferencer, datoer og portioner gemmes på din konto. Planen deles ikke med husstanden.'))
    ];
   }else if(key){
    const r=personalCatalogDetail(await get('/'+encodeURIComponent(key).replace('%3A',':')),key);
    if(!current())return;
    const source=el('a','secondary','Åbn originalopskrift på Mambeno');source.href=personalSourceUrl(r.source_url);source.target='_blank';source.rel='noopener noreferrer';
    const facts=personalRecipeFacts(r);
    const saveFavorite=button(personalCollections.favorites.includes(key)?'Fjern favorit':'♡ Tilføj favorit',async()=>{
     saveFavorite.disabled=true;
     try{const fresh=personalCatalogDetail(await get('/'+key),key);if(!current())return;if(!await persistWorkspace(personalMeals,togglePersonalFavorite(personalCollections,fresh)))return;saveFavorite.textContent=personalCollections.favorites.includes(key)?'Fjern favorit':'♡ Tilføj favorit';saveFavorite.setAttribute('aria-pressed',String(personalCollections.favorites.includes(key)));notify('Favoritter opdateret');}
     catch(e){if(!current())return;if(e.status===401)welcome(message(e),true);else if(e.status===403||e.status===404)root.replaceChildren(...blocked(e));else notify('Favoritten kunne ikke ændres.');}
     finally{saveFavorite.disabled=false;}
    });
    saveFavorite.setAttribute('aria-pressed',String(personalCollections.favorites.includes(key)));
    const collectionSelect=el('select');
    for(const b of personalCollections.books){const o=el('option','',b.name);o.value=b.id;collectionSelect.append(o);}
    const addToBook=button('Tilføj til kogebog',async()=>{
     addToBook.disabled=true;
     try{const fresh=personalCatalogDetail(await get('/'+key),key);if(!current())return;if(!await persistWorkspace(personalMeals,addPersonalBookRecipe(personalCollections,collectionSelect.value,fresh)))return;notify('Tilføjet til din kogebog');}
     catch(e){if(!current())return;if(e.status===401)welcome(message(e),true);else if(e.status===403||e.status===404)root.replaceChildren(...blocked(e));else notify('Opskriften kunne ikke tilføjes.');}
     finally{addToBook.disabled=false;}
    });
    const collectionTools=card('Mine samlinger',append(el('div','row'),saveFavorite,button('Åbn mine Mambeno-kogebøger',()=>go('personal-catalog',{collections:true}))),personalCollections.books.length?append(el('div','inline'),append(el('label','','Kogebog'),collectionSelect),addToBook):el('p','subtle','Opret en kogebog for at samle flere opskrifter.'));
    const checkedIngredients=new Set(),ingredientProgress=el('p','subtle'),amounts=el('div','stack');
    ingredientProgress.setAttribute('role','status');
    function showIngredientProgress(){ingredientProgress.textContent=checkedIngredients.size+' af '+r.ingredients.length+' ingredienser klar';}
    function ingredientRows(rows,scaled=false){
     const result=el('div','list');let previousSection=null;
     rows.forEach((i,index)=>{
      if(i.section&&i.section!==previousSection)result.append(el('h3','recipe-ingredient-section',i.section));previousSection=i.section;
      const ck=el('input');ck.type='checkbox';ck.checked=checkedIngredients.has(index);
      const label=append(el('label','recipe-check'+(ck.checked?' done':'')),ck,append(el('span','stack'),el('strong','',i.name),i.preparation?el('span','subtle',i.preparation):null));
      ck.addEventListener('change',()=>{if(ck.checked)checkedIngredients.add(index);else checkedIngredients.delete(index);label.classList.toggle('done',ck.checked);showIngredientProgress();});
      const manual=scaled&&i.status==='manual_review';
      const original=[i.original_amount,i.unit].filter(Boolean).join(' ');
      const value=scaled&&!manual?(i.quantity_max!=null?qty(i.quantity,null)+'–'+qty(i.quantity_max,i.unit):qty(i.quantity,i.unit)):original||'Ikke angivet';
      result.append(append(el('div','recipe-ingredient-row'),label,append(el('div','recipe-amount'),el('strong','',value),manual?el('span','subtle','Tilpas manuelt'):null,scaled&&i.status==='fixed'?el('span','subtle','Fast mængde'):null,i.is_optional?el('span','subtle','Valgfri'):null)));
     });
     if(!rows.length)result.append(empty('Ingen ingredienser angivet.'));
     return result;
    }
    const originalIngredients=()=>ingredientRows(r.ingredients);
    amounts.replaceChildren(originalIngredients());showIngredientProgress();
    let portionTools=null,planTools=null,cookingTarget=null,portionValid=true;
    const startCooking=button('Start madlavning',()=>{if(portionValid)go('personal-cook',{key,browse,fromLibrary:detail?.fromLibrary,fromPersonalPlan:detail?.fromPersonalPlan,fromCollection:detail?.fromCollection,fromRecommend:detail?.fromRecommend,target:cookingTarget,expectedRevision:r.source_modified_at});},'primary');
    if(Number.isInteger(r.servings)&&r.servings>=1&&r.servings<=1000){
     const target=field('Portioner','number',detail?.target??r.servings,{min:1,max:1000,step:1,required:true});
     const status=el('p','subtle');status.setAttribute('role','status');
     const renderAmounts=()=>{
      const n=personalPortionInput(target.input.value);
      try{
       if(n===null)throw Error('invalid_portions');
       const scaled=personalPortions(r,n);cookingTarget=n;portionValid=true;
       amounts.replaceChildren(ingredientRows(scaled,true));
       status.textContent=n+' portioner · '+scaled.filter(i=>i.status==='manual_review').length+' ingredienser kræver manuel tilpasning.';
      }catch{cookingTarget=null;portionValid=false;amounts.replaceChildren(originalIngredients());status.textContent='Vælg mellem 1 og 1.000 portioner. Viser originale mængder.';}
      startCooking.disabled=!portionValid;target.input.setAttribute('aria-invalid',String(!portionValid));
      const submit=planTools?.querySelector('button[type="submit"]');if(submit)submit.disabled=!portionValid;
     };
     target.input.addEventListener('input',renderAmounts);renderAmounts();
     portionTools=append(el('div','stack'),target.node,append(el('div','row'),...([1,2,4,6].map(n=>button(String(n),()=>{target.input.value=n;renderAmounts();}))),button('Original',()=>{target.input.value=r.servings;renderAmounts();})),status);
     const date=field('Dato','date',localToday(),{required:true}),slot=el('select');
     for(const [v,t] of Object.entries(slots)){const o=el('option','',t);o.value=v;slot.append(o);}slot.value='dinner';
     planTools=card('Tilføj til min Mambeno-madplan',form([date.node,append(el('label','','Måltid'),slot),el('p','subtle','Antal portioner følger dit valg ovenfor.')],async()=>{
      if(!portionValid||personalPortionInput(target.input.value)===null){notify('Vælg et gyldigt antal portioner først.');return;}
      try{
       const fresh=personalCatalogDetail(await get('/'+key),key);if(!current())return;
       if(fresh.source_modified_at!==r.source_modified_at){notify('Opskriften er ændret. Åbn den igen.');refresh();return;}
       if(!await persistWorkspace(addPersonalMeal(personalMeals,fresh,date.input.value,slot.value,Number(target.input.value)),personalCollections))return;
       notify('Tilføjet til din personlige madplan');
      }catch(e){if(!current())return;if(e.status===403||e.status===404){root.replaceChildren(...blocked(e));return;}if(e.status===401)throw e;notify(e.message==='duplicate_personal_meal'?'Opskriften findes allerede på dette måltid.':'Kontrollér dato, portioner og plads i madplanen.');}
     },'Tilføj måltid'),button('Åbn min madplan',()=>go('personal-catalog',{personalPlan:true,browse})));
     renderAmounts();
    }
    const returnButton=button(detail?.fromPersonalPlan?'Tilbage til min madplan':detail?.fromCollection?'Tilbage til samlinger':detail?.fromRecommend?'Tilbage til forslag':detail?.fromLibrary?'Tilbage til opskrifter':'Tilbage til Mambeno',()=>detail?.fromLibrary?go('recipes'):go('personal-catalog',detail?.fromPersonalPlan?{personalPlan:true,browse}:detail?.fromCollection?{collections:true,book:detail.fromCollection==='favorites'?null:detail.fromCollection}:detail?.fromRecommend?{recommend:true}:{browse}));
    const factGrid=append(el('div','row recipe-facts'),...facts.map(f=>append(el('div','recipe-fact'),el('span','subtle',f.label),el('strong','',f.value===null?'–':f.value+' '+f.unit))));
    const header=append(el('section','card personal-recipe-header'),append(el('div','stack'),el('p','eyebrow','MAMBENO · PERSONLIG OPSKRIFT'),el('h1','',r.title),r.description?el('p','copy',r.description):null,r.author?el('p','subtle','Af '+r.author):null,append(el('div','row'),...r.categories.map(c=>el('span','tag',c.name)))),factGrid,r.steps.length?append(el('div','row'),startCooking):null);
    const stepList=el('ol','personal-recipe-steps');let previousStepSection=null;
    for(const [index,s] of r.steps.entries()){
     const section=s.section&&s.section!==previousStepSection?el('h3','recipe-ingredient-section',s.section):null;previousStepSection=s.section;
     stepList.append(append(el('li','personal-recipe-step'),section,append(el('div','personal-step-body'),el('span','personal-step-number',index+1),append(el('div','stack'),el('p','copy',s.body),Number.isInteger(s.timer_seconds)&&s.timer_seconds>0?el('p','subtle','Registreret timer: '+s.timer_seconds+' sek.'):null))));
    }
    const ingredientsPanel=card('Ingredienser',portionTools,ingredientProgress,amounts);
    const directionsPanel=card('Fremgangsmåde',r.steps.length?stepList:empty('Ingen trin angivet.'),r.notes?append(el('div','personal-recipe-tip'),el('h3','','Tip'),el('p','copy',r.notes)):null);
    root.classList.add('personal-recipe-view');
    nodes=[append(el('div','row recipe-navigation'),returnButton,el('span','pill','Personlig visning · skrivebeskyttet')),header,append(el('div','recipe-work-area'),ingredientsPanel,directionsPanel),collectionTools,planTools,card('Kilde og anvendelse',el('p','subtle','Personlig visning. Der oprettes ingen kopi i husstanden.'),source,back)].filter(Boolean);

   }else{
    let applied={...personalCatalogDefaults(),...browse},busy=false;
    const q=field('Søg i Mambeno','search',applied.q,{maxLength:100}),ingredient=field('Ingrediens','search',applied.ingredient,{maxLength:100}),minutes=field('Maks. minutter','number',applied.max_minutes,{min:1,max:40320,step:1}),category=el('select'),sort=el('select'),grid=el('div','grid'),summary=el('p','muted');
    summary.setAttribute('role','status');
    const categories=personalCatalogCategories(await get('/categories'));if(!current())return;
    for(const [v,t] of [['','Alle kategorier'],...categories.map(c=>[c.id,(c.parent?'↳ ':'')+c.label])]){const o=el('option','',t);o.value=v;category.append(o);}
    for(const [v,t] of [['title','Titel A–Å'],['time','Korteste tid'],['recent','Senest opdateret']]){const o=el('option','',t);o.value=v;sort.append(o);}
    category.value=applied.category;sort.value=applied.sort;
    const fields=[q.input,ingredient.input,minutes.input,category,sort];
    const draft=()=>({q:q.input.value,ingredient:ingredient.input.value,category:category.value,max_minutes:minutes.input.value,sort:sort.value,page:1});
    const previous=button('Forrige',()=>safeLoad({...applied,page:applied.page-1})),following=button('Næste',()=>safeLoad({...applied,page:applied.page+1}));
    previous.disabled=following.disabled=true;
    async function load(requested){
     if(busy||!current())return;busy=true;previous.disabled=following.disabled=true;fields.forEach(f=>f.disabled=true);grid.replaceChildren();summary.textContent='Søger i dit personlige Mambeno-katalog…';
     try{
      const data=personalCatalogPage(await get('?'+personalCatalogQuery(requested)),requested.page);if(!current())return;
      applied={...requested,page:data.page};q.input.value=applied.q;ingredient.input.value=applied.ingredient;minutes.input.value=applied.max_minutes;category.value=applied.category;sort.value=applied.sort;
      previous.disabled=data.page<=1;following.disabled=!data.hasMore;
      summary.textContent=data.total?'Side '+data.page+' af '+data.pages+' · '+data.total+' opskrifter matcher':'Ingen opskrifter matcher';
      grid.replaceChildren(...data.items.map(r=>append(button('',()=>go('personal-catalog',{key:r.key,browse:{...applied}}),'recipe-card'),el('span','tag','Mambeno'),el('h2','',r.title),el('p','subtle',[r.primary_category?.name,r.servings?r.servings+' portioner':'',r.timing.total_minutes==null?'Tid ukendt':r.timing.total_minutes+' min.'].filter(Boolean).join(' · ')),el('p','copy',r.description||''),el('span','subtle','Åbn opskrift'))));
      if(!data.items.length)grid.append(card('Ingen resultater',el('p','subtle','Prøv andre filtre. Hvis kataloget er tomt, skal den autoriserede kilde først være synkroniseret.')));
     }catch(e){if(!current())return;grid.replaceChildren();if(e.status===401){welcome(message(e),true);return;}throw e;}
     finally{busy=false;fields.forEach(f=>f.disabled=false);}
    }
    const safeLoad=async requested=>{try{await load(requested);}catch(e){if(current())root.replaceChildren(...blocked(e));}};
    const filters=form([append(el('div','library-filters'),q.node,ingredient.node,minutes.node,append(el('label','','Kategori'),category),append(el('label','','Sortér'),sort))],()=>safeLoad(draft()),'Søg og filtrér');
    // Buttons do not retain old recipe nodes while a request is pending.
    await load(applied);
    nodes=[title,card('Min Mambeno-madplan',el('p','subtle','Planlæg måltider og portioner på din personlige konto.'),button('Åbn min madplan',()=>go('personal-catalog',{personalPlan:true,browse:{...applied}}),'primary')),card('Find en opskrift',filters,append(el('div','row'),...['15','30','60'].map(n=>button('Højst '+n+' min.',()=>safeLoad({...applied,max_minutes:n,page:1}))),button('Nulstil filtre',()=>safeLoad(personalCatalogDefaults()))),summary),grid,append(el('div','row'),previous,following),card('Personlig adgang',el('p','subtle','Opskrifterne vises fra den eksterne kilde. Ingen import, deling eller ændring af din almindelige madplan.'),account)];
   }
  }catch(e){if(!current())return;if(e.status===401){welcome(message(e),true);return;}nodes=blocked(e);}
 }else if(next==='recipes'){
  const defaults={tab:'all',q:'',ingredient:'',max_minutes:'',sort:'title',source:'all',category:'',favorite:false};
  let applied={...defaults,...libraryView?.filters},pages={saved:1,mambeno:1,...libraryView?.pages},busy=false;
  const search=field('Søg i alle opskrifter','search',applied.q,{maxLength:100,placeholder:'Hvad har du lyst til at lave?'}),ingredient=field('Ingrediens','search',applied.ingredient,{maxLength:100}),minutes=field('Maks. minutter','number',applied.max_minutes,{min:1,max:40320,step:1});
  const select=(label,choices)=>{const input=el('select');for(const [v,t] of choices){const o=el('option','',t);o.value=v;input.append(o);}return {input,node:append(el('label','',label),input)};};
  const sourceNames={manual:'Egne opskrifter',legacy:'Migrerede opskrifter',demo:'Testopskrifter',other:'Andre gemte kilder'};
  const source=select('Gemt opskriftskilde',[['all','Alle gemte kilder'],...Object.entries(sourceNames)]),category=select('Kategori',[['','Alle kategorier']]),sort=select('Sortér inden for hver kilde',[['title','Titel A–Å'],['recent','Senest opdateret'],['time','Korteste tid']]);
  const favorite=el('input');favorite.type='checkbox';
  const tabs=el('div','library-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Opskriftskilde');
  const results=el('div','stack'),status=el('p','muted');status.setAttribute('role','status');
  const activeFilters=el('div','active-filter-list');activeFilters.setAttribute('aria-label','Aktive filtre');
  const savedGrid=el('div','grid library-visual-grid'),mambenoGrid=el('div','grid library-visual-grid'),savedCount=el('p','subtle'),mambenoCount=el('p','subtle');
  let viewMode='cards';try{if(localStorage.getItem('vk-library-view')==='list')viewMode='list';}catch{}
  const viewSwitch=el('div','library-view-switch');viewSwitch.setAttribute('role','group');viewSwitch.setAttribute('aria-label','Visning af opskrifter');
  const viewButtons=[];
  function setView(mode){
   viewMode=mode;for(const grid of [savedGrid,mambenoGrid])grid.classList.toggle('library-list-mode',mode==='list');
   for(const [id,b] of viewButtons){b.setAttribute('aria-pressed',String(id===mode));b.className=id===mode?'primary':'secondary';}
   try{localStorage.setItem('vk-library-view',mode);}catch{}
  }
  for(const [id,label] of [['cards','Kort'],['list','Liste']]){const b=button(label,()=>setView(id));viewButtons.push([id,b]);viewSwitch.append(b);}setView(viewMode);
  const recipeTile=(r,n,source,meta,open,fav=false,saved=false)=>{
   const art=append(el('div','library-tile-art tone-'+n%3),brandMark('editorial-art-mark'),el('span','editorial-art-label','Opskrift'));
   art.setAttribute('aria-hidden','true');
   // Only saved household recipes can load local images through the existing protected file route.
   if(saved&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(r.id)){
    const observer=new IntersectionObserver(entries=>{
     if(!entries.some(e=>e.isIntersecting))return;observer.disconnect();
     if(!current()||!art.isConnected)return;
     void (async()=>{try{
      const media=await call('/recipes/'+r.id+'/media');if(!current()||!art.isConnected||!Array.isArray(media))return;
      const photos=media.filter(m=>m.local_file&&['image/jpeg','image/png','image/webp'].includes(m.mime_type)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(m.id));
      const cover=photos.find(m=>m.is_cover)||photos.find(m=>m.kind==='photo');if(!cover)return;
      const img=el('img','library-cover');img.alt='';img.loading='lazy';img.decoding='async';img.addEventListener('load',()=>{if(current()&&art.isConnected)art.replaceChildren(img);},{once:true});img.src=path(h.id,'/recipes/'+r.id+'/media/'+cover.id+'/file');
     }catch(e){if(current()&&e.status===401)welcome(message(e),true);}})();
    });observer.observe(art);signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
   }
   return append(button('',open,'recipe-card library-tile'),art,append(el('div','library-tile-body'),append(el('div','library-tile-top'),el('span','tag',source),fav?el('span','pill','♥ Favorit'):null),el('h3','',r.title),el('p','subtle',meta),el('span','library-tile-link','Se opskrift →')));
  };
  const savedPrev=button('Forrige',()=>load(applied,{...pages,saved:pages.saved-1})),savedNext=button('Næste',()=>load(applied,{...pages,saved:pages.saved+1}));
  const mambenoPrev=button('Forrige',()=>load(applied,{...pages,mambeno:pages.mambeno-1})),mambenoNext=button('Næste',()=>load(applied,{...pages,mambeno:pages.mambeno+1}));
  const paging=[savedPrev,savedNext,mambenoPrev,mambenoNext];paging.forEach(b=>b.disabled=true);
  const savedPanel=append(el('section','stack library-results'),append(el('div','row'),el('h2','','Mine og husstandens opskrifter'),savedCount),savedGrid,append(el('div','row'),savedPrev,savedNext));
  const mambenoPanel=append(el('section','stack library-results'),append(el('div','row'),el('h2','','Mambeno'),mambenoCount),mambenoGrid,append(el('div','row'),mambenoPrev,mambenoNext));
  const account=button('Min konto',()=>go('account'));
  const personalPlan=button('Min Mambeno-madplan',()=>go('personal-catalog',{personalPlan:true}));
  let savedCategories=[],mambenoCategories=[];
  const categoryRail=el('div','library-category-rail');categoryRail.setAttribute('role','group');categoryRail.setAttribute('aria-label','Udforsk kategorier');
  function renderCategories(){
   const selected=applied.category;category.input.replaceChildren();
   const choices=[['','Alle kategorier'],...(applied.tab==='mambeno'?[]:savedCategories.map(c=>['saved:'+c.id,c.name+' · Gemt'])),...(applied.tab==='saved'||applied.favorite||applied.source!=='all'?[]:mambenoCategories.map(c=>['mambeno:'+c.id,c.label+' · Mambeno']))];
   // Preserve the selected valid filter even if its category is temporarily unavailable.
   if(selected&&!choices.some(([v])=>v===selected))choices.push([selected,'Valgt kategori (ikke tilgængelig)']);
   for(const [v,t] of choices){const o=el('option','',t);o.value=v;category.input.append(o);}category.input.value=selected;
   categoryRail.replaceChildren(...choices.filter(([v])=>!v||v!==selected||choices.some(([key,label])=>key===v&&!label.includes('ikke tilgængelig'))).slice(0,40).map(([v,label])=>{
    const b=append(button('',()=>load({...applied,category:v},{saved:1,mambeno:1}),'category-tile'),el('span','category-symbol',v.startsWith('mambeno:')?'M':'VK'),el('strong','',label),el('span','subtle','Udforsk →'));
    b.setAttribute('aria-pressed',String(selected===v));b.disabled=busy;return b;
   }));
   categoryRail.hidden=choices.length<2;
   const selectedLabel=choices.find(([v])=>v===selected)?.[1]??'';
   activeFilters.replaceChildren(...unifiedLibraryActiveFilters(applied,selectedLabel).map(f=>{
    const b=button(f.label+' ×',()=>load({...applied,[f.key]:f.reset},{saved:1,mambeno:1}));
    b.setAttribute('aria-label','Fjern filter: '+f.label);b.disabled=busy;return b;
   }));
   activeFilters.hidden=!activeFilters.childElementCount;
  }
  const tabButtons=[];
  function syncFields(){
   search.input.value=applied.q;ingredient.input.value=applied.ingredient;minutes.input.value=applied.max_minutes;source.input.value=applied.source;sort.input.value=applied.sort;favorite.checked=applied.favorite;
   source.node.hidden=applied.tab==='mambeno';favoriteRow.hidden=applied.tab==='mambeno';
   for(const [id,b] of tabButtons){b.setAttribute('aria-pressed',String(id===applied.tab));b.className=id===applied.tab?'primary':'secondary';}
   renderCategories();
  }
  function draft(){return {...applied,q:search.input.value,ingredient:ingredient.input.value,max_minutes:minutes.input.value,sort:sort.input.value,category:category.input.value,source:applied.tab==='mambeno'?'all':source.input.value,favorite:applied.tab!=='mambeno'&&favorite.checked};}
  for(const [id,label] of [['all','Alle opskrifter'],['saved','Mine / husstand'],['mambeno','Mambeno']]){
   const b=button(label,()=>load({...draft(),tab:id,category:'',source:'all',favorite:false},{saved:1,mambeno:1}));tabButtons.push([id,b]);tabs.append(b);
  }
  const favoriteRow=append(el('label','library-favorite'),favorite,el('span','','Kun gemte favoritter'));
  const controls=[search.input,ingredient.input,minutes.input,source.input,category.input,sort.input,favorite,...tabButtons.map(x=>x[1])];
  async function load(nextFilters,nextPages){
   if(busy||!current())return;
   let queries;try{queries=unifiedLibraryQueries(nextFilters,nextPages);}catch{status.textContent='Kontrollér søgning og filtre.';return;}
   busy=true;applied={...nextFilters};pages={...nextPages};libraryView={filters:{...applied},pages:{...pages}};syncFields();
   controls.forEach(b=>b.disabled=true);paging.forEach(b=>b.disabled=true);
   savedGrid.replaceChildren();mambenoGrid.replaceChildren();savedCount.textContent='';mambenoCount.textContent='';
   results.replaceChildren(...[queries.saved?savedPanel:null,queries.mambeno?mambenoPanel:null].filter(Boolean));
   status.textContent='Søger i dit opskriftsbibliotek…';
   try{
    const get=s=>api(personalCatalogPath+s,'GET',undefined,signal);
    const [savedResult,personalResult,categoryResult]=await Promise.allSettled([
     queries.saved?call('/recipe-library?'+queries.saved):Promise.resolve(null),
     queries.mambeno?get('?'+queries.mambeno):Promise.resolve(null),
     queries.mambeno?get('/categories'):Promise.resolve(null)
    ]);
    if(!current())return;
    if([savedResult,personalResult,categoryResult].some(x=>x.status==='rejected'&&x.reason?.status===401)){welcome(message({status:401}),true);return;}
    if(queries.saved){
     if(savedResult.status==='fulfilled'){
      const data=savedResult.value;savedCategories=data.categories;savedCount.textContent='Side '+data.page+' · '+data.items.length+' opskrifter'+(data.has_more?' · flere resultater':'');
      savedPrev.disabled=data.page<=1;savedNext.disabled=!data.has_more;
      savedGrid.replaceChildren(...data.items.map((r,n)=>recipeTile(r,n,sourceNames[r.source]||'Gemt opskrift',[r.category,r.servings?r.servings+' portioner':'',r.total_minutes!=null?r.total_minutes+' min.':''].filter(Boolean).join(' · '),()=>go('recipes',r.id),r.favorite,true)));
      if(!data.items.length)savedGrid.append(empty('Ingen gemte opskrifter matcher.'));
     }else{savedCategories=[];savedGrid.replaceChildren(empty('Gemte opskrifter kunne ikke hentes.'));}
    }
    if(queries.mambeno){
     try{
      // Do not display partial provider content when either authenticated request failed.
      if(personalResult.status==='rejected')throw personalResult.reason;
      if(categoryResult.status==='rejected')throw categoryResult.reason;
      const data=personalCatalogPage(personalResult.value,pages.mambeno);
      mambenoCategories=personalCatalogCategories(categoryResult.value);
      mambenoCount.textContent=data.total.toLocaleString('da-DK')+' opskrifter · side '+data.page+' af '+Math.max(1,data.pages);
      mambenoPrev.disabled=data.page<=1;mambenoNext.disabled=!data.hasMore;
      mambenoGrid.replaceChildren(...data.items.map((r,n)=>recipeTile(r,n,'Mambeno',[r.primary_category?.name,r.servings?r.servings+' portioner':'',r.timing.total_minutes==null?'Tid ukendt':r.timing.total_minutes+' min.'].filter(Boolean).join(' · '),()=>go('personal-catalog',{key:r.key,fromLibrary:true}))));
      if(!data.items.length)mambenoGrid.append(empty('Ingen Mambeno-opskrifter matcher.'));
     }catch(e){
      mambenoCategories=[];mambenoCount.textContent='Personlig adgang';if(e?.status===403||e?.status===404){personalMeals=[];personalWeekOffset=0;personalCollections=emptyPersonalCollections();}
      mambenoGrid.replaceChildren(card('Mambeno',el('p','copy',personalCatalogError(e?.status)),account));
     }
    }
    renderCategories();status.textContent=applied.tab==='all'?'Resultater fra de valgte kilder. Sortering og sider er adskilt pr. kilde.':'Viser valgte opskrifter.';
   }finally{busy=false;controls.forEach(b=>b.disabled=false);if(current())renderCategories();}
  }
  const advanced=el('details','library-advanced');advanced.open=Boolean(applied.ingredient||applied.max_minutes||applied.source!=='all'||applied.favorite||applied.sort!=='title');append(advanced,el('summary','','Flere filtre'),append(el('div','library-filters'),ingredient.node,minutes.node,source.node,sort.node,favoriteRow));
  const filters=form([append(el('div','library-filters'),search.node,category.node),advanced],()=>load(draft(),{saved:1,mambeno:1}),'Søg og filtrér');
  await load(applied,pages);if(!current())return;
  nodes=[heading('Opskrifter','Alle dine opskriftskilder samlet på ét sted.',canWrite(h)?button('Ny opskrift',()=>go('recipes','new'),'primary'):null),card('Find en opskrift',append(el('div','row'),tabs,viewSwitch),filters,activeFilters,append(el('div','row'),...['15','30','60'].map(n=>button('Højst '+n+' min.',()=>load({...draft(),max_minutes:n},{saved:1,mambeno:1}))),button('Nulstil filtre',()=>load({...defaults,tab:applied.tab},{saved:1,mambeno:1}))),status),append(el('section','editorial-section'),el('h2','','Udforsk kategorier'),categoryRail),card('Dine opskriftsværktøjer',append(el('div','row'),personalPlan,button('Mambeno-kogebøger',()=>go('personal-catalog',{collections:true})),button('Find din næste ret',()=>go('personal-catalog',{recommend:true})),button('Mine kogebøger',()=>go('books')),h.role==='owner'?button('Administration af kilder',()=>go('provider-admin')):null,h.role==='owner'?button('Testkatalog',()=>go('catalog-demo')):null),el('p','subtle','Mambeno vises kun med din personlige adgang. Gemte opskrifter følger husstandens rettigheder.')),results];
 }else if(next==='planner'){
  const d=dates(week),portion=field('Portioner pr. ret','number','4',{min:1,max:1000,required:true}),minutes=field('Maks. samlet tid · minutter (valgfri)','number','',{min:1,max:40320}),cuisine=field('Køkken (præcist navn, valgfri)','text','',{maxLength:80}),pantry=el('input'),ai=el('input'),results=el('div','stack');
  pantry.type='checkbox';pantry.checked=true;ai.type='checkbox';
  const ask=form([portion.node,minutes.node,cuisine.node,append(el('label','editor-check'),pantry,el('span','','Prioritér kendte råvarenavne fra lageret')),append(el('label','editor-check'),ai,el('span','','Tillad ekstern AI: send originale opskriftstitler, køkken, tid og antal lagermatch til AI-udbyder. Ingen rå lagerliste eller importerede opskrifter.'))],async()=>{
   const p=await call('/planner/propose','POST',{week_start:d[0],servings:Number(portion.input.value),max_minutes:minutes.input.value?Number(minutes.input.value):null,cuisine:cuisine.input.value||null,prefer_pantry:pantry.checked,external_consent:ai.checked});
   if(!current())return;const chosen=[];
   const days=p.meals.map(m=>{
    const select=el('select'),none=el('option','','Ingen ret');none.value='';select.append(none);
    const occupied=p.occupied.includes(m.date);
    for(const r of p.candidates){const o=el('option','',r.title+(r.total_minutes===null?'':' · '+r.total_minutes+' min')+(r.pantry_matches?' · '+r.pantry_matches+' råvarenavne':''));o.value=r.id;select.append(o);}
    select.value=occupied?'':m.recipe_id??'';select.disabled=occupied;chosen.push({date:m.date,select,occupied});
    return card(fmtDate(m.date),occupied?el('p','muted','Aftensmad er allerede planlagt og bevares.'):append(el('label','','Vælg ret'),select));
   });
   const approve=button('Godkend valgte aftensmåltider',async e=>{
    const b=e.currentTarget;b.disabled=true;
    try{
     const meals=chosen.filter(x=>!x.occupied&&x.select.value).map(x=>({date:x.date,recipe_id:x.select.value,version:p.candidates.find(r=>r.id===x.select.value).version}));
     if(!meals.length){notify('Vælg mindst én ret');return;}
     if(!confirm('Gem '+meals.length+' aftensmåltider? Eksisterende måltider overskrives ikke.'))return;
     await call('/planner/approve','POST',{week_start:p.week_start,servings:p.servings,meals,confirm:true});if(current()){notify('Madplan gemt');go('plan');}
    }catch(e){if(current()){if(e.status===401)welcome(message(e),true);else notify(e.status===409?'En opskrift eller madplanen er ændret. Hent et nyt forslag.':message(e));}}finally{b.disabled=false;}
   },'primary');
   results.replaceChildren(card(p.mode==='external'?'AI-forslag':'Lokalt forslag · ikke generativ AI',el('p','subtle',p.candidates.length+' kvalificerede opskrifter · '+p.servings+' portioner pr. ret. Lagerprioritering bygger kun på navnematch, ikke dækkede mængder. Ingen garanti for allergener, holdbarhed eller pris.'),p.candidates.length<7?el('p','muted','Færre end syv forskellige opskrifter matcher. Vælg eventuelt samme ret på flere dage.'):null),append(el('div','week'),...days),p.can_save?approve:null);
  },'Lav forslag');
  nodes=[heading('Madplanlægger',fmtDate(d[0])+' – '+fmtDate(d[6]),button('Tilbage til madplan',()=>go('plan'))),card('Dine valg',el('p','subtle','Forslag er ikke gemt. Ekstern AI kræver serveraktivering. Lokale forslag bruger gemte opskrifter.'),ask),results];
 }else if(next==='plan'){
  const d=dates(week),rows=await call('/meal-plan?from='+d[0]+'&to='+d[6]);
  let demoPanel=null;
  if(h.role==='owner'){
   const reports=new Map(),keys=[...new Set(demoMeals.filter(e=>e.date>=d[0]&&e.date<=d[6]).map(e=>e.key))];
   let denied=false;
   for(const key of keys){
    try{reports.set(key,await call('/recipe-provider/catalog-demo/'+key));}
    catch(e){if(e.status===401)throw e;if(e.status===403){demoMeals=[];denied=true;break;}}
    if(!current())return;
   }
   if(!current())return;
   const preview=demoWeek(demoMeals,d[0],d[6],reports);
   const demoShoppingResult=el('div','stack'),demoOptional=el('input');demoOptional.type='checkbox';
   const demoShoppingForm=preview.length?form([append(el('label','editor-check'),demoOptional,el('span','','Medtag valgfrie ingredienser'))],async()=>{
    demoShoppingResult.replaceChildren(el('p','muted','Beregner testindkøb…'));
    try{
     const meals=preview.map(({date,slot,key,version,servings})=>({date,slot,key,version,servings}));
     const p=await call('/recipe-provider/catalog-demo/shopping-preview','POST',{meals,include_optional:demoOptional.checked});
     if(!current())return;
     if(p?.format!=='vk-catalog-shopping-preview-v1'||p.synthetic!==true||p.live_integration_enabled!==false)throw Error('invalid_demo_shopping');
     const reason={unknown_quantity:'Ukendt mængde',unknown_unit:'Ukendt enhed',linked_recipe:'Henvisning til anden opskrift',changed:'Opskriften er ændret',unavailable:'Opskriften kan ikke hentes',missing_basis:'Grundoplysninger mangler'};
     demoShoppingResult.replaceChildren(el('p',p.complete?'subtle':'warning',p.calculated_meals+' af '+p.meal_count+' måltider beregnet · '+p.items.length+' samlede varelinjer · '+p.optional_skipped+' valgfrie ingredienser fravalgt.'),list(p.items,i=>item(i.name,qty(i.quantity,i.unit||i.unit_code)),'Ingen beregnede varer.'),p.manual_review.length?card('Ingredienser til manuel kontrol',list(p.manual_review,i=>item(i.name,[fmtDate(i.date),i.original_amount,i.unit,reason[i.reason]].filter(Boolean).join(' · ')),'Ingen')):null,p.unavailable_meals.length?card('Måltider uden beregning',list(p.unavailable_meals,i=>item(fmtDate(i.date)+' · '+slots[i.slot],reason[i.reason]||'Kræver kontrol'),'Ingen')):null,el('p','subtle',p.complete?'Kun testdata. Ingen varer gemmes eller trækkes fra lageret.':'Ufuldstændig testberegning. Kontrollér de manglende oplysninger.'));
    }catch(e){if(!current())return;demoShoppingResult.replaceChildren();if(e.status===401){welcome(message(e),true);return;}if(e.status===403||e.status===404){demoMeals=[];refresh();notify('Testkataloget er ikke længere tilgængeligt.');return;}throw e;}
   },'Beregn testindkøb'):null;
   demoPanel=card('Testmadplan · midlertidig kladde',el('p','subtle','Kun i denne åbne session og husstand. Testmåltider indgår ikke i den gemte madplan eller beregningen af almindelige indkøb.'),denied?el('p','error','Adgang til testkataloget er afvist. Kladden er ryddet.'):null,
    list(preview,e=>item(e.title??'Testopskrift ikke tilgængelig',[fmtDate(e.date),slots[e.slot],e.servings+' portioner',e.status==='changed'?'Opskriften er ændret – fjern og tilføj igen':e.status==='unavailable'?'Kan ikke hentes':'DEMO'].join(' · '),append(el('div','row'),e.status==='ready'?button('Start Cooking Center',()=>go('catalog-cook',{key:e.key,target:e.servings,expectedVersion:e.version,returnPlan:true})):null,button('Fjern',()=>{if(current()){demoMeals=removeDemoMeal(demoMeals,e.id);refresh();}}))),'Ingen testmåltider i denne uge.'),
    button('Find testopskrift',()=>go('catalog-demo'),'primary'),demoShoppingForm?card('Testindkøb til ugen',el('p','subtle','Kun testmadplanen. Ens varer med kompatible enheder samles; ingen lagerfradrag, priser eller gemning.'),demoShoppingForm,demoShoppingResult):null);
  }else demoMeals=[];
  root.classList.add('meal-plan-view');
  const title=field('Måltid','text','',{required:true,maxLength:200}),day=field('Dato','date',d.includes(localToday())?localToday():d[0],{required:true}),portion=field('Portioner','number','2',{min:1,max:1000});
  const select=el('select');for(const [v,t] of Object.entries(slots)){const o=el('option','',t);o.value=v;select.append(o);}select.value='dinner';
  const actions=append(el('div','row'),button('← Forrige uge',()=>{week--;go('plan');}),button('Denne uge',()=>{week=0;go('plan');}),button('Næste uge →',()=>{week++;go('plan');}),button('Madplanlægger',()=>go('planner'),'primary'),button('Udskriv uge',()=>window.print()));
  const weekSummary=append(el('section','plan-overview'),append(el('div','stack'),el('p','eyebrow','DIN UGE OMKRING BORDET'),el('h2','',rows.length+' planlagte måltider'),el('p','muted',d.filter(date=>rows.some(r=>r.plan_date===date)).length+' af 7 dage med måltider')),append(el('div','row'),button('Min personlige Mambeno-plan',()=>go('personal-catalog',{personalPlan:true})),button('Find opskrifter',()=>go('recipes'))));
  const calendar=append(el('div','plan-calendar'),...d.map(date=>{
   const today=date===localToday(),label=new Intl.DateTimeFormat('da-DK',{weekday:'long',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
   const dayHead=append(el('div','plan-day-head'),el('span','eyebrow',label),el('strong','plan-day-number',Number(date.slice(-2))),today?el('span','pill','I dag'):null);
   if(today)dayHead.setAttribute('aria-current','date');
   return append(el('section','plan-day'+(today?' is-today':'')),dayHead,...Object.entries(slots).map(([slot,caption])=>{
    const meals=rows.filter(x=>x.plan_date===date&&x.slot===slot);
    return append(el('div','plan-slot'),el('h3','',caption),...meals.map(x=>append(el('div','plan-meal'),el('strong','',x.title),el('span','subtle',x.servings==null?'Portioner ikke angivet':x.servings+' portioner'),x.recipe_id?button('Åbn opskrift',()=>go('recipes',x.recipe_id),'linkbutton'):null,x.recipe_id?button('Lav mad',()=>go('cook',x.recipe_id),'linkbutton'):null)),canWrite(h)?button('+ Tilføj',()=>{day.input.value=date;select.value=slot;title.input.focus();title.input.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});},'plan-add'):null,!meals.length&&!canWrite(h)?el('span','subtle','Ikke planlagt'):null);
   }));
  }));
  const shoppingPreviewPanel=el('div','stack'),subtract=el('input'),optional=el('input');subtract.type='checkbox';subtract.checked=true;optional.type='checkbox';
  const warningNames={manual_meal:'Måltid uden opskrift',archived_recipe:'Arkiveret opskrift',missing_ingredients:'Ingen ingredienser',unknown_base_servings:'Ukendt grundportion'};
  const shoppingPreviewForm=form([append(el('label','editor-check'),subtract,el('span','','Fratræk registrerede mængder på lager')),append(el('label','editor-check'),optional,el('span','','Medtag valgfrie ingredienser'))],async()=>{
   const options={from:d[0],to:d[6],subtract_pantry:subtract.checked,include_optional:optional.checked};
   const p=await call('/shopping-lists/preview-plan','POST',options);if(!current())return;
   const name=field('Listens navn','text','Madplan '+d[0],{required:true,maxLength:100}),partial=el('input');partial.type='checkbox';
   const listId=crypto.randomUUID();
   const create=form([name.node,p.warnings.length?append(el('label','editor-check'),partial,el('span','','Jeg accepterer, at listen er ufuldstændig')):null],async()=>{
    if(p.warnings.length&&!partial.checked){notify('Godkend den ufuldstændige liste først.');return;}
    const created=await call('/shopping-lists/generate','POST',{...options,id:listId,name:name.input.value,allow_partial:partial.checked,expected_preview:p.signature});if(current()){notify('Indkøbsliste oprettet');go('shopping',created.id);}
   },'Opret denne indkøbsliste');
   shoppingPreviewPanel.replaceChildren(el('p','subtle',p.items.length+' varer · '+p.covered.length+' dækket ifølge lagerdata · '+p.optional_skipped+' valgfrie linjer fravalgt.'),list(p.items,i=>item(i.name,qty(i.quantity,i.unit||i.unit_code)),'Ingen varer beregnet.'),p.warnings.length?card('Manglende oplysninger',list(p.warnings,w=>item(warningNames[w.reason]||'Måltid kræver manuel kontrol'),'Ingen')):null,p.items.length?create:null,el('p','subtle','Indkøbslisten genberegnes ved gemning. Hvis beregningen er ændret, skal du hente en ny forhåndsvisning. Lageret reserveres eller ændres ikke.'));
  },'Beregn indkøb');
  nodes=[heading('Madplan',fmtDate(d[0])+' – '+fmtDate(d[6]),actions),weekSummary,calendar,demoPanel,canWrite(h)?card('Tilføj et måltid',form([title.node,append(el('div','two'),day.node,append(el('label','','Måltidstype'),select)),portion.node],async()=>{await save('/meal-plan','POST',{plan_date:day.input.value,title:title.input.value,slot:select.value,servings:portion.input.value?Number(portion.input.value):null});refresh();},'Tilføj måltid')):null,canWrite(h)?card('Indkøb til ugen',el('p','subtle','Beregn varer for alle gemte måltider i denne uge, ikke kun aftensmad.'),shoppingPreviewForm,shoppingPreviewPanel):null];
 }else if(next==='offers'){
  const today=localToday(),data=await call('/offers?as_of='+today),stores=field('Butik','text','',{required:true,maxLength:200}),name=field('Præcist varenavn','text','',{required:true,maxLength:200}),amount=field('Pakningsmængde','number','1',{min:.0001,max:1000000,step:.0001,required:true}),unit=el('select');
  for(const u of ['g','kg','ml','cl','dl','l','stk','pakke','pose','dåse','glas']){const o=el('option','',u);o.value=u;unit.append(o);}
  const price=field('Pris for hele pakken · kr.','text','',{required:true,inputMode:'decimal'}),from=field('Gyldig fra','date',today,{required:true}),to=field('Gyldig til','date',today,{required:true}),member=el('input');member.type='checkbox';
  nodes=[heading('Tilbud','Husstandens egne registrerede tilbud. Ingen livepriser.'),card('Gyldige tilbud · '+fmtDate(today),el('p','subtle','Kontrollér selv butik, tilgængelighed, vilkår og pris. Visning er ikke en bekræftelse fra butikken.'),data.offers.length?append(el('div','grid offer-grid'),...data.offers.map(o=>append(el('article','offer-tile'),el('p','eyebrow',o.store),el('h3','',o.name),el('strong','metric',currency(o.price_ore)),el('p','subtle',o.quantity+' '+o.unit+' · hele pakken'),el('span','pill','Til '+fmtDate(o.valid_to)),o.membership?el('span','subtle','Kræver medlemskab'):null))):empty('Ingen registrerede gyldige tilbud.'),data.truncated?el('p','subtle','Viser højst 200 poster.'):null),canWrite(h)?card('Registrér et tilbud',form([stores.node,name.node,amount.node,append(el('label','','Pakningsenhed'),unit),price.node,from.node,to.node,append(el('label','editor-check'),member,el('span','','Kræver medlemskab'))],async()=>{const p=price.input.value.trim().replace(',','.');if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(p))throw new ApiError(400,'invalid_offer');const [w,f='']=p.split('.');await save('/offers','POST',{store:stores.input.value,name:name.input.value,quantity:amount.input.value,unit:unit.value,price_ore:Number(w)*100+Number(f.padEnd(2,'0')),valid_from:from.input.value,valid_to:to.input.value,membership:member.checked});refresh();},'Gem tilbud')):null];
 }else if(next==='shopping'&&detail){
  const rows=await call('/shopping-items?list='+encodeURIComponent(detail)),name=field('Vare','text','',{required:true,maxLength:200});
  const grouped=el('div','list');
  for(const r of rows){const ck=el('input');ck.type='checkbox';ck.checked=Boolean(r.checked);const label=append(el('label',r.checked?'done':''),ck,el('span','',r.name));ck.addEventListener('change',async()=>{ck.disabled=true;try{await save('/shopping-lists/'+detail+'/items/'+r.id+'/checked','PATCH',{checked:ck.checked});refresh();}catch(e){ck.checked=!ck.checked;if(current())notify(message(e));}finally{ck.disabled=false;}});grouped.append(append(el('div','listrow'),label,el('span','subtle',qty(r.quantity,r.unit||r.unit_code))));}
  const prices=await call('/shopping-lists/'+detail+'/prices'),comparePanel=el('div','stack'),member=el('input');member.type='checkbox';
  const date=field('Indkøbsdato','date',localToday(),{required:true});
  const amount=field('Mængde (valgfri)','number','',{min:.0001,step:.0001}),unit=field('Enhed (fx g, kg, stk)','text','',{maxLength:40});
  const compareForm=form([date.node,append(el('label','editor-check'),member,el('span','','Medtag tilbud med medlemskrav'))],async()=>{
    const r=await call('/offers/compare/'+detail,'POST',{as_of:date.input.value,include_membership:member.checked});if(!current())return;
    comparePanel.replaceChildren(el('strong','metric',currency(r.estimated_total_ore)),el('p','subtle',r.matched_count+' af '+r.open_count+' åbne varer matchet · '+r.unmatched_count+' uden sammenlignelig pris. Kun delsum, ikke fuld indkøbspris.'),list(r.stores,s=>item(s.store,'Beregnet indkøb',el('strong','',currency(s.total_ore))),'Ingen match.'),...r.rows.map(row=>card(row.name,row.candidates.length?list(row.candidates,o=>item(o.store,o.packs+' hele pakker à '+o.quantity+' '+o.unit+(o.membership?' · medlemskrav':'')+' · til '+fmtDate(o.valid_to),el('strong','',currency(o.total_ore))),''):el('p','subtle',row.reason==='quantity_or_unit_unknown'?'Mængde eller enhed mangler.':'Ingen præcist matchende tilbud.'))));
  },'Beregn tilbud');
  const mergePanel=el('div','stack');
  const mergeCard=canWrite(h)?card('Saml ens varer',el('p','subtle','Kun åbne varer med ens navn, kategori og kompatible, kendte enheder kan samles. Afkrydsede varer, noter, registrerede priser og ukendte mængder bevares.'),
   button('Find varer der kan samles',async e=>{
    const b=e.currentTarget;b.disabled=true;mergePanel.replaceChildren(el('p','subtle','Kontrollerer listen…'));
    try{
     const p=await call('/shopping-lists/'+detail+'/merge/preview','POST',{});if(!current())return;
     if(!p.groups.length){mergePanel.replaceChildren(empty('Ingen varelinjer kan samles sikkert.'));return;}
     const choices=p.groups.map(g=>{
      const check=el('input');check.type='checkbox';check.checked=true;
      return {id:g.keep_id,check,node:append(el('label','merge-choice'),check,append(el('div','stack'),el('strong','',g.name),el('span','subtle',g.originals.map(i=>qty(i.quantity,i.unit)).join(' + ')),el('strong','','Samlet: '+qty(g.quantity,g.unit))))};
     });
     mergePanel.replaceChildren(...choices.map(x=>x.node),button('Godkend valgte sammenlægninger',async e=>{
      const selected=choices.filter(x=>x.check.checked).map(x=>x.id);if(!selected.length){notify('Vælg mindst én sammenlægning.');return;}
      if(!confirm('Saml '+selected.length+' varegrupper? De erstattede varelinjer fjernes.'))return;
      const approve=e.currentTarget;approve.disabled=true;
      try{const result=await call('/shopping-lists/'+detail+'/merge/approve','POST',{expected_preview:p.signature,keep_ids:selected,confirm:true});if(current()){notify(result.removed+' overflødige varelinjer samlet');refresh();}}
      catch(e){if(current()){if(e.status===401)welcome(message(e),true);else{mergePanel.replaceChildren(el('p','error','Listen kunne ikke samles. Find forslag igen.'));notify(message(e));}}}finally{approve.disabled=false;}
     },'primary'));
    }catch(e){if(current()){if(e.status===401)welcome(message(e),true);else mergePanel.replaceChildren(el('p','error',message(e)));}}finally{b.disabled=false;}
   }),mergePanel):null;
  nodes=[heading('Indkøbsliste',rows.filter(r=>r.checked).length+' af '+rows.length+' varer købt',button('Alle lister',()=>go('shopping'))),card('Varer',rows.length?grouped:empty('Listen er tom.'),canWrite(h)?form([name.node,amount.node,unit.node],async()=>{await save('/shopping-lists/'+detail+'/items','POST',{name:name.input.value,quantity:amount.input.value||null,unit:unit.input.value||null});refresh();},'Tilføj vare'):null),mergeCard,card('Registrerede prisestimater',el('strong','metric',currency(prices.known_total_ore)),el('p','subtle',prices.priced_count+' af '+prices.open_count+' åbne varer prissat. Ikke livepriser.')),card('Tilbudsoptimering',el('p','subtle','Sammenligner eksakte varenavne og kompatible enheder. Beregner hele pakker; lager, transport, købsgrænser og andre rabatter er ikke medregnet.'),compareForm,comparePanel,button('Registrér tilbud',()=>go('offers')))];
 }else if(next==='shopping'){
  const rows=await call('/shopping-lists'),name=field('Listens navn','text','',{required:true,maxLength:100});
  nodes=[heading('Indkøb','Familiens fælles indkøbslister.'),card('Aktive lister',list(rows,r=>item(r.name,'',button('Åbn',()=>go('shopping',r.id))),'Ingen indkøbslister endnu.')),canWrite(h)?card('Ny indkøbsliste',form([name.node],async()=>{const r=await call('/shopping-lists','POST',{name:name.input.value});if(current())go('shopping',r.id);},'Opret liste')):null];
 }else if(next==='pantry'){
  const today=localToday(),[rows,locs,expiry]=await Promise.all([call('/pantry'),call('/pantry/locations'),call('/pantry/expiry?as_of='+today)]);
  if(!current())return;
  const search=field('Find en råvare','search','',{placeholder:'Søg efter råvare…',maxLength:100}),filter=el('select'),result=el('div','stack'),count=el('p','subtle');
  count.setAttribute('role','status');
  for(const [v,t] of [['all','Alle varer'],['soon','Dato inden 7 dage'],['past','Dato passeret'],['unknown','Ingen dato']]){const o=el('option','',t);o.value=v;filter.append(o);}
  const limit=dateAt(new Date(Date.parse(today+'T00:00:00Z')+7*86400000));
  function renderStock(){
   const q=search.input.value.trim().toLocaleLowerCase('da-DK'),mode=filter.value;
   const matching=rows.filter(r=>(!q||r.name.toLocaleLowerCase('da-DK').includes(q))&&(mode==='all'||mode==='unknown'&&!r.best_before||mode==='past'&&r.best_before&&r.best_before<today||mode==='soon'&&r.best_before&&r.best_before>=today&&r.best_before<=limit));
   const sections=locs.map(l=>({name:l.name,items:matching.filter(r=>r.location_id===l.id)}));
   const known=new Set(locs.map(l=>l.id)),other=matching.filter(r=>!known.has(r.location_id));if(other.length)sections.push({name:'Uden registreret lagerområde',items:other});
   count.textContent=matching.length+' af '+rows.length+' viste lagerposter';
   const panels=sections.filter(l=>l.items.length).map(l=>{
    const tiles=l.items.map(r=>append(el('article','stock-tile'),el('strong','',r.name),el('span','stock-quantity',qty(r.quantity,r.unit||r.unit_code)),el('span',r.best_before&&r.best_before<today?'stock-date expired':'stock-date',r.best_before?'Dato: '+fmtDate(r.best_before):'Ingen dato')));
    return append(el('section','stock-location'),append(el('div','row'),el('h2','',l.name),el('span','pill',l.items.length+' poster')),append(el('div','grid stock-grid'),...tiles));
   });
   result.replaceChildren(...panels);
   if(!matching.length)result.append(empty('Ingen lagerposter matcher.'));
  }
  search.input.addEventListener('input',renderStock);filter.addEventListener('change',renderStock);renderStock();
  nodes=[heading('Mit køkkenlager','Et overblik over dine registrerede råvarer.'),append(el('section','utility-summary'),...[[expiry.total,'Lagerposter'],[expiry.due_within_7_days,'Dato inden 7 dage'],[expiry.past_date,'Dato passeret']].map(([n,t])=>append(el('div','utility-stat'),el('p','eyebrow',t),el('strong','metric',n)))),card('Find i dit lager',append(el('div','two'),search.node,append(el('label','','Datofilter'),filter)),count,el('p','subtle','Registrerede datoer er ikke en vurdering af fødevaresikkerhed.')),result];
 }else if(next==='books'){
  const bookTile=(name,meta,open,n=0)=>append(button('',open,'book-tile'),append(el('div','book-cover book-tone-'+n%3),el('span','eyebrow','VORES KOK · BIBLIOTEK'),el('h2','',name),brandMark('book-monogram')),append(el('div','book-caption'),el('strong','',name),el('span','subtle',meta),el('span','library-tile-link','Åbn samling →')));
  const recipeTiles=rows=>rows.length?append(el('div','grid book-recipes'),...rows.map((r,n)=>append(button('',()=>go('recipes',r.id),'recipe-card'),el('span','eyebrow','OPSKRIFT '+String(n+1).padStart(2,'0')),el('h3','',r.title),el('span','library-tile-link','Læs opskrift →')))):empty('Ingen opskrifter i samlingen endnu.');
  if(detail){
   const rows=detail==='favorites'?await call('/favorites'):await call('/collections/'+encodeURIComponent(detail)+'/items');
   nodes=[heading(detail==='favorites'?'Mine favoritter':'Min kogebog','Din private samling · '+rows.length+' opskrifter',button('Tilbage til bibliotek',()=>go('books'))),recipeTiles(rows),button('Find flere opskrifter',()=>go('recipes'),'secondary')];
  }else{
   const [rows,favorites]=await Promise.all([call('/collections'),call('/favorites')]);if(!current())return;
   const name=field('Kogebogens navn','text','',{required:true,maxLength:80}),create=el('details','book-create');create.append(el('summary','','Opret en ny kogebog'),form([name.node],async()=>{await save('/collections','POST',{name:name.input.value});refresh();},'Opret kogebog'));
   const hero=append(el('section','heritage-hero'),el('p','eyebrow','DIT PERSONLIGE BIBLIOTEK'),el('h1','','Opskrifter, du vender tilbage til.'),el('p','','Saml dine yndlingsretter og skab dine egne kogebøger.'),append(el('div','row'),button('Udforsk opskrifter',()=>go('recipes'),'primary'),button('Familiens madarv',()=>go('heritage'))));
   nodes=[hero,append(el('section','editorial-section'),el('h2','','Mine samlinger'),append(el('div','book-shelf'),bookTile('Favoritter',favorites.length+' opskrifter',()=>go('books','favorites'),1),...rows.map((r,n)=>bookTile(r.name,r.recipe_count+' opskrifter',()=>go('books',r.id),n))),create),append(el('section','editorial-section'),el('h2','','Mit personlige Mambeno-bibliotek'),el('p','muted','Dine samlinger fra Mambeno åbnes separat med din personlige adgang.'),append(el('div','row'),button('Mambeno-kogebøger',()=>go('personal-catalog',{collections:true})),button('Find inspiration',()=>go('personal-catalog',{recommend:true}))))];
  }
 }else if(next==='media'){
  const rows=await call(detail?'/recipes/'+detail+'/media':'/media');
  const recipe=detail?await call('/recipes/'+detail):null;
  const kinds={photo:'Madfoto',original_scan:'Original opskrift',historical_photo:'Historisk foto',document:'Dokument'};
  function mediaFields(row){
   const kind=el('select');for(const [v,t] of Object.entries(kinds)){const o=el('option','',t);o.value=v;kind.append(o);}kind.value=row?.kind??'photo';
   const caption=field('Billedtekst / beskrivelse','text',row?.caption??'',{maxLength:1000}),year=field('Omtrentligt årstal','number',row?.approx_year??'',{min:1500,max:2200});
   const cover=el('input');cover.type='checkbox';cover.checked=Boolean(row?.is_cover);
   const fields=[append(el('label','','Type'),kind),caption.node,year.node,append(el('label','editor-check'),cover,el('span','','Brug som forsidebillede'))];
   return {fields,read:()=>({kind:kind.value,caption:caption.input.value||null,approx_year:year.input.value?Number(year.input.value):null,is_cover:cover.checked})};
  }
  function mediaTile(m){
   const url=path(h.id,'/recipes/'+m.recipe_id+'/media/'+m.id+'/file');
   const link=el('a','secondary',m.mime_type==='application/pdf'?'Hent PDF':'Åbn billede');link.href=url;link.target='_blank';link.rel='noopener noreferrer';
   const img=el('img','media-preview');img.alt=m.caption||m.recipe_title;img.loading='lazy';if(m.local_file&&m.mime_type.startsWith('image/')){img.src=url;img.addEventListener('error',()=>{img.hidden=true;});}else img.hidden=true;
   const f=mediaFields(m);
   const visual=append(el('div','archive-visual'),img,el('span','archive-file-label',m.mime_type==='application/pdf'?'PDF':m.local_file?'Billede':'Original mangler'));
   return card(m.caption||kinds[m.kind]||'Medie',visual,el('p','subtle',m.recipe_title+' · '+(kinds[m.kind]||m.kind)+(m.is_cover?' · Forside':'')+(m.approx_year?' · '+m.approx_year:'')),m.local_file?link:el('p','muted','Original fil er ikke migreret.'),detail&&canWrite(h)?form(f.fields,async()=>{await save('/recipes/'+detail+'/media/'+m.id,'PATCH',f.read());refresh();},'Gem oplysninger'):button('Åbn opskriftens medier',()=>go('media',m.recipe_id),'linkbutton'));
  }
  const search=field('Søg i mediebiblioteket','search','',{maxLength:100,placeholder:'Søg efter opskrift, beskrivelse eller årstal'}),typeFilter=el('select'),gallery=el('div','grid media-grid archive-grid'),mediaCount=el('p','subtle');
  mediaCount.setAttribute('role','status');
  for(const [v,t] of [['all','Alle medier'],...Object.entries(kinds)]){const o=el('option','',t);o.value=v;typeFilter.append(o);}
  function renderGallery(){
   const q=search.input.value.trim().toLocaleLowerCase('da-DK'),type=typeFilter.value;
   const matches=rows.filter(m=>(type==='all'||m.kind===type)&&(!q||[m.caption,m.recipe_title,m.approx_year,kinds[m.kind]].filter(Boolean).join(' ').toLocaleLowerCase('da-DK').includes(q)));
   mediaCount.textContent=matches.length+' af '+rows.length+' viste medier';
   gallery.replaceChildren(...matches.map(mediaTile));if(!matches.length)gallery.append(empty('Ingen medier matcher.'));
  }
  if(!detail){search.input.addEventListener('input',renderGallery);typeFilter.addEventListener('change',renderGallery);}renderGallery();
  let upload=null;
  if(detail&&canWrite(h)){
   const file=field('Vælg JPEG, PNG, WebP eller PDF','file','',{accept:'image/jpeg,image/png,image/webp,application/pdf',required:true}),f=mediaFields();
   upload=card('Tilføj fil',el('p','subtle','Maks. 5 MiB. PDF kan hentes, men ikke bruges som forside. Filerne opbevares privat på serveren.'),form([file.node,...f.fields],async()=>{
    const chosen=file.input.files?.[0];if(!chosen||chosen.size>5*1024*1024||!['image/jpeg','image/png','image/webp','application/pdf'].includes(chosen.type)){notify('Vælg en understøttet fil på maks. 5 MiB.');return;}
    const bytes=new Uint8Array(await chosen.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
    await save('/recipes/'+detail+'/media','POST',{...f.read(),mime_type:chosen.type,base64:btoa(binary)});refresh();
   },'Upload fil'));
  }
  nodes=[heading(recipe?recipe.title+' · Medier':'Mediebibliotek',recipe?'Opskriftens private billeder og dokumenter.':'Familiens madfotografier og originale opskrifter · op til 200 poster.',detail?button('Tilbage til opskrift',()=>go('recipes',detail)):null),upload,detail?null:card('Udforsk arkivet',append(el('div','two'),search.node,append(el('label','','Medietype'),typeFilter)),mediaCount),gallery];
 }else if(next==='heritage'){
  const rows=await call('/people');if(!current())return;
  const hero=append(el('section','heritage-hero'),el('p','eyebrow','MAD · MINDER · MENNESKER'),el('h1','','Familiens madarv'),el('p','','Menneskene, fortællingerne og opskrifterne, vi tager med os videre.'),append(el('div','row'),button('Originaler og billeder',()=>go('media'),'primary'),button('Opskriftsbibliotek',()=>go('recipes'))));
  const people=rows.map(p=>append(el('article','heritage-person'),append(el('div','heritage-person-mark'),el('span','',String(p.name||'?').trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase())),append(el('div','stack'),el('p','eyebrow',p.relation||'FAMILIENS MADARV'),el('h2','',p.name),p.birth_year||p.death_year?el('p','subtle',[p.birth_year,p.death_year].filter(Boolean).join(' – ')):null,p.bio?el('p','copy',p.bio):null,el('span','pill',p.recipe_count+' opskrifter'))));
  nodes=[hero,append(el('section','editorial-section'),el('h2','','Menneskerne bag opskrifterne'),rows.length?append(el('div','heritage-grid'),...people):empty('Ingen personer registreret.')),append(el('section','editorial-section'),el('h2','','Bevar familiens originaler'),el('p','muted','Håndskrevne opskrifter, historiske fotografier og dokumenter findes i det private mediebibliotek.'),button('Åbn mediebibliotek',()=>go('media'),'secondary'))];
 }else if(next==='smartscan'){
  if(!canWrite(h))throw new ApiError(403,'forbidden');const locations=await call('/pantry/locations');
  nodes=[heading('SmartScan','Aflæs og godkend kvitteringer.'),receiptEditor(locations,{today:localToday(),scan:input=>call('/smartscan/scan','POST',input),save:async input=>{await call('/smartscan/approve','POST',input);if(current()){editorDirty=false;notify('Kvittering gemt');go('economy');}},cancel:()=>go('economy'),onDirty:v=>{if(current())editorDirty=v;},onError:e=>welcome(message(e),true)})];
 }else if(next==='economy'){
  const d=localToday(),from=d.slice(0,7)+'-01',[summary,docs]=await Promise.all([call('/spending?from='+from+'&to='+d),call('/documents?kind=receipt')]);
  if(!current())return;
  const period=new Intl.DateTimeFormat('da-DK',{month:'long',year:'numeric'}).format(new Date());
  const known=Number(summary.known_total_ore),stores=[...summary.stores].sort((a,b)=>b.total_ore-a.total_ore),max=Math.max(1,...stores.map(s=>Math.abs(s.total_ore)));
  const hero=append(el('section','economy-hero'),append(el('div','stack'),el('p','eyebrow','MADØKONOMI · '+period),el('h1','',currency(known)),el('p','','Kendt registreret forbrug denne måned'),el('p','subtle','Ikke et fuldstændigt budget eller en bankafstemning.')),canWrite(h)?button('SmartScan · Ny kvittering',()=>go('smartscan'),'secondary'):null);
  const stats=append(el('section','utility-summary'),...[[summary.receipt_count,'Kvitteringer i perioden'],[summary.missing_total_count,'Mangler beløb'],[summary.undated_receipt_count,'Uden dato']].map(([n,t])=>append(el('div','utility-stat'),el('span','eyebrow',t),el('strong','metric',n))));
  const storeRows=stores.map(r=>{const meter=el('progress','economy-bar');meter.max=max;meter.value=Math.abs(r.total_ore);meter.setAttribute('aria-label','Absolut beløb for '+r.store+' i forhold til største registrerede butiksbeløb');return append(el('div','economy-store'),append(el('div','row'),append(el('div','stack'),el('strong','',r.store),el('span','subtle',r.count+' kvitteringer')),el('strong','',currency(r.total_ore))),meter);});
  const archive=el('div','stack'),receiptDetail=el('section','card receipt-detail');receiptDetail.hidden=true;let receiptSequence=0;
  async function openReceipt(id){
   const ticket=++receiptSequence;receiptDetail.hidden=false;receiptDetail.replaceChildren(el('p','muted','Henter kvittering…'));
   try{
    const doc=await call('/documents/'+encodeURIComponent(id));if(!current()||ticket!==receiptSequence)return;
    const p=doc.payload??{},lines=Array.isArray(p.lines)?p.lines:[];
    const close=button('Luk kvittering',()=>{receiptSequence++;receiptDetail.hidden=true;receiptDetail.replaceChildren();});
    receiptDetail.replaceChildren(append(el('div','row'),el('h2','',p.store||'Ukendt butik'),close),el('p','subtle',p.date?fmtDate(p.date):'Dato ikke registreret'),el('strong','metric',p.total_ore==null?'Beløb ukendt':currency(p.total_ore)),list(lines,r=>item(r.name||'Linje',r.kind==='deposit'?'Pant':r.kind==='discount'?'Rabat':'',el('strong','',r.price_ore==null?'–':currency(r.price_ore))),'Ingen registrerede linjer.'));
   }catch(e){if(!current()||ticket!==receiptSequence)return;if(e.status===401)welcome(message(e),true);else receiptDetail.replaceChildren(el('p','error',message(e)),button('Luk',()=>{receiptSequence++;receiptDetail.hidden=true;receiptDetail.replaceChildren();}));}
  }
  archive.append(list(docs,r=>item('Kvittering',r.created_at,button('Åbn',()=>openReceipt(r.id),'linkbutton')),'Ingen kvitteringer.'));
  nodes=[hero,stats,card('Forbrug fordelt på butikker',el('p','subtle','Registrerede beløb i den viste måned. Søjler viser beløbets størrelse, også ved negative beløb.'),storeRows.length?append(el('div','stack'),...storeRows):empty('Ingen registrerede beløb.')),card('Kvitteringsarkiv',el('p','subtle','Arkivet er ikke begrænset til den viste måned.'),archive),receiptDetail];
 }else if(next==='assistant'){
  const q=field('Hvad har du lyst til at lave?','textarea','',{required:true,maxLength:2000,placeholder:'Fx en nem pastaret til aftensmad…'}),stock=el('input');stock.type='checkbox';
  const result=el('div','stack');result.setAttribute('aria-live','polite');
  const suggestions=append(el('div','row'),...['En hurtig hverdagsret','Pasta til aftensmad','Inspiration til weekenden'].map(text=>button(text,()=>{q.input.value=text;q.input.focus();})));
  const composer=form([q.node,append(el('label','editor-check'),stock,el('span','','Medtag køkkenlager'))],async()=>{
   result.replaceChildren(el('p','muted','Finder inspiration…'));
   try{const a=await call('/assistant','POST',{message:q.input.value,includePantry:stock.checked,externalConsent:false});if(current())result.replaceChildren(card('Forslag fra køkkenassistenten',el('p','copy',a.answer)),a.recipes.length?append(el('div','grid'),...a.recipes.map(r=>append(button('',()=>go('recipes',r.id),'recipe-card'),el('p','eyebrow','GEMT OPSKRIFT'),el('h3','',r.title),el('span','library-tile-link','Se opskrift →')))):empty('Ingen matchende opskrifter.'));}
   catch(e){if(current())result.replaceChildren();throw e;}
  },'Find opskrifter');
  nodes=[append(el('section','heritage-hero'),el('p','eyebrow','DIN DIGITALE KØKKENMAKKER'),el('h1','','Hvad skal vi lave?'),el('p','','Find inspiration blandt dine gemte opskrifter.')),append(el('section','card assistant-composer'),el('h2','','Start med en idé'),suggestions,composer,el('p','subtle','Lokal regelbaseret opskriftsmatching. Ingen data sendes til en AI-udbyder.')),result];
 }else if(next==='management'){
  const endpoint='/api/account/integrations/mambeno/admin';
  const first=await api(endpoint,'GET',undefined,signal);
  if(!current())return;
  root.classList.add('management-view');
   const labels={all:'Alle',pending:'Afventer',approved:'Godkendte',rejected:'Afviste',revoked:'Tilbagekaldte',expired:'Udløbne'};
   const results=el('div','stack'),casePanel=el('div','stack'),select=el('select');let page=1,loading=false,caseSequence=0,reviewSubmitting=false;
   function denyAdmin(e){if(!current())return true;if(e?.status!==401&&e?.status!==403)return false;caseSequence++;casePanel.replaceChildren();results.replaceChildren();if(e.status===401)welcome(message(e),true);else{controller?.abort();seq++;root.replaceChildren(heading('Adgang afvist','Administratorrettigheden er ikke længere tilgængelig.',button('Tilbage til Min konto',()=>go('account'))));}return true;}
   for(const [value,label] of Object.entries(labels)){const opt=el('option','',label);opt.value=value;select.append(opt);}select.value='pending';
   function analyticsPanel(a){if(!a)return el('p','muted','Statistik ikke tilgængelig.');const events={request:'Ansøgninger',approve:'Godkendelser',renew:'Fornyelser',reject:'Afvisninger',revoke:'Tilbagekaldelser',withdraw:'Tilbagetrækninger'};return card('Medlemskabsaktivitet · 14 kalenderdage (UTC)',el('p','subtle','Lokale sagsbehandlingshændelser, ikke verificeret Mambeno-abonnement eller API-trafik.'),append(el('div','grid'),...Object.entries(a.events).map(([k,n])=>card(events[k]||k,el('strong','metric',String(n))))),item('Godkendelser der udløber inden 7 dage',String(a.attention.approvals_expiring_within_7_days)),item('Afventende i mindst 7 dage',String(a.attention.pending_at_least_7_days)),item('Automatisk verificerede abonnementer','Ikke tilsluttet'),item('API-kald, fejlrate og svartid','Ingen måling endnu'),append(el('details'),el('summary','','Daglig aktivitet (UTC)'),list(a.daily.slice().reverse(),d=>item(d.date,Object.entries(d.counts).map(([k,n])=>(events[k]||k)+': '+n).join(' · ')),'Ingen dage.')));}
   function renderAdmin(r){managementSummary(r);page=r.page;const previous=button('Forrige',()=>loadAdmin(page-1));previous.disabled=page<=1;results.replaceChildren(el('p','muted','Opdateret '+new Date(r.as_of).toLocaleString('da-DK')),list(r.items,e=>item((labels[e.state]||e.state)+' · revision '+e.revision,[e.actor,'Ændret '+new Date(e.changed_at).toLocaleString('da-DK'),...(e.valid_until?['Udløb '+new Date(e.valid_until).toLocaleString('da-DK')]:[])].join(' · '),button('Åbn sag',()=>openCase(e.actor))),'Ingen medlemskaber i denne visning.'),append(el('div','row'),previous,el('span','subtle','Side '+page),r.has_more&&page<1000?button('Næste',()=>loadAdmin(page+1)):null));}
   async function openCase(target){
    if(!current()||loading||reviewSubmitting)return;
    const sequence=++caseSequence,path=endpoint+'/cases/'+target;
    casePanel.replaceChildren(el('p','muted','Henter medlemskabssag…'));
    try{
     const r=await api(path,'GET',undefined,signal);
     if(!current()||sequence!==caseSequence)return;
     const labelsHistory={request:'Ansøgning modtaget',approve:'Godkendt',renew:'Fornyet',reject:'Afvist',revoke:'Tilbagekaldt',withdraw:'Trukket tilbage'};
     const children=[heading('Medlemskabssag',target),item('Status',labels[r.state]||r.state),item('Revision',String(r.revision)),item('API-adgang','Ikke aktiveret'),list(r.history,e=>item(labelsHistory[e.action]||'Statusændring',new Date(e.at).toLocaleString('da-DK')),'Ingen registreret historik.')];
     children.push(item('Kontrol hos Mambeno','Ikke tilsluttet'),item('Fornyelse',r.verification?.renewal_due?'Kan fornyes nu':'Ikke åben for fornyelse'));
     if(r.can_review){
      async function submitReview(payload){
       if(!current()||sequence!==caseSequence||reviewSubmitting||loading||!window.confirm('Registrér denne beslutning? Dette giver ikke adgang til Mambeno-kataloget.'))return;
       reviewSubmitting=true;
       try{
        await api(path,'POST',{...payload,revision:r.revision});
        if(current()&&sequence===caseSequence){casePanel.replaceChildren(el('p','muted','Opdaterer sag…'));notify('Medlemskabssag opdateret');reviewSubmitting=false;if(await loadAdmin(page,true)&&current()&&sequence===caseSequence)await openCase(target);}
       }catch(e){if(!denyAdmin(e))throw e;}finally{reviewSubmitting=false;}
      }
      if(r.state==='pending'){
       const until=field('Godkendelsen udløber (lokal dato og tid)','datetime-local','',{required:true}),evidence=field('Privat dokumentationsreference (UUID)','text','',{required:true,maxLength:36,autocomplete:'off'});
       const verified=el('input');verified.type='checkbox';verified.required=true;
       children.push(card('Manuel godkendelse',el('p','subtle','Kontrollér dokumentationen uden for Vores Kok. Angiv kun dens reference, ikke betalingsoplysninger eller adgangskoder. Maks. 30 dage.'),form([until.node,evidence.node,append(el('label','row'),verified,el('span','','Jeg har kontrolleret medlemskabet manuelt.'))],async()=>{if(!verified.checked)return;await submitReview({action:'approve',valid_until:new Date(until.input.value).toISOString(),evidence_ref:evidence.input.value.trim()});},'Godkend medlemskab'),form([],()=>submitReview({action:'reject'}),'Afvis ansøgning')));
      }
      if(r.verification?.renewal_due===true){
       const until=field('Ny udløbsdato (lokal dato og tid)','datetime-local','',{required:true}),evidence=field('Ny privat dokumentationsreference (UUID)','text','',{required:true,maxLength:36,autocomplete:'off'});
       const checked=el('input');checked.type='checkbox';checked.required=true;
       children.push(card('Forny manuel godkendelse',el('p','subtle','Kontrollér medlemskabet igen. Ny dato skal ligge efter den eksisterende og højst 30 dage frem. Referencen skal være forskellig fra den seneste. Ingen API-adgang aktiveres.'),form([until.node,evidence.node,append(el('label','row'),checked,el('span','','Jeg har kontrolleret medlemskabet på ny.'))],async()=>{if(!checked.checked)return;await submitReview({action:'renew',valid_until:new Date(until.input.value).toISOString(),evidence_ref:evidence.input.value.trim()});},'Forny godkendelse')));
      }
      if(['pending','approved','expired'].includes(r.state))children.push(form([],()=>submitReview({action:'revoke'}),'Tilbagekald medlemskab'));
     }else children.push(el('p','subtle','Skriveadgang er ikke aktiveret for denne sag. Egen sag kan ikke behandles i browseren.'));
     casePanel.replaceChildren(card('Sagsbehandling',...children,button('Luk sag',()=>{caseSequence++;casePanel.replaceChildren();})));
    }catch(e){if(denyAdmin(e))return;if(current()&&sequence===caseSequence)casePanel.replaceChildren(el('p','error',message(e)));}
   }
   async function loadAdmin(target,preserveCase=false){
    if(!current()||loading||reviewSubmitting||target<1||target>1000)return false;loading=true;select.disabled=true;if(!preserveCase){caseSequence++;casePanel.replaceChildren();}results.replaceChildren(el('p','muted','Opdaterer medlemsoversigt…'));
    try{const r=await api(endpoint+'?'+new URLSearchParams({state:select.value,page:String(target)}),'GET',undefined,signal);if(!current())return false;renderAdmin(r);return true;}
    catch(e){if(!denyAdmin(e)&&current()){caseSequence++;casePanel.replaceChildren();results.replaceChildren(el('p','error',message(e)));}return false;}
    finally{loading=false;select.disabled=false;}
   }
   const tab=managementTab(detail),summary=managementSummary(first);
   const titles={overview:'Overblik',members:'Medlemmer og sager',analytics:'Statistik',integrations:'Integrationer og sikkerhed'};
   const subtitles={overview:'Nøgletal og opmærksomhed',members:'Medlemskab og afgørelser',analytics:'Registreret aktivitet',integrations:'Status og begrænsninger'};
   const tabs=append(el('nav','management-tabs'),...managementTabs.map((t,i)=>{const b=append(button('',()=>go('management',t),'management-nav-item'),el('span','management-nav-number',String(i+1).padStart(2,'0')),append(el('span','management-nav-copy'),el('strong','',titles[t]),el('span','subtle',subtitles[t])));if(t===tab)b.setAttribute('aria-current','page');return b;}));tabs.setAttribute('aria-label','Management Center');
   const metric=(label,value)=>append(el('section','management-metric'),el('p','subtle',label),el('strong','metric',String(value)));
   const statusPanel=card('Mambeno · Integrationsstatus',item('Medlemskabsverificering','Manuel kontrol · ingen direkte forbindelse til abonnementssystemet'),item('Personlige API-nøgler','Udstedelse ikke aktiveret'),item('Personligt katalog og synkronisering','Driftsstatus kan ikke verificeres fra dette medlemskabsregister'),item('API-forbrug','Ingen måling endnu'),el('p','subtle','Master Key og øvrige hemmeligheder administreres lokalt. Ingen nøgler vises eller udstedes her.'));
   const banner=append(el('section','management-banner'),el('p','eyebrow','FUNKTION360 · ADMINISTRATION'),el('h2','','Mambeno Management Center'),el('p','muted','Personlige medlemskaber, sagsbehandling og driftsstatus. Lokalt udpeget administrator.'),el('span','pill','Manuelt medlemskabsregister'));
   let content;
   if(tab==='members'){
    renderAdmin(first);select.addEventListener('change',()=>{void loadAdmin(1);});
    content=append(el('div','stack'),card('Medlemmer og sager',el('p','subtle','Sagsbehandling kræver særskilt aktivering. Ingen API-nøgler udstedes.'),append(el('label','','Statusfilter'),select),button('Opdatér',()=>{void loadAdmin(1);}),results),casePanel);
   }else if(tab==='analytics'){content=analyticsPanel(first.analytics);}
   else if(tab==='integrations'){content=statusPanel;}
   else{
    content=append(el('div','stack'),append(el('div','management-metrics'),metric('Medlemskaber i alt',summary.total),metric('Afventer',summary.counts.pending),metric('Manuelt godkendte',summary.counts.approved),metric('Udløbne',summary.counts.expired)),card('Kræver opmærksomhed',item('Udløber inden 7 dage',summary.attention?String(summary.attention.expiring):'Ikke tilgængelig'),item('Afventer mindst 7 dage',summary.attention?String(summary.attention.waiting):'Ikke tilgængelig'),button('Åbn medlemskabssager',()=>go('management','members'),'primary')),statusPanel);
   }
   const adminTop=append(el('div','management-top'),append(el('div','stack'),el('span','eyebrow','FUNKTION360 / Vores Kok'),el('h1','','Management Center'),el('p','subtle','Opdateret '+new Date(first.as_of).toLocaleString('da-DK'))),append(el('div','row'),button('Tilbage til Min konto',()=>go('account')),button('Opdatér',refresh)));
   const administrativeNote=el('p','management-scope','Denne arbejdsflade administrerer det lokale medlemskabsregister. Den viser ikke samlet bruger-, husstands- eller serverdrift.');
   nodes=[adminTop,banner,append(el('div','management-shell'),append(el('aside','management-sidebar'),el('p','eyebrow','ADMINISTRATION'),tabs,administrativeNote),append(el('section','management-content'),el('h2','management-section-title',titles[tab]),content))];
 }else if(next==='account'){
  const [profile,sessions]=await Promise.all([api('/api/account','GET',undefined,signal),api('/api/account/sessions','GET',undefined,signal),loadShortcuts()]);
  if(!current())return;
  const integration=el('div','stack');
  try{
   const membership=await api('/api/account/integrations/mambeno','GET',undefined,signal);
   if(!current())return;
   const states={not_requested:'Ikke ansøgt',pending:'Afventer godkendelse',approved:'Manuelt godkendt',rejected:'Afvist',revoked:'Tilbagekaldt',expired:'Udløbet'};
   const canRequest=['not_requested','rejected','revoked','expired'].includes(membership.state);
   const check=el('input');check.type='checkbox';check.required=true;
   const requestForm=canRequest?form([append(el('label','row'),check,el('span','','Jeg har et aktivt betalt Mambeno-medlemskab.'))],async()=>{await api('/api/account/integrations/mambeno','POST',{revision:membership.revision,confirms_paid_membership:check.checked});if(current()){notify('Ansøgning sendt til manuel godkendelse');refresh();}},'Ansøg om adgang'):null;
   const historyLabels={request:'Ansøgning modtaget',approve:'Manuelt godkendt',renew:'Manuelt fornyet',reject:'Afvist',revoke:'Tilbagekaldt af administrator',withdraw:'Ansøgning trukket tilbage'};
   const withdrawal=membership.state==='pending'?form([el('p','subtle','Du kan trække en afventende ansøgning tilbage og senere ansøge igen.')],async()=>{if(!window.confirm('Træk din ansøgning tilbage?'))return;await api('/api/account/integrations/mambeno','DELETE',{revision:membership.revision});if(current()){notify('Ansøgning trukket tilbage');refresh();}},'Træk ansøgning tilbage'):null;
   const historyPanel=list(membership.history??[],e=>item(historyLabels[e.action]||'Statusændring',new Date(e.at).toLocaleString('da-DK')),'Ingen registreret historik.');
   const plan=membership.key_plan;
   integration.replaceChildren(item('Medlemskab',states[membership.state]||'Ukendt'),...(membership.valid_until?[item('Godkendelse udløber',new Date(membership.valid_until).toLocaleString('da-DK'))]:[]),item('API-adgang','Ikke aktiveret'),item('Automatisk medlemskabskontrol','Ikke tilsluttet'),...(membership.verification?.renewal_due?[el('p','warning','Din manuelle godkendelse udløber inden syv dage. Kontakt administratoren for fornyet kontrol.')]:[]),el('p','subtle','Din ansøgning er personlig. Manuel godkendelse er ikke automatisk abonnementskontrol og giver endnu ikke adgang til kataloget.'),...(requestForm?[requestForm]:[]),...(withdrawal?[withdrawal]:[]),item('Nøgleforberedelse',plan?.status==='awaiting_provisioning_prerequisites'?'Medlemskab godkendt · afventer teknisk aktivering':'Afventer medlemskabsgodkendelse'),...(plan?.latest_key_expiry?[item('Senest muligt nøgleudløb (planlagt)',new Date(plan.latest_key_expiry).toLocaleString('da-DK'))]:[]),el('h3','','Din ansøgningshistorik'),historyPanel);
  }catch(e){if(!current())return;if(e.status===401)throw e;integration.replaceChildren(el('p','muted','Medlemskabsregisteret er ikke tilgængeligt lige nu. Din øvrige konto fungerer stadig.'));}
  let operatorPanel=null;
  try{
   const report=await api('/api/account/integrations/mambeno/admin','GET',undefined,signal);
   if(!current())return;
   managementSummary(report);
   operatorPanel=card('Management Center',el('p','subtle','Medlemskaber, sager, statistik og integrationsstatus.'),button('Åbn Management Center',()=>go('management','overview'),'primary'));
  }catch(e){if(!current())return;if(e.status===401)throw e;}
  const name=field('Visningsnavn i Vores Kok','text',profile.display_name,{required:true,maxLength:80});
  const time=v=>new Date(v).toLocaleString('da-DK');
  async function revoke(selector){if(!window.confirm(selector==='others'?'Log ud af alle andre Vores Kok-sessioner?':'Tilbagekald denne Vores Kok-session?'))return;try{await api('/api/account/sessions/'+selector,'DELETE');if(current()){notify('Session tilbagekaldt');refresh();}}catch(e){if(current()){if(e.status===401)welcome(message(e),true);else notify(message(e));}}}
  const profileHero=append(el('section','account-hero'),el('span','account-avatar',String(profile.display_name||'?').trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase()),append(el('div','stack'),el('p','eyebrow','MIN KONTO · FUNKTION360 ID'),el('h1','',profile.display_name||'Min konto'),el('p','','Din personlige Vores Kok-profil.')),append(el('div','row'),button('Min husstand',()=>go('settings')),button('Mine kogebøger',()=>go('books'))));
  let draft=normalizeShortcuts(personalShortcuts),shortcutBusy=false;
  const shortcutRows=el('div','shortcut-rows'),shortcutChoices=el('select'),shortcutStatus=el('p','subtle');
  shortcutStatus.setAttribute('role','status');
  shortcutChoices.setAttribute('aria-label','Vælg funktion til genvej');
  const shortcutAdd=button('Tilføj',()=>{draft=addShortcut(draft,shortcutChoices.value);renderShortcuts();});
  const shortcutSave=button('Gem genveje',async()=>{
   if(!current()||shortcutBusy||!shortcutsAvailable)return;
   shortcutBusy=true;renderShortcuts();
   try{const saved=await api(shortcutsPath,'PUT',{shortcuts:[...draft],expected:[...personalShortcuts]});if(!current())return;personalShortcuts=normalizeShortcuts(saved.shortcuts);draft=[...personalShortcuts];notify('Genveje gemt på din konto');}
   catch(e){if(!current())return;if(e.status===401){welcome(message(e),true);return;}if(e.status===409){notify('Genveje er ændret på en anden enhed. Henter seneste valg.');refresh();return;}notify('Genvejene kunne ikke gemmes. Prøv igen.');}
   finally{shortcutBusy=false;if(current())renderShortcuts();}
  },'primary');
  const shortcutReset=button('Gendan standard',()=>{draft=[...defaultShortcuts];renderShortcuts();});
  const shortcutLabel=id=>pages.find(p=>p[0]===id)?.[2]??id;
  function renderShortcuts(focusId,focusAction){
   shortcutRows.replaceChildren(...draft.map((id,index)=>{
    const up=button('Op',()=>{draft=moveShortcut(draft,id,-1);renderShortcuts(id,'up');});
    const down=button('Ned',()=>{draft=moveShortcut(draft,id,1);renderShortcuts(id,'down');});
    const remove=button('Fjern',()=>{draft=removeShortcut(draft,id);renderShortcuts();shortcutAdd.disabled?shortcutSave.focus():shortcutChoices.focus();});
    for(const [b,action,label] of [[up,'up','Flyt op'],[down,'down','Flyt ned'],[remove,'remove','Fjern']]){b.dataset.shortcutAction=action;b.setAttribute('aria-label',label+': '+shortcutLabel(id));}
    up.disabled=shortcutBusy||!shortcutsAvailable||index===0;down.disabled=shortcutBusy||!shortcutsAvailable||index===draft.length-1;remove.disabled=shortcutBusy||!shortcutsAvailable;
    const row=append(el('div','shortcut-row'),append(el('div','shortcut-name'),navigationIcon(id),el('strong','',shortcutLabel(id))),append(el('div','shortcut-row-actions'),up,down,remove));row.dataset.shortcutId=id;return row;
   }));
   if(!draft.length)shortcutRows.append(empty('Ingen valgte genveje.'));
   const available=shortcutOptions.filter(id=>!draft.includes(id));
   const previous=shortcutChoices.value;
   shortcutChoices.replaceChildren(...available.map(id=>{const o=el('option','',shortcutLabel(id));o.value=id;return o;}));
   if(available.includes(previous))shortcutChoices.value=previous;
   shortcutChoices.disabled=shortcutAdd.disabled=shortcutBusy||!shortcutsAvailable||draft.length>=maxShortcuts||!available.length;
   shortcutReset.disabled=shortcutBusy||!shortcutsAvailable;
   shortcutSave.disabled=shortcutBusy||!shortcutsAvailable||JSON.stringify(draft)===JSON.stringify(personalShortcuts);
   shortcutStatus.textContent=!shortcutsAvailable?'Kontoindstillinger er utilgængelige. Prøv at genindlæse.':shortcutBusy?'Gemmer genveje…':draft.length+' af '+maxShortcuts+' genveje valgt'+(shortcutSave.disabled?' · Ingen ugemte ændringer':' · Ændringer ikke gemt');
   if(focusId){const row=Array.from(shortcutRows.children).find(n=>n.dataset.shortcutId===focusId);const controls=Array.from(row?.querySelectorAll('button')??[]);(controls.find(b=>b.dataset.shortcutAction===focusAction&&!b.disabled)??controls.find(b=>!b.disabled))?.focus();}
  }
  renderShortcuts();
  const shortcutPanel=card('Mine genveje',el('p','muted','Tilpas dit overblik med op til seks funktioner. Brug Op og Ned for at ændre rækkefølgen.'),shortcutRows,append(el('div','shortcut-add-row'),append(el('label','stack', 'Tilføj funktion'),shortcutChoices),shortcutAdd),shortcutStatus,append(el('div','row'),shortcutSave,shortcutReset,button('Se mit overblik',()=>go('home'))),el('p','subtle','Dine valg gemmes på din Vores Kok-konto og hentes igen på andre enheder ved åbning af Overblik eller Min konto. De ændrer ikke dine adgangsrettigheder.'));
  shortcutPanel.id='personal-shortcuts';shortcutPanel.tabIndex=-1;
  nodes=[profileHero,shortcutPanel,card('Profil',form([name.node],async()=>{await api('/api/account','PATCH',{display_name:name.input.value});if(current()){notify('Visningsnavn gemt');refresh();}},'Gem navn'),el('p','subtle','Ændringen gælder kun Vores Kok, ikke din centrale Funktion360 ID-profil.'),el('p','subtle',profile.household_count+' tilknyttede husstande · '+profile.linked_identities+' identitetskoblinger')),card('Integrationer · Mambeno',integration),operatorPanel,card('Aktive sessioner',list(sessions,s=>item(s.is_current?'Denne session':'Anden Vores Kok-session','Oprettet '+time(s.created_at)+' · Udløber '+time(s.expires_at),s.is_current?el('span','pill','Aktuel'):button('Tilbagekald',()=>revoke(s.selector))),'Ingen aktive sessioner.'),sessions.some(s=>!s.is_current)?button('Log ud af alle andre sessioner',()=>revoke('others')):null),card('Funktion360 ID',el('p','','Adgangskode, MFA og central identitet administreres i Funktion360 ID. Dette panel viser kun Vores Kok-sessioner og lokale profiloplysninger.'),el('p','subtle','Der vises ikke enhedstype eller seneste aktivitet, fordi disse oplysninger endnu ikke registreres.'))];
 }else if(next==='settings'){
  const members=await call('/members');
  const manager=['owner','admin'].includes(h.role);
  const invites=manager?await call('/invites'):[];
  let invitationPanel=null;
  if(manager){
   const role=el('select');for(const r of (h.role==='owner'?['member','viewer','admin']:['member','viewer'])){const o=el('option','',roleNames[r]);o.value=r;role.append(o);}
   const result=el('div','stack');
   const rows=el('div','list');
   function renderInvites(values){rows.replaceChildren(...values.map(i=>item(roleNames[i.role]||i.role,({pending:'Afventer',accepted:'Accepteret',expired:'Udløbet',revoked:'Tilbagekaldt'}[i.status]||i.status)+' · Udløb '+new Date(i.expires_at.replace(' ','T')+(i.expires_at.endsWith('Z')?'':'Z')).toLocaleString('da-DK'),i.status==='pending'&&(h.role==='owner'||i.role!=='admin')?button('Tilbagekald',async e=>{if(!confirm('Tilbagekald invitationen?'))return;const b=e.currentTarget;b.disabled=true;try{await save('/invites/'+i.id,'DELETE');if(current()){result.replaceChildren();renderInvites(await call('/invites'));}}catch(e){if(current())notify(message(e));}finally{b.disabled=false;}}):null)));if(!values.length)rows.append(empty('Ingen invitationer.'));}
   renderInvites(invites);
   invitationPanel=card('Invitér familie',el('p','muted','Lokale testlinks virker kun på MacBooken. Send ikke linket til andre enheder endnu.'),form([append(el('label','','Tildelt rolle'),role)],async()=>{const invite=await call('/invites','POST',{role:role.value});if(!current())return;const link=location.origin+'/join#invite='+invite.token;const fieldLink=field('Engangslink','text',link,{readOnly:true});result.replaceChildren(fieldLink.node,button('Kopiér link',async()=>{try{await navigator.clipboard.writeText(link);notify('Link kopieret');}catch{fieldLink.input.select();notify('Markér og kopiér linket manuelt');}}),el('p','subtle','Vises kun nu. Gyldigt i syv dage. Enhver med linket kan acceptere det én gang.'));renderInvites(await call('/invites'));},'Opret invitation'),result,rows);
  }
  const memberCards=members.map(m=>append(el('article','member-card'),el('span','member-avatar',String(m.display_name||'?').trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase()),append(el('div','stack'),el('strong','',m.display_name),el('span','pill',roleNames[m.role]||m.role))));
  nodes=[append(el('section','heritage-hero'),el('p','eyebrow','VORES FÆLLES KØKKEN'),el('h1','',h.name),el('p','',members.length+' registrerede medlemmer · Din rolle: '+(roleNames[h.role]||h.role))),card('Medlemmer',memberCards.length?append(el('div','grid member-grid'),...memberCards):empty('Ingen medlemmer.')),invitationPanel,card('Din adgang',el('p','',roleNames[h.role]||h.role),el('p','subtle','Funktion360 ID · Lokal pilot')),card('iOS-simulator',el('p','subtle','Kun til lokal udvikling. Opret en engangskode, og indsæt den i simulatoren inden to minutter.'),button('Opret parringskode',async e=>{const b=e.currentTarget;b.disabled=true;try{const result=await api('/api/mobile/pair','POST',{});if(!current())return;const code=field('Engangskode','text',result.code,{readOnly:true});b.parentElement.querySelector('.pair-code')?.remove();const area=append(el('div','pair-code'),code.node,el('p','subtle','Udløber efter 2 minutter. Del ikke koden.'));b.parentElement.append(area);setTimeout(()=>area.remove(),120000);}catch(e){if(current())notify(e.status===403?'Simulatorpiloten er ikke aktiveret.':message(e));}finally{b.disabled=false;}}))];
 }
 if(current()){root.replaceChildren(...nodes.filter(Boolean));root.classList.add('route-enter');if(next==='account'&&detail==='shortcuts')document.getElementById('personal-shortcuts')?.focus();}
 }catch(e){if(!current()||e.name==='AbortError')return;if(e.status===401){welcome(message(e),true);return;}if((e.status===403||e.status===404)&&['catalog-demo','catalog-cook','plan'].includes(next))demoMeals=[];root.replaceChildren(heading('Kunne ikke hente indhold',message(e),button('Prøv igen',refresh)));}
 finally{if(current())root.removeAttribute('aria-busy');}
}
async function boot(){
 personalShortcuts=[...defaultShortcuts];shortcutsAvailable=false;
 try{const rows=await api('/api/households');if(!Array.isArray(rows)||!rows.length){welcome('Din konto har endnu ingen tilknyttet husstand.');return;}demoMeals=[];personalMeals=[];personalWeekOffset=0;personalCollections=emptyPersonalCollections();libraryView=null;homes=rows;home=homes[0];$('house').replaceChildren(...homes.map(h=>{const o=el('option','',h.name);o.value=h.id;return o;}));$('role').textContent=roleNames[home.role]||home.role;$('welcome').hidden=true;$('layout').hidden=false;go('home');}
 catch(e){welcome(e.status===401?'Log ind for at åbne familiens køkken.':message(e),e.status===401);}
}
$('house').addEventListener('change',()=>{const h=homes.find(x=>x.id===$('house').value);if(h){if(!leaveEditor()){$('house').value=home.id;return;}demoMeals=[];personalMeals=[];personalWeekOffset=0;personalCollections=emptyPersonalCollections();libraryView=null;home=h;week=0;$('role').textContent=roleNames[h.role]||h.role;go('home');}});
$('retry').addEventListener('click',boot);
$('logout').addEventListener('click',async()=>{if(!leaveEditor())return;try{await api('/auth/logout','POST',{});welcome('Du er logget ud af Vores Kok.',true);}catch(e){notify(message(e));}});
void boot();
