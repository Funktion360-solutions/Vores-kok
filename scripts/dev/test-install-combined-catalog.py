import importlib.util
import pathlib
import unittest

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

if __name__=='__main__':unittest.main()
