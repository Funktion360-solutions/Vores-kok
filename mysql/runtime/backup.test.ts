import test from 'node:test';
import assert from 'node:assert/strict';
import {TABLES,EXCLUDED,encryptSnapshot,decryptSnapshot,validateSnapshot} from './backup.ts';
import {TARGET} from './migration-preflight.ts';
test('backup coverage excludes active credentials and transient cache',()=>{
 assert.deepEqual([...TABLES,...EXCLUDED].sort(),[...TARGET].sort());
 assert.equal(TABLES.length,27);assert.equal(new Set(TABLES).size,27);
 assert.throws(()=>validateSnapshot({format:'vk-logical-backup-v1',tables:[]}));
});
test('authenticated encrypted backup detects wrong passphrase and tampering',()=>{
 const key='fixture only long passphrase',payload={private:'Æblekage',decimal:'0.1234',binary:'00FF'};
 const bytes=encryptSnapshot(payload,key);assert.ok(!bytes.includes(Buffer.from('Æblekage')));assert.deepEqual(decryptSnapshot(bytes,key),payload);
 assert.throws(()=>decryptSnapshot(bytes,'different long passphrase'));
 const changed=Buffer.from(bytes);changed[changed.length-1]^=1;assert.throws(()=>decryptSnapshot(changed,key));
 assert.throws(()=>encryptSnapshot(payload,'short'));
 assert.notDeepEqual(encryptSnapshot(payload,key),bytes);
});
