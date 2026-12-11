import {connectIdentityProvider,LOCAL_ORIGIN} from './oidc-local.ts';
import {localServer} from './local-http.ts';
import {getStagingPool,closeStagingPool,checkFoundation} from './database.ts';
import {createSession,resolveSession,revokeSession} from './sessions.ts';
import * as recipes from './recipe-service.ts';
import * as repo from './repositories.ts';

try {
  const db=getStagingPool();
  const status=await checkFoundation(db);
  if(!status.ready)throw new Error('Database foundation incomplete');
  const {provider,issuer}=await connectIdentityProvider();
  const server=localServer({
    provider,issue:identity=>createSession(db,identity,issuer),resolve:token=>resolveSession(db,token),revoke:token=>revokeSession(db,token),
    recipe:(actor,method,h,r,body)=>{
      switch(method){
        case 'GET':return recipes.getRecipe(db,actor,h,r!,typeof body==='number'?body:undefined);
        case 'POST':return recipes.createRecipe(db,actor,h,body);
        case 'PUT':return recipes.updateRecipe(db,actor,h,r!,body);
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
  server.on('error',()=>{console.error('Local staging listener failed');process.exitCode=1;void closeStagingPool();});
  server.listen(3100,'127.0.0.1',()=>console.log('Local staging: '+LOCAL_ORIGIN));
  for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>server.close(()=>void closeStagingPool()));
}catch{console.error('Local staging start failed: verify schema and OIDC configuration');process.exitCode=1;await closeStagingPool();}
