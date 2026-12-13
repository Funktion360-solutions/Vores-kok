// Local review validity, not upstream subscription verification.
const day=86400000;
export function verificationStatus(state,now=Date.now()){
 const raw=state?.valid_until,expiry=typeof raw==='string'?Date.parse(raw):NaN;
 const current=state?.state==='approved'&&state.membership_review==='manually_approved'&&Number.isSafeInteger(state.revision)&&state.revision>0&&Number.isFinite(now)&&Number.isFinite(expiry)&&new Date(expiry).toISOString()===raw&&expiry>now&&expiry-now<=30*day;
 return {format:'vk-membership-verification-v1',method:'manual_review',provider_verification:'not_connected',provider_live_verified:false,local_review_current:current,renewal_due:current&&expiry-now<=7*day,review_valid_until:current?raw:null,api_access_enabled:false};
}
