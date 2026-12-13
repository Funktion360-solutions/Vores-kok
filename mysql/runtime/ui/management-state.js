// Presentation only. Authorization remains on the existing server endpoints.
export const managementTabs=Object.freeze(['overview','members','analytics','integrations']);
export function managementTab(value){return managementTabs.includes(value)?value:'overview';}
const states=['pending','approved','rejected','revoked','expired'];
const count=v=>Number.isSafeInteger(v)&&v>=0;
export function managementSummary(report){
 if(report?.format!=='vk-membership-admin-v1'||report.api_access_enabled!==false||!count(report.total)||!states.every(k=>count(report.counts?.[k])))throw Error('invalid_management_report');
 const counts=Object.fromEntries(states.map(k=>[k,report.counts[k]]));
 if(Object.values(counts).reduce((a,b)=>a+b,0)!==report.total)throw Error('invalid_management_report');
 const a=report.analytics;
 const attention=a?.format==='vk-membership-analytics-v1'&&count(a.attention?.approvals_expiring_within_7_days)&&count(a.attention?.pending_at_least_7_days)?{expiring:a.attention.approvals_expiring_within_7_days,waiting:a.attention.pending_at_least_7_days}:null;
 return {total:report.total,counts,attention,provider_status:'not_connected',key_issuance:'disabled',request_count:null,verified_subscriptions:null};
}
