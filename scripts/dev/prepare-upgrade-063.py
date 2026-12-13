#!/usr/bin/env python3
"""Read-only local preflight for an explicitly reviewed 0.6.3 candidate; never install."""
import argparse
import importlib.util
import json
import os
import pathlib
import re
import sys

spec = importlib.util.spec_from_file_location('combined', pathlib.Path(__file__).with_name('install-combined-catalog.py'))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
PREVIOUS = 'f54ab7677f689ff1d2c30f8a63e40fadb3345d13'
BRANCH = 'release/0.6.3-rc1'
def candidate_sha(value):
    if not re.fullmatch(r'[0-9a-f]{40}', value):
        raise argparse.ArgumentTypeError('Exact reviewed 40-character commit SHA required')
    return value

def plan(candidate):
    return {'format':'vk-upgrade-063-preflight-v1','candidate':candidate,'expected_runtime':PREVIOUS,
            'schema_migration':'008','read_only':True,'ready_to_install':False,
            'backup_verified':False,'restore_verified':False,'operator_approval':False}

def check_candidate(server,candidate):
    base.clean(server)
    base.require(base.git(server,'rev-parse','HEAD')==PREVIOUS,'Unexpected installed runtime; review locally')
    base.require(base.git(server,'branch','--show-current')==base.VK_BRANCH,'Unexpected runtime branch')
    base.require(base.git(server,'rev-parse','refs/remotes/origin/'+BRANCH)==candidate,'Fetched release candidate does not match reviewed SHA')
    base.git(server,'merge-base','--is-ancestor',PREVIOUS,candidate)
    base.require(base.git(server,'rev-parse',candidate+'^{commit}')==candidate,'Candidate mismatch')
    current=json.loads((server/'mysql/runtime/package.json').read_text())['dependencies']
    target=json.loads(base.git(server,'show',candidate+':mysql/runtime/package.json'))['dependencies']
    base.require(current==target,'Dependency change requires separate review')
    base.runtime_dependency_versions(server,current)
    for path in ('mysql/drafts/008_account_shortcuts.sql','mysql/install/staging-account-shortcuts.sql','mysql/runtime/ui/brand-mark.svg','docs/v2/design-acceptance.md'):
        base.git(server,'cat-file','-e',candidate+':'+path)

# Run with the installed runtime's pinned adapter and authenticated TLS config.
# The SQL is fixed and only inspects metadata and reference-unit count.
SCHEMA_CHECK = """
import {getStagingPool,closeStagingPool} from './database.ts';
import {TARGET,targetTables} from './migration-preflight.ts';
try{
 const db=getStagingPool(),conn=await db.getConnection();
 try{
  const [info]=await conn.query('SELECT DATABASE() AS db,VERSION() AS version');
  const v=String(info[0]?.version??'');
  const m=v.match(/^(\\d+)\\.(\\d+)\\.(\\d+)/);
  if(info[0]?.db!==process.env.MYSQL_DATABASE||!m||/mariadb/i.test(v)||Number(m[1])!==8||(Number(m[2])===0&&Number(m[3])<16))throw Error('version_or_target');
  const [tls]=await conn.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
  if(!tls[0]?.Value)throw Error('tls_required');
  await conn.query('START TRANSACTION READ ONLY');
  const [tables]=await conn.query("SELECT TABLE_NAME AS name,ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
  if(targetTables(tables.map(t=>t.name)).length!==TARGET.length||tables.some(t=>t.engine!=='InnoDB'))throw Error('schema');
  const [u]=await conn.query('SELECT COUNT(*) AS n FROM units');
  if(Number(u[0]?.n)!==23)throw Error('units');
  const [c]=await conn.query("SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='profiles' AND COLUMN_NAME='kitchen_shortcuts'");
  const [k]=await conn.query("SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME='chk_profiles_kitchen_shortcuts'");
  if(Number(c[0]?.n)!==0||Number(k[0]?.n)!==0)throw Error('migration_already_present_review');
  await conn.rollback();
  console.log(JSON.stringify({schema:'pre_008',tables:30,units:23,tls:true}));
 }finally{await conn.rollback();conn.release();}
}finally{await closeStagingPool();}
"""

def preflight(home,candidate):
    base.require(sys.platform=='darwin' and os.getuid()!=0,'Run as logged-in macOS operator')
    server=home/'Funktion360/vores-kok-server'
    companion=home/'Funktion360/mambeno-api'
    check_candidate(server,candidate)
    vk=base.read_agent(home,base.VK_LABEL)
    base.config_from_agent(vk)
    base.validate_agent_paths(vk,base.VK_LABEL,server/'scripts/dev/macos-service.ts',server/'mysql/runtime',3)
    mb=base.read_agent(home,base.MB_LABEL)
    base.validate_agent_paths(mb,base.MB_LABEL,companion/'scripts/macos-service.py',companion/'api',4)
    base.require(base.loaded(base.VK_LABEL) and base.loaded(base.MB_LABEL),'Both services must be loaded')
    base.require(base.port_free(3443),'HTTPS rehearsal still running')
    base.require(int(base.run(['node','-p','process.versions.node.split(".")[0]'],capture=True))>=24,'Node 24 required')
    state=home/'Library/Application Support/dk.funktion360.voreskok.memberships'
    base.private(state,True)
    lock=state/'personal-catalog-operation.lock'
    base.require(not lock.exists() and not lock.is_symlink(),'Unresolved key operation')
    rt=server/'mysql/runtime'
    base.run(['node','catalog-deployment-check.mjs'],cwd=rt,env=base.minimal_env(),capture=True)
    env=base.mysql_env(home,'')
    env.pop('VK_BACKUP_PASSPHRASE',None)
    try:
        schema=json.loads(base.run(['node','--input-type=module','-e',SCHEMA_CHECK],cwd=rt,env=env,capture=True,timeout=40))
    finally:
        env.clear()
    base.require(schema=={'schema':'pre_008','tables':30,'units':23,'tls':True},'Unexpected schema report')
    return {**plan(candidate),'local_preflight':'passed','schema':schema}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=('plan','preflight'))
    parser.add_argument('--candidate',type=candidate_sha,required=True)
    args=parser.parse_args()
    print(json.dumps(plan(args.candidate) if args.mode=='plan' else preflight(pathlib.Path.home(),args.candidate),indent=2))

if __name__=='__main__':
    try: main()
    except Exception as error:
        print(str(error) if type(error) is RuntimeError else 'Preflight blocked; inspect locally. No installation performed.',file=sys.stderr)
        sys.exit(1)
