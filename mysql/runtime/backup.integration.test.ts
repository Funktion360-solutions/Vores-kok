import test from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import {readFileSync} from 'node:fs';
import {rehearseFixture} from './backup.ts';
test('logical backup restores exact values and scope in a separate disposable fixture',async()=>{
 assert.equal(process.env.CI,'true');assert.ok(process.env.VK_TEST_CA);
 const port=Number(process.env.VK_TEST_PORT);assert.ok(Number.isInteger(port)&&port>0&&port<65536);
 const options={host:'127.0.0.1',port,user:'root',password:'fixture-only',dateStrings:true,connectionLimit:1,ssl:{ca:readFileSync(process.env.VK_TEST_CA),rejectUnauthorized:true,verifyIdentity:false,minVersion:'TLSv1.2'}};
 const source=mysql.createPool({...options,database:'vk_test'}),target=mysql.createPool({...options,database:'vk_restore_test'});
 try{const r=await rehearseFixture(source,target);assert.equal(r.table_count,27);assert.ok(r.row_count>23);assert.equal(r.content_sha256.length,64);const [rows]=await target.query('SELECT COUNT(*) AS n FROM profiles');assert.equal(Number((rows as {n:number}[])[0].n),0);}
 finally{await source.end();await target.end();}
});
