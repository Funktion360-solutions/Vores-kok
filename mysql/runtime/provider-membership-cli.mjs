// Local operator CLI. Never run through an HTTP endpoint.
import {openMembershipRegister,registerPath} from './provider-membership.mjs';
import {configureOperator,configureReviewer} from './provider-membership-admin.mjs';
import {planPersonalKey} from './provider-key-policy.mjs';
const [action,...args]=process.argv.slice(2);
const help='Usage: npm run membership -- <init | enable-admin ACTOR | enable-review ACTOR | overview | analytics | pending | plan-key ACTOR | status ACTOR | audit ACTOR | request ACTOR REV | approve ACTOR REV VALID_UNTIL_UTC EVIDENCE_UUID | renew ACTOR REV VALID_UNTIL_UTC EVIDENCE_UUID | reject ACTOR REV | revoke ACTOR REV>';
let register;
try{
 if(process.platform!=='darwin')throw Error('macOS operator only');
 if(!Object.hasOwn({init:0,'enable-admin':1,'enable-review':1,overview:0,analytics:0,pending:0,'plan-key':1,status:1,audit:1,request:2,approve:4,renew:4,reject:2,revoke:2},action)||args.length!==({init:0,'enable-admin':1,'enable-review':1,overview:0,analytics:0,pending:0,'plan-key':1,status:1,audit:1,request:2,approve:4,renew:4,reject:2,revoke:2})[action])throw Error('invalid arguments');
 if(args.length>=2&&!/^(0|[1-9]\d{0,14})$/.test(args[1]))throw Error('invalid revision');
 register=openMembershipRegister(registerPath(),{initialize:action==='init'});
 const result=action==='init'?{initialized:true,api_access_enabled:false}:action==='enable-admin'?configureOperator(registerPath(),args[0]):action==='enable-review'?configureReviewer(registerPath(),args[0]):action==='overview'?register.overview():action==='analytics'?register.analytics():action==='plan-key'?planPersonalKey(register.status(args[0])):action==='pending'?register.pending():action==='status'||action==='audit'?register[action](args[0]):register.transition(args[0],action,Number(args[1]),['approve','renew'].includes(action)?{valid_until:args[2],evidence_ref:args[3]}:{});
 console.log(JSON.stringify(result,null,2));
}catch(e){const safe=['invalid_id','invalid_time','invalid_revision','invalid_review','invalid_review_expiry','fresh_evidence_required','invalid_transition','stale_revision','unsafe_register_path','unexpected_journal_mode','requires_nonroot_operator'];console.error(safe.includes(e.message)?e.message:'Membership register operation failed. Check local setup and arguments.');console.error(help);process.exitCode=1;}
finally{register?.close();}
