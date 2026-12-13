import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

path=pathlib.Path(__file__).with_name('install-upgrade-056.py')
spec=importlib.util.spec_from_file_location('upgrade056',path)
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class UpgradeTests(unittest.TestCase):
    def test_plan_is_nonmutating(self):
        p=subprocess.run([sys.executable,str(path),'plan'],capture_output=True,text=True,check=True)
        data=json.loads(p.stdout)
        self.assertRegex(data['target'],r'^[a-f0-9]{40}$')
        self.assertFalse(data['companion_changed'])
        self.assertFalse(data['key_issuance'])
        self.assertFalse(data['source_activation'])
    def test_operation_lock_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            m.check_lock(root)
            (root/'personal-catalog-operation.lock').touch()
            with self.assertRaises(RuntimeError):m.check_lock(root)
    def test_empty_catalog_rejected(self):
        with patch.object(m.base,'checked_report',return_value={'recipe_count':0,'category_count':1}):
            with self.assertRaises(RuntimeError):m.catalog(pathlib.Path('.'))
    def test_noninteractive_upgrade_refused(self):
        with patch.object(m.sys.stdin,'isatty',return_value=False),patch.object(m.base,'pin') as pin:
            with self.assertRaises(RuntimeError):m.upgrade(pathlib.Path('.'),pathlib.Path('.'),pathlib.Path('.'))
            pin.assert_not_called()

if __name__=='__main__':
    unittest.main()
