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
        self.assertTrue(data['activation_blocked'])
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

    def test_final_install_fails_before_any_platform_or_local_operation(self):
        p=subprocess.run([sys.executable,str(path),'install'],capture_output=True,text=True)
        self.assertNotEqual(p.returncode,0)
        self.assertIn('no changes made',p.stderr)
        self.assertEqual(p.stdout,'')
    def test_existing_installation_id_is_preserved_and_invalid_id_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);(root/'api').mkdir()
            file=root/'api/appsettings.Development.json'
            file.write_text('{"RecipeSync":{"Enabled":false}}');file.chmod(0o600)
            before=file.read_bytes()
            identity=m.installation_identity(root)
            self.assertRegex(identity,r'^[a-f0-9-]{36}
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
