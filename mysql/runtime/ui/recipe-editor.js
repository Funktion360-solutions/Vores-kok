const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const append=(p,...children)=>{p.append(...children.filter(Boolean));return p;};
const btn=(text,action,cls='secondary')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',action);return b;};
function field(label,value='',options={}){
 const {multiline=false,...attrs}=options;
 const input=el(multiline?'textarea':'input');Object.assign(input,attrs);input.value=value??'';
 return {input,node:append(el('label','',label),input)};
}
const val=f=>f.input.value.trim()||null;
const num=f=>val(f)===null?null:Number(val(f));
export function decimalInput(value){
 const s=String(value??'').trim().replace(',','.');
 if(!s)return null;
 if(!/^\d{1,8}(?:\.\d{1,4})?$/.test(s)||Number(s)<=0)throw Error('Angiv en positiv mængde med højst fire decimaler.');
 return s;
}
export function moveRow(rows,index,delta){
 const dest=index+delta;if(index<0||index>=rows.length||dest<0||dest>=rows.length)return rows.slice();
 const next=rows.slice();[next[index],next[dest]]=[next[dest],next[index]];return next;
}
export function mountRecipeEditor(recipe,{units,people,save,cancel,onError,onDirty}){
 const r=recipe??{},form=el('form','recipe-editor stack'),error=el('p','error'),saveButton=el('button','primary',recipe?'Gem ændringer':'Opret opskrift');
 error.setAttribute('role','alert');saveButton.type='submit';let busy=false,dirty=false;
 const mark=()=>{if(!dirty){dirty=true;onDirty(true);}};
 form.addEventListener('input',mark);form.addEventListener('change',mark);
 const section=(title,...nodes)=>append(el('section','card'),el('h2','',title),...nodes);
 const title=field('Opskriftens navn',r.title,{required:true,maxLength:200}),description=field('Beskrivelse',r.description,{multiline:true,maxLength:12000}),cuisine=field('Køkken / madkultur',r.cuisine,{maxLength:80}),category=field('Kategori',r.category_name,{maxLength:100}),tags=field('Emneord (adskilt med komma)',(r.tags??[]).map(t=>t.name).join(', '),{maxLength:1850});
 const portions=field('Portioner / antal',r.servings??(recipe?'':4),{type:'number',min:1,max:1000}),yieldUnit=field('Udbytteenhed (fx portioner, brød)',r.yield_unit,{maxLength:40}),prep=field('Forberedelse · minutter',r.prep_minutes,{type:'number',min:0,max:20160}),cook=field('Tilberedning · minutter',r.cook_minutes,{type:'number',min:0,max:20160});
 const difficulty=el('select');for(const [k,v] of [['','Ikke angivet'],['easy','Let'],['medium','Middel'],['hard','Svær']]){const o=el('option','',v);o.value=k;difficulty.append(o);}difficulty.value=r.difficulty??'';
 const person=el('select');for(const [k,v] of [['','Ingen tilknytning'],...people.map(p=>[p.id,p.name])]){const o=el('option','',v);o.value=k;person.append(o);}if(r.origin_person_id&&!people.some(p=>p.id===r.origin_person_id)){const o=el('option','','Eksisterende person');o.value=r.origin_person_id;person.append(o);}person.value=r.origin_person_id??'';
 const origin=field('Opskriftens oprindelse',r.origin_text,{maxLength:300}),year=field('Årstal',r.origin_year,{type:'number',min:1500,max:2200}),approx=el('input');approx.type='checkbox';approx.checked=r.origin_year_approx==null||Boolean(r.origin_year_approx);
 const notes=field('Fælles opskriftsnoter',r.notes,{multiline:true,maxLength:20000});
 const ingList=el('div','stack'),stepList=el('div','stack');
 let ingredients=[],steps=[];
 function check(label,value){const input=el('input');input.type='checkbox';input.checked=value;return {input,node:append(el('label','editor-check'),input,el('span','',label))};}
 function ingredient(i={}){
  const name=field('Ingrediens',i.name,{required:true,maxLength:200}),group=field('Gruppe, fx sauce',i.section,{maxLength:120}),q=field('Mængde',i.quantity,{inputMode:'decimal'}),max=field('Maks. mængde (valgfri)',i.quantity_max,{inputMode:'decimal'}),unit=field('Enhedstekst',i.unit,{maxLength:40}),prep=field('Forberedelse, fx finthakket',i.preparation,{maxLength:200}),original=field('Original formulering',i.original_text,{maxLength:500}),optional=check('Valgfri',Boolean(i.is_optional)),scalable=check('Skalér med portioner',i.is_scalable==null||Boolean(i.is_scalable));
  const select=el('select');for(const code of ['',...units]){const o=el('option','',code||'Ingen standardenhed');o.value=code;select.append(o);}select.value=i.unit_code??'';
  const controls=el('div','row'),node=append(el('div','editor-block'),controls,append(el('div','two'),name.node,group.node,q.node,max.node,append(el('label','','Standardenhed'),select),unit.node),prep.node,original.node,append(el('div','inline'),optional.node,scalable.node));
  return {node,controls,read(){const a=decimalInput(q.input.value),b=decimalInput(max.input.value);if(b!==null&&(a===null||Number(b)<Number(a)))throw Error('Maksimal mængde skal mindst være den almindelige mængde.');return {name:val(name),section:val(group),quantity:a,quantity_max:b,unit:val(unit),unit_code:select.value||null,preparation:val(prep),original_text:val(original),is_optional:optional.input.checked,is_scalable:scalable.input.checked};}};
 }
 function step(s={}){
  const group=field('Gruppe',s.section,{maxLength:120}),body=field('Tilberedningsinstruktion',s.body,{multiline:true,required:true,maxLength:5000}),timer=field('Timer · sekunder',s.timer_seconds,{type:'number',min:1,max:172800}),controls=el('div','row');
  return {node:append(el('div','editor-block'),controls,group.node,body.node,timer.node),controls,read(){return {section:val(group),body:val(body),timer_seconds:num(timer)};}};
 }
 function draw(kind){
  const rows=kind==='ingredients'?ingredients:steps,list=kind==='ingredients'?ingList:stepList;
  list.replaceChildren(...rows.map((entry,i)=>{
   const up=btn('↑',()=>reorder(kind,i,-1)),down=btn('↓',()=>reorder(kind,i,1));up.disabled=i===0;down.disabled=i===rows.length-1;up.setAttribute('aria-label','Flyt op');down.setAttribute('aria-label','Flyt ned');
   entry.controls.replaceChildren(el('strong','',(kind==='ingredients'?'Ingrediens ':'Trin ')+(i+1)),append(el('div','row'),up,down,btn('Fjern',()=>{if(!confirm('Fjern denne linje?'))return;rows.splice(i,1);mark();draw(kind);})));return entry.node;
  }));if(!rows.length)list.append(el('p','empty','Ingen linjer endnu.'));
 }
 function reorder(kind,i,d){if(kind==='ingredients')ingredients=moveRow(ingredients,i,d);else steps=moveRow(steps,i,d);mark();draw(kind);}
 ingredients=(r.ingredients??[]).map(ingredient);steps=(r.steps??[]).map(step);draw('ingredients');draw('steps');
 const addIngredient=btn('+ Tilføj ingrediens',()=>{if(ingredients.length>=200)return;ingredients.push(ingredient());mark();draw('ingredients');});
 const addStep=btn('+ Tilføj trin',()=>{if(steps.length>=100)return;steps.push(step());mark();draw('steps');});
 append(form,section('Grundoplysninger',title.node,description.node,append(el('div','two'),cuisine.node,category.node,portions.node,yieldUnit.node,prep.node,cook.node,append(el('label','','Sværhedsgrad'),difficulty)),tags.node),
 section('Ingredienser',el('p','subtle','Mængder kan angives med komma eller punktum. Brug en standardenhed til portions- og indkøbsberegning.'),ingList,addIngredient),
 section('Fremgangsmåde',stepList,addStep),
 section('Madarv og noter',append(el('label','','Person'),person),origin.node,year.node,append(el('label','editor-check'),approx,el('span','','Omtrentligt årstal')),notes.node),
 error,append(el('div','row editor-actions'),btn('Annullér',cancel),saveButton));
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;error.textContent='';
  try{
   const payload={title:val(title),description:val(description),cuisine:val(cuisine),category_name:val(category),tag_names:tags.input.value.split(',').map(s=>s.trim()).filter(Boolean),servings:num(portions),yield_unit:val(yieldUnit),prep_minutes:num(prep),cook_minutes:num(cook),difficulty:difficulty.value||null,notes:val(notes),origin:{person_id:person.value||null,text:val(origin),year:num(year),approximate:approx.checked},ingredients:ingredients.map(i=>i.read()),steps:steps.map(s=>s.read()),...(recipe?{version:r.version}:{})};
   if(new TextEncoder().encode(JSON.stringify(payload)).length>65536)throw Error('Opskriften er for stor til én gemning.');
   busy=true;saveButton.disabled=true;const controls=Array.from(form.querySelectorAll('input,textarea,select,button')).map(node=>[node,node.disabled]);for(const [node] of controls)node.disabled=true;
   try{await save(payload);dirty=false;onDirty(false);}finally{for(const [node,disabled] of controls)node.disabled=disabled;}
  }catch(e){if(e.status===401){onError(e);return;}error.textContent=e.status===409?'Opskriften eller dens data er ændret. Dit udkast er bevaret; kopiér eventuelle ændringer før genindlæsning.':e.status?'Kunne ikke gemme. Kontrollér oplysningerne.':e.message||'Kunne ikke gemme.';}finally{busy=false;saveButton.disabled=false;}
 });
 return form;
}
