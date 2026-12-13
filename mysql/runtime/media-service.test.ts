import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createMediaStore,uploadFields,identify} from './media-service.ts';
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=',key='00000000-0000-4000-8000-000000000101';
test('allowlisted file signatures and exact base64, no SVG or fake MIME',()=>{
 const input={kind:'photo',mime_type:'image/png',base64:png};
 assert.equal(identify(uploadFields(input).bytes),'image/png');
 assert.throws(()=>uploadFields({...input,mime_type:'image/jpeg'}),{status:415});
 assert.throws(()=>uploadFields({...input,base64:Buffer.from('<svg onload="alert(1)"/>').toString('base64')}),{status:415});
 assert.throws(()=>uploadFields({...input,base64:png+'\n'}),{status:400});
});
test('private immutable store rejects traversal, tampering and symlinks',async()=>{
 const root=await mkdtemp(join(tmpdir(),'vk-media-'));
 try{
 const store=createMediaStore(root),bytes=Buffer.from(png,'base64'),path=await store.put(key,bytes);
 assert.deepEqual(await store.read(path,key,bytes.length,'image/png'),bytes);
 await assert.rejects(store.put(key,bytes));
 await assert.rejects(store.read('../secret',key,bytes.length,'image/png'),{status:404});
 const filename=join(root,path.slice(9));await writeFile(filename,Buffer.alloc(bytes.length));
 await assert.rejects(store.read(path,key,bytes.length,'image/png'),{status:404});
 await rm(filename);await symlink('/etc/passwd',filename);
 await assert.rejects(store.read(path,key,bytes.length,'image/png'),{status:404});
 }finally{await rm(root,{recursive:true,force:true});}
});
