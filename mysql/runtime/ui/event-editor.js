const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const append=(p,...nodes)=>{p.append(...nodes.filter(Boolean));return p;};
const button=(text,fn,cls='secondary')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const field=(label,value,type='text',attrs={})=>{const n=el(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;Object.assign(n,attrs);n.value=value??'';return {n,node:append(el('label','',label),n)};};
const int=f=>f.n.value===''?null:Number(f.n.value);
export function moneyOre(s){if(s.trim()==='')return null;const normalized=s.trim().replace(',','.');if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(normalized))throw Error('Angiv beløb med højst to decimaler.');const [a,b='']=normalized.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
const card=(title,...nodes)=>append(el('section','card'),el('h2','',title),...nodes);
export function eventEditor(event,recipes,{today,save,cancel,onDirty,onError}){
 const r=event??{},p=r.plan??{},form=el('form','stack recipe-editor'),error=el('p','error'),submit=el('button','primary',event?'Gem arrangement':'Opret arrangement');submit.type='submit';error.setAttribute('role','alert');
 const title=field('Arrangementets navn',r.title,'text',{required:true,maxLength:160}),date=field('Dato',r.event_date??today,'date',{required:true,min:'2000-01-01',max:'2100-12-31'}),time=field('Fælles serveringstid',r.serving_time??'18:00','time',{required:true}),count=field('Antal deltagere',r.guest_count??6,'number',{required:true,min:1,max:1000}),budget=field('Samlet budget · kr.',r.budget_ore==null?'':(r.budget_ore/100).toFixed(2),'text',{inputMode:'decimal'}),payment=field('Bidrag pr. deltager · kr.',r.contribution_ore==null?'':(r.contribution_ore/100).toFixed(2),'text',{inputMode:'decimal'}),guests=field('Gæstenavne · én pr. linje',(p.guests??[]).join('\n'),'textarea',{maxLength:10100}),notes=field('Noter, program og borddækning',p.notes,'textarea',{maxLength:4000});
 let menu=[],tasks=[],busy=false;
 const menuRoot=el('div','stack'),taskRoot=el('div','stack');
 function mark(){onDirty(true);}
 form.addEventListener('input',mark);form.addEventListener('change',mark);
 function menuRow(m={}){
  const select=el('select');const manual=el('option','','Manuel ret');manual.value='';select.append(manual);
  for(const rec of recipes){const o=el('option','',rec.title);o.value=rec.id;select.append(o);}
  if(m.recipe_id&&!recipes.some(x=>x.id===m.recipe_id)){const o=el('option','','Tidligere valgt: '+m.title);o.value=m.recipe_id;select.append(o);}select.value=m.recipe_id??'';
  const name=field('Rettens navn',m.title,'text',{required:true,maxLength:200}),course=field('Servering, fx forret',m.course,'text',{maxLength:80}),servings=field('Portioner',m.servings??count.n.value,'number',{min:1,max:1000}),minutes=field('Forventet tid · minutter',m.minutes,'number',{min:0,max:40320}),offset=field('Minutter før/efter fælles tid',m.offset??0,'number',{required:true,min:-720,max:720});
  select.addEventListener('change',()=>{const rec=recipes.find(x=>x.id===select.value);if(rec){name.n.value=rec.title;minutes.n.value=rec.total_minutes??'';}mark();});
  const bar=el('div','row'),node=append(el('div','editor-block'),bar,append(el('label','','Opskrift'),select),name.node,append(el('div','two'),course.node,servings.node,minutes.node,offset.node));
  return {node,bar,read:()=>({recipe_id:select.value||null,title:name.n.value,course:course.n.value||null,servings:int(servings),minutes:int(minutes),offset:int(offset)})};
 }
 function taskRow(t={}){const name=field('Opgave',t.title,'text',{required:true,maxLength:200}),due=field('Dato (valgfri)',t.date,'date',{min:'2000-01-01',max:'2100-12-31'}),done=el('input');done.type='checkbox';done.checked=Boolean(t.done);const bar=el('div','row');return {bar,node:append(el('div','editor-block'),bar,name.node,due.node,append(el('label','editor-check'),done,el('span','','Udført'))),read:()=>({title:name.n.value,date:due.n.value||null,done:done.checked})};}
 function draw(rows,root,kind){root.replaceChildren(...rows.map((entry,i)=>{entry.bar.replaceChildren(el('strong','',kind+' '+(i+1)),button('Fjern',()=>{if(confirm('Fjern denne linje?')){rows.splice(i,1);mark();draw(rows,root,kind);}}));return entry.node;}));if(!rows.length)root.append(el('p','empty','Ingen registreringer.'));}
 menu=(p.menu??[]).map(menuRow);tasks=(p.tasks??[]).map(taskRow);draw(menu,menuRoot,'Ret');draw(tasks,taskRoot,'Opgave');
 append(form,card('Selskab',title.node,append(el('div','two'),date.node,time.node,count.node,budget.node,payment.node),guests.node,el('p','subtle','Gæsteantal og navneliste er separate. Deltagerbidrag er et planlagt beløb, ikke registrering af betaling.')),card('Menu',menuRoot,button('+ Tilføj ret',()=>{if(menu.length>=8)return;menu.push(menuRow());mark();draw(menu,menuRoot,'Ret');}),el('p','subtle','Negativ forskydning = klar før fælles tid. Manuelle retter kan ikke startes i Cooking Center.')),card('Forberedelse',taskRoot,button('+ Tilføj opgave',()=>{if(tasks.length>=100)return;tasks.push(taskRow());mark();draw(tasks,taskRoot,'Opgave');})),card('Program og noter',notes.node),error,append(el('div','row editor-actions'),button('Annullér',cancel),submit));
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;error.textContent='';busy=true;let controls=[];
 try{const payload={title:title.n.value,event_date:date.n.value,serving_time:time.n.value,guest_count:int(count),budget_ore:moneyOre(budget.n.value),contribution_ore:moneyOre(payment.n.value),guests:guests.n.value.split('\n').map(s=>s.trim()).filter(Boolean),menu:menu.map(m=>m.read()),tasks:tasks.map(t=>t.read()),notes:notes.n.value,...(event?{version:event.version}:{})};if(new TextEncoder().encode(JSON.stringify(payload)).length>65536)throw Error('Arrangementet er for stort.');controls=Array.from(form.querySelectorAll('input,textarea,select,button')).map(n=>[n,n.disabled]);for(const [n] of controls)n.disabled=true;await save(payload);onDirty(false);}
 catch(e){if(e.status===401)onError(e);else error.textContent=e.status===409?'Arrangementet eller en valgt opskrift er ændret. Dit udkast er bevaret. Fjern eventuelt en arkiveret opskrift eller vælg manuel ret.':e.status?'Kontrollér oplysningerne.':e.message;}
 finally{busy=false;for(const [n,disabled] of controls)n.disabled=disabled;}});
 return form;
}
