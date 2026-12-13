import {MAX_DISHES,servingTimeline,completion,localDateTimeValue,parseLocalDateTime} from './cook-workspace-state.js';
import {newTimer,tickTimer,toggleTimer,formatClock,timerSuggestions,MAX_SECONDS} from './cook-state.js';
const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const append=(p,...children)=>{p.append(...children.filter(Boolean));return p;};
const button=(text,action,cls='secondary')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',action);return b;};
const input=(label,type,value,attrs={})=>{const n=el('input');n.type=type;Object.assign(n,attrs);n.value=value??'';return {n,node:append(el('label','',label),n)};};
const card=(title,...nodes)=>append(el('section','card'),el('h2','',title),...nodes);
const time=t=>new Date(t).toLocaleString('da-DK',{weekday:'short',hour:'2-digit',minute:'2-digit'});
const amount=i=>{const f=x=>Number(x).toLocaleString('da-DK',{maximumFractionDigits:4});return [i.quantity==null?'':f(i.quantity)+(i.quantity_max!=null?'–'+f(i.quantity_max):''),i.unit||i.unit_code||''].filter(Boolean).join(' ')||'Efter behov';};
export function mountWorkspace(root,recipes,{load,scale,exit,onError,initial}){
 let disposed=false,dishes=[],timers=[],counter=0,selected=null,audio=null,busy=false;
 const shell=el('section','cooking-shell workspace-cooking'),announcement=el('p','cook-announcement'),summary=el('div','grid cook-workspace-summary'),timeline=el('div','stack cook-timeline'),tabs=el('div','row cook-dish-tabs'),detail=el('div','stack'),timerRows=el('div','cook-timer-grid');
 announcement.setAttribute('role','status');
 const serve=input('Fælles serveringstid','datetime-local',initial?.serve??localDateTimeValue(Date.now()+3600000),{required:true});
 const choice=el('select');for(const r of recipes){const o=el('option','',r.title);o.value=r.id;choice.append(o);}
 const add=button('Tilføj ret',async()=>{
  if(busy||disposed||dishes.length>=MAX_DISHES||!choice.value||dishes.some(d=>d.id===choice.value))return;
  busy=true;add.disabled=true;
  try{const r=await load(choice.value);if(disposed)return;dishes.push({id:r.id,title:r.title,recipe:r,minutes:r.total_minutes,offset:0,checked:new Set(),completed:new Set()});selected=r.id;draw();}
  catch(e){if(!disposed)onError(e);}finally{busy=false;if(!disposed)updateChoice();}
 },'primary');
 const sound=button('Aktivér timerlyd',async()=>{try{const A=window.AudioContext||window.webkitAudioContext;if(!A)throw Error();audio??=new A();await audio.resume();if(disposed){await audio.close();return;}sound.disabled=true;sound.textContent='Timerlyd aktiveret';}catch{announcement.textContent='Timerlyd kunne ikke aktiveres.';}});
 const mins=input('Minutter','number',5,{min:1,max:MAX_SECONDS/60,required:true}),label=input('Navn','text','',{maxLength:80});
 const custom=append(el('form','inline'),label.node,mins.node);const submit=el('button','primary','Start timer');submit.type='submit';custom.append(submit);
 custom.addEventListener('submit',e=>{e.preventDefault();start(Number(mins.n.value)*60,label.n.value.trim()||'Køkkentimer');});
 const leave=()=>{if((dishes.length||timers.length)&&!confirm('Afslut arbejdsstationen? Plan, afkrydsninger og timere gemmes ikke.'))return;exit();};
 append(shell,append(el('div','cook-header'),button('Tilbage',leave),append(el('div','cook-title'),el('p','eyebrow','COOKING CENTER · FLERE RETTER'),el('h1','','Køkkenets arbejdsstation'))),
 card('Planlæg servering',el('p','subtle','Op til otte forskellige opskrifter. Tider er vejledende; retterne kan konkurrere om plads i ovn, komfur og køkken.'),serve.node,append(el('div','inline'),append(el('label','','Tilføj en opskrift'),choice),add)),summary,card('Serveringsplan',timeline),card('Mise en place og tilberedning',tabs,detail),card('Fælles køkkentimere',sound,timerRows,custom,el('p','subtle','Lyd i baggrunden er ikke garanteret.')),announcement,el('p','subtle','Midlertidig arbejdsstation. Ingen automatisk lagerændring eller historik.'));
 root.replaceChildren(shell);
 function updateChoice(){for(const o of choice.options)o.disabled=dishes.some(d=>d.id===o.value);const next=[...choice.options].find(o=>!o.disabled);if(!choice.value||dishes.some(d=>d.id===choice.value))choice.value=next?.value??'';add.disabled=busy||!next||dishes.length>=MAX_DISHES;}
 function drawSummary(){const c=completion(dishes);summary.replaceChildren(...[['Retter',dishes.length],['Klargjort',c.prepared+'/'+c.ingredients],['Trin færdige',c.completed+'/'+c.steps],['Aktive timere',timers.filter(t=>!t.done).length]].map(([k,v])=>append(el('section','card'),el('p','subtle',k),el('strong','metric',v))));}
 function drawTimeline(){
  const target=parseLocalDateTime(serve.n.value);if(target===null){timeline.replaceChildren(el('p','error','Angiv en gyldig serveringstid.'));return;}
  if(!dishes.length){timeline.replaceChildren(el('p','empty','Tilføj retter for at beregne starttidspunkter.'));return;}
  timeline.replaceChildren(...servingTimeline(dishes,target).map(p=>append(el('div','timeline-dish'),el('strong','',p.title),el('span','',p.startAt===null?'Start: ukendt (angiv tid)':'Start '+time(p.startAt)),el('span','pill','Klar '+time(p.readyAt)),p.startAt!==null&&p.startAt<Date.now()?el('span','warning','Planlagt start er passeret'):null)));
 }
 serve.n.addEventListener('change',drawTimeline);
 function drawDetail(){
  const d=dishes.find(x=>x.id===selected);
  tabs.replaceChildren(...dishes.map(x=>{const b=button(x.title,()=>{selected=x.id;drawDetail();},x.id===selected?'primary':'secondary');b.setAttribute('aria-pressed',String(x.id===selected));return b;}));
  if(!d){detail.replaceChildren(el('p','empty','Vælg en ret.'));return;}
  const duration=input('Samlet tid · minutter','number',d.minutes,{min:0,max:40320}),offset=input('Klar før/efter fælles tid · minutter','number',d.offset,{min:-720,max:720,required:true});
  const update=()=>{if(!duration.n.checkValidity()||!offset.n.checkValidity()||!Number.isInteger(Number(offset.n.value))||duration.n.value!==''&&!Number.isInteger(Number(duration.n.value)))return;d.minutes=duration.n.value===''?null:Number(duration.n.value);d.offset=Number(offset.n.value);drawTimeline();};
  duration.n.addEventListener('change',update);offset.n.addEventListener('change',update);
  const portions=input('Portioner','number',d.recipe.scaled_servings??d.recipe.servings,{min:1,max:1000,required:true});
  const change=button('Beregn portioner',async()=>{
   if(!portions.n.checkValidity()||!Number.isInteger(Number(portions.n.value)))return;
   if(d.checked.size&&!confirm('Portionsændring nulstiller ingrediensafkrydsninger. Fortsæt?'))return;
   change.disabled=true;
   try{const r=await scale(d.id,Number(portions.n.value));if(disposed||!dishes.includes(d))return;if(r.id!==d.id||r.version!==d.recipe.version){announcement.textContent='Opskriften er ændret. Fjern og tilføj retten igen.';return;}d.recipe=r;d.checked.clear();if(selected===d.id)drawDetail();drawSummary();}
   catch(e){if(!disposed)onError(e);}finally{change.disabled=false;}
  });
  const remove=button('Fjern ret',()=>{if(!confirm('Fjern retten og dens afkrydsninger? Retter i biblioteket slettes ikke. Startede timere fortsætter.'))return;dishes=dishes.filter(x=>x!==d);selected=dishes[0]?.id??null;draw();});
  const ingredients=el('div','list');
  let group=null;
  for(const i of d.recipe.ingredients){if(i.section&&i.section!==group)ingredients.append(el('h3','cook-section',i.section));group=i.section;const box=el('input');box.type='checkbox';box.checked=d.checked.has(i.id);const row=append(el('label','cook-ingredient'+(box.checked?' done':'')),box,append(el('span','cook-ingredient-text'),el('strong','',amount(i)),el('span','',i.name+(i.preparation?', '+i.preparation:'')+(i.is_optional?' (valgfri)':''))));box.addEventListener('change',()=>{if(box.checked)d.checked.add(i.id);else d.checked.delete(i.id);row.classList.toggle('done',box.checked);drawSummary();});ingredients.append(row);}
  const steps=el('div','stack');
  for(const [index,s] of d.recipe.steps.entries()){
   const box=el('input');box.type='checkbox';box.checked=d.completed.has(s.id);const row=append(el('div','editor-block'),append(el('label','editor-check'),box,el('span','','Trin '+(index+1)+(s.section?' · '+s.section:''))),el('p','copy',s.body),append(el('div','row'),...timerSuggestions(s).map(seconds=>button('Start '+formatClock(seconds),()=>start(seconds,d.title+' · Trin '+(index+1))))));
   box.addEventListener('change',()=>{if(box.checked)d.completed.add(s.id);else d.completed.delete(s.id);row.classList.toggle('workspace-step-done',box.checked);drawSummary();});row.classList.toggle('workspace-step-done',box.checked);steps.append(row);
  }
  detail.replaceChildren(append(el('div','row'),el('h2','',d.title),remove),append(el('div','two'),duration.node,offset.node),el('p','subtle','Negativ forskydning = klar før fælles tid. Positiv = klar efter.'),d.recipe.servings==null?el('p','subtle','Opskriften mangler grundportioner.'):append(el('div','inline'),portions.node,change),append(el('div','detail'),card('Ingredienser',ingredients,d.recipe.ingredients.length?null:el('p','empty','Ingen ingredienser.')),card('Tilberedning',steps,d.recipe.steps.length?null:el('p','empty','Ingen trin.'))));
 }
 function beep(){if(!audio||audio.state!=='running')return;try{const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=880;o.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(.15,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.4);o.start();o.stop(audio.currentTime+.45);}catch{}}
 function tick(){if(disposed)return;let changed=false;timers=timers.map(t=>{const next=tickTimer(t,Date.now());if(next.done&&!t.done){changed=true;announcement.textContent='Timer færdig: '+next.label;}return next;});if(changed){beep();drawSummary();}
  for(const t of timers){const row=timerRows.querySelector('[data-timer="'+t.id+'"]');if(!row)continue;row.querySelector('output').textContent=formatClock(t.remaining);row.querySelector('.timer-state').textContent=t.done?'Færdig':t.endsAt===null?'Pauset':'Kører';const toggle=row.querySelector('.timer-toggle');toggle.disabled=t.done;toggle.textContent=t.endsAt===null?'Fortsæt':'Pause';row.classList.toggle('timer-done',t.done);}
 }
 function drawTimers(){timerRows.replaceChildren(...timers.map(t=>{const row=el('div','timer-card');row.dataset.timer=t.id;return append(row,el('strong','',t.label),el('output','timer-clock',formatClock(t.remaining)),el('span','subtle timer-state'),append(el('div','row'),button('Pause',()=>{timers=timers.map(x=>x.id===t.id?toggleTimer(x,Date.now()):x);tick();},'secondary timer-toggle'),button('Fjern',()=>{timers=timers.filter(x=>x.id!==t.id);drawTimers();drawSummary();})));}));if(!timers.length)timerRows.append(el('p','empty','Ingen timere.'));tick();}
 function start(seconds,name){if(timers.length>=20){announcement.textContent='Maksimalt 20 timere. Fjern en timer først.';return;}try{timers.push(newTimer('w'+(++counter),name,seconds,Date.now()));drawTimers();drawSummary();}catch{announcement.textContent='Angiv en gyldig timer.';}}
 function draw(){updateChoice();drawSummary();drawTimeline();drawDetail();}
 const unload=e=>{if(dishes.length||timers.length){e.preventDefault();e.returnValue='';}};
 const interval=setInterval(tick,250);window.addEventListener('focus',tick);window.addEventListener('beforeunload',unload);document.addEventListener('visibilitychange',tick);draw();drawTimers();
 if(initial){busy=true;updateChoice();void (async()=>{let skipped=0;try{
  for(const item of initial.menu.filter(m=>m.recipe_id).slice(0,MAX_DISHES)){
   if(disposed)return;
   try{let r=await load(item.recipe_id);if(disposed)return;if(item.servings!==null&&r.servings!==null&&item.servings!==r.servings){const scaled=await scale(r.id,item.servings);if(scaled.version!==r.version||scaled.id!==r.id)throw Error('recipe_changed');r=scaled;}if(disposed)return;dishes.push({id:r.id,title:r.title,recipe:r,minutes:item.minutes??r.total_minutes,offset:item.offset,checked:new Set(),completed:new Set()});}catch(e){if(e.status===401){onError(e);return;}skipped++;}
  }
  if(!disposed){selected=dishes[0]?.id??null;draw();announcement.textContent=skipped?'Nogle opskrifter kunne ikke indlæses. Kontrollér menuen.':'Arrangementets opskrifter er indlæst. Kontrollér portionsmængder og tider.';}
 }finally{busy=false;if(!disposed)updateChoice();}})();}
 return ()=>{disposed=true;clearInterval(interval);window.removeEventListener('focus',tick);window.removeEventListener('beforeunload',unload);document.removeEventListener('visibilitychange',tick);if(audio)void audio.close().catch(()=>{});};
}
