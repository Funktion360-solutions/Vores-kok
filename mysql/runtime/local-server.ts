import {createPersonalWorkspaceService} from './provider-personal-workspace.mjs';
import {createMembershipReview} from './provider-membership-review.mjs';
import {createPersonalCatalogService} from './mambeno-personal-catalog.ts';
import {createLocalPrivateCatalogResolver} from './provider-private-catalog-access.mjs';
import {createMembershipAdmin,readOperator,readReviewer} from './provider-membership-admin.mjs';
import {createMembershipAccount} from './provider-membership-account.mjs';
import {openMembershipRegister,registerPath} from './provider-membership.mjs';
import {createProviderHistory} from './provider-history.mjs';
import {createProviderAdmin} from './provider-admin.mjs';
import {createDemoCatalog,createDemoShopping} from './recipe-catalog-demo.ts';
import {searchLibrary} from './recipe-library.ts';
import {createMambenoStatus} from './mambeno-status.ts';
import {createHomeyBridge,readHomeyConfig} from './homey-service.ts';
import {createSmartScan} from './smartscan-service.ts';
import {createPlanner} from './planner-service.ts';
import * as offers from './offer-service.ts';
import * as events from './event-service.ts';
import {RecipeError} from './recipe-service.ts';
import * as media from './media-service.ts';
import * as account from './account-service.ts';
import {startHealth} from './health.ts';
import {connectIdentityProvider,LOCAL_ORIGIN} from './oidc-local.ts';
import {localServer} from './local-http.ts';
import {getStagingPool,closeStagingPool,checkFoundation} from './database.ts';
import {createSession,resolveSession,revokeSession} from './sessions.ts';
import {assistantMode,createAssistant,createExternalProvider,createQuota} from './assistant-service.ts';
import * as recipeProvider from './provider-service.ts';
import * as commerce from './commerce-service.ts';
import * as pantry from './pantry-service.ts';
import * as shopping from './shopping-service.ts';
import * as meals from './meal-plan-service.ts';
import * as heritage from './heritage-service.ts';
import * as cookbook from './cookbook-service.ts';
import * as households from './household-service.ts';
import * as recipes from './recipe-service.ts';
import * as repo from './repositories.ts';

