import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:https';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {localServer} from './local-http.ts';
import {originPolicy,sessionCookie,HTTPS_REHEARSAL_ORIGIN,LOCAL_ORIGIN} from './origin-policy.ts';
test('only approved origins and cookie namespaces',()=>{
 assert.throws(()=>originPolicy('https://public.example' as never));
 assert.throws(()=>sessionCookie('__Host-vk_rehearsal_session','X'.repeat(43),60,false));
 assert.equal(originPolicy(LOCAL_ORIGIN).callback,LOCAL_ORIGIN+'/auth/callback');
 assert.equal(originPolicy(HTTPS_REHEARSAL_ORIGIN).callback,HTTPS_REHEARSAL_ORIGIN+'/auth/callback');
});
test('real loopback TLS rehearsal: verified certificate, secure cookies, exact origin, no proxy or diagnostics',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'vk-https-'));
 const keyPath=join(dir,'key.pem'),certPath=join(dir,'cert.pem'),cfg=join(dir,'openssl.cnf');
 writeFileSync(cfg,'[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\nCN=voreskok.test\n[ext]\nsubjectAltName=DNS:voreskok.test\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,digitalSignature,keyEncipherment,keyCertSign\n');
 const gen=spawnSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-config',cfg,'-keyout',keyPath,'-out',certPath],{stdio:'ignore',timeout:15000});
 let server:ReturnType<typeof localServer>|undefined;
 try{
 assert.equal(gen.status,0,'OpenSSL required for the TLS fixture');
 const cert=readFileSync(certPath),key=readFileSync(keyPath),token='S'.repeat(43),tx='T'.repeat(43);let consumed=false,revoked=false;
 server=localServer({
  mobilePilot:true,health:()=>({status:'ok'}),
  async providerAdmin(){throw Error('must not reach local administration');},
  async providerHistory(){throw Error('must not reach local history');},
  async personalCatalog(){throw Error('must not reach personal catalog');},
  async membershipAccount(){throw Error('must not reach local membership');},
  async membershipAdmin(){throw Error('must not reach local membership admin');},
  async membershipReview(){throw Error('must not reach local review');},
  provider:{async start(){return {binding:tx,url:'https://issuer.example.invalid/login'};},async finish(binding,url){assert.equal(binding,tx);assert.equal(url.origin,HTTPS_REHEARSAL_ORIGIN);if(consumed)throw Error();consumed=true;return {issuer:'https://issuer.example.invalid',subject:'subject'};}},
  async issue(){return token;},async resolve(v){return v===token&&!revoked?'actor':null;},async revoke(v){if(v===token)revoked=true;},
  async read(id){return {id};},async recipe(actor){return {actor};}
 },{key,cert});
 await new Promise<void>((ok,fail)=>{server!.once('error',fail);server!.listen(3443,'127.0.0.1',ok);});
 const call=(path:string,method='GET',headers:Record<string,string>={},body?:string)=>new Promise<{status:number|undefined;headers:import('node:http').IncomingHttpHeaders;body:string}>((ok,fail)=>{
 const req=request({host:'127.0.0.1',port:3443,servername:'voreskok.test',ca:cert,rejectUnauthorized:true,path,method,headers:{Host:'voreskok.test:3443',...headers}},res=>{let text='';res.setEncoding('utf8');res.on('data',x=>text+=x);res.on('end',()=>ok({status:res.statusCode,headers:res.headers,body:text}));});req.on('error',fail);req.setTimeout(5000,()=>req.destroy(Error('timeout')));req.end(body);
 });
 assert.equal((await call('/app')).status,200);
 assert.equal((await call('/app','GET',{Host:'other.test:3443'})).status,403);
 assert.equal((await call('/app','GET',{'X-Forwarded-Proto':'https'})).status,403);
 assert.equal((await call('/app','GET',{'CF-Connecting-IP':'127.0.0.1'})).status,403);
 assert.equal((await call('/health/local')).status,404);assert.equal((await call('/api/mobile/households')).status,404);
 const start=await call('/auth/start');assert.equal(start.status,303);assert.match(start.headers['set-cookie']!.join(';'),/__Host-vk_rehearsal_tx=.*; Secure/);
 assert.equal((await call('/auth/callback?code=x&state=y','GET',{Cookie:'vk_local_tx='+tx})).status,401);
 const login=await call('/auth/callback?code=x&state=y','GET',{Cookie:'__Host-vk_rehearsal_tx='+tx});
 assert.equal(login.status,303);assert.match(login.headers['set-cookie']!.join(';'),/__Host-vk_rehearsal_session=.*; Secure/);assert.equal(login.headers.location,'/app');
 assert.equal((await call('/api/households','GET',{Cookie:'vk_local_session='+token})).status,401);
 const cookie={Cookie:'__Host-vk_rehearsal_session='+token};
 assert.equal((await call('/api/households','GET',cookie)).status,200);
 assert.equal((await call('/api/households/00000000-0000-4000-8000-000000000010/recipe-provider/administration','GET',cookie)).status,404);
 assert.equal((await call('/api/households/00000000-0000-4000-8000-000000000010/recipe-provider/history','GET',cookie)).status,404);
 assert.equal((await call('/api/households/00000000-0000-4000-8000-000000000010/recipe-provider/catalog-demo/shopping-preview','POST',{...cookie,'Content-Type':'application/json',Origin:HTTPS_REHEARSAL_ORIGIN},'{}')).status,404);
 assert.equal((await call('/api/account/integrations/mambeno/catalog','GET',cookie)).status,404);
 assert.equal((await call('/api/account/integrations/mambeno/catalog/mambeno:1','GET',cookie)).status,404);
 assert.equal((await call('/api/account/integrations/mambeno','GET',cookie)).status,404);
 assert.equal((await call('/api/account/integrations/mambeno/admin','GET',cookie)).status,404);
 assert.equal((await call('/api/account/integrations/mambeno/admin/cases/00000000-0000-4000-8000-000000000001','GET',cookie)).status,404);
 const endpoint='/api/households/00000000-0000-4000-8000-000000000010/recipes';
 const data={...cookie,'Content-Type':'application/json'};
 assert.equal((await call(endpoint,'POST',data,'{}')).status,403);
 assert.equal((await call(endpoint,'POST',{...data,Origin:LOCAL_ORIGIN},'{}')).status,403);
 assert.equal((await call(endpoint,'POST',{...data,Origin:HTTPS_REHEARSAL_ORIGIN},'{}')).status,201);
 const logout=await call('/auth/logout','POST',{...cookie,Origin:HTTPS_REHEARSAL_ORIGIN});assert.equal(logout.status,200);assert.match(logout.headers['set-cookie']!.join(';'),/Max-Age=0; Secure/);
 assert.equal((await call('/api/households','GET',cookie)).status,401);
 }finally{if(server)await new Promise<void>(ok=>{server!.close(()=>ok());});rmSync(dir,{recursive:true,force:true});}
});
