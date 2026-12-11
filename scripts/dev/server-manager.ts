import {spawnSync} from 'node:child_process';
import {cpus,totalmem,freemem,uptime,homedir,platform,release} from 'node:os';
import {existsSync,lstatSync,statfsSync,readFileSync,openSync,closeSync,readSync,renameSync,writeFileSync,mkdirSync,constants} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {LABEL} from './macos-service.ts';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const LIMIT=5*1024*1024,KEEP=3;
const esc=(x:unknown)=>String(x??'Ikke målt').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
function run(bin:string,args:string[]){const r=spawnSync(bin,args,{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:5000,maxBuffer:512000});return r.status===0?r.stdout.trim():null;}
function assertMac(){if(platform()!=='darwin'||typeof process.getuid!=='function'||process.getuid()===0)throw Error('Run as your logged-in macOS user, never sudo');}
function ownDir(p:string){const s=lstatSync(p);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid!()||(s.mode&0o077)!==0)throw Error('Unsafe or non-private report/log directory');}
function ownFile(p:string){const s=lstatSync(p);if(!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid!()||s.nlink!==1||(s.mode&0o077)!==0)throw Error('Unsafe or non-private log file');return s;}
function agentState(){const r=spawnSync('/bin/launchctl',['print','gui/'+process.getuid!()+'/'+LABEL],{stdio:['ignore','ignore','pipe'],encoding:'utf8',timeout:5000});if(r.status===0)return 'loaded';if(r.status!==null&&/could not find service/i.test(r.stderr??''))return 'not_loaded';return 'unknown';}
function logDir(){return join(homedir(),'Library','Logs',LABEL);}
function reportDir(){return join(homedir(),'Library','Application Support',LABEL);}
function logSizes(){const d=logDir();if(!existsSync(d))return [];ownDir(d);return ['stdout.log','stderr.log'].map(name=>{const p=join(d,name);return {name,bytes:existsSync(p)?ownFile(p).size:0};});}
function sample(){return cpus().reduce((a,c)=>({idle:a.idle+c.times.idle,total:a.total+Object.values(c.times).reduce((s,t)=>s+t,0)}),{idle:0,total:0});}
export function cpuPercent(a:{idle:number;total:number},b:{idle:number;total:number}){const d=b.total-a.total;return d>0?Math.max(0,Math.min(100,Math.round(100*(1-(b.idle-a.idle)/d)))):null;}
async function health(){
 try{const r=await fetch('http://127.0.0.1:3100/health/local',{redirect:'error',signal:AbortSignal.timeout(3000)});if(r.status!==200&&r.status!==503)return {status:'unavailable'};
 const h=await r.json();if(!['ok','checking','degraded'].includes(h.status)||!['ok','unknown','unavailable'].includes(h.database))return {status:'unavailable'};
 const num=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
 return {status:h.status,database:h.database,checked_at:typeof h.checked_at==='string'&&Number.isFinite(Date.parse(h.checked_at))?h.checked_at:null,latency_ms:num(h.latency_ms),uptime_seconds:num(h.uptime_seconds),rss_bytes:num(h.rss_bytes),heap_used_bytes:num(h.heap_used_bytes),identity_discovery:h.identity_discovery==='verified_at_startup'?'verified_at_startup':'unknown'};
 }catch{return {status:'unavailable'};}
}
async function collect(){
 const a=sample();await new Promise(r=>setTimeout(r,500));const cpu=cpuPercent(a,sample()),fs=statfsSync(root);
 return {captured_at:new Date().toISOString(),host:{os:'macOS '+(run('/usr/bin/sw_vers',['-productVersion'])??release()),cpu_percent:cpu,ram_total_bytes:totalmem(),ram_free_bytes:freemem(),disk_available_bytes:fs.bavail*fs.bsize,disk_total_bytes:fs.blocks*fs.bsize,uptime_seconds:Math.floor(uptime())},service:{agent:agentState(),...await health()},checkout:{commit:run('/usr/bin/git',['-C',root,'rev-parse','--short','HEAD']),node:process.version},logs:logSizes(),backup:'not_verified'};
}
const gb=(n:unknown)=>typeof n==='number'?(n/1073741824).toFixed(2)+' GiB':'Ikke målt';
const mb=(n:unknown)=>typeof n==='number'?(n/1048576).toFixed(1)+' MiB':'Ikke målt';
const duration=(n:unknown)=>typeof n==='number'?Math.floor(n/3600)+' t '+Math.floor(n%3600/60)+' min':'Ikke målt';
export function renderReport(data:Awaited<ReturnType<typeof collect>>){
 const h=data.host,s=data.service;
 const metric=(label:string,value:unknown)=>'<div class="metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
 const row=(label:string,value:unknown)=>'<tr><th>'+esc(label)+'</th><td>'+esc(value)+'</td></tr>';
 return '<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Funktion360 Server Manager</title><style>body{margin:0;background:#f2f5f8;color:#15263a;font:15px/1.5 system-ui,sans-serif}main{max-width:1100px;margin:auto;padding:32px 22px}header{background:#15263a;color:white;padding:28px;border-radius:16px}h1{font-size:clamp(24px,4vw,36px);margin:0}h2{font-size:18px;margin:0 0 16px}.sub{color:#617286;font-size:13px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:20px 0}.metric,section{background:white;border:1px solid #dce4ec;border-radius:12px;padding:20px}.metric span{display:block;color:#617286;font-size:13px}.metric strong{display:block;font-size:25px;margin-top:8px}section{margin:16px 0}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:10px 0;border-bottom:1px solid #e8edf2;overflow-wrap:anywhere}th{font-weight:500;width:46%}code{overflow-wrap:anywhere}footer{color:#617286;font-size:13px}</style></head><body><main><header><div>FUNKTION360 · INFRASTRUKTUR</div><h1>Server Manager</h1><p>Server 01 · Vores Kok staging</p></header><p class="sub">Øjebliksbillede · '+esc(data.captured_at)+' · Opdater med report-kommandoen</p><div class="grid">'+
 metric('Tjeneste',s.agent)+metric('Database',('database' in s?s.database:'Ukendt'))+metric('CPU · 0,5 s',h.cpu_percent===null?'Ikke målt':h.cpu_percent+' %')+metric('Ledig disk',gb(h.disk_available_bytes))+
 '</div><section><h2>Server og runtime</h2><table>'+row('Operativsystem',h.os)+row('RAM · fri / total',gb(h.ram_free_bytes)+' / '+gb(h.ram_total_bytes))+row('Disk · ledig / total',gb(h.disk_available_bytes)+' / '+gb(h.disk_total_bytes))+row('Mac oppetid',duration(h.uptime_seconds))+row('Checkout commit (ikke kørende version)',data.checkout.commit)+row('Manager Node-version',data.checkout.node)+'</table></section><section><h2>Applikation og database</h2><table>'+row('Health-status',s.status)+row('App oppetid','uptime_seconds' in s?duration(s.uptime_seconds):null)+row('Node RSS','rss_bytes' in s?mb(s.rss_bytes):null)+row('Database seneste kontrol','checked_at' in s?s.checked_at:null)+row('Database svartid','latency_ms' in s&&s.latency_ms!==null?s.latency_ms+' ms':null)+row('Funktion360 ID','identity_discovery' in s&&s.identity_discovery==='verified_at_startup'?'Discovery verificeret ved opstart; ingen live login-test':'Ikke verificeret')+row('Backup','Ikke verificeret')+'</table></section><section><h2>Logfiler</h2><table>'+data.logs.map(l=>row(l.name,mb(l.bytes)+(l.bytes>=LIMIT?' · rotation anbefalet':''))).join('')+'</table><p class="sub">Ingen logindhold eller adgangskoder vises her.</p></section><footer>Lokalt øjebliksbillede. Fri RAM er ikke macOS memory pressure. Ingen historik, ekstern overvågning eller automatisk genstart ud over launchd.</footer></main></body></html>';
}
function tail(name:string){
 if(!['stdout','stderr'].includes(name))throw Error('Use stdout or stderr');const d=logDir();ownDir(d);
 const p=join(d,name+'.log');const s=ownFile(p);const fd=openSync(p,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const len=Math.min(s.size,32768),buffer=Buffer.alloc(len);const n=readSync(fd,buffer,0,len,s.size-len);console.log(buffer.subarray(0,n).toString('utf8').replace(/[\x00-\x08\x0b-\x1f\x7f]/g,''));}finally{closeSync(fd);}
}
/** Explicit stopped-service rotation; preserve three generations and never truncate active descriptors. */
function rotate(){
 if(agentState()!=='not_loaded')throw Error('Stop service first; unable to verify it is unloaded');
 const d=logDir();ownDir(d);
 for(const name of ['stdout.log','stderr.log']){
  const p=join(d,name);if(!existsSync(p)||ownFile(p).size<LIMIT)continue;
  for(let i=1;i<=KEEP;i++)if(existsSync(p+'.'+i))ownFile(p+'.'+i);
  if(agentState()!=='not_loaded')throw Error('Service state changed');
  for(let i=KEEP-1;i>=1;i--)if(existsSync(p+'.'+i))renameSync(p+'.'+i,p+'.'+(i+1));
  renameSync(p,p+'.1');writeFileSync(p,'',{flag:'wx',mode:0o600});console.log('Rotated '+name);
 }
}
async function main(){
 assertMac();process.umask(0o077);const action=process.argv[2]??'status';
 if(action==='status'){console.log(JSON.stringify(await collect(),null,2));return;}
 if(action==='report'){
  const d=reportDir();if(!existsSync(d))mkdirSync(d,{recursive:true,mode:0o700});ownDir(d);
  const p=join(d,'server-report-'+Date.now()+'.html');writeFileSync(p,renderReport(await collect()),{flag:'wx',mode:0o600});
  console.log(p);if(process.argv[3]==='--open')spawnSync('/usr/bin/open',[p],{stdio:'ignore',timeout:5000});return;
 }
 if(action==='logs'){tail(process.argv[3]??'stderr');return;}
 if(action==='rotate'){rotate();return;}
 throw Error('Use status | report [--open] | logs stdout|stderr | rotate');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e instanceof Error?e.message:'Manager command failed');process.exitCode=1;});
