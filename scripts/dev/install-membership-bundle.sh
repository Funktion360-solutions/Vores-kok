#!/bin/bash
# Local staging only; execute from an explicitly pinned test checkout.
set -euo pipefail
TARGET="${1:-}"
SERVER="$HOME/Funktion360/vores-kok-server"
TEST="$HOME/Funktion360/vores-kok-migration"
BRANCH=v2/f1-baseline
[[ "$TARGET" =~ ^[0-9a-f]{40}$ ]]
[[ "$(uname -s)" = Darwin && "$(id -u)" != 0 ]]
node -e 'if(Number(process.versions.node.split(".")[0])<24)process.exit(1)'
[[ "$(git -C "$TEST" rev-parse HEAD)" = "$TARGET" ]]
[[ -z "$(git -C "$TEST" status --porcelain --untracked-files=no)" ]]
[[ -z "$(git -C "$SERVER" status --porcelain --untracked-files=no)" ]]
[[ "$(git -C "$SERVER" branch --show-current)" = "$BRANCH" ]]
PREVIOUS="$(git -C "$SERVER" rev-parse HEAD)"
git -C "$SERVER" fetch origin "$BRANCH"
git -C "$SERVER" merge-base --is-ancestor "$PREVIOUS" "$TARGET"
git -C "$SERVER" merge-base --is-ancestor "$TARGET" "origin/$BRANCH"
launchctl print "gui/$(id -u)/dk.funktion360.voreskok.staging" >/dev/null
if lsof -nP -iTCP:3443 -sTCP:LISTEN >/dev/null 2>&1; then
 echo 'Port 3443 is busy; no change made.'; exit 1
fi
echo "=== Membership bundle preflight: $TARGET ==="
cd "$TEST/mysql/runtime"
for f in local-http.test.ts local-http.ts local-server.ts ui/kitchen.js ui/management-state.js ui/catalog-plan.js provider-membership-cli.mjs provider-membership.mjs provider-membership-account.mjs provider-key-policy.mjs provider-membership-admin.mjs provider-membership-review.mjs provider-key-inventory.mjs provider-key-inventory-cli.mjs provider-key-binding.mjs provider-key-guard.mjs provider-membership-analytics.mjs provider-credential-vault.mjs provider-key-lifecycle-rehearsal.mjs provider-membership-verification.mjs catalog-portion-preview.mjs catalog-cooking-preview.mjs catalog-discovery.mjs catalog-shopping-preview.mjs ui/cook-center.js ui/cook-timing.js; do node --check "$f"; done
npm run test:membership
node --test provider-membership-account.test.mjs provider-key-policy.test.mjs provider-membership-admin.test.mjs provider-membership-review.test.mjs provider-key-inventory.test.mjs management-state.test.mjs catalog-portion-preview.test.mjs catalog-cooking-preview.test.mjs catalog-discovery.test.mjs catalog-plan.test.mjs catalog-shopping-preview.test.mjs cook-timing.test.mjs catalog-deployment-check.test.mjs
# Read-only aggregate; do not create or modify real membership records.
npm run membership -- overview
RESTART=0
recover(){
 local rc=$?
 if [[ "$rc" != 0 && "$RESTART" = 1 ]]; then
  if [[ "$(git -C "$SERVER" rev-parse HEAD)" = "$PREVIOUS" ]]; then
   echo 'Pre-install failure; attempting to restart previous checkout.'
   (cd "$SERVER" && node scripts/dev/macos-service.ts start) || echo 'Restart failed; check the previous service manually.'
  else
   echo "Checkout changed; do not reset. Previous checkout: $PREVIOUS"
  fi
 fi
 return "$rc"
}
trap recover EXIT
cd "$SERVER"
RESTART=1
node scripts/dev/macos-service.ts stop
for i in $(seq 1 15); do
 if ! lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null 2>&1; then break; fi
 sleep 1
done
if lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null 2>&1; then echo 'Port 3100 is busy; refusing install.'; exit 1; fi
cd "$TEST/mysql/runtime"
echo '=== Full test suite ==='
npm test
cd "$SERVER"
[[ "$(git rev-parse HEAD)" = "$PREVIOUS" && -z "$(git status --porcelain --untracked-files=no)" ]]
git merge --ff-only "$TARGET"
RESTART=0
[[ "$(git rev-parse HEAD)" = "$TARGET" ]]
echo "Previous checkout: $PREVIOUS"
node scripts/dev/macos-service.ts start
cd mysql/runtime
VERIFIED=0
for i in $(seq 1 20); do
 if REPORT="$(node catalog-deployment-check.mjs 2>/dev/null)"; then printf '%s\n' "$REPORT"; VERIFIED=1; break; fi
 sleep 2
done
if [[ "$VERIFIED" != 1 ]]; then
 echo "Verification failed after update. No automatic reset. Previous checkout: $PREVIOUS"; exit 1
fi
VK_MAMBENO_PROBE_CONFIRM=EMPTY_LOCAL_CATALOG_ONLY npm run mambeno:probe-empty
npm run membership -- overview
echo "=== Bundle installed: $(git -C "$SERVER" rev-parse HEAD) ==="
echo 'Authenticated browser and role acceptance remain required.'
