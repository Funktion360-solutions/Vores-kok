import importlib.util
import json
import pathlib
import subprocess
import sys
import unittest
from unittest.mock import patch
path=pathlib.Path(__file__).with_name('prepare-upgrade-063.py')
spec=importlib.util.spec_from_file_location('prepare063',path)
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class PreflightTests(unittest.TestCase):
    def test_plan_is_read_only_and_never_approved(self):
        r=subprocess.run([sys.executable,str(path),'plan','--candidate','a'*40],capture_output=True,text=True,check=True)
        p=json.loads(r.stdout)
        self.assertTrue(p['read_only'])
        for key in ('ready_to_install','backup_verified','restore_verified','operator_approval'):
            self.assertFalse(p[key])
    def test_rejects_non_sha_and_install_mode(self):
        for args in [['plan','--candidate','main'],['upgrade','--candidate','a'*40]]:
            self.assertNotEqual(subprocess.run([sys.executable,str(path),*args],capture_output=True).returncode,0)
    def test_wrong_installed_baseline_blocks(self):
        with patch.object(m.base,'clean'),patch.object(m.base,'git',return_value='b'*40) as git:
            with self.assertRaisesRegex(RuntimeError,'Unexpected installed runtime'):
                m.check_candidate(pathlib.Path('.'),'a'*40)
            self.assertEqual(git.call_count,1)
    def test_candidate_mismatch_blocks(self):
        with patch.object(m.base,'clean'),patch.object(m.base,'git',side_effect=[m.PREVIOUS,m.base.VK_BRANCH,'b'*40]):
            with self.assertRaisesRegex(RuntimeError,'does not match'):
                m.check_candidate(pathlib.Path('.'),'a'*40)
if __name__=='__main__':
    unittest.main()
