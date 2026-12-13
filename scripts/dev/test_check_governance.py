import pathlib
import tempfile
import unittest
from check_governance import check, MAPPING, EXTRA

class GovernanceContractTests(unittest.TestCase):
    def make_tree(self, root):
        for path in set(MAPPING.values()) | set(EXTRA):
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text("# v2/f1-baseline\nFunktion360: funktion360-governance\n", encoding="utf-8")

    def test_valid_mapping(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            self.make_tree(root)
            self.assertEqual(check(root), [])

    def test_missing_and_empty_files_fail(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            self.make_tree(root)
            (root / "HANDOVER.md").unlink()
            (root / "NEXT_STEPS.md").write_text("   ", encoding="utf-8")
            messages = "\n".join(check(root))
            self.assertIn("HANDOVER.md: missing", messages)
            self.assertIn("BACKLOG.md: mapped file NEXT_STEPS.md is empty", messages)

    def test_missing_governance_reference_fails(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            self.make_tree(root)
            (root / "AGENTS.md").write_text("v2/f1-baseline", encoding="utf-8")
            self.assertTrue(any("missing shared governance" in e for e in check(root)))

if __name__ == "__main__":
    unittest.main()
