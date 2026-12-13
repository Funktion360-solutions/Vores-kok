// First private-use permit only; no key issuance, renewal, content sync or browser access.
import {openSync,writeFileSync,fsyncSync,closeSync,constants} from 'node:fs';
import {join} from 'node:path';
import {planPersonalKey} from './provider-key-policy.mjs';
import {validatePrivateCatalogPermit,readPrivateCatalogPermit} from './provider-private-catalog-access.mjs';
import {withCatalogOperationLock} from './provider-catalog-operation-lock.mjs';
export const PRIVATE_USE_CONFIRMATION='I_HAVE_PRIVATE_CONTENT_RIGHTS_AND_ACTIVE_PAID_MEMBERSHIP';
export async function createInitialPrivateCatalogPermit({directory,installation,evidenceRef,validUntil,confirmation,readOwner,readReview,verifyInstallation,now=Date.now}){
 if(confirmation!==PRIVATE_USE_CONFIRMATION)throw Error('private_content_authorization_required');
 const actor=await readOwner();
 const plan=planPersonalKey(await readReview(actor),now());
 const p=validatePrivateCatalogPermit({format:'vk-private-catalog-permit-v1',actor,installation,membership_revision:plan.membership_revision,valid_until:validUntil,evidence_ref:evidenceRef,scope:'private_catalog_read'},now());
 if(!plan.latest_key_expiry||p.valid_until>plan.latest_key_expiry)throw Error('review_not_current');
 if(await verifyInstallation(installation)!==true)throw Error('companion_installation_unverified');
 // The lock protects runtime readers. The exclusive create refuses all existing files,
 // including expired permits, dangling symlinks and unreviewed renewal attempts.
 return withCatalogOperationLock(directory,async()=>{
  const latest=planPersonalKey(await readReview(actor),now());
  if(await readOwner()!==actor||latest.membership_revision!==p.membership_revision||!latest.latest_key_expiry||p.valid_until>latest.latest_key_expiry||Date.parse(p.valid_until)<=now())
   return {format:'vk-private-catalog-setup-v1',status:'review_changed',permit_created:false,api_access_enabled:false};
  let fd;
  try{
   fd=openSync(join(directory,'personal-catalog-permit.json'),constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  }catch(e){
   if(e?.code==='EEXIST')return {format:'vk-private-catalog-setup-v1',status:'existing_permit_requires_review',permit_created:false,api_access_enabled:false};
   throw Error('permit_write_failed');
  }
  try{writeFileSync(fd,JSON.stringify(p,null,2)+'\n');fsyncSync(fd);}finally{closeSync(fd);}
  const checked=readPrivateCatalogPermit(directory,now());
  if(JSON.stringify(checked)!==JSON.stringify(p))throw Error('permit_verification_failed');
  return {format:'vk-private-catalog-setup-v1',status:'permit_recorded',permit_created:true,provider_live_verified:false,api_access_enabled:false};
 });
}
