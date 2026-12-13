import test from 'node:test';
import assert from 'node:assert/strict';
import {localServer} from './local-http.ts';
import {LOCAL_ORIGIN} from './oidc-local.ts';

test('loopback HTTP: login binding, session-only actor, logout and forbidden origins',async()=>{
 const tx='T'.repeat(43),token='S'.repeat(43),actor='server-verified-actor';
 let consumed=false,revoked=false,onboarded=0;
 const server=localServer({
   mobilePilot:true,
   async recipeShopping(actor,h,r,action,input){return {actor,h,r,action};},
   async recipeCollectionState(actor,h,r){return {actor,h,r,favorite:false,collections:[]};},
   async recipeLibrary(actor,h,params){return {actor,h,q:params.get('q')};},
   async demoCatalog(actor,h,params,key){return {actor,h,q:params.get('q'),key};},
   async demoShopping(actor,h,input){return {actor,h,input};},
   async providerHistory(actor,h,method,input){return {actor,h,method,input};},
   async providerAdmin(actor,h,params){return {actor,h,scenario:params.get('scenario')};},
   async mambenoStatus(actor,h){return {actor,h,state:'verified_empty'};},
   async homey(actor,h,action,input){return {actor,h,action};},
   async planner(actor,h,action,input){return {actor,h,action};},
   async offers(actor,h,action,target,input){return {actor,h,action,target};},
   async events(actor,action,h,key,input){return {actor,action,h,key};},
   async media(actor,action,h,r,m,body){return {actor,action,h,r,m};},
   async mediaFile(){return {bytes:Buffer.from('%PDF-1.4\n%%EOF'),mime:'application/pdf'};},
   async onboard(identity,intent){assert.equal(identity.subject,'subject');assert.equal(intent.display_name,'Ny bruger');assert.match(intent.digest,/^[a-f0-9]{64}$/);onboarded++;return token;},
   async personalWorkspace(actor,token,method,input){return {actor,method,input,valid:token==='S'.repeat(43)};},
   async personalCatalog(actor,token,selector,params){return {actor,selector,q:params.get('q'),valid:token==='S'.repeat(43)};},
   async membershipReview(actor,token,method,target,input){return {actor,method,target,input};},
   async membershipAdmin(actor,token,params){return {actor,state:params.get('state'),valid:token==='S'.repeat(43)};},
   async membershipAccount(actor,token,method,input){return {actor,method,input,valid:token==='S'.repeat(43)};},
   async account(actor,token,action,input){return {actor,action,input,valid:token==='S'.repeat(43)};},
   provider:{async start(){return {binding:tx,url:'https://issuer.example.invalid/login'};},async finish(binding){assert.equal(binding,tx);if(consumed)throw new Error('replay');consumed=true;return {issuer:'https://issuer.example.invalid',subject:'subject'};}},
   async issue(){return token;},async resolve(value){return value===token&&!revoked?actor:null;},async revoke(value){if(value===token)revoked=true;},
   async assistant(actor,h,body){return {actor,h,body};},
   async recipeProvider(actor,action,h,target,q){return {actor,action,h,target,q};},
   async commerce(actor,action,h,target,item,body){return {actor,action,h,target,item,body};},
   async pantry(actor,action,h,target,body){return {actor,action,h,target,body};},
   async shopping(actor,action,h,l,i,body){return {actor,action,h,l,i,body};},
   async meal(actor,action,h,target,body){return {actor,action,h,target,body};},
   async cookbook(actor,action,h,c,r,body){return {actor,action,h,c,r,body};},
   async household(actor,action,h,target,body){return {actor,action,h,target,body};},
   async recipe(actor,method,h,r,body){return {actor,method,h,r,body};},
   async read(id,route,args){return {id,route,args};}
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(3100,'127.0.0.1',resolve);});
 const call=(path:string,init:RequestInit={})=>fetch(LOCAL_ORIGIN+path,{redirect:'manual',...init});
 try{
   const app=await call('/app');
   assert.equal(app.status,200);assert.match(app.headers.get('content-type')??'',/text\/html/);
   assert.match(app.headers.get('content-security-policy')??'',/script-src 'self'/);
   assert.match(await app.text(),/Log ind med Funktion360 ID/);
   const asset=await call('/assets/kitchen.js');assert.equal(asset.status,200);assert.match(await asset.text(),/\/api\/households/);
   assert.equal((await call('/assets/tokens.css')).status,200);
   const brand=await call('/assets/brand-mark.svg');assert.equal(brand.status,200);assert.match(brand.headers.get('content-type')??'',/image\/svg\+xml/);const brandSvg=await brand.text();assert.match(brandSvg,/viewBox="0 0 64 64"/);assert.match(brandSvg,/#56663F/);assert.doesNotMatch(brandSvg,/<script|<foreignObject|\shref=|\son\w+=/i);
   const shortcuts=await call('/assets/shortcut-state.js');assert.equal(shortcuts.status,200);assert.match(shortcuts.headers.get('content-type')??'',/javascript/);assert.match(await shortcuts.text(),/normalizeShortcuts/);
   const icons=await call('/assets/navigation-icons.js');assert.equal(icons.status,200);assert.match(icons.headers.get('content-type')??'',/javascript/);assert.match(await icons.text(),/navigationIcon/);
   assert.equal((await call('/assets/recipe-editor.js')).status,200);
   const personalCatalogAsset=await call('/assets/personal-catalog-state.js');assert.equal(personalCatalogAsset.status,200);assert.match(personalCatalogAsset.headers.get('content-type')??'',/javascript/);assert.match(await personalCatalogAsset.text(),/personalCatalogQuery/);
   for(const name of ['cook-center.js','cook-state.js','cook-workspace.js','cook-workspace-state.js']){
    const asset=await call('/assets/'+name);assert.equal(asset.status,200);assert.match(asset.headers.get('content-type')??'',/javascript/);
   }
   assert.equal((await call('/assets/../config.ts')).status,401);
   assert.equal((await call('/api/households')).status,401);
   assert.equal((await call('/auth/callback?code=x&state=y')).status,401);
   const start=await call('/auth/start');assert.equal(start.status,303);assert.match(start.headers.get('set-cookie')??'',/HttpOnly; SameSite=Lax/);
   const callback=await call('/auth/callback?code=x&state=y',{headers:{cookie:'vk_local_tx='+tx}});
   assert.equal(callback.status,303);assert.equal(callback.headers.get('location'),'/app');assert.match(callback.headers.get('set-cookie')??'',/vk_local_session=/);
   assert.equal((await call('/auth/callback?code=x&state=y',{headers:{cookie:'vk_local_tx='+tx}})).status,401);
   const headers={cookie:'vk_local_session='+token};
   assert.equal((await call('/api/account')).status,401);
   const account=await call('/api/account?actor=attacker',{headers});assert.equal(account.status,200);assert.equal((await account.json()).data.actor,actor);
   const shortcutPath='/api/account/shortcuts';
   assert.equal((await call(shortcutPath)).status,401);
   assert.equal((await call(shortcutPath+'?actor=forged',{headers})).status,400);
   const getShortcuts=await call(shortcutPath,{headers});assert.equal(getShortcuts.status,200);assert.equal(getShortcuts.headers.get('cache-control'),'no-store');assert.equal((await getShortcuts.json()).data.action,'shortcuts');
   const shortcutWrite={method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({shortcuts:['books'],expected:[]})};
   assert.equal((await call(shortcutPath,shortcutWrite)).status,403);
   const shortcutSaved=await call(shortcutPath,{...shortcutWrite,headers:{...shortcutWrite.headers,origin:LOCAL_ORIGIN}});assert.equal(shortcutSaved.status,200);assert.equal((await shortcutSaved.json()).data.action,'update-shortcuts');
   assert.equal((await call(shortcutPath,{method:'DELETE',headers})).status,405);
   const personalCatalogPath='/api/account/integrations/mambeno/catalog';
   assert.equal((await call(personalCatalogPath)).status,401);
   const pCatalog=await call(personalCatalogPath+'?q=demo',{headers});assert.equal(pCatalog.status,200);assert.equal(pCatalog.headers.get('cache-control'),'no-store');assert.deepEqual((await pCatalog.json()).data,{actor,q:'demo',valid:true});
   const pDetail=await call(personalCatalogPath+'/mambeno:1',{headers});assert.equal(pDetail.status,200);assert.equal((await pDetail.json()).data.selector,'mambeno:1');
   const pCategories=await call(personalCatalogPath+'/categories',{headers});assert.equal(pCategories.status,200);assert.equal((await pCategories.json()).data.selector,'categories');
   for(const suffix of ['?actor=forged','?household=forged','?q=a&q=b','/mambeno:1?q=x','/fixture:1','/categories?key=forged','/mambeno:1/import'])assert.equal((await call(personalCatalogPath+suffix,{headers})).status,400);
   assert.equal((await call(personalCatalogPath,{method:'POST',headers:{...headers,origin:LOCAL_ORIGIN}})).status,405);
   const workspace='/api/account/integrations/mambeno/workspace';
   assert.equal((await call(workspace)).status,401);
   assert.equal((await call(workspace+'?actor=forged',{headers})).status,400);
   const getWorkspace=await call(workspace,{headers});assert.equal(getWorkspace.status,200);assert.equal((await getWorkspace.json()).data.actor,actor);
   const workspacePut={method:'PUT',headers:{...headers,'content-type':'application/json'},body:'{"expected_version":0,"workspace":{"meals":[],"collections":{"favorites":[],"books":[]}}}'};
   assert.equal((await call(workspace,workspacePut)).status,403);
   const saveWorkspace=await call(workspace,{...workspacePut,headers:{...workspacePut.headers,origin:LOCAL_ORIGIN}});assert.equal(saveWorkspace.status,200);assert.equal((await saveWorkspace.json()).data.method,'PUT');
   assert.equal((await call(workspace,{method:'DELETE',headers})).status,405);
   const memberAdmin='/api/account/integrations/mambeno/admin';
   assert.equal((await call(memberAdmin)).status,401);
   const memberAdminResponse=await call(memberAdmin+'?state=pending',{headers});assert.equal(memberAdminResponse.status,200);assert.equal((await memberAdminResponse.json()).data.actor,actor);
   assert.equal((await call(memberAdmin,{method:'POST',headers:{...headers,origin:LOCAL_ORIGIN}})).status,405);
   const reviewPath=memberAdmin+'/cases/00000000-0000-4000-8000-000000000001';
   assert.equal((await call(reviewPath)).status,401);
   assert.equal((await call(reviewPath+'?actor=forged',{headers})).status,400);
   const reviewDetail=await call(reviewPath,{headers});assert.equal(reviewDetail.status,200);assert.equal((await reviewDetail.json()).data.actor,actor);
   const reviewPost={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"action":"reject","revision":1}'};
   assert.equal((await call(reviewPath,reviewPost)).status,403);
   const reviewSaved=await call(reviewPath,{...reviewPost,headers:{...reviewPost.headers,origin:LOCAL_ORIGIN}});assert.equal(reviewSaved.status,200);assert.equal((await reviewSaved.json()).data.input.action,'reject');
   assert.equal((await call(reviewPath,{method:'DELETE',headers})).status,405);
   const membership='/api/account/integrations/mambeno';
   assert.equal((await call(membership)).status,401);
   assert.equal((await call(membership+'?actor=attacker',{headers})).status,400);
   const ownMembership=await call(membership,{headers});assert.equal(ownMembership.status,200);assert.equal((await ownMembership.json()).data.actor,actor);
   const membershipPost={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"revision":0,"confirms_paid_membership":true}'};
   assert.equal((await call(membership,membershipPost)).status,403);
   const requested=await call(membership,{...membershipPost,headers:{...membershipPost.headers,origin:LOCAL_ORIGIN}});assert.equal(requested.status,200);assert.equal((await requested.json()).data.input.revision,0);
   assert.equal((await call(membership,{method:'PATCH',headers})).status,405);
   const withdrawal={method:'DELETE',headers:{...headers,'content-type':'application/json'},body:'{"revision":1}'};
   assert.equal((await call(membership,withdrawal)).status,403);
   const withdrawn=await call(membership,{...withdrawal,headers:{...withdrawal.headers,origin:LOCAL_ORIGIN}});assert.equal(withdrawn.status,200);assert.equal((await withdrawn.json()).data.method,'DELETE');
   assert.equal((await call(membership+'?actor=attacker',{...withdrawal,headers:{...withdrawal.headers,origin:LOCAL_ORIGIN}})).status,400);
   const rename={method:'PATCH',headers:{...headers,'content-type':'application/json'},body:'{"display_name":"Test"}'};
   assert.equal((await call('/api/account',rename)).status,403);
   assert.equal((await call('/api/account',{...rename,headers:{...rename.headers,origin:LOCAL_ORIGIN}})).status,200);
   assert.equal((await call('/api/account/sessions/others',{method:'DELETE',headers})).status,403);
   const revoke=await call('/api/account/sessions/others',{method:'DELETE',headers:{...headers,origin:LOCAL_ORIGIN}});assert.equal(revoke.status,200);assert.equal((await revoke.json()).data.action,'revoke-others');
   const homeyBase='/api/households/00000000-0000-4000-8000-000000000010/homey';
   assert.equal((await call(homeyBase)).status,401);
   assert.equal((await call(homeyBase,{headers})).status,200);
   assert.equal((await call(homeyBase+'/emit',{method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'})).status,403);
   assert.equal((await call(homeyBase+'/emit',{method:'POST',headers:{...headers,'content-type':'application/json',origin:LOCAL_ORIGIN},body:'{}'})).status,200);
   assert.equal((await call('/assets/homey-panel.js')).status,200);
   const plannerBase='/api/households/00000000-0000-4000-8000-000000000010/planner/propose';
   assert.equal((await call(plannerBase,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,401);
   assert.equal((await call(plannerBase,{method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'})).status,403);
   assert.equal((await call(plannerBase,{method:'POST',headers:{...headers,'content-type':'application/json',origin:LOCAL_ORIGIN},body:'{}'})).status,200);
   const offerBase='/api/households/00000000-0000-4000-8000-000000000010/offers';
   assert.equal((await call(offerBase+'?as_of=2026-12-11')).status,401);
   assert.equal((await call(offerBase+'?as_of=2026-12-11',{headers})).status,200);
   assert.equal((await call(offerBase,{method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'})).status,403);
   assert.equal((await call(offerBase,{method:'POST',headers:{...headers,'content-type':'application/json',origin:LOCAL_ORIGIN},body:'{}'})).status,201);
   // Retired integration must not remain callable even by an authenticated user.
   const retired='/api/households/00000000-0000-4000-8000-000000000010/akselsmad';
   assert.equal((await call(retired,{headers})).status,404);
   assert.equal((await call(retired+'/00000000-0000-4000-8000-000000000091/import',{method:'POST',headers:{...headers,'content-type':'application/json',origin:LOCAL_ORIGIN},body:'{}'})).status,405);
   const eventBase='/api/households/00000000-0000-4000-8000-000000000010/events';
   assert.equal((await call(eventBase)).status,401);assert.equal((await call(eventBase,{headers})).status,200);
   assert.equal((await call(eventBase,{method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'})).status,403);
   assert.equal((await call(eventBase,{method:'POST',headers:{...headers,'content-type':'application/json',origin:LOCAL_ORIGIN},body:'{}'})).status,201);
   const mediaBase='/api/households/00000000-0000-4000-8000-000000000010/recipes/00000000-0000-4000-8000-000000000091/media';
   assert.equal((await call(mediaBase)).status,401);
   assert.equal((await call(mediaBase,{headers})).status,200);
   assert.equal((await call(mediaBase,{method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'})).status,403);
   const mediaUpload=await call(mediaBase,{method:'POST',headers:{...headers,'content-type':'application/json',origin:LOCAL_ORIGIN},body:'{}'});assert.equal(mediaUpload.status,201);
   const download=await call(mediaBase+'/00000000-0000-4000-8000-000000000101/file',{headers});assert.equal(download.status,200);assert.match(download.headers.get('content-disposition')??'',/^attachment;/);assert.equal(download.headers.get('cache-control'),'no-store');
   const read=await call('/api/households?actor=attacker',{headers});assert.equal(read.status,200);assert.equal((await read.json()).data.id,actor);
   assert.equal((await call('/api/households',{headers:{...headers,origin:'https://foreign.invalid'}})).status,403);
   assert.equal((await call('/api/households/not-a-uuid/recipes',{headers})).status,400);
   const endpoint='/api/households/00000000-0000-4000-8000-000000000010/recipes';
   const history=await call(endpoint+'/00000000-0000-4000-8000-000000000091/versions',{headers});assert.equal(history.status,200);assert.equal((await history.json()).data.method,'VERSIONS');
   const request={method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({title:'Pasta'})};
   assert.equal((await call(endpoint,request)).status,403);
   const write=await call(endpoint,{...request,headers:{...request.headers,origin:LOCAL_ORIGIN}});
   assert.equal(write.status,201);assert.equal((await write.json()).data.actor,actor);
   const inviteEndpoint='/api/households/00000000-0000-4000-8000-000000000010/invites';
   assert.equal((await call(inviteEndpoint,{method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"role":"viewer"}'})).status,403);
   const inviteResponse=await call(inviteEndpoint,{method:'POST',headers:{...headers,origin:LOCAL_ORIGIN,'content-type':'application/json'},body:'{"role":"viewer"}'});
   assert.equal(inviteResponse.status,201);assert.equal((await inviteResponse.json()).data.action,'invite-create');
   const bookEndpoint='/api/households/00000000-0000-4000-8000-000000000010/collections';
   const bookReq={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"name":"Pasta"}'};
   assert.equal((await call(bookEndpoint,bookReq)).status,403);
   const bookRes=await call(bookEndpoint,{...bookReq,headers:{...bookReq.headers,origin:LOCAL_ORIGIN}});
   assert.equal(bookRes.status,201);assert.equal((await bookRes.json()).data.action,'create');
   const mealEndpoint='/api/households/00000000-0000-4000-8000-000000000010/meal-plan';
   const mealReq={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"plan_date":"2026-12-14","title":"Pasta"}'};
   assert.equal((await call(mealEndpoint,mealReq)).status,403);
   const mealRes=await call(mealEndpoint,{...mealReq,headers:{...mealReq.headers,origin:LOCAL_ORIGIN}});
   assert.equal(mealRes.status,201);assert.equal((await mealRes.json()).data.action,'create');
   const shoppingEndpoint='/api/households/00000000-0000-4000-8000-000000000010/shopping-lists';
   const shoppingReq={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"name":"Ugens indkøb"}'};
   assert.equal((await call(shoppingEndpoint,shoppingReq)).status,403);
   const shoppingRes=await call(shoppingEndpoint,{...shoppingReq,headers:{...shoppingReq.headers,origin:LOCAL_ORIGIN}});
   assert.equal(shoppingRes.status,201);assert.equal((await shoppingRes.json()).data.action,'create-list');
   const pantryEndpoint='/api/households/00000000-0000-4000-8000-000000000010/pantry/locations';
   const pantryReq={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"name":"Fryser"}'};
   assert.equal((await call(pantryEndpoint,pantryReq)).status,403);
   const pantryRes=await call(pantryEndpoint,{...pantryReq,headers:{...pantryReq.headers,origin:LOCAL_ORIGIN}});
   assert.equal(pantryRes.status,201);assert.equal((await pantryRes.json()).data.action,'location-save');
   const documentEndpoint='/api/households/00000000-0000-4000-8000-000000000010/documents';
   const docReq={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'};
   assert.equal((await call(documentEndpoint,docReq)).status,403);
   const docRes=await call(documentEndpoint,{...docReq,headers:{...docReq.headers,origin:LOCAL_ORIGIN}});
   assert.equal(docRes.status,201);assert.equal((await docRes.json()).data.action,'save-document');
   const mergeEndpoint=shoppingEndpoint+'/00000000-0000-4000-8000-000000000083/merge';
   assert.equal((await call(mergeEndpoint+'/preview',shoppingReq)).status,403);
   const mergeReq={...shoppingReq,headers:{...shoppingReq.headers,origin:LOCAL_ORIGIN},body:'{}'};
   const mergePreview=await call(mergeEndpoint+'/preview',mergeReq);assert.equal(mergePreview.status,200);assert.equal((await mergePreview.json()).data.action,'preview-merge');
   const mergeApprove=await call(mergeEndpoint+'/approve',mergeReq);assert.equal(mergeApprove.status,200);assert.equal((await mergeApprove.json()).data.action,'approve-merge');
   const shoppingRecipeEndpoint='/api/households/00000000-0000-4000-8000-000000000010/recipes/00000000-0000-4000-8000-000000000090/shopping';
   const shoppingRequest={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'};
   assert.equal((await call(shoppingRecipeEndpoint+'/preview',shoppingRequest)).status,403);
   const previewRecipe=await call(shoppingRecipeEndpoint+'/preview',{...shoppingRequest,headers:{...shoppingRequest.headers,origin:LOCAL_ORIGIN}});assert.equal(previewRecipe.status,200);assert.equal((await previewRecipe.json()).data.action,'preview');
   assert.equal((await call(shoppingRecipeEndpoint+'/generate',{...shoppingRequest,headers:{...shoppingRequest.headers,origin:LOCAL_ORIGIN}})).status,201);
   assert.equal((await call(shoppingRecipeEndpoint+'/append',shoppingRequest)).status,403);
   const appendRecipe=await call(shoppingRecipeEndpoint+'/append',{...shoppingRequest,headers:{...shoppingRequest.headers,origin:LOCAL_ORIGIN}});
   assert.equal(appendRecipe.status,201);assert.equal((await appendRecipe.json()).data.action,'append');
   const personalEndpoint='/api/households/00000000-0000-4000-8000-000000000010/recipes/00000000-0000-4000-8000-000000000090/personal-state';
   assert.equal((await call(personalEndpoint)).status,401);
   const personal=await call(personalEndpoint,{headers});assert.equal(personal.status,200);assert.equal((await personal.json()).data.actor,actor);
   assert.equal((await call(personalEndpoint+'?actor=forged',{headers})).status,400);
   assert.equal((await call(personalEndpoint,{method:'POST',headers})).status,405);
   const libraryEndpoint='/api/households/00000000-0000-4000-8000-000000000010/recipe-library';
   assert.equal((await call(libraryEndpoint)).status,401);
   const library=await call(libraryEndpoint+'?q=pasta',{headers});assert.equal(library.status,200);assert.equal((await library.json()).data.q,'pasta');
   assert.equal((await call(libraryEndpoint,{method:'POST',headers})).status,405);
   const providerEndpoint='/api/households/00000000-0000-4000-8000-000000000010/recipe-provider';
   assert.equal((await call(providerEndpoint+'/mambeno',{headers})).status,403);
   const admin=providerEndpoint+'/administration';
   assert.equal((await call(admin)).status,401);
   const report=await call(admin+'?scenario=changes',{headers});assert.equal(report.status,200);assert.equal((await report.json()).data.actor,actor);
   assert.equal((await call(admin+'?actor=forged',{headers})).status,400);
   assert.equal((await call(admin+'?scenario=changes&scenario=initial',{headers})).status,400);
   assert.equal((await call(admin,{method:'POST',headers})).status,405);
   const providerHistoryPath=providerEndpoint+'/history';
   assert.equal((await call(providerHistoryPath)).status,401);
   assert.equal((await call(providerHistoryPath+'?actor=forged',{headers})).status,400);
   const hist=await call(providerHistoryPath,{headers});assert.equal(hist.status,200);assert.equal((await hist.json()).data.actor,actor);
   const historyPost={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"scenario":"initial"}'};
   assert.equal((await call(providerHistoryPath,historyPost)).status,403);
   const recorded=await call(providerHistoryPath,{...historyPost,headers:{...historyPost.headers,origin:LOCAL_ORIGIN}});assert.equal(recorded.status,200);assert.equal((await recorded.json()).data.input.scenario,'initial');
   assert.equal((await call(providerHistoryPath,{method:'DELETE',headers})).status,405);
   const demo=providerEndpoint+'/catalog-demo';
   assert.equal((await call(demo)).status,401);
   const dc=await call(demo+'?q=pasta',{headers});assert.equal(dc.status,200);assert.equal((await dc.json()).data.actor,actor);
   const dd=await call(demo+'/fixture:1',{headers});assert.equal(dd.status,200);assert.equal((await dd.json()).data.key,'fixture:1');
   assert.equal((await call(demo,{method:'POST',headers})).status,405);
   const demoShoppingPath=demo+'/shopping-preview';
   const demoShoppingPost={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"meals":[],"include_optional":false}'};
   assert.equal((await call(demoShoppingPath)).status,401);
   assert.equal((await call(demoShoppingPath,{headers})).status,405);
   assert.equal((await call(demoShoppingPath,demoShoppingPost)).status,403);
   const demoShoppingAllowed={...demoShoppingPost,headers:{...demoShoppingPost.headers,origin:LOCAL_ORIGIN}};
   assert.equal((await call(demoShoppingPath+'?actor=forged',demoShoppingAllowed)).status,400);
   const demoShoppingResult=await call(demoShoppingPath,demoShoppingAllowed);assert.equal(demoShoppingResult.status,200);assert.equal((await demoShoppingResult.json()).data.actor,actor);
   assert.equal((await call(providerEndpoint+'/mambeno/status')).status,401);
   const ms=await call(providerEndpoint+'/mambeno/status',{headers});assert.equal(ms.status,200);assert.equal((await ms.json()).data.actor,actor);
   assert.equal((await call(providerEndpoint+'/mambeno/status?key=forged',{headers})).status,400);
   assert.equal((await call(providerEndpoint+'/mambeno/status',{method:'POST',headers})).status,405);
   const preview=await call(providerEndpoint+'/fixture/1',{headers});
   assert.equal((await preview.json()).data.action,'preview');
   const importReq={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'};
   assert.equal((await call(providerEndpoint+'/fixture/1/import',importReq)).status,403);
   assert.equal((await call(providerEndpoint+'/fixture/1/import',{...importReq,headers:{...importReq.headers,origin:LOCAL_ORIGIN},body:'{"recipe":"forged"}'})).status,400);
   const imported=await call(providerEndpoint+'/fixture/1/import',{...importReq,headers:{...importReq.headers,origin:LOCAL_ORIGIN}});
   assert.equal(imported.status,200);assert.equal((await imported.json()).data.action,'import');
   const assistantEndpoint='/api/households/00000000-0000-4000-8000-000000000010/assistant';
   const assistantReq={method:'POST',headers:{...headers,'content-type':'application/json'},body:'{"message":"Pasta"}'};
   assert.equal((await call(assistantEndpoint,assistantReq)).status,403);
   const answer=await call(assistantEndpoint,{...assistantReq,headers:{...assistantReq.headers,origin:LOCAL_ORIGIN}});
   assert.equal(answer.status,200);assert.equal((await answer.json()).data.actor,actor);
   const pair=await call('/api/mobile/pair',{method:'POST',headers:{...headers,origin:LOCAL_ORIGIN}});
   assert.equal(pair.status,201);const code=(await pair.json()).data.code;
   const ex={method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code})};
   const exchanged=await call('/api/mobile/exchange',ex);assert.equal(exchanged.status,200);
   const native={Authorization:'Bearer '+(await exchanged.json()).data.token};
   assert.equal((await call('/api/mobile/exchange',ex)).status,401);
   assert.equal((await call('/api/mobile/households',{headers:native})).status,200);
   const detailPath='/api/mobile/households/00000000-0000-4000-8000-000000000010/recipes/00000000-0000-4000-8000-000000000091';
   const scaled=await call(detailPath+'?servings=6',{headers:native});assert.equal(scaled.status,200);assert.equal((await scaled.json()).data.body,6);
   assert.equal((await call(detailPath+'?servings=0',{headers:native})).status,400);
   assert.equal((await call(detailPath+'?servings=2&servings=3',{headers:native})).status,400);
   assert.equal((await call('/api/mobile/households',{headers})).status,403);
   assert.equal((await call('/api/households',{headers:native})).status,401);
   assert.equal((await call('/api/mobile/households/00000000-0000-4000-8000-000000000010/recipes',{method:'POST',headers:native})).status,405);
      assert.equal((await call('/auth/logout',{method:'POST',headers})).status,403);
   assert.equal((await call('/auth/logout',{method:'POST',headers:{...headers,origin:LOCAL_ORIGIN}})).status,200);
   assert.equal((await call('/api/households',{headers})).status,401);
   assert.equal((await call('/api/mobile/households',{headers:native})).status,401);
   assert.equal((await call('/join')).status,200);
   assert.equal((await call('/assets/join.js')).status,200);
   consumed=false;
   const inviteReq={method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:'I'.repeat(43),display_name:'Ny bruger'})};
   assert.equal((await call('/auth/invite/start',inviteReq)).status,403);
   const pending=await call('/auth/invite/start',{...inviteReq,headers:{...inviteReq.headers,origin:LOCAL_ORIGIN}});
   assert.equal(pending.status,200);assert.match(pending.headers.get('set-cookie')??'',/vk_local_tx=/);
   assert.equal(onboarded,0);
   const joined=await call('/auth/callback?code=x&state=y',{headers:{cookie:'vk_local_tx='+tx}});
   assert.equal(joined.status,303);assert.equal(joined.headers.get('location'),'/app');assert.equal(onboarded,1);
   assert.equal((await call('/auth/callback?code=x&state=y',{headers:{cookie:'vk_local_tx='+tx}})).status,401);assert.equal(onboarded,1);
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
