#!/usr/bin/env python3
"""Read-only Vores Kok governance contract check. No network or credentials."""
from __future__ import annotations
import argparse
import pathlib
import sys

MAPPING = {
    "AGENTS.md": "AGENTS.md",
    "HANDOVER.md": "HANDOVER.md",
    "PROJECT-STATUS.md": "PROJECT_STATUS.md",
    "DECISIONS.md": "docs/governance/DECISIONS.md",
    "BACKLOG.md": "NEXT_STEPS.md",
    "CHANGELOG.md": "CHANGELOG.md",
    "MASTER-POC.md": "docs/governance/MASTER-POC.md",
    "DESIGN-MANUAL.md": "docs/v2/design-manual.md",
}
EXTRA = ("ROADMAP.md", "ARCHITECTURE.md", "DEPLOYMENT.md")

def check(root: pathlib.Path) -> list[str]:
    errors: list[str] = []
    for canonical, actual in {**MAPPING, **{x: x for x in EXTRA}}.items():
        target = root / actual
        if not target.is_file():
            errors.append(f"{canonical}: missing mapped file {actual}")
        elif not target.read_text(encoding="utf-8").strip():
            errors.append(f"{canonical}: mapped file {actual} is empty")
    agents = root / "AGENTS.md"
    if agents.is_file() and "funktion360-governance" not in agents.read_text(encoding="utf-8"):
        errors.append("AGENTS.md: missing shared governance reference")
    for path in ("docs/governance/MASTER-POC.md", "docs/governance/DECISIONS.md"):
        target = root / path
        if target.is_file() and "v2/f1-baseline" not in target.read_text(encoding="utf-8"):
            errors.append(f"{path}: missing active development branch reference")
    return errors

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=pathlib.Path, default=pathlib.Path(__file__).resolve().parents[2])
    args = parser.parse_args()
    errors = check(args.root.resolve())
    if errors:
        for error in errors:
            print("ERROR:", error, file=sys.stderr)
        return 1
    print("Vores Kok governance contract: PASS (static repository structure only)")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
