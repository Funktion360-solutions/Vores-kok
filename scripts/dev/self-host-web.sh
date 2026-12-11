#!/usr/bin/env bash
# Local-only web staging. Never starts a publicly bound listener.
# The current web app still requires a separate Supabase staging/emulator backend.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
bash scripts/dev/self-host-preflight.sh
if [[ "${VK_STAGING_CONFIRMED:-}" != yes ]]; then
  echo 'Set VK_STAGING_CONFIRMED=yes only after verifying all web credentials point to staging or the local emulator.' >&2
  exit 2
fi
if [[ ! -f apps/web/.env.local && ! -f apps/web/.env.production.local ]]; then
  echo 'Create a gitignored apps/web/.env.local with staging-only settings first.' >&2
  exit 2
fi
if [[ -n "${NEXT_DIST_DIR:-}" ]]; then echo 'Unset NEXT_DIST_DIR for this staging runner.' >&2; exit 2; fi
pnpm install --frozen-lockfile
pnpm --filter @vores-kok/web build
exec pnpm --filter @vores-kok/web exec next start --hostname 127.0.0.1 --port 3000
