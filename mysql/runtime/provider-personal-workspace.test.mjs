import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersonalWorkspaceService} from './provider-personal-workspace.mjs';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',token='S'.repeat(43),now=Date.parse('2026-12-13T10:00:00.000Z');
const empty={meals:[],collections:{favorites:[],books:[]}};
test('workspace session and grant checked, body actor rejected, denied access cannot write',async()=>{
 let session=a,grant={actor:a,scope:'catalog_read',revision:2,expires_at:'2026-12-14T00:00:00.000Z'},writes=0,closed=0;
 const svc=createPersonalWorkspaceService(async()=>session,async()=>grant,()=>({status:()=>({state:'approved',revision:2}),workspace:()=>({version:0}),saveWorkspace:(actor,rev,data)=>{assert.equal(actor,a);writes++;return {version:rev+1,workspace:data};},close:()=>closed++}),(status,message)=>Object.assign(Error(message),{status}),()=>now);
 assert.equal((await svc(a,token,'GET')).version,0);
 assert.equal((await svc(a,token,'PUT',{expected_version:0,workspace:empty})).version,1);
 await assert.rejects(svc(a,token,'PUT',{expected_version:1,workspace:empty,actor:b}),{status:400});
 session=b;await assert.rejects(svc(a,token,'GET'),{status:401});session=a;
 grant=null;await assert.rejects(svc(a,token,'PUT',{expected_version:1,workspace:empty}),{status:403});
 grant={actor:b,scope:'catalog_read',revision:2,expires_at:'2026-12-14T00:00:00.000Z'};await assert.rejects(svc(a,token,'GET'),{status:403});
 assert.equal(writes,1);assert.equal(closed,2);
});
