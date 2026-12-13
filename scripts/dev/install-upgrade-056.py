#!/usr/bin/env python3
"""Upgrade an already activated private Vores Kok staging installation; never activate a source."""
import argparse
import getpass
import importlib.util
import json
import os
import pathlib
import sys
import tempfile
import time
import warnings

spec = importlib.util.spec_from_file_location('combined', pathlib.Path(__file__).with_name('install-combined-catalog.py'))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
TARGET = 'f54ab7677f689ff1d2c30f8a63e40fadb3345d13'
PREVIOUS = base.VK_TARGET

def plan():
    return {'format':'vk-upgrade-056-v1','target':TARGET,'expected_runtime':PREVIOUS,
            'companion_changed':False,'key_issuance':False,'source_activation':False}

def catalog(rt):
    report = base.checked_report(['node','mambeno-catalog-acceptance-cli.ts'],rt,base.minimal_env(),
        {'status':'local_catalog_verified','sync_current':True,'recipe_detail_verified':True,
         'anonymous_denied':True,'administration_denied':True})
    base.require(all(type(report.get(k)) is int and report[k]>0 for k in ('recipe_count','category_count')),'Catalog empty')
    return report

def inspect(home):
    base.require(sys.platform=='darwin' and os.getuid()!=0,'Run as logged-in macOS operator')
    server=home/'Funktion360/vores-kok-server'
    comp=home/'Funktion360/mambeno-api'
    base.clean(server)
    base.require(base.git(server,'rev-parse','HEAD')==PREVIOUS,'Unexpected runtime baseline; review locally')
    base.require(base.git(server,'branch','--show-current')==base.VK_BRANCH,'Unexpected runtime branch')
    vk=base.read_agent(home,base.VK_LABEL)
    base.config_from_agent(vk)
    base.validate_agent_paths(vk,base.VK_LABEL,server/'scripts/dev/macos-service.ts',server/'mysql/runtime',3)
    mb=base.read_agent(home,base.MB_LABEL)
    base.validate_agent_paths(mb,base.MB_LABEL,comp/'scripts/macos-service.py',comp/'api',4)
    base.require(base.loaded(base.VK_LABEL) and base.loaded(base.MB_LABEL),'Both services must be loaded')
    base.require(base.port_free(3443),'HTTPS rehearsal still running')
    base.require(int(base.run(['node','-p','process.versions.node.split(".")[0]'],capture=True))>=24,'Node 24 required')
    state=home/'Library/Application Support/dk.funktion360.voreskok.memberships'
    base.private(state,True)
    check_lock(state)
    rt=server/'mysql/runtime'
    base.runtime_dependency_versions(server,json.loads((rt/'package.json').read_text())['dependencies'])
    base.run(['node','catalog-deployment-check.mjs'],cwd=rt,env=base.minimal_env(),capture=True)
    catalog(rt)
    return server,state

def check_lock(state):
    p=state/'personal-catalog-operation.lock'
    base.require(not p.exists() and not p.is_symlink(),'Unresolved key operation')

