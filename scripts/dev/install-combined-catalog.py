#!/usr/bin/env python3
"""Combined 0.5.0 private installation: backup, deployment, personal key and authorized source activation."""
import argparse
import getpass
import json
import os
import pathlib
import plistlib
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
import warnings
import re
from datetime import datetime, timezone, timedelta

VK_TARGET = 'e72d740e7d9fc4b772bec8ba3bad2a4854a14159'
MB_TARGET = 'fe65d67134078de0f54a5708be0ec1a095788657'
VK_PREVIOUS = '59cae3434fcc7737d95dd2ee8591c5b8fad4a700'
MB_PREVIOUS = '88bcc41241d388b7d3515270642829c4481eeaab'
VK_BRANCH = 'v2/f1-baseline'
MB_BRANCH = 'v2/vores-kok-personal-catalog'
VK_LABEL = 'dk.funktion360.voreskok.staging'
MB_LABEL = 'dk.funktion360.mambeno.staging'
CONFIG_KEYS = ('MYSQL_HOST','MYSQL_PORT','MYSQL_USER','MYSQL_DATABASE','F360_ID_ISSUER','F360_ID_CLIENT_ID')

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def run(args, cwd=None, env=None, capture=False, timeout=600):
    r = subprocess.run([str(x) for x in args], cwd=cwd, env=env, timeout=timeout,
                       stdout=subprocess.PIPE if capture else None,
                       stderr=subprocess.PIPE if capture else None,
                       text=True)
    require(r.returncode == 0, 'Command failed: ' + pathlib.Path(str(args[0])).name)
    return r.stdout.strip() if capture else None

def git(root, *args):
    return run(['git','-C',root,*args],capture=True)

def private(path, directory=False):
    s = path.lstat()
    require((stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode))
            and s.st_uid == os.getuid() and not s.st_mode & 0o077
            and (directory or s.st_nlink == 1), 'Unsafe private path')

def clean(root):
    require(root.is_dir() and not root.is_symlink(), 'Repository directory missing or unsafe')
    require(not git(root,'status','--porcelain','--untracked-files=no'), 'Tracked repository changes exist')

def pin(root, branch, target, previous):
    clean(root)
    require(git(root,'rev-parse','HEAD') == previous, 'Unexpected installed baseline')
    git(root,'fetch','origin',branch)
    git(root,'merge-base','--is-ancestor',previous,target)
    git(root,'merge-base','--is-ancestor',target,'origin/'+branch)
    require(git(root,'rev-parse',target+'^{commit}') == target,'Candidate mismatch')

def config_from_agent(data):
    require(isinstance(data,dict) and data.get('Label') == VK_LABEL,'Unexpected LaunchAgent')
    raw = data.get('EnvironmentVariables')
    require(isinstance(raw,dict),'Missing staging configuration')
    cfg = {k:raw.get(k) for k in CONFIG_KEYS}
    require(all(isinstance(v,str) and v and len(v)<=1024 and '\n' not in v and '\r' not in v for v in cfg.values()),'Invalid staging configuration')
    require(cfg['MYSQL_DATABASE'].endswith('_voreskok_staging'),'Staging only')
    require(raw.get('VK_RECIPE_PROVIDER_MODE') == 'disabled','Unexpected provider mode')
    return cfg

def read_agent(home, label):
    path = home/'Library/LaunchAgents'/(label+'.plist')
    private(path)
    with path.open('rb') as f:
        return plistlib.load(f)

def validate_agent_paths(agent, label, script, work, argc):
    require(isinstance(agent, dict) and agent.get('Label') == label, 'Unexpected LaunchAgent')
    args = agent.get('ProgramArguments')
    require(isinstance(args, list) and len(args)==argc and all(isinstance(v,str) for v in args)
            and args[2]=='run','Unexpected service command')
    require(pathlib.Path(args[1]).is_absolute() and pathlib.Path(args[1]).resolve()==script.resolve(),
            'Service script does not match installed repository')
    require(isinstance(agent.get('WorkingDirectory'),str) and
            pathlib.Path(agent['WorkingDirectory']).is_absolute() and
            pathlib.Path(agent['WorkingDirectory']).resolve()==work.resolve(),
            'Service directory does not match installed repository')
    for i in ([0,3] if argc==4 else [0]):
        require(pathlib.Path(args[i]).is_absolute() and os.access(args[i],os.X_OK),'Service executable unavailable')
    require(agent.get('RunAtLoad') is True and agent.get('KeepAlive') is True and agent.get('Umask')==63,
            'Unexpected service configuration')

