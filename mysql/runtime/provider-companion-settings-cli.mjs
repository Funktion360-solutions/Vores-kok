// Local macOS operator only; intentionally no source activation.
import {spawnSync} from 'node:child_process';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {backupAndPrepareInstallationSettings} from './provider-companion-settings.mjs';
try{
 process.umask(0o077);
 const [installation,archive,...rest]=process.argv.slice(2);
 const pass=process.env.VK_BACKUP_PASSPHRASE??'';
 if(process.platform!=='darwin'||process.getuid()===0||rest.length||!archive||!installation||pass.length<16||pass.length>1024||process.env.VK_COMPANION_SETTINGS_CONFIRM!=='LOCAL_SERVICES_STOPPED_VERIFIED_BACKUP')throw Error('operator_confirmation_required');
 for(const port of [3100,3443,5105]){
  const r=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:'+port,'-sTCP:LISTEN'],{encoding:'utf8',timeout:5000});
  if(r.status!==1||r.error||r.stderr||r.stdout)throw Error('service_not_stopped');
 }
 const path=join(homedir(),'Funktion360','mambeno-api','api','appsettings.Development.json');
 console.log(JSON.stringify(backupAndPrepareInstallationSettings(path,archive,pass,installation),null,2));
}catch{console.error('Companion installation setup failed. Source sync not enabled; inspect private settings and retained backup locally.');process.exitCode=1;}