try {
  const mode=recipeProvider.providerMode();
  const db=getStagingPool();
  const aiMode=assistantMode();
  const aiProvider=aiMode==='external'?createExternalProvider():undefined,quota=createQuota();
  const assistant=createAssistant(db,aiMode,aiProvider,quota),planner=createPlanner(db,aiProvider,quota);
  const status=await checkFoundation(db);
  if(!status.ready)throw new Error('Database foundation incomplete');
  const {provider,issuer}=await connectIdentityProvider();
  const health=startHealth(db);
  const mediaStore=media.createMediaStore(media.localMediaRoot());
  const providerError=(status:number,code:string)=>new RecipeError(status,code);
  const providerAdmin=createProviderAdmin(db,providerError);
  const catalogGrant=createLocalPrivateCatalogResolver(registerPath());
  const server=localServer({
    health:health.snapshot,
    mambenoStatus:createMambenoStatus(db),
    providerAdmin,
    personalCatalog:createPersonalCatalogService((token:string)=>resolveSession(db,token),catalogGrant,fetch),
    personalWorkspace:createPersonalWorkspaceService((token:string)=>resolveSession(db,token),catalogGrant,()=>openMembershipRegister(registerPath()),providerError),
    membershipReview:createMembershipReview((token:string)=>resolveSession(db,token),()=>readOperator(registerPath()),()=>readReviewer(registerPath()),()=>openMembershipRegister(registerPath()),providerError),
    membershipAdmin:createMembershipAdmin((token:string)=>resolveSession(db,token),()=>readOperator(registerPath()),()=>openMembershipRegister(registerPath()),providerError),
    membershipAccount:createMembershipAccount((token:string)=>resolveSession(db,token),()=>openMembershipRegister(registerPath()),providerError),
    providerHistory:createProviderHistory(providerAdmin,providerError),
    demoCatalog:createDemoCatalog(db),
    demoShopping:createDemoShopping(db),
    recipeLibrary:(actor,h,params)=>searchLibrary(db,actor,h,params),
    recipeShopping:(actor,h,r,action,input)=>action==='preview'?shopping.previewRecipeShopping(db,actor,h,r,input):action==='append'?shopping.appendRecipeShopping(db,actor,h,r,input):shopping.generateRecipeShopping(db,actor,h,r,input),
    recipeCollectionState:(actor,h,r)=>{if(!status.collectionsReady)throw new RecipeError(503,'collections_schema_pending');return cookbook.recipeCollectionState(db,actor,h,r);},
    homey:createHomeyBridge(db,readHomeyConfig()),
    smartScan:createSmartScan(db),
    planner:(actor,h,action,input)=>action==='propose'?planner(actor,h,input):meals.approvePlannerWeek(db,actor,h,input),
    offers:(actor,h,action,target,input)=>action==='list'?offers.listOffers(db,actor,h,input):action==='register'?offers.registerOffer(db,actor,h,input):offers.optimizeOffers(db,actor,h,target!,input),
    events:(actor,action,h,key,input)=>{
      if(!status.eventsReady)throw new RecipeError(503,'events_schema_required');
      if(action==='list'||action==='get')return events.listEvents(db,actor,h,key);
      if(action==='archive')return events.archiveEvent(db,actor,h,key!,input);
      return events.saveEvent(db,actor,h,key,input);
    },
    media:(actor,action,h,r,m,body)=>{
      switch(action){case 'list':return media.listMedia(db,actor,h,r);case 'upload':return media.createMedia(db,mediaStore,actor,h,r!,body);case 'update':return media.updateMedia(db,actor,h,r!,m!,body);}
    },
    mediaFile:(actor,h,r,m)=>media.downloadMedia(db,mediaStore,actor,h,r,m),
    onboard:(identity,intent)=>households.onboardInvite(db,identity,issuer,intent),
    account:(actor,token,action,input)=>{
      switch(action){
        case 'profile':return account.getAccount(db,actor,token);
        case 'shortcuts':return account.getShortcuts(db,actor,token);
        case 'update-shortcuts':return account.updateShortcuts(db,actor,token,input);
        case 'update-profile':return account.updateAccount(db,actor,token,input);
        case 'sessions':return account.listSessions(db,actor,token);
        case 'revoke-session':return account.revokeOtherSession(db,actor,token,input);
        case 'revoke-others':return account.revokeAllOtherSessions(db,actor,token);
      }
    },
    mobilePilot:process.env.VK_MOBILE_PILOT==='yes',
    provider,issue:identity=>createSession(db,identity,issuer),resolve:token=>resolveSession(db,token),revoke:token=>revokeSession(db,token),
    assistant,
    recipeProvider:(actor,action,h,target,q)=>{
      switch(action){
        case 'search':return recipeProvider.searchFixtures(db,actor,h,mode,q);
        case 'preview':return recipeProvider.previewFixture(db,actor,h,mode,target);
        case 'import':return recipeProvider.importFixture(db,actor,h,mode,target);
      }
    },
    commerce:(actor,action,h,target,item,body)=>{
      switch(action){
        case 'save-document':return commerce.saveDocument(db,actor,h,body);
        case 'get-document':return commerce.getDocument(db,actor,h,target!);
        case 'spending':{const range=body as {from:string;to:string};return commerce.spendingSummary(db,actor,h,range.from,range.to);}
        case 'price-overview':return commerce.priceOverview(db,actor,h,target!);
        case 'save-price':return commerce.savePrice(db,actor,h,target!,item!,body);
      }
    },
    pantry:(actor,action,h,target,body)=>{
      switch(action){
        case 'locations':return pantry.listLocations(db,actor,h);
        case 'location-save':return pantry.saveLocation(db,actor,h,target,body);
        case 'location-delete':return pantry.deleteLocation(db,actor,h,target!);
        case 'item-create':return pantry.createItem(db,actor,h,body);
        case 'item-update':return pantry.updateItem(db,actor,h,target!,body);
        case 'item-consume':return pantry.consumeItem(db,actor,h,target!,body);
        case 'item-delete':return pantry.deleteItem(db,actor,h,target!,body);
        case 'expiry':return pantry.expirySummary(db,actor,h,body);
      }
    },
    shopping:(actor,action,h,l,i,body)=>{
      switch(action){
        case 'create-list':return shopping.createList(db,actor,h,body);
        case 'rename-list':return shopping.changeList(db,actor,h,l!,body);
        case 'archive-list':return shopping.archiveList(db,actor,h,l!);
        case 'add-item':return shopping.addItem(db,actor,h,l!,body);
        case 'edit-item':return shopping.editItem(db,actor,h,l!,i!,body);
        case 'delete-item':return shopping.removeItem(db,actor,h,l!,i!);
        case 'check-item':return shopping.checkItem(db,actor,h,l!,i!,body);
        case 'preview-plan':return shopping.previewPlan(db,actor,h,body);
        case 'generate-list':return shopping.generateList(db,actor,h,body);
        case 'preview-merge':return shopping.previewShoppingMerge(db,actor,h,l!,body);
        case 'approve-merge':return shopping.approveShoppingMerge(db,actor,h,l!,body);
      }
    },
    meal:(actor,action,h,target,body)=>{
      switch(action){
        case 'create':return meals.createMeal(db,actor,h,body);
        case 'update':return meals.updateMeal(db,actor,h,target!,body);
        case 'delete':return meals.deleteMeal(db,actor,h,target!,body);
        case 'copy-week':return meals.copyWeek(db,actor,h,body);
      }
    },
    heritage:(actor,action,h,r,target,body)=>{
      switch(action){
        case 'people':return heritage.listPeople(db,actor,h);
        case 'person-save':return heritage.savePerson(db,actor,h,target,body);
        case 'person-delete':return heritage.deletePerson(db,actor,h,target!);
        case 'stories':return heritage.listStories(db,actor,h,r!);
        case 'story-save':return heritage.saveStory(db,actor,h,r!,target,body);
        case 'story-delete':return heritage.deleteStory(db,actor,h,r!,target!);
        case 'notes':return heritage.listNotes(db,actor,h,r!);
        case 'note-save':return heritage.saveNote(db,actor,h,r!,target,body);
        case 'note-delete':return heritage.deleteNote(db,actor,h,r!,target!);
      }
    },
    cookbook:(actor,action,h,c,r,body)=>{
      if(!status.collectionsReady&&!['favorites','favorite-add','favorite-remove'].includes(action))throw new recipes.RecipeError(503,'collections_schema_pending');
      switch(action){
        case 'list':return cookbook.listCollections(db,actor,h);
        case 'create':return cookbook.createCollection(db,actor,h,body);
        case 'update':return cookbook.updateCollection(db,actor,h,c!,body);
        case 'delete':return cookbook.deleteCollection(db,actor,h,c!);
        case 'items':return cookbook.listCollectionItems(db,actor,h,c!);
        case 'item-add':return cookbook.setCollectionItem(db,actor,h,c!,r!,true);
        case 'item-remove':return cookbook.setCollectionItem(db,actor,h,c!,r!,false);
        case 'favorites':return cookbook.listFavorites(db,actor,h);
        case 'favorite-add':return cookbook.setFavorite(db,actor,h,c!,true);
        case 'favorite-remove':return cookbook.setFavorite(db,actor,h,c!,false);
      }
    },
    household:(actor,action,h,target,body)=>{
      switch(action){
        case 'members':return households.listMembers(db,actor,h);
        case 'rename':return households.renameHousehold(db,actor,h,body);
        case 'invites':return households.listInvites(db,actor,h);
        case 'invite-create':return households.createInvite(db,actor,h,body);
        case 'invite-revoke':return households.revokeInvite(db,actor,h,target!);
        case 'invite-accept':return households.acceptInvite(db,actor,body);
        case 'member-role':return households.changeMember(db,actor,h,target!,body);
        case 'member-remove':return households.removeMember(db,actor,h,target!);
        case 'transfer':return households.transferOwnership(db,actor,h,body);
      }
    },
    recipe:(actor,method,h,r,body)=>{
      switch(method){
        case 'GET':return recipes.getRecipe(db,actor,h,r!,typeof body==='number'?body:undefined);
        case 'POST':return recipes.createRecipe(db,actor,h,body);
        case 'PUT':return recipes.updateRecipe(db,actor,h,r!,body);
        case 'VERSIONS':return recipes.listRecipeVersions(db,actor,h,r!);
        case 'ARCHIVE':return recipes.archiveRecipe(db,actor,h,r!,body);
      }
    },
    read:(actor,route,args)=>{
      switch(route){
        case 'households':return repo.listHouseholds(db,actor);
        case 'recipes':return repo.listRecipes(db,actor,args[0]);
        case 'meal-plan':return repo.listMealPlan(db,actor,args[0],args[1],args[2]);
        case 'shopping-lists':return repo.listShoppingLists(db,actor,args[0]);
        case 'shopping-items':return repo.listShoppingItems(db,actor,args[0],args[1]);
        case 'pantry':return repo.listPantryItems(db,actor,args[0]);
        case 'shopping-prices':return repo.listShoppingPrices(db,actor,args[0],args[1]);
        case 'documents':return repo.listCommerceDocuments(db,actor,args[0],args[1] as 'receipt'|'flyer');
      }
    }
  });
  server.on('error',()=>{health.stop();console.error('Local staging listener failed');process.exitCode=1;void closeStagingPool();});
  server.listen(3100,'127.0.0.1',()=>console.log('Local staging: '+LOCAL_ORIGIN));
  for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>{health.stop();server.close(()=>void closeStagingPool());});
}catch{console.error('Local staging start failed: verify schema and OIDC configuration');process.exitCode=1;await closeStagingPool();}
