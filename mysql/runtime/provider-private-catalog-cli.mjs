// Local macOS only. No raw credentials in arguments, environment or output.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {userInfo} from 'node:os';
import {join} from 'node:path';
import {registerPath,openMembershipRegister} from './provider-membership.mjs';
import {readOperator} from './provider-membership-admin.mjs';
import {openKeyBindings} from './provider-key-binding.mjs';
import {readPrivateCatalogPermit} from './provider-private-catalog-access.mjs';
import {createKeychainVaultAccess} from './provider-wrapping-key.mjs';
import {withCatalogOperationLock,catalogOperationIdle} from './provider-catalog-operation-lock.mjs';
import {createPrivateCatalogOperator} from './provider-private-catalog-operator.mjs';
import {createInterruptedOperationInspector} from './provider-catalog-recovery.mjs';
import {verifyCompanionInstallation} from './provider-companion-key-status.mjs';
import {fetchKeyInventory} from './provider-key-inventory.mjs';
import {createInitialPrivateCatalogPermit} from './provider-private-catalog-setup.mjs';
const directory=registerPath();
const [action,...args]=process.argv.slice(2);
try{
 if(process.platform!=='darwin'||process.getuid()===0||args.length!==(action==='inspect-recovery'?1:action==='record-permit'?3:0)||!['preflight','initialize-bindings','issue','revoke','inspect-recovery','record-permit','verify-recovery-copy'].includes(action))throw Error('operator_required');
 if(action!=='inspect-recovery'&&!catalogOperationIdle(directory))throw Error('operator_operation_locked');
 if(!['preflight','inspect-recovery','verify-recovery-copy'].includes(action)&&process.env.VK_PRIVATE_CATALOG_CONFIRM!=='AUTHORIZED_PRIVATE_USE_AND_VERIFIED_BACKUP')throw Error('operator_confirmation_required');
 if(action==='verify-recovery-copy'){
  // The local Python prompt passes the independently recovered copy over stdin,
  // not command arguments or environment. Refuse interactive echo and oversized input.
  if(process.stdin.isTTY||process.env.VK_RECOVERY_COPY_CONFIRM!=='INDEPENDENTLY_STORED_COPY')throw Error('operator_confirmation_required');
  const raw=Buffer.alloc(65);let n=0;
  try{
   for await(const chunk of process.stdin){
    if(n+chunk.length>raw.length){chunk.fill(0);throw Error('wrapping_key_unavailable');}
    chunk.copy(raw,n);n+=chunk.length;chunk.fill(0);
   }
   if(n!==raw.length)throw Error('wrapping_key_unavailable');
   console.log(JSON.stringify(await createKeychainVaultAccess().verifyRecoveryCopy(raw),null,2));
  }finally{raw.fill(0);}
 }else if(action==='initialize-bindings'){
  if(!readOperator(directory))throw Error('operator_required');
  const r=await withCatalogOperationLock(directory,async()=>{const register=openKeyBindings(directory,{initialize:true});register.close();return {initialized:true,api_access_enabled:false};});
  console.log(JSON.stringify(r,null,2));
 }else{
  const {username,homedir}=userInfo();
  const readMaster=async()=>{
   try{const {stdout}=await promisify(execFile)('/usr/bin/security',['find-generic-password','-s','dk.funktion360.voreskok.operator.mambeno-master','-a',username,'-w',join(homedir,'Library/Keychains/login.keychain-db')],{encoding:'utf8',timeout:8000,maxBuffer:4096});return stdout.trim();}
   catch{throw Error('operator_credential_unavailable');}
  };
  if(action==='record-permit'){
   const [installation,evidenceRef,validUntil]=args;
   const result=await createInitialPrivateCatalogPermit({
    directory,installation,evidenceRef,validUntil,confirmation:process.env.VK_PRIVATE_CONTENT_CONFIRM,
    readOwner:()=>readOperator(directory),
    readReview:actor=>{const register=openMembershipRegister(directory);try{return register.status(actor);}finally{register.close();}},
    verifyInstallation:async id=>verifyCompanionInstallation(await readMaster(),id)
   });
   console.log(JSON.stringify(result,null,2));
   if(!result.permit_created)process.exitCode=2;
  }else if(action==='inspect-recovery'){
   const inspect=createInterruptedOperationInspector({
    directory,readOwner:()=>readOperator(directory),
    readBinding:actor=>{const register=openKeyBindings(directory);try{return register.status(actor);}finally{register.close();}},
    verifyInstallation:async installation=>verifyCompanionInstallation(await readMaster(),installation),
    readInventory:async installation=>{const master=await readMaster();if(!await verifyCompanionInstallation(master,installation))throw Error('companion_installation_unverified');return fetchKeyInventory(master);}
   });
   const result=await inspect(args[0]);console.log(JSON.stringify(result,null,2));
   if(result.status==='inspection_unavailable')process.exitCode=2;
  }else{
  const operator=createPrivateCatalogOperator({
   directory,readOwner:()=>readOperator(directory),readPermit:()=>readPrivateCatalogPermit(directory),
   readReview:actor=>{const register=openMembershipRegister(directory);try{return register.status(actor);}finally{register.close();}},
   openBindings:initialize=>openKeyBindings(directory,{initialize}),vault:createKeychainVaultAccess(),readMaster,request:fetch,withLock:fn=>withCatalogOperationLock(directory,fn)
  });
  const result=await operator[action]();console.log(JSON.stringify(result,null,2));
  if(result.status==='reconciliation_required')process.exitCode=2;
  }
 }
}catch(e){
 const safe=['operator_required','operator_operation_locked','operator_confirmation_required','private_catalog_permit_invalid','companion_installation_unverified','binding_already_reserved','inventory_reconciliation_required','review_not_current','unresolved_key_identity','wrapping_key_unavailable','private_content_authorization_required','wrapping_recovery_mismatch'];
 console.error(safe.includes(e?.message)?e.message:'Private catalog operation unavailable. Inspect local setup; do not retry an uncertain mutation.');
 process.exitCode=1;
}