def runtime_dependency_versions(root, expected):
    require(isinstance(expected,dict) and set(expected)=={'mysql2','openid-client'},'Unexpected runtime dependencies')
    for name,version in expected.items():
        p=root/'mysql/runtime/node_modules'/name/'package.json'
        with p.open() as f:
            data=json.load(f)
        require(data.get('name')==name and data.get('version')==version,'Installed dependency version differs')

def minimal_env():
    return {'HOME':str(pathlib.Path.home()),'PATH':os.environ.get('PATH','/usr/bin:/bin:/usr/sbin:/sbin'),
            'LANG':'en_US.UTF-8'}

def mysql_env(home, passphrase):
    cfg = config_from_agent(read_agent(home,VK_LABEL))
    password = run(['/usr/bin/security','find-generic-password','-s',VK_LABEL+'.mysql',
                    '-a',getpass.getuser(),'-w'],capture=True,timeout=30)
    require(bool(password),'Database credential unavailable')
    return {**minimal_env(),**cfg,'MYSQL_PASSWORD':password,'VK_BACKUP_PASSPHRASE':passphrase}

def port_free(port):
    r = subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN'],
                       capture_output=True,text=True,timeout=10)
    return r.returncode==1 and not r.stdout and not r.stderr

def wait_ports():
    for _ in range(30):
        if all(port_free(p) for p in (3100,3443,5105)):
            return
        time.sleep(1)
    raise RuntimeError('A service port remains occupied; no process killed')

def loaded(label):
    return subprocess.run(['/bin/launchctl','print','gui/'+str(os.getuid())+'/'+label],
                          stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=15).returncode==0

def installation_identity(comp):
    p=comp/'api/appsettings.Development.json'
    private(p)
    with p.open() as f:
        cfg=json.load(f)
    require(isinstance(cfg,dict),'Invalid companion settings')
    identity=cfg.get('VoresKok',{})
    require(isinstance(identity,dict),'Invalid installation configuration')
    existing=identity.get('InstallationId')
    if 'InstallationId' not in identity:
        return str(uuid.uuid4())
    try:
        require(isinstance(existing,str) and str(uuid.UUID(existing))==existing
                and uuid.UUID(existing).int!=0,'Invalid existing installation identity')
    except (ValueError,TypeError,AttributeError):
        raise RuntimeError('Invalid existing installation identity') from None
    return existing

def checked_report(args,cwd,env,expected):
    raw=run(args,cwd=cwd,env=env,capture=True)
    require(len(raw)<=65536,'Unexpected operator report')
    try:
        report=json.loads(raw)
    except ValueError:
        raise RuntimeError('Invalid operator report') from None
    require(isinstance(report,dict) and all(k in report and type(report[k]) is type(v)
            and report[k]==v for k,v in expected.items()),'Operator acceptance check failed')
    return report

def prepare_companion_identity(rt,backup,passphrase,installation):
    env={**minimal_env(),'VK_BACKUP_PASSPHRASE':passphrase,
         'VK_COMPANION_SETTINGS_CONFIRM':'LOCAL_SERVICES_STOPPED_VERIFIED_BACKUP'}
    return checked_report(['node','provider-companion-settings-cli.mjs',installation,
                           backup/'companion-settings.enc'],rt,env,
                          {'format':'vk-companion-installation-setup-v1',
                           'status':'installation_configured','settings_backup_verified':True,
                           'source_sync_enabled':False,'api_access_enabled':False})

