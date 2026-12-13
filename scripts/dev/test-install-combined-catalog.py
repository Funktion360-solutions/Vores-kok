import importlib.util
import pathlib
import unittest
import json
import sys
import tempfile
import subprocess
from unittest.mock import patch

path=pathlib.Path(__file__).with_name('install-combined-catalog.py')
spec=importlib.util.spec_from_file_location('combined',path)
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class CombinedPlanTests(unittest.TestCase):
    def config(self):
        return {'Label':m.VK_LABEL,'EnvironmentVariables':{**{k:'fixture' for k in m.CONFIG_KEYS},'MYSQL_DATABASE':'fixture_voreskok_staging','VK_RECIPE_PROVIDER_MODE':'disabled','MYSQL_PASSWORD':'never-copy'}}
    def test_pins_are_exact(self):
        for value in (m.VK_TARGET,m.MB_TARGET,m.VK_PREVIOUS,m.MB_PREVIOUS):
            self.assertRegex(value,r'^[a-f0-9]{40}$')
    def test_config_excludes_existing_secrets(self):
        self.assertEqual(set(m.config_from_agent(self.config())),set(m.CONFIG_KEYS))
    def test_refuses_production_or_enabled_source(self):
        for key,value in [('MYSQL_DATABASE','production'),('VK_RECIPE_PROVIDER_MODE','live'),('MYSQL_USER',None)]:
            c=self.config();c['EnvironmentVariables'][key]=value
            with self.assertRaises(RuntimeError):m.config_from_agent(c)
    def test_plan_is_nonmutating(self):
        import json,subprocess,sys
        p=subprocess.run([sys.executable,str(path),'plan'],capture_output=True,text=True,check=True)
        data=json.loads(p.stdout)
        self.assertEqual(data['vores_kok_commit'],m.VK_TARGET)
        self.assertFalse(data['source_sync_enabled'])
        self.assertFalse(data['key_issuance'])
        self.assertFalse(data['final_catalog_acceptance'])
        self.assertFalse(data['activation_blocked'])
        self.assertEqual(data['staging_fixture'],'isolated pinned archives')
    def test_service_agent_must_match_local_repository(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            script=root/'service.ts';script.touch()
            agent={'Label':m.VK_LABEL,'ProgramArguments':[sys.executable,str(script),'run'],
                   'WorkingDirectory':str(root),'RunAtLoad':True,'KeepAlive':True,'Umask':63}
            m.validate_agent_paths(agent,m.VK_LABEL,script,root,3)
            for changed in [{'WorkingDirectory':'/unrelated'}, {'ProgramArguments':[sys.executable,'/other/service.ts','run']},
                            {'KeepAlive':False},{'Umask':0}]:
                with self.assertRaises(RuntimeError):
                    m.validate_agent_paths({**agent,**changed},m.VK_LABEL,script,root,3)
    def test_existing_dependencies_must_match_expected_versions(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);versions={'mysql2':'3.26.4','openid-client':'6.8.8'}
            for name,version in versions.items():
                p=root/'mysql/runtime/node_modules'/name
                p.mkdir(parents=True)
                (p/'package.json').write_text(json.dumps({'name':name,'version':version}))
            m.runtime_dependency_versions(root,versions)
            with self.assertRaises(RuntimeError):
                m.runtime_dependency_versions(root,{**versions,'mysql2':'0.0.0'})
    def test_archive_uses_exact_commit_and_leaves_existing_worktree_untouched(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)/'repo';root.mkdir()
            scratch=pathlib.Path(d)/'scratch';scratch.mkdir()
            def git(*args):
                return subprocess.run(['git','-C',str(root),*args],capture_output=True,text=True,check=True).stdout.strip()
            git('init','-q');git('config','user.email','fixture@example.invalid');git('config','user.name','Fixture')
            (root/'tracked.txt').write_text('first');git('add','tracked.txt');git('commit','-qm','first')
            previous=git('rev-parse','HEAD')
            (root/'tracked.txt').write_text('second');git('commit','-qam','second')
            head=git('rev-parse','HEAD')
            (root/'local-only.txt').write_text('private fixture')
            source=m.archive_source(root,previous,scratch,'fixture')
            self.assertEqual((source/'tracked.txt').read_text(),'first')
            self.assertFalse((source/'local-only.txt').exists())
            self.assertEqual(git('rev-parse','HEAD'),head)
            self.assertEqual((root/'tracked.txt').read_text(),'second')
            self.assertEqual((root/'local-only.txt').read_text(),'private fixture')

    def test_final_install_refuses_non_mac(self):
        with patch.object(m.sys,'platform','linux'),patch.object(m.sys,'argv',[str(path),'install']):
            with self.assertRaisesRegex(RuntimeError,'macOS'):
                m.main()
    def test_source_settings_preserve_master_and_enforce_bounded_private_authorization(self):
        from datetime import datetime,timezone,timedelta
        identity='00000000-0000-4000-8000-000000000001'
        evidence='00000000-0000-4000-8000-000000000002'
        expiry=(datetime.now(timezone.utc)+timedelta(days=1)).isoformat(timespec='milliseconds').replace('+00:00','Z')
        original={'RecipeSync':{'Enabled':False},'ApiKeys':{'MasterKey':'fixture'},'VoresKok':{'InstallationId':identity}}
        result=m.source_settings(original,identity,evidence,expiry)
        self.assertTrue(result['RecipeSync']['Enabled'])
        self.assertEqual(result['RecipeSync']['DailyRunTime'],'03:30:00')
        self.assertEqual(result['ApiKeys'],original['ApiKeys'])
        self.assertFalse(original['RecipeSync']['Enabled'])
        with self.assertRaises(RuntimeError):m.source_settings(original,identity,evidence,'2000-01-01T00:00:00.000Z')
        with self.assertRaises(RuntimeError):m.source_settings(result,identity,evidence,expiry)
    def test_provision_orders_commands_and_stops_before_issue_when_preflight_fails(self):
        with patch.object(m,'checked_report') as check:
            m.provision_private_catalog(None,'fixture-install','fixture-evidence','fixture-expiry')
            self.assertEqual([x.args[0][2] for x in check.call_args_list],['initialize-bindings','record-permit','preflight','issue'])
        with patch.object(m,'checked_report',side_effect=[{}, {}, RuntimeError('not ready')]) as check:
            with self.assertRaises(RuntimeError):m.provision_private_catalog(None,'fixture-install','fixture-evidence','fixture-expiry')
            self.assertEqual(check.call_count,3)
    def test_existing_installation_id_is_preserved_and_invalid_id_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);(root/'api').mkdir()
            file=root/'api/appsettings.Development.json'
            file.write_text('{"RecipeSync":{"Enabled":false}}');file.chmod(0o600)
            before=file.read_bytes()
            identity=m.installation_identity(root)
            self.assertRegex(identity,r'^[a-f0-9-]{36}
            self.assertEqual(file.read_bytes(),before)
            file.write_text(json.dumps({'VoresKok':{'InstallationId':identity}}))
            self.assertEqual(m.installation_identity(root),identity)
            file.write_text(json.dumps({'VoresKok':{'InstallationId':'invalid'}}))
            with self.assertRaises(RuntimeError):m.installation_identity(root)
    def test_settings_report_requires_all_fields_with_exact_types(self):
        expected={'settings_backup_verified':True,'source_sync_enabled':False}
        for report in [{}, {'settings_backup_verified':1,'source_sync_enabled':False},
                       {'settings_backup_verified':True,'source_sync_enabled':True}]:
            with patch.object(m,'run',return_value=json.dumps(report)):
                with self.assertRaises(RuntimeError):m.checked_report([],None,None,expected)
        with patch.object(m,'run',return_value=json.dumps(expected)):
            self.assertEqual(m.checked_report([],None,None,expected),expected)

if __name__=='__main__':unittest.main()
)
            self.assertEqual(file.read_bytes(),before)
            file.write_text(json.dumps({'VoresKok':{'InstallationId':identity}}))
            self.assertEqual(m.installation_identity(root),identity)
            file.write_text(json.dumps({'VoresKok':{'InstallationId':'invalid'}}))
            with self.assertRaises(RuntimeError):m.installation_identity(root)
    def test_settings_report_requires_all_fields_with_exact_types(self):
        expected={'settings_backup_verified':True,'source_sync_enabled':False}
        for report in [{}, {'settings_backup_verified':1,'source_sync_enabled':False},
                       {'settings_backup_verified':True,'source_sync_enabled':True}]:
            with patch.object(m,'run',return_value=json.dumps(report)):
                with self.assertRaises(RuntimeError):m.checked_report([],None,None,expected)
        with patch.object(m,'run',return_value=json.dumps(expected)):
            self.assertEqual(m.checked_report([],None,None,expected),expected)

if __name__=='__main__':unittest.main()
