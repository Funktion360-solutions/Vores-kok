import test from 'node:test';
import assert from 'node:assert/strict';
import {assistantFields,assistantMode,createQuota,rankReferences,createExternalProvider} from './assistant-service.ts';
test('assistant request rejects privileged roles and extra fields; consent defaults off',()=>{
 assert.equal(assistantFields({message:'Pasta'}).externalConsent,false);
 assert.equal(assistantMode({}),'local');
 assert.throws(()=>assistantFields({message:'x',history:[{role:'system',content:'x'}]}),{status:400});
 assert.throws(()=>assistantFields({message:'x',actor:'forged'}),{status:400});
 assert.throws(()=>createExternalProvider({OPENAI_API_KEY:'fake',AI_MODEL:'test',OPENAI_BASE_URL:'https://example.invalid'}),{status:503});
});
test('local quota is bounded and failed calls count',()=>{
 let time=Date.parse('2026-12-11T12:00:00Z');const q=createQuota(()=>time);
 const one=q.reserve('a'),two=q.reserve('b');
 assert.throws(()=>q.reserve('c'),{status:429});one();two();
 assert.throws(()=>q.reserve('a'),{status:429});
 for(let i=1;i<20;i++){time+=5000;q.reserve('a')();}
 time+=5000;assert.throws(()=>q.reserve('a'),{status:429});
 time+=86400000;q.reserve('a')();
});
test('deterministic reference selection',()=>{
 const r={id:'a',title:'Pasta',description:null,servings:4,ingredients:[{name:'Tomater',quantity:'2',unit:'stk'}],steps:[]};
 assert.equal(rankReferences([r],'Hvad kan jeg lave med tomater?',[],null)[0].id,'a');
 assert.equal(rankReferences([r],'Brød',[],null).length,0);
 assert.equal(rankReferences([r],'Brød',[{name:'Tomater',quantity:'2',unit:'stk'}],null).length,1);
});
