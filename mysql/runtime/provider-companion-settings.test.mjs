import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync,lstatSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {prepareInstallationSettings,backupAndPrepareInstallationSettings,verifySettingsBackup} from './provider-companion-settings.mjs';
const installation='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',pass='fixture separate passphrase';
const cfg={RecipeSync:{Enabled:false,TimeZone:'Europe/Copenhagen'},ApiKeys:{MasterKey:'fixture-'.repeat(5)},Other:{Keep:'value'}};
const raw=x=>Buffer.from(JSON.stringify(x));
test('installation identity preserves all existing settings, master and disabled sync; rejects replacement',()=>{
 const p=prepareInstallationSettings(raw(cfg),installation);
 assert.equal(p.changed,true);
 assert.deepEqual(JSON.parse(p.bytes),{...cfg,VoresKok:{InstallationId:installation}});
 assert.equal(prepareInstallationSettings(p.bytes,installation).changed,false);
 assert.throws(()=>prepareInstallationSettings(p.bytes,other),/existing_installation_requires_review/);
 for(const c of [{...cfg,RecipeSync:{Enabled:true}},{...cfg,recipesync:{Enabled:false}},{...cfg,'VoresKok:InstallationId':other},{...cfg,VoresKok:{installationid:other}},{...cfg,VoresKok:{InstallationId:null}}])assert.throws(()=>prepareInstallationSettings(raw(c),installation));
});
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'vk-settings-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'settings.json'),archive=join(dir,'settings.enc');
 writeFileSync(file,raw(cfg),{mode:0o600});
 return {file,archive};
}
test('verified encrypted backup precedes private settings replacement and retains all settings',t=>{
 const {file,archive}=setup(t),before=readFileSync(file);
 const result=backupAndPrepareInstallationSettings(file,archive,pass,installation);
 assert.equal(result.settings_backup_verified,true);assert.equal(result.source_sync_enabled,false);
 assert.equal(lstatSync(file).mode&0o777,0o600);assert.equal(lstatSync(archive).mode&0o777,0o600);
 const bytes=readFileSync(archive);
 assert.equal(bytes.includes(Buffer.from(cfg.ApiKeys.MasterKey)),false);
 assert.equal(verifySettingsBackup(bytes,pass,before).status,'verified');
 assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),{...cfg,VoresKok:{InstallationId:installation}});
 assert.throws(()=>verifySettingsBackup(bytes,'wrong fixture password'));
});
test('existing backup or unsafe settings path refuses change without overwrite',t=>{
 const {file,archive}=setup(t),before=readFileSync(file);
 writeFileSync(archive,'existing',{mode:0o600});
 assert.throws(()=>backupAndPrepareInstallationSettings(file,archive,pass,installation));
 assert.deepEqual(readFileSync(file),before);assert.equal(readFileSync(archive,'utf8'),'existing');
 rmSync(archive);rmSync(file);symlinkSync('/dev/null',file);
 assert.throws(()=>backupAndPrepareInstallationSettings(file,archive,pass,installation));
 assert.equal(existsSync(archive),false);
});
