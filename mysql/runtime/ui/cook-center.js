import {timingOverview,timerProgress,finishedTimerMessage} from './cook-timing.js';
import {newTimer,tickTimer,toggleTimer,formatClock,moveStep,timerSuggestions,MAX_SECONDS} from './cook-state.js';
const el=(tag,cls='',value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const append=(p,...children)=>{p.append(...children.filter(Boolean));return p;};
const button=(text,fn,cls='secondary')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const amount=i=>{if(i.manual_review===true)return [i.original_amount,i.unit].filter(Boolean).join(' ')||'Ukendt mængde';const format=x=>Number(x).toLocaleString('da-DK',{maximumFractionDigits:4});const q=i.quantity==null?'':format(i.quantity)+(i.quantity_max!=null?'–'+format(i.quantity_max):'');return [q,i.unit||i.unit_code||''].filter(Boolean).join(' ')||'Efter behov';};
export function mountCooking(root,initial,{scale,exit,onError,contextLabel=null}){
 let recipe=initial,index=0,checked=new Set(),timers=[],counter=0,disposed=false,scaling=false,wake=null,wakePending=false,wakeWanted=false,audio=null;
 const shell=el('section','cooking-shell'),header=el('div','cook-header'),main=el('div','cook-main'),sidebar=el('aside','cook-ingredients'),stage=el('section','cook-stage'),timersPanel=el('section','cook-timers'),timerRows=el('div','cook-timer-grid'),progress=el('progress','cook-progress'),stepTitle=el('h2','cook-step-title'),status=el('p','subtle'),announcer=el('p','cook-announcement'),wakeInfo=el('p','subtle');
 announcer.setAttribute('role','status');announcer.setAttribute('aria-live','polite');progress.setAttribute('aria-label','Tilberedningsfremskridt');stepTitle.tabIndex=-1;
 const portion=el('input');portion.type='number';portion.min='1';portion.max='1000';portion.value=recipe.servings??'';portion.required=true;portion.setAttribute('aria-label','Antal portioner');
 const portionForm=el('form','inline cook-portions'),portionButton=el('button','secondary','Beregn');portionButton.type='submit';append(portionForm,append(el('label','','Portioner'),portion),portionButton);portionForm.hidden=recipe.servings==null;
 const leave=()=>{if(timers.some(t=>!t.done)&&!window.confirm('Afslut Cooking Center? Aktive og pausede timere fjernes.'))return;exit();};
 const wakeButton=button('Hold skærmen tændt',async()=>{wakeWanted=!wakeWanted;if(!wakeWanted){const lock=wake;wake=null;if(lock)await lock.release().catch(()=>{});updateWake();}else await acquireWake();});
 const soundButton=button('Aktivér timerlyd',async()=>{try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error();audio??=new Audio();await audio.resume();if(disposed){await audio.close().catch(()=>{});return;}soundButton.textContent='Timerlyd aktiveret';soundButton.disabled=true;}catch{announcer.textContent='Timerlyd er ikke tilgængelig. Brug den visuelle timer.';}});
 append(header,button('Tilbage til opskrift',leave),append(el('div','cook-title'),el('p','eyebrow',contextLabel||'COOKING CENTER'),el('h1','',recipe.title)),portionForm);
 append(main,sidebar,stage);append(timersPanel,append(el('div','row'),el('h2','','Mine timere'),soundButton),el('p','subtle','Timere virker i denne åbne køkkentilstand. Lyd i baggrunden er ikke garanteret.'),timerRows);
 const minutes=el('input');minutes.type='number';minutes.min='1';minutes.max=String(MAX_SECONDS/60);minutes.required=true;minutes.value='5';const label=el('input');label.maxLength=80;label.placeholder='Fx ovn';const custom=append(el('form','inline'),append(el('label','','Navn (valgfrit)'),label),append(el('label','','Minutter'),minutes));const customButton=el('button','primary','Start timer');customButton.type='submit';custom.append(customButton);timersPanel.append(custom);
 const estimates=timingOverview(recipe.timing);
 const timingPanel=estimates?append(el('section','card'),el('h2','','Forventet tidsforbrug'),append(el('div','grid'),...estimates.map(t=>append(el('div','stack'),el('p','subtle',t.label),el('strong','metric',t.minutes===null?'Ikke angivet':t.minutes+' min.')))),el('p','subtle','Tidsestimater fra opskriften. De starter ikke timere og omregnes ikke automatisk efter portioner.')):null;
 const progressPanel=append(el('section','cook-progress-panel'),append(el('div','row'),el('p','eyebrow','DIN TILBEREDNING'),status),progress);
 append(shell,header,timingPanel,progressPanel,main,timersPanel,append(el('div','cook-tools'),wakeButton,wakeInfo),announcer,el('p','subtle','Afkrydsninger og timere er midlertidige. Lageret ændres ikke automatisk.'));root.replaceChildren(shell);
 function updateWake(){wakeButton.textContent=wakeWanted?'Tillad skærmslukning':'Hold skærmen tændt';wakeInfo.textContent=wake&&!wake.released?'Skærmen holdes tændt.':wakeWanted?'Skærmlås er ikke aktiv; enheden kan gå i dvale.':'';}
 async function acquireWake(){
  if(disposed||!wakeWanted||wakePending||wake&&!wake.released)return;
  if(!navigator.wakeLock){wakeInfo.textContent='Skærmlås understøttes ikke i denne browser.';wakeWanted=false;return;}
  wakePending=true;try{const lock=await navigator.wakeLock.request('screen');if(disposed||!wakeWanted){await lock.release();return;}wake=lock;lock.addEventListener('release',()=>{if(wake===lock){wake=null;updateWake();}});}catch{wake=null;}finally{wakePending=false;if(!disposed)updateWake();}
 }
 function beep(){if(!audio||audio.state!=='running')return;try{for(let i=0;i<3;i++){const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.35;o.frequency.value=880;o.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(.15,t);g.gain.exponentialRampToValueAtTime(.001,t+.25);o.start(t);o.stop(t+.26);}}catch{}}
 function renderIngredients(){
  const count=el('p','subtle',checked.size+' af '+recipe.ingredients.length+' gjort klar'),ingredientProgress=el('progress','cook-progress ingredient-progress');ingredientProgress.max=Math.max(1,recipe.ingredients.length);ingredientProgress.value=checked.size;ingredientProgress.setAttribute('aria-label','Klargjorte ingredienser');
  const list=el('div','list');
  let section=null;
  for(const i of recipe.ingredients){
   if(i.section&&i.section!==section){list.append(el('h3','cook-section',i.section));}section=i.section;
   const box=el('input');box.type='checkbox';box.checked=checked.has(i.id);
   const name=el('span','',i.name+(i.preparation?', '+i.preparation:'')+(i.is_optional?' (valgfri)':'')+(i.manual_review===true?' · Original mængde – kontrollér manuelt':''));
   const row=append(el('label','cook-ingredient'+(box.checked?' done':'')),box,append(el('span','cook-ingredient-text'),el('strong','',amount(i)),name));
   box.addEventListener('change',()=>{if(box.checked)checked.add(i.id);else checked.delete(i.id);row.classList.toggle('done',box.checked);count.textContent=checked.size+' af '+recipe.ingredients.length+' gjort klar';ingredientProgress.value=checked.size;});list.append(row);
  }
  sidebar.replaceChildren(el('p','eyebrow','MISE EN PLACE'),el('h2','','Ingredienser'),count,ingredientProgress,list);if(!recipe.ingredients.length)sidebar.append(el('p','empty','Ingen ingredienser registreret.'));
 }
 function go(delta){index=moveStep(index,delta,recipe.steps.length);renderStep(true);}
 function renderStep(focus=false){
  const length=recipe.steps.length,done=index>=length,step=recipe.steps[index];
  progress.max=Math.max(1,length);progress.value=length?Math.min(length,index):0;
  status.textContent=length?(done?'Alle '+length+' trin gennemført':'Trin '+(index+1)+' af '+length):'Ingen trin registreret';
  stepTitle.textContent=done?(length?'Velbekomme!':'Ingen fremgangsmåde'):(step.section||'Trin '+(index+1));
  const controls=el('div','cook-step-nav');
  const prev=button('← Forrige',()=>go(-1));prev.disabled=index===0;
  const next=button(index===length-1?'Afslut tilberedning':'Næste →',()=>go(1),'primary');next.disabled=done;
  append(controls,prev,next);
  const suggestions=step?timerSuggestions(step):[];
  stage.replaceChildren(append(el('div','cook-step-heading'),el('span','cook-step-index',done?'✓':String(index+1).padStart(2,'0')),append(el('div','stack'),el('p','eyebrow',done?'TILBEREDNING AFSLUTTET':'TRIN FOR TRIN'),stepTitle)),el('p','cook-instruction',done?(length?'Alle trin er markeret som gennemført. Kontrollér eventuelle aktive timere.':'Tilføj fremgangsmåde i opskriften for at bruge trinvis madlavning.'):step.body),suggestions.length?append(el('div','cook-suggestions'),el('p','subtle','Foreslåede timere – kontrollér varigheden'),...suggestions.map(s=>button('Start '+formatClock(s),()=>start(s,'Trin '+(index+1)+' · '+formatClock(s)),'secondary'))):el('div'),controls);
  if(done&&length)stage.append(button('Start trinene forfra',()=>{index=0;renderStep(true);}));
  if(focus)stepTitle.focus();
 }
 function tick(){
  if(disposed)return;const completed=[],now=Date.now();
  timers=timers.map(t=>{const next=tickTimer(t,now);if(next.done&&!t.done)completed.push(next.label);return next;});
  if(completed.length){announcer.textContent=finishedTimerMessage(completed);beep();}
  for(const t of timers){const row=timerRows.querySelector('[data-timer="'+t.id+'"]');if(!row)continue;row.querySelector('output').textContent=formatClock(t.remaining);row.classList.toggle('timer-done',t.done);row.querySelector('.timer-state').textContent=t.done?'Færdig':t.endsAt===null?'Pauset':'Kører';const toggle=row.querySelector('.timer-toggle');toggle.disabled=t.done;toggle.textContent=t.done?'Færdig':t.endsAt===null?'Fortsæt':'Pause';const bar=row.querySelector('progress'),p=timerProgress(t);if(p){bar.max=p.max;bar.value=p.value;}row.querySelector('.timer-repeat').hidden=!t.done;}
 }
 function renderTimers(){
  timerRows.replaceChildren(...timers.map(t=>{const row=el('div','timer-card');row.dataset.timer=t.id;const toggle=button('Pause',()=>{timers=timers.map(x=>x.id===t.id?toggleTimer(x,Date.now()):x);tick();},'secondary timer-toggle');
   const out=el('output','timer-clock',formatClock(t.remaining));out.setAttribute('aria-label','Resterende tid for '+t.label);
   const bar=el('progress','cook-progress');bar.setAttribute('aria-label','Forløbet tid for '+t.label);const repeat=button('Gentag',()=>{timers=timers.map(x=>x.id===t.id&&x.done?newTimer(x.id,x.label,x.total,Date.now()):x);renderTimers();},'secondary timer-repeat');repeat.hidden=!t.done;
   return append(row,el('strong','',t.label),out,bar,el('span','subtle timer-state'),append(el('div','row'),toggle,repeat,button('Fjern',()=>{timers=timers.filter(x=>x.id!==t.id);renderTimers();})));}));
  if(!timers.length)timerRows.append(el('p','empty','Ingen timere endnu.'));tick();
 }
 function start(seconds,name){if(timers.length>=20){announcer.textContent='Maksimalt 20 timere. Fjern en timer først.';return;}try{timers.push(newTimer('t'+(++counter),name,seconds,Date.now()));renderTimers();}catch{announcer.textContent='Vælg en gyldig varighed.';}}
 custom.addEventListener('submit',e=>{e.preventDefault();start(Number(minutes.value)*60,label.value.trim()||'Køkkentimer');});
 portionForm.addEventListener('submit',async e=>{e.preventDefault();if(scaling)return;const target=Number(portion.value);if(!Number.isInteger(target)||target<1||target>1000)return;scaling=true;portionButton.disabled=true;
  try{const scaled=await scale(target);if(disposed)return;if(scaled.version!==initial.version||scaled.id!==initial.id){announcer.textContent='Opskriften er ændret. Afslut og åbn den igen.';return;}recipe=scaled;checked.clear();renderIngredients();announcer.textContent='Mængder beregnet til '+target+' portioner. Ingrediensafkrydsninger er nulstillet.';}catch(e){if(!disposed)onError(e);}finally{scaling=false;portionButton.disabled=false;}});
 function key(e){if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target instanceof HTMLElement&&(e.target.closest('input,textarea,select')||e.target.isContentEditable))return;if(e.key==='ArrowRight'&&index<recipe.steps.length){e.preventDefault();go(1);}else if(e.key==='ArrowLeft'){e.preventDefault();go(-1);}}
 const visibility=()=>{tick();if(document.visibilityState==='visible')void acquireWake();};
 const unload=e=>{if(timers.some(t=>!t.done)){e.preventDefault();e.returnValue='';}};
 const handle=setInterval(tick,250);
 window.addEventListener('keydown',key);window.addEventListener('focus',tick);window.addEventListener('beforeunload',unload);document.addEventListener('visibilitychange',visibility);
 renderIngredients();renderStep();renderTimers();updateWake();
 return ()=>{disposed=true;clearInterval(handle);window.removeEventListener('keydown',key);window.removeEventListener('focus',tick);window.removeEventListener('beforeunload',unload);document.removeEventListener('visibilitychange',visibility);if(wake)void wake.release().catch(()=>{});if(audio)void audio.close().catch(()=>{});};
}
