import {BASE_TARGET,TARGET,targetTables} from './migration-preflight.ts';
import {providerMode} from './provider-service.ts';
export function releaseReadiness(input:{tables:string[];tls:boolean;units:number;health:string;mode:string}){
 const checks:{id:string;status:'pass'|'blocked'|'unverified';detail:string}[]=[];
 const add=(id:string,status:'pass'|'blocked'|'unverified',detail:string)=>checks.push({id,status,detail});
 let schema=false;try{schema=targetTables(input.tables).length===TARGET.length;}catch{}
 add('schema',schema?'pass':'blocked',schema?'30 expected tables':'Expected complete 30-table staging schema; 29-table baseline remains supported');
 add('tls',input.tls?'pass':'blocked','Database session encryption observed; probe configuration enforces certificate and hostname verification');
 add('units',input.units===23?'pass':'blocked','Expected 23 reference units');
 add('service',input.health==='ok'?'pass':'unverified','Loopback health only; not a live authentication or browser test');
 add('provider',input.mode==='disabled'?'pass':'blocked','Mambeno live provider must remain disabled; fixture is development only');
 for(const [id,detail] of [
 ['backup_restore','Actual encrypted backup, separate copy and isolated recovery evidence required'],
 ['media_backup','Private media bytes require coherent backup and recovery verification'],
 ['migration','Source export, identity mapping and row-level rehearsal required'],
 ['identity','Separate production OIDC and live multi-account isolation test required'],
 ['public_ingress','Supported host, trusted ingress, security review and public HTTPS tests required'],
 ['akselsmad','Blog data recovery/migration and live bridge validation required'],
 ['native','Physical device tests, signed app and native authentication required'],
 ['secret_rotation','Verify shared database credential rotation and separation'],
 ['mambeno','Separate optional integration; rights and membership scope unresolved; keep disabled']
 ])add(id,'unverified',detail);
 return {format:'vk-release-readiness-v1',staging_baseline_tables:BASE_TARGET.length,required_tables:TARGET.length,checks,ready_for_public_release:false};
}
