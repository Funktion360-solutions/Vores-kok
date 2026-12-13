#!/usr/bin/env python3
"""Combined 0.5.0 candidate: pinned local code deployment, backups and checks.
Intentionally DOES NOT activate source sync or issue keys. Not the final catalog acceptance.
"""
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

VK_TARGET = 'e72d740e7d9fc4b772bec8ba3bad2a4854a14159'
MB_TARGET = 'c7dea4b211b0c4ad807cb81ffd1be61ce1993880'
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
                          'activation_blocked':True,'activation_dependency':'documented onward content rights and provider-approved source access method',
                          'staging_fixture':'isolated pinned archives'},indent=2))
        return
    # No final installation is currently authorized. Stop before any local inspection,
    # fetch, backup, service stop, configuration, or credential mutation.
    if args.mode=='install':
        raise RuntimeError('Combined activation blocked: approved source access and onward content rights must be established; no changes made')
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
    stopped_vk=stopped_mb=changed=False
    try:
        with tempfile.TemporaryDirectory(prefix='vk-combined-fixture-') as scratch:
            artifact=fixture_build(comp,pathlib.Path(scratch))
            rt=fixture_runtime(server,pathlib.Path(scratch))
            run(['npm','run','test:membership'],cwd=rt,env=minimal_env())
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
            print('Code update started. No automatic reset/restore. Review both exact commits, retained release and backups before restart or rollback.',file=sys.stderr)
        raise
    finally:
        env.clear()
        passphrase=None

if __name__=='__main__':
    try: main()
    except (RuntimeError,OSError,ValueError,KeyError,TypeError,subprocess.SubprocessError,getpass.GetPassWarning) as error:
        print(str(error) if type(error) is RuntimeError else 'Combined candidate operation failed; inspect local state privately.',file=sys.stderr)
        sys.exit(1)
