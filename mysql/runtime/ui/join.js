// Secret stays in fragment until this module removes it; never put it in a query or storage.
const form=document.getElementById('join-form'),message=document.getElementById('message'),name=document.getElementById('display-name');
let token=/^#invite=([A-Za-z0-9_-]{43})$/.exec(location.hash)?.[1]??null;
history.replaceState(null,'','/join');
if(token){message.textContent='Du er inviteret til en husstand. Linket kan bruges én gang og udløber efter syv dage. Del det ikke med andre.';form.hidden=false;}
else message.textContent='Invitationen mangler, er udløbet eller kunne ikke accepteres. Åbn det oprindelige link igen, eller bed om en ny invitation.';
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!token)return;
 const b=form.querySelector('button');b.disabled=true;message.textContent='Forbinder til Funktion360 ID...';
 try{
  const res=await fetch('/auth/invite/start',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,display_name:name.value})});
  if(!res.ok)throw Error();const data=await res.json(),url=new URL(data.data.url);
  if(url.protocol!=='https:'||url.username||url.password)throw Error();
  token=null;name.value='';location.assign(url.href);
 }catch{message.textContent='Kunne ikke starte login. Prøv igen eller genåbn invitationen.';b.disabled=false;}
});
