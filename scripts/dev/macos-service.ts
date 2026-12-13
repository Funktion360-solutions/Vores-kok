import {spawn,spawnSync} from 'node:child_process';
import {existsSync,lstatSync,mkdirSync,writeFileSync,unlinkSync,chmodSync,realpathSync} from 'node:fs';
import {homedir,userInfo} from 'node:os';
import {dirname,join,resolve,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export const LABEL='dk.funktion360.voreskok.staging';
export const SECRET_NAMES={MYSQL_PASSWORD:LABEL+'.mysql',F360_ID_CLIENT_SECRET:LABEL+'.oidc'} as const;
const KEYS=['MYSQL_HOST','MYSQL_PORT','MYSQL_USER','MYSQL_DATABASE','F360_ID_ISSUER','F360_ID_CLIENT_ID'] as const;
function required(env:NodeJS.ProcessEnv,k:string){const s=env[k];if(!s||s.length>1024||/[\u0000-\u001f]/.test(s))throw Error('Missing or invalid '+k);return s;}
export function publicConfig(env:NodeJS.ProcessEnv){
 const config=Object.fromEntries(KEYS.map(k=>[k,required({...env,MYSQL_PORT:env.MYSQL_PORT??'3306'},k)]));
 if(!/^[a-zA-Z0-9_]+_voreskok_staging$/.test(config.MYSQL_DATABASE!))throw Error('Staging database required');
 if(!/^[a-zA-Z0-9.-]+$/.test(config.MYSQL_HOST!)||!/^\d{1,5}$/.test(config.MYSQL_PORT!)||Number(config.MYSQL_PORT)<1||Number(config.MYSQL_PORT)>65535)throw Error('Invalid database endpoint');
 const issuer=new URL(config.F360_ID_ISSUER!);if(issuer.protocol!=='https:'||issuer.username||issuer.password||issuer.search||issuer.hash)throw Error('Invalid issuer');
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(config.F360_ID_CLIENT_ID!))throw Error('Invalid client ID');
 return {...config,VK_LOCAL_OIDC_ENABLED:'yes',VK_AI_MODE:'local',VK_RECIPE_PROVIDER_MODE:'disabled',VK_MOBILE_PILOT:'no'};
}
const xml=(s:string)=>{if(/[\u0000-\u001f]/.test(s))throw Error('Invalid plist value');return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');};
const str=(s:string)=>'<string>'+xml(s)+'</string>';
export function renderAgent(node:string,script:string,work:string,logs:string,env:NodeJS.ProcessEnv){
 if(![node,script,work,logs].every(isAbsolute))throw Error('Absolute paths required');
 const config=publicConfig(env);
 const dict=Object.entries(config).map(([k,v])=>'<key>'+k+'</key>'+str(v)).join('\n');
 return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n'+
 '<key>Label</key>'+str(LABEL)+'\n<key>ProgramArguments</key><array>'+[node,script,'run'].map(str).join('')+'</array>\n'+
 '<key>WorkingDirectory</key>'+str(work)+'\n<key>RunAtLoad</key><true/>\n<key>KeepAlive</key><true/>\n<key>ThrottleInterval</key><integer>60</integer>\n<key>ExitTimeOut</key><integer>20</integer>\n<key>Umask</key><integer>63</integer>\n'+
 '<key>StandardOutPath</key>'+str(join(logs,'stdout.log'))+'\n<key>StandardErrorPath</key>'+str(join(logs,'stderr.log'))+'\n<key>EnvironmentVariables</key><dict>'+dict+'</dict>\n</dict></plist>\n';
}
const here=dirname(fileURLToPath(import.meta.url));
const runtime=resolve(here,'../../mysql/runtime');
function mac(){if(process.platform!=='darwin'||typeof process.getuid!=='function'||process.getuid()===0)throw Error('Run as your logged-in macOS user, never sudo');if(Number(process.versions.node.split('.')[0])<24)throw Error('Node >=24 required');}
function keychain(name:string){
 const r=spawnSync('/usr/bin/security',['find-generic-password','-s',name,'-a',userInfo().username,'-w'],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30000,maxBuffer:16384});
 if(r.status!==0||!r.stdout)throw Error('Keychain item unavailable: '+name);
 const secret=r.stdout.replace(/\r?\n$/,'');if(!secret||/[\u0000\r\n]/.test(secret))throw Error('Invalid Keychain item: '+name);return secret;
}
function privateDir(path:string){
 if(!existsSync(path))mkdirSync(path,{recursive:true,mode:0o700});
 const s=lstatSync(path);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid!())throw Error('Unsafe directory');
 chmodSync(path,0o700);
}
function command(args:string[],quiet=false){
 return spawnSync('/bin/launchctl',args,{stdio:quiet?'ignore':'inherit',timeout:30000}).status===0;
}
function requireCommand(args:string[]){if(!command(args))throw Error('launchctl failed: '+args[0]);}
function loaded(domain:string){return command(['print',domain+'/'+LABEL],true);}
function safeFile(path:string){if(existsSync(path)){const s=lstatSync(path);if(!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid!())throw Error('Unsafe service file');}}
async function main(){
 mac();process.umask(0o077);
 const action=process.argv[2]??'status',home=homedir(),domain='gui/'+process.getuid!(),job=domain+'/'+LABEL;
 const agents=join(home,'Library','LaunchAgents'),plist=join(agents,LABEL+'.plist'),logs=join(home,'Library','Logs',LABEL);
 if(action==='run'){
  const config=publicConfig(process.env);
  if(!existsSync(join(runtime,'node_modules','mysql2'))||!existsSync(join(runtime,'node_modules','openid-client')))throw Error('Runtime dependencies missing');
  // No inherited AI keys, test CA overrides, NODE_OPTIONS or secret command-line arguments.
  const env={...config,HOME:home,PATH:'/usr/bin:/bin:/usr/sbin:/sbin',MYSQL_PASSWORD:keychain(SECRET_NAMES.MYSQL_PASSWORD),F360_ID_CLIENT_SECRET:keychain(SECRET_NAMES.F360_ID_CLIENT_SECRET)};
  const child=spawn(process.execPath,[join(runtime,'local-server.ts')],{cwd:runtime,env,stdio:'inherit'});
  for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>child.kill(signal));
  child.once('error',()=>{console.error('Runtime failed to start');process.exitCode=1;});
  child.once('exit',(code,signal)=>{process.exitCode=code??(signal?1:0);});return;
 }
 if(action==='install'){
  if(loaded(domain)||existsSync(plist))throw Error('Service already installed; stop and uninstall before reinstall');
  if(!existsSync(join(runtime,'node_modules','mysql2'))||!existsSync(join(runtime,'node_modules','openid-client')))throw Error('Run npm install and npm test in mysql/runtime first');
  const config=publicConfig(process.env);
  // Check access interactively; no passwords printed or stored in plist.
  keychain(SECRET_NAMES.MYSQL_PASSWORD);keychain(SECRET_NAMES.F360_ID_CLIENT_SECRET);
  mkdirSync(agents,{recursive:true,mode:0o700});const ad=lstatSync(agents);if(!ad.isDirectory()||ad.isSymbolicLink()||ad.uid!==process.getuid!())throw Error('Unsafe LaunchAgents directory');
  privateDir(logs);
  for(const log of ['stdout.log','stderr.log']){const p=join(logs,log);safeFile(p);if(!existsSync(p))writeFileSync(p,'',{flag:'wx',mode:0o600});chmodSync(p,0o600);}
  const content=renderAgent(realpathSync(process.execPath),realpathSync(fileURLToPath(import.meta.url)),runtime,logs,config);
  writeFileSync(plist,content,{flag:'wx',mode:0o600});
  if(spawnSync('/usr/bin/plutil',['-lint',plist],{stdio:'inherit'}).status!==0){unlinkSync(plist);throw Error('Invalid plist');}
  // Installation alone does not load it in this session. Next login loads it, or use start.
  console.log('Installed LaunchAgent. Run start to load now. Stop any manual server first.');return;
 }
 if(action==='start'){safeFile(plist);if(!existsSync(plist))throw Error('Install first');if(loaded(domain)){console.log('Already loaded');return;}requireCommand(['enable',job]);requireCommand(['bootstrap',domain,plist]);console.log('Loaded. Check status and logs.');return;}
 if(action==='stop'){if(loaded(domain))requireCommand(['bootout',job]);requireCommand(['disable',job]);console.log('Stopped and disabled; start re-enables it.');return;}
 if(action==='uninstall'){if(loaded(domain))requireCommand(['bootout',job]);safeFile(plist);if(existsSync(plist))unlinkSync(plist);console.log('LaunchAgent removed. Keychain entries, logs, database and repository retained.');return;}
 if(action==='status'){
  console.log('LaunchAgent: '+(existsSync(plist)?'installed':'not installed')+'; '+(loaded(domain)?'loaded':'not loaded'));
  try{const r=await fetch('http://127.0.0.1:3100/',{signal:AbortSignal.timeout(3000),redirect:'error'});const body=await r.json();console.log('Local HTTP: '+(r.ok&&body.service==='Vores Kok local staging'?'responding (not a DB health check)':'unexpected response'));}catch{console.log('Local HTTP: unavailable');}
  console.log('Logs: '+logs);return;
 }
 throw Error('Use install | start | stop | status | uninstall');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e instanceof Error?e.message:'Service command failed');process.exitCode=1;});
