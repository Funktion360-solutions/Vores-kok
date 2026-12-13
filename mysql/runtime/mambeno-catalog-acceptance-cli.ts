// Read-only Mac operator acceptance. Prints counts, not content, credentials, or account IDs.
import {registerPath} from './provider-membership.mjs';
import {readOperator} from './provider-membership-admin.mjs';
import {createLocalPrivateCatalogResolver} from './provider-private-catalog-access.mjs';
import {verifyPersonalCatalogAcceptance} from './mambeno-catalog-acceptance.ts';
try{
 if(process.platform!=='darwin'||process.getuid()===0||process.argv.length!==2)throw Error('operator_required');
 const directory=registerPath(),actor=readOperator(directory);
 if(!actor)throw Error('operator_required');
 const report=await verifyPersonalCatalogAcceptance(actor,createLocalPrivateCatalogResolver(directory));
 console.log(JSON.stringify(report,null,2));
}catch(e){
 const safe=['operator_required','catalog_denied','catalog_empty','category_catalog_empty','recipe_detail_incomplete','catalog_sync_not_current','catalog_access_boundary_failed','catalog_changed_during_check','catalog_acceptance_unavailable'];
 console.error(safe.includes(e?.message)?e.message:'catalog_acceptance_unavailable');
 process.exitCode=1;
}