def wrapping_key_prepare(home,rt):
    # First-time creation uses macOS security's stdin command channel, not secret argv.
    # The operator retrieves a protected copy from an independent password manager.
    service='dk.funktion360.voreskok.operator.mambeno-vault-wrap-v1'
    account=getpass.getuser()
    keychain=home/'Library/Keychains/login.keychain-db'
    require(re.fullmatch(r'[A-Za-z0-9._-]+',account) and '"' not in str(keychain) and '\\' not in str(keychain)
            and not any(ord(ch)<32 for ch in str(keychain)),'Unsupported local Keychain path')
    args=['/usr/bin/security','find-generic-password','-s',service,'-a',account,'-w',str(keychain)]
    existing=subprocess.run(args,capture_output=True,timeout=30)
    require(existing.returncode in (0,44),'Keychain read failed; unlock login Keychain')
    if existing.returncode==44:
        print('Create a random 64-character lowercase hexadecimal wrapping key in your separate protected password manager.')
    else:
        print('Retrieve the existing wrapping-key recovery copy from your separate protected password manager.')
    with warnings.catch_warnings():
        warnings.simplefilter('error',getpass.GetPassWarning)
        candidate=getpass.getpass('Enter the separately stored 64-character wrapping key: ')
        require(re.fullmatch(r'[0-9a-f]{64}',candidate) is not None,'Invalid wrapping key format')
        require(candidate==getpass.getpass('Repeat recovery copy: '),'Recovery copies differ')
    if existing.returncode==44:
        # No -U: never overwrite. Verify separately; security -i exit alone is not proof.
        command=f'add-generic-password -s "{service}" -a "{account}" -w "{candidate}" "{keychain}"\nquit\n'
        subprocess.run(['/usr/bin/security','-i'],input=command.encode('utf8'),
                       stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=60)
        command=None
    verification=subprocess.run(['node','provider-private-catalog-cli.mjs','verify-recovery-copy'],cwd=rt,
        env={**minimal_env(),'VK_RECOVERY_COPY_CONFIRM':'INDEPENDENTLY_STORED_COPY'},
        input=(candidate+'\n').encode('ascii'),capture_output=True,timeout=30)
    candidate=None
    require(verification.returncode==0,'Keychain recovery-copy verification failed')
    report=json.loads(verification.stdout)
    require(report.get('status')=='copy_matches','Keychain copy mismatch')