def upgrade(home,server,state):
    base.require(sys.stdin.isatty(),'Interactive local operator required')
    base.require(input('Confirm private staging upgrade and no other writers (UPGRADE_PRIVATE_056): ')=='UPGRADE_PRIVATE_056','No changes authorized')
    base.pin(server,base.VK_BRANCH,TARGET,PREVIOUS)
    parent=home/'Library/Application Support/dk.funktion360.voreskok.combined-backups'
    parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    base.private(parent,True)
    backup=pathlib.Path(tempfile.mkdtemp(prefix='0.5.6-',dir=parent))
    with warnings.catch_warnings():
        warnings.simplefilter('error',getpass.GetPassWarning)
        password=getpass.getpass('Separate backup passphrase (at least 16 characters): ')
        base.require(16<=len(password)<=1024 and password==getpass.getpass('Repeat backup passphrase: '),'Invalid backup passphrase')
    env=base.mysql_env(home,password)
    local_env={**base.minimal_env(),'VK_BACKUP_PASSPHRASE':password,
               'VK_PRIVATE_BACKUP_CONFIRM':'LOCAL_SERVICES_STOPPED_NO_OTHER_OPERATORS'}
    stopped=changed=False
    try:
        with tempfile.TemporaryDirectory(prefix='vk-upgrade-fixture-') as scratch:
            source=base.archive_source(server,TARGET,pathlib.Path(scratch),'vores-kok')
            rt=source/'mysql/runtime'
            deps=json.loads((rt/'package.json').read_text())['dependencies']
            base.require(deps==json.loads((server/'mysql/runtime/package.json').read_text())['dependencies'],'Dependency change requires review')
            base.run(['npm','install','--ignore-scripts','--no-audit','--no-fund','--package-lock=false'],cwd=rt,env=base.minimal_env())
            base.runtime_dependency_versions(source,deps)
            base.run(['npm','run','test:membership'],cwd=rt,env=base.minimal_env())
            stopped=True
            base.run(['node','scripts/dev/macos-service.ts','stop'],cwd=server)
            for _ in range(30):
                if base.port_free(3100) and base.port_free(3443):break
                time.sleep(1)
            base.require(base.port_free(3100) and base.port_free(3443),'Runtime ports still occupied')
            base.run(['npm','test'],cwd=rt,env=base.minimal_env())
            check_lock(state)
            for cli,name,settings in [('backup-bundle-cli.ts','mysql-media.enc',env),
                                       ('provider-private-catalog-backup-cli.mjs','catalog-state.enc',local_env)]:
                base.run(['node',cli,'create',backup/name],cwd=rt,env=settings,capture=True)
                base.run(['node',cli,'verify',backup/name],cwd=rt,env=settings,capture=True)
            print('Verified encrypted backups:',backup,flush=True)
            base.require(input('Copy both encrypted archives to independent secure storage and confirm (BACKUPS_COPIED): ')=='BACKUPS_COPIED','Backup copy not confirmed')
            base.clean(server)
            check_lock(state)
            base.require(base.git(server,'rev-parse','HEAD')==PREVIOUS,'Baseline changed')
            base.runtime_dependency_versions(server,deps)
            changed=True
            base.git(server,'merge','--ff-only',TARGET)
            base.require(base.git(server,'rev-parse','HEAD')==TARGET,'Target mismatch')
            base.run(['node','scripts/dev/macos-service.ts','start'],cwd=server)
            for _ in range(20):
                try:
                    base.run(['node','catalog-deployment-check.mjs'],cwd=server/'mysql/runtime',env=base.minimal_env(),capture=True,timeout=25)
                    break
                except RuntimeError:
                    time.sleep(2)
            else: raise RuntimeError('Deployment verification failed')
            report=catalog(server/'mysql/runtime')
            print(json.dumps({'target':TARGET,'catalog':report,'browser_acceptance':'pending'},indent=2))
    except BaseException:
        if stopped and not changed:
            try: base.run(['node','scripts/dev/macos-service.ts','start'],cwd=server)
            except Exception: print('Previous runtime restart requires local review.',file=sys.stderr)
        elif changed:
            print('Upgrade started; no automatic reset or restore. Review retained backups and exact checkout privately.',file=sys.stderr)
        raise
    finally:
        env.clear()
        local_env.clear()
        password=None

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=('plan','preflight','upgrade'))
    args=parser.parse_args()
    if args.mode=='plan':
        print(json.dumps(plan(),indent=2))
        return
    os.umask(0o077)
    home=pathlib.Path.home()
    server,state=inspect(home)
    if args.mode=='preflight':
        print(json.dumps({**plan(),'local_preflight':'passed','backup_verified':False},indent=2))
        return
    upgrade(home,server,state)

if __name__=='__main__':
    try: main()
    except Exception as error:
        print(str(error) if type(error) is RuntimeError else 'Upgrade failed; inspect local state privately.',file=sys.stderr)
        sys.exit(1)
