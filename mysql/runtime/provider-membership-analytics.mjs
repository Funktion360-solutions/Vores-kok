// Aggregate local review events only. No provider traffic, identity or evidence data.
const day=86400000;
const actions=['request','approve','renew','reject','revoke','withdraw'];
const counts=()=>Object.fromEntries(actions.map(a=>[a,0]));
function stamp(ms){return new Date(ms).toISOString();}
export function membershipAnalytics(db,asOf){
 const now=Date.parse(asOf);
 if(typeof asOf!=='string'||!Number.isFinite(now)||stamp(now)!==asOf)throw Error('invalid_analytics_time');
 const midnight=Date.parse(asOf.slice(0,10)+'T00:00:00.000Z'),start=stamp(midnight-13*day),soon=stamp(now+7*day);
 const daily=Array.from({length:14},(_,i)=>({date:stamp(midnight-(13-i)*day).slice(0,10),counts:counts()}));
 const byDate=new Map(daily.map(r=>[r.date,r.counts])),totals=counts();
 const rows=db.prepare("SELECT substr(at,1,10) AS date,action,COUNT(*) AS n FROM review_event WHERE at>=? AND at<=? GROUP BY date,action").all(start,asOf);
 let other=0;
 for(const row of rows){const bucket=byDate.get(row.date),n=Number(row.n);if(!bucket||!Number.isSafeInteger(n)||n<0)throw Error('invalid_analytics_data');if(!actions.includes(row.action)){other+=n;continue;}bucket[row.action]=n;totals[row.action]+=n;}
 const attention=db.prepare("SELECT COALESCE(SUM(CASE WHEN state='approved' AND valid_until>? AND valid_until<=? THEN 1 ELSE 0 END),0) AS expiring, COALESCE(SUM(CASE WHEN state='pending' AND changed_at<=? THEN 1 ELSE 0 END),0) AS waiting FROM membership").get(asOf,soon,stamp(now-7*day));
 return {format:'vk-membership-analytics-v1',as_of:asOf,timezone:'UTC',window_days:14,window_start:start,events:totals,daily,unclassified_events:other,attention:{approvals_expiring_within_7_days:Number(attention.expiring),pending_at_least_7_days:Number(attention.waiting)},provider:{subscription_verification:'not_connected',verified_subscriptions:null,request_count:null,error_rate:null,latency_ms:null},api_access_enabled:false};
}
