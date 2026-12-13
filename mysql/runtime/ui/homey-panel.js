const labels={cooking_started:'Madlavning startet',timer_finished:'Timer færdig',cooking_finished:'Madlavning afsluttet',dinner_ready:'Maden er klar'};
export function homeyPanel({load,emit,events=Object.keys(labels),onError,alive=()=>true}){
 const section=document.createElement('section');section.className='card homey-connection';
 const title=document.createElement('h2');title.textContent='Forbindelse og køkkensignaler';
 const status=document.createElement('p');status.className='subtle';status.setAttribute('role','status');status.textContent='Kontrollerer Homey-konfiguration…';section.append(title,status);
 const actions=document.createElement('div');actions.className='homey-actions';section.append(actions);
 void (async()=>{try{
 const config=await load();if(!alive())return;
 if(!config.enabled){section.dataset.connection='unavailable';status.textContent=config.owner?'Homey er ikke konfigureret til denne husstand.':'Kun husstandens ejer kan sende Homey-hændelser.';return;}
 section.dataset.connection='configured';
 status.textContent='Manuelle signaler til godkendte Flows. Kun lys eller notifikationer; aldrig varmeapparater. Ingen automatisk styring.';
 for(const event of events){if(!config.events.includes(event)||!labels[event])continue;
 const b=document.createElement('button');b.type='button';b.className='secondary homey-signal';b.textContent=labels[event];
 b.addEventListener('click',async()=>{
  if(!alive()||!confirm('Send signalet "'+labels[event]+'" til Homey? Kontrollér at Flowet kun indeholder ufarlige handlinger.'))return;
  for(const x of actions.querySelectorAll('button'))x.disabled=true;
  try{const r=await emit({event,confirm:true});if(alive())status.textContent=r.accepted?'Homey har modtaget anmodningen. Flowets udførelse er ikke bekræftet.':'Ingen bekræftelse.';}
  catch(e){if(alive()){if(e.status===401)onError(e);else status.textContent=e.status===429?'Vent mindst fem sekunder mellem signaler.':'Levering ikke bekræftet. Kontrollér Homey før du forsøger igen.';}}
  finally{for(const x of actions.querySelectorAll('button'))x.disabled=false;}
 });actions.append(b);
 }
 }catch(e){if(alive()){if(e.status===401)onError(e);else status.textContent='Homey-status kunne ikke hentes.';}}})();
 return section;
}