def owner_plan(rt,state):
    path=state/'operator-id'
    private(path)
    actor=path.read_text().strip()
    require(str(uuid.UUID(actor))==actor and uuid.UUID(actor).int!=0,'Invalid operator identity')
    plan=checked_report(['node','provider-membership-cli.mjs','plan-key',actor],rt,minimal_env(),
                        {'status':'awaiting_provisioning_prerequisites','scope':'catalog_read'})
    expiry=plan.get('latest_key_expiry')
    require(isinstance(expiry,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z',expiry),'Invalid review expiry')
    end=datetime.fromisoformat(expiry.replace('Z','+00:00'))
    require(datetime.now(timezone.utc)+timedelta(hours=6)<end,'Membership expires too soon for initial sync')
    return expiry

def source_settings(data,installation,evidence,expiry):
    require(isinstance(data,dict) and data.get('RecipeSync',{}).get('Enabled') is False,'Unexpected sync settings')
    identity=data.get('VoresKok',{})
    require(identity.get('InstallationId')==installation and 'SyncEvidenceRef' not in identity
            and 'SyncValidUntil' not in identity,'Existing source authorization requires review')
    require(data.get('Mambeno',{}).get('BaseUrl','https://mambeno.dk')=='https://mambeno.dk','Existing source URL differs')
    require(all(str(uuid.UUID(x))==x and uuid.UUID(x).int!=0 for x in (installation,evidence)),'Invalid authorization identity')
    require(isinstance(expiry,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z',expiry),'Invalid authorization expiry')
    now=datetime.now(timezone.utc)
    end=datetime.fromisoformat(expiry.replace('Z','+00:00'))
    require(now<end<=now+timedelta(days=30),'Authorization expired or excessive')
    return {**data,'RecipeSync':{**data['RecipeSync'],'Enabled':True,'DailyRunTime':'03:30:00','TimeZone':'Europe/Copenhagen'},
            'VoresKok':{**identity,'SyncEvidenceRef':evidence,'SyncValidUntil':expiry}}

def activate_source(comp,installation,evidence,expiry):
    require(port_free(5105) and not loaded(MB_LABEL),'Stop companion before activation')
    p=comp/'api/appsettings.Development.json'
    private(p)
    before=p.read_bytes()
    after=source_settings(json.loads(before),installation,evidence,expiry)
    fd,tmp=tempfile.mkstemp(prefix='.authorized-sync-',dir=p.parent)
    try:
        with os.fdopen(fd,'w') as f:
            json.dump(after,f,indent=2);f.write('\n');f.flush();os.fsync(f.fileno())
        require(p.read_bytes()==before,'Settings changed before activation')
        os.replace(tmp,p)
        private(p)
        require(json.loads(p.read_bytes())==after,'Source settings verification failed')
    finally:
        if os.path.exists(tmp):os.unlink(tmp)

def provision_private_catalog(rt,installation,evidence,expiry):
    env={**minimal_env(),'VK_PRIVATE_CATALOG_CONFIRM':'AUTHORIZED_PRIVATE_USE_AND_VERIFIED_BACKUP',
         'VK_PRIVATE_CONTENT_CONFIRM':'I_HAVE_PRIVATE_CONTENT_RIGHTS_AND_ACTIVE_PAID_MEMBERSHIP'}
    cli=['node','provider-private-catalog-cli.mjs']
    checked_report(cli+['initialize-bindings'],rt,env,{'initialized':True,'api_access_enabled':False})
    checked_report(cli+['record-permit',installation,evidence,expiry],rt,env,{'permit_created':True,'api_access_enabled':False})
    checked_report(cli+['preflight'],rt,env,{'ready_for_operator_issue':True})
    checked_report(cli+['issue'],rt,env,{'status':'credential_recorded','companion_key_verified':True,'credential_roundtrip':True,'keys_issued':1})

def wait_catalog(rt):
    # First full sync can be long. Do not retry key mutations or start additional sync jobs.
    deadline=time.monotonic()+6*3600
    while time.monotonic()<deadline:
        require(loaded(MB_LABEL),'Companion stopped during first sync')
        try:
            status,health=local_health('http://127.0.0.1:5105/health')
        except (OSError,ValueError,RuntimeError):
            status,health=0,{}
        if status==200 and health.get('status')=='Healthy':
            report=checked_report(['node','mambeno-catalog-acceptance-cli.ts'],rt,minimal_env(),
                                  {'status':'local_catalog_verified','sync_current':True,'recipe_detail_verified':True,
                                   'anonymous_denied':True,'administration_denied':True})
            require(type(report.get('recipe_count')) is int and report['recipe_count']>0 and
                    type(report.get('category_count')) is int and report['category_count']>0,'Empty catalog')
            return report
        print('Initial catalog synchronization has not yet passed health verification.',flush=True)
        time.sleep(60)
    raise RuntimeError('Initial catalog sync acceptance timed out; inspect private logs; no success recorded')

def check_sync_disabled(comp):
    p=comp/'api/appsettings.Development.json'
    private(p)
    with p.open() as f:
        cfg=json.load(f)
    require(cfg.get('RecipeSync',{}).get('Enabled') is False,'Local sync must remain disabled')
    require(isinstance(cfg.get('ApiKeys',{}).get('MasterKey'),str) and len(cfg['ApiKeys']['MasterKey'])>=32,'Existing companion configuration missing')
    return True

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def local_health(url):
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    try:
        response=opener.open(url,timeout=5)
    except urllib.error.HTTPError as error:
        response=error
    with response:
        raw=response.read(65537)
        require(len(raw)<=65536,'Unexpected local health response')
        return response.code,json.loads(raw)

def verify_health():
    status,vk=local_health('http://127.0.0.1:3100/health/local')
    require(status==200 and vk.get('status')=='ok' and vk.get('database')=='ok'
            and vk.get('identity_discovery')=='verified_at_startup','Existing runtime health unavailable')
    status,mb=local_health('http://127.0.0.1:5105/health')
    require(status==503 and mb.get('status')=='Unhealthy' and
            'dataLastUpdatedUtc' in mb and mb['dataLastUpdatedUtc'] is None,'Existing empty-source baseline differs')

def inspect_local(home):
    # No fetch, writes, Keychain secret reads, build or changes to running services.
    server=home/'Funktion360/vores-kok-server'
    comp=home/'Funktion360/mambeno-api'
    for root,previous in [(server,VK_PREVIOUS),(comp,MB_PREVIOUS)]:
        clean(root)
        require(git(root,'rev-parse','HEAD')==previous,'Unexpected installed baseline')
    require(git(server,'branch','--show-current')==VK_BRANCH,'Unexpected runtime branch')
    vk=read_agent(home,VK_LABEL)
    config_from_agent(vk)
    validate_agent_paths(vk,VK_LABEL,server/'scripts/dev/macos-service.ts',server/'mysql/runtime',3)
    mb=read_agent(home,MB_LABEL)
    validate_agent_paths(mb,MB_LABEL,comp/'scripts/macos-service.py',comp/'api',4)
    require(not mb.get('EnvironmentVariables'),'Unexpected companion environment override')
    require(loaded(VK_LABEL) and loaded(MB_LABEL),'Both existing services must be loaded')
    require(port_free(3443),'HTTPS rehearsal still running')
    check_sync_disabled(comp)
    require(int(run(['node','-p','process.versions.node.split(".")[0]'],capture=True))>=24,'Node 24 required')
    require(run(['dotnet','--version'],capture=True).startswith('10.'),'.NET 10 SDK required')
    state=home/'Library/Application Support/dk.funktion360.voreskok.memberships'
    private(state,True)
    require(not (state/'personal-catalog-operation.lock').exists() and not (state/'personal-catalog-operation.lock').is_symlink(),'Unresolved key operation')
    verify_health()
    runtime_dependency_versions(server,json.loads((server/'mysql/runtime/package.json').read_text())['dependencies'])
    return server,comp,state

def archive_source(root,commit,directory,name):
    # Export only tracked files at the exact pinned commit, leaving all working copies untouched.
    archive=directory/(name+'.tar')
    with archive.open('xb') as f:
        r=subprocess.run(['git','-C',str(root),'archive','--format=tar',commit],stdout=f,stderr=subprocess.DEVNULL,timeout=60)
        require(r.returncode==0,'Pinned source archive failed')
    source=directory/name
    source.mkdir(mode=0o700)
    run(['/usr/bin/tar','-xf',archive,'-C',source])
    return source

def fixture_build(comp, directory):
    source=archive_source(comp,MB_TARGET,directory,'companion')
    require(not (source/'api/appsettings.Development.json').exists(),'Unexpected development settings in fixture')
    run(['dotnet','build','api/api.csproj','-c','Release'],cwd=source,env=minimal_env())
    run([sys.executable,'scripts/test-personal-key-contract.py'],cwd=source,env=minimal_env())
    run([sys.executable,'scripts/test-macos-service.py'],cwd=source,env=minimal_env())
    return source/'api/bin/Release/net10.0'

def fixture_runtime(server,directory):
    source=archive_source(server,VK_TARGET,directory,'vores-kok')
    expected=json.loads((source/'mysql/runtime/package.json').read_text())['dependencies']
    previous=json.loads((server/'mysql/runtime/package.json').read_text())['dependencies']
    require(expected==previous,'Runtime dependency change requires separate review')
    runtime_dependency_versions(server,expected)
    rt=source/'mysql/runtime'
    run(['npm','install','--ignore-scripts','--no-audit','--no-fund','--package-lock=false'],cwd=rt,env=minimal_env())
    runtime_dependency_versions(source,expected)
    return rt

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=('plan','preflight','install-disabled','install'))
    args=parser.parse_args()
    if args.mode=='plan':
        print(json.dumps({'format':'vk-combined-candidate-v1','vores_kok_commit':VK_TARGET,
                          'companion_commit':MB_TARGET,'source_sync_enabled':False,
                          'key_issuance':False,'final_catalog_acceptance':False,
                          'activation_blocked':False,'activation_dependency':'local explicit rights attestation, paid membership, verified backups and recovery copy',
                          'staging_fixture':'isolated pinned archives'},indent=2))
        return
    final=args.mode=='install'
    require(sys.platform=='darwin' and os.getuid()!=0,'Run only as logged-in macOS operator')
    os.umask(0o077)
    home=pathlib.Path.home()
    server,comp,state=inspect_local(home)
    if args.mode=='preflight':
        print(json.dumps({'format':'vk-combined-local-preflight-v1','existing_baselines_verified':True,
                          'existing_services_healthy':True,'existing_dependencies_verified':True,
                          'empty_source_expected':True,'activation_ready':False,
                          'actual_backup_verified':False,'writes_performed':False},indent=2))
        return
    require(sys.stdin.isatty(),'Interactive local operator required')
    if final:
        require(input('Confirm developer authorization for Funktion360 to retrieve, store and display via the existing source, active paid membership, and private owner-only access (AUTHORIZED_PRIVATE_CATALOG): ')=='AUTHORIZED_PRIVATE_CATALOG','No changes made: authorization not confirmed')
    else:
        require(input('Internal candidate code deployment ONLY; no real catalog. Type INSTALL_DISABLED to continue: ')=='INSTALL_DISABLED','No changes authorized')
    pin(server,VK_BRANCH,VK_TARGET,VK_PREVIOUS)
    pin(comp,MB_BRANCH,MB_TARGET,MB_PREVIOUS)
    installation=installation_identity(comp)
    parent=home/'Library/Application Support/dk.funktion360.voreskok.combined-backups'
    parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    private(parent,True)
    backup=pathlib.Path(tempfile.mkdtemp(prefix='0.5.0-',dir=parent))
    with warnings.catch_warnings():
        warnings.simplefilter('error',getpass.GetPassWarning)
        passphrase=getpass.getpass('Separate backup passphrase (at least 16 characters): ')
        require(16<=len(passphrase)<=1024 and passphrase==getpass.getpass('Repeat backup passphrase: '),'Invalid backup passphrase')
    require(input('Confirm no other writers or operators during backup (NO_OTHER_WRITERS): ')=='NO_OTHER_WRITERS','Offline backup not confirmed')
    env=mysql_env(home,passphrase)
    stopped_vk=stopped_mb=changed=source_activated=False
    try:
        with tempfile.TemporaryDirectory(prefix='vk-combined-fixture-') as scratch:
            artifact=fixture_build(comp,pathlib.Path(scratch))
            rt=fixture_runtime(server,pathlib.Path(scratch))
            run(['npm','run','test:membership'],cwd=rt,env=minimal_env())
            if final:
                expiry=owner_plan(rt,state)
                require(not (state/'personal-catalog-permit.json').exists() and not (state/'personal-catalog-permit.json').is_symlink(),'Existing permit requires review')
                evidence=str(uuid.uuid4())
                wrapping_key_prepare(home,rt)
                # Private operator-attested evidence record, no contract, credentials or identity in Git.
                with (backup/'source-authorization.json').open('x') as f:
                    json.dump({'format':'vk-source-authorization-attestation-v1','reference':evidence,
                               'scope':'private owner catalog; existing developer-approved source method',
                               'basis':'operator confirms developer authorization and paid membership',
                               'recorded_at':datetime.now(timezone.utc).isoformat(),'valid_until':expiry},f)
                    f.flush();os.fsync(f.fileno())
            # Full HTTP suite uses port 3100, so stop existing service first.
            stopped_vk=True
            run(['node','scripts/dev/macos-service.ts','stop'],cwd=server)
            stopped_mb=True
            run([sys.executable,'scripts/macos-service.py','stop'],cwd=comp)
            wait_ports()
            run(['npm','test'],cwd=rt,env=minimal_env())
            run(['node','backup-bundle-cli.ts','create',backup/'mysql-media.enc'],cwd=rt,env=env,capture=True)
            run(['node','backup-bundle-cli.ts','verify',backup/'mysql-media.enc'],cwd=rt,env=env,capture=True)
            local_env={**minimal_env(),'VK_BACKUP_PASSPHRASE':passphrase,
                       'VK_PRIVATE_BACKUP_CONFIRM':'LOCAL_SERVICES_STOPPED_NO_OTHER_OPERATORS'}
            run(['node','provider-private-catalog-backup-cli.mjs','create',backup/'catalog-state.enc'],cwd=rt,env=local_env,capture=True)
            run(['node','provider-private-catalog-backup-cli.mjs','verify',backup/'catalog-state.enc'],cwd=rt,env=local_env,capture=True)
            run([sys.executable,'scripts/macos-service.py','backup'],cwd=comp)
            print('All three backup stages completed. Private backup directory:',backup)
            clean(server);clean(comp)
            runtime_dependency_versions(server,json.loads((rt/'package.json').read_text())['dependencies'])
            require(git(server,'rev-parse','HEAD')==VK_PREVIOUS and git(comp,'rev-parse','HEAD')==MB_PREVIOUS,'Baseline changed during preparation')
            require(not (state/'personal-catalog-operation.lock').exists(),'Unresolved key operation')
            check_sync_disabled(comp)
            # First persistent configuration/source mutation begins here. Keep recovery
            # material and do not automatically restart an uncertain mixed-version state.
            changed=True
            prepare_companion_identity(rt,backup,passphrase,installation)
            require(installation_identity(comp)==installation,'Installation identity mismatch')
            check_sync_disabled(comp)
            git(comp,'switch','--detach',MB_TARGET)
            release=comp/'api/bin/Release/net10.0'
            require(release.is_dir() and not release.is_symlink(),'Existing release path unavailable')
            next_release=release.with_name('net10.0.combined-next')
            previous_release=release.with_name('net10.0.pre-0.5.0')
            require(not next_release.exists() and not previous_release.exists() and not next_release.is_symlink() and not previous_release.is_symlink(),'Release recovery directory already exists')
            shutil.copytree(artifact,next_release)
            release.rename(previous_release)
            next_release.rename(release)
            git(server,'merge','--ff-only',VK_TARGET)
            require(git(server,'rev-parse','HEAD')==VK_TARGET and git(comp,'rev-parse','HEAD')==MB_TARGET,'Installed commit mismatch')
            check_sync_disabled(comp)
            run([sys.executable,'scripts/macos-service.py','start'],cwd=comp)
            run(['node','scripts/dev/macos-service.ts','start'],cwd=server)
            verified=False
            for _ in range(20):
                try:
                    run(['node','catalog-deployment-check.mjs'],cwd=server/'mysql/runtime',capture=True,timeout=25)
                    verified=True;break
                except RuntimeError:
                    time.sleep(2)
            require(verified,'Runtime verification failed')
            run(['node','mambeno-empty-probe-cli.ts'],cwd=server/'mysql/runtime',
                env={**minimal_env(),'VK_MAMBENO_PROBE_CONFIRM':'EMPTY_LOCAL_CATALOG_ONLY'})
            if final:
                rt=server/'mysql/runtime'
                require(owner_plan(rt,state)==expiry,'Membership changed during installation')
                provision_private_catalog(rt,installation,evidence,expiry)
                run([sys.executable,'scripts/macos-service.py','stop'],cwd=comp)
                for _ in range(30):
                    if port_free(5105):break
                    time.sleep(1)
                require(port_free(5105),'Companion port still occupied')
                source_activated=True
                activate_source(comp,installation,evidence,expiry)
                run([sys.executable,'scripts/macos-service.py','start'],cwd=comp)
                report=wait_catalog(rt)
                print(json.dumps(report,indent=2))
                print('Combined installation: local catalog verified. Open http://127.0.0.1:3100/app, sign in and open the personal Mambeno catalog for browser acceptance.')
            else:
                print('Candidate code and installation identity checked. Source sync and real catalog access remain disabled.')
    except BaseException:
        if not changed:
            if stopped_mb:
                try: run([sys.executable,'scripts/macos-service.py','start'],cwd=comp)
                except Exception: print('Previous companion restart requires local review.',file=sys.stderr)
            if stopped_vk:
                try: run(['node','scripts/dev/macos-service.ts','start'],cwd=server)
                except Exception: print('Previous runtime restart requires local review.',file=sys.stderr)
        else:
            if source_activated:
                try: run([sys.executable,'scripts/macos-service.py','stop'],cwd=comp)
                except Exception: print('Stop companion manually; activation acceptance failed.',file=sys.stderr)
            print('Code update started. No automatic reset/restore or key retry. Review both exact commits, retained release, authorization and backups before restart or rollback.',file=sys.stderr)
        raise
    finally:
        env.clear()
        passphrase=None

if __name__=='__main__':
    try: main()
    except (RuntimeError,OSError,ValueError,KeyError,TypeError,subprocess.SubprocessError,getpass.GetPassWarning) as error:
        print(str(error) if type(error) is RuntimeError else 'Combined candidate operation failed; inspect local state privately.',file=sys.stderr)
        sys.exit(1)
