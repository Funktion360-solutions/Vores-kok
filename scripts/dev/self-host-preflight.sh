#!/usr/bin/env bash
# Read-only host readiness check; does not install software or print secrets.
set -euo pipefail
fail=0
echo "OS: $(uname -s) / $(uname -m)"
if command -v sw_vers >/dev/null; then sw_vers -productVersion; fi
if command -v free >/dev/null; then free -h; elif command -v sysctl >/dev/null; then sysctl -n hw.memsize 2>/dev/null || true; fi
df -h .
for tool in git node pnpm; do
  if ! command -v "$tool" >/dev/null; then echo "Missing: $tool"; fail=1; fi
done
if command -v node >/dev/null; then
  node --version || fail=1
  node -e 'if (+process.versions.node.split(".")[0] < 22) process.exit(1)' || { echo 'Node >=22 required'; fail=1; }
fi
if command -v pnpm >/dev/null; then
  version=$(pnpm --version) || { version=unavailable; fail=1; }
  echo "pnpm: $version"
  if [[ "$version" != 10.28.0 ]]; then echo 'Use repository-pinned pnpm 10.28.0'; fail=1; fi
fi
if command -v mysql >/dev/null; then mysql --version; else echo 'Optional: MySQL 8 client required for external TLS probe'; fi
if command -v docker >/dev/null; then docker --version; else echo 'Docker not required for native local web staging'; fi
if command -v dotnet >/dev/null; then dotnet --version || true; else echo '.NET worker not installed (later phase)'; fi
exit "$fail"
