// Read-only provisioning policy. Does not issue, store, or validate any API key.
const day=86400000;
export function planPersonalKey(review,now=Date.now()){
 const expiry=typeof review?.valid_until==='string'?Date.parse(review.valid_until):NaN;
 const approved=review?.state==='approved'&&review.membership_review==='manually_approved'&&Number.isSafeInteger(review.revision)&&review.revision>0&&Number.isFinite(now)&&Number.isFinite(expiry)&&expiry>now&&expiry-now<=30*day&&new Date(expiry).toISOString()===review.valid_until;
 return {format:'vk-personal-key-plan-v1',status:approved?'awaiting_provisioning_prerequisites':'membership_review_required',scope:'catalog_read',membership_revision:approved?review.revision:null,latest_key_expiry:approved?review.valid_until:null,api_access_enabled:false,keys_issued:0,requires:['central_service_permission','verified_profile_binding','operator_approval','duplicate_key_reconciliation','companion_revocation_enforcement','secure_credential_storage']};
}
