# Vores Kok 2.0 — Local staging deployment runbook

This is an operator guide, not permission to deploy publicly. Run commands on the authorized Mac. Use the latest relevant implementation runbook and verified pinned commit. Do not publish local secrets, actual database endpoints, account identifiers or logs in Git.

## 0.5.0 combined candidate — personal catalog browser view, 2026-12-13

2026-12-13: combined 0.5.0 candidate, no incremental install. Previous lifecycle commit 921a0e7 passed MySQL PR workflow 49132099614/job 151137338669: 200/200 runtime, 73/73 membership (eight new lifecycle tests), 5/5 integration/recovery/migration, zero failures/skips. Add actual browser personal Mambeno catalog navigation in existing Recipes area, distinct from synthetic demo: search, single ingredient filter, category/count/parent labels, max time, sort, pagination, detail, source link, ingredients and steps, explicit unavailable/empty states, no import/share/write or demo fallback. All rendering uses existing DOM text helpers. Strict query/page/detail/source link validation in new asset, no browser storage, clear prior result nodes during fetch, use existing abort/sequence handling. Four pure browser-state tests and asset/syntax checks added; not yet run at commit creation; full browser acceptance pending. Personal catalog dependency remains absent in local-server, so UI shows blocked until real trusted authorization, live installation/issuer/vault, authorized nonzero source and recovery are ready. No actual provider requests, keys, settings or local deployment changes. Next concrete work: trusted private single-user grant and actual companion installation verification, UTC and revocation enforcement, recovery, operator commands and final combined acceptance. Current local runtime 59cae343; permission scope remains unresolved, especially redistribution.

## 0.5.0 combined candidate — key lifecycle coordinator, 2026-12-13

2026-12-13: combined 0.5.0 candidate, no incremental installation. Previous issuer/hotfix commit 1a0796f passed MySQL PR workflow 49131769770/job 151136272475: 200/200 runtime (including corrected HTTP and five personal catalog tests), 65/65 membership (seven issuer tests), 5/5 integration/recovery/migration, no failures or skips. Add local operator lifecycle coordinator linking trusted authorization/review, persistent SQLite reservation, issuer receipt, separate Keychain vault, fresh reconciliation and held-first revocation. No actual configured authorization, master reader, live issuer, CLI or runtime wiring. Before issue require current revision/expiry, no existing binding or active candidate, vault format check and repeated authority. Store encrypted credential and verify roundtrip, current review and metadata before reporting recorded; never grants access. Add holdReceipt to retain a known exact key ID in denied state if membership changes or vault write fails; unknown receipt stays unresolved and blocks retry; no automatic adoption. Revoke holds locally before disable, verifies exact inactive observation and fresh inventory before retiring metadata. Eight synthetic tests with real disposable SQLite and encrypted files, mocked issuer/Keychain. Same-process concurrency guard plus persistent reservation; cross-process mutation locking and actual crash recovery/unknown receipt reconciliation still required. No deletion, automatic issuance, public ingress, actual provider calls or changes to local deployment 59cae343. New tests pending CI. Next: trusted private single-user grant/permission and installation verification, companion UTC and revocation enforcement, catalog UI, recovery and combined installation. Real content access/copy/display/retention rights remain unverified; multiuser distribution requires separate applicable license and content permission.

## 0.5.0 combined candidate — companion key issuer, 2026-12-13

2026-12-13: 0.5.0 combined candidate, no incremental installation. Previous personal catalog PR MySQL workflow 49131500853/job 151135407530 failed on duplicate const personal in local-http.test.ts; rename only newly added route-test variable, preserve existing assertions. Add isolated companion key issuer adapter with explicit injected installation verification and per-operation authorization, fixed loopback admin paths, bounded no-redirect requests, exact actor-derived label and operation marker, pre-create inventory duplicate check (including expired-active/ambiguous keys), one create attempt, strict receipt/key checks, hold-only disable using GET/PUT/fresh GET with exact ID/name/operation/expiry, no deletion/rollover. Never infer timezone or retry uncertain mutations. Seven synthetic contract tests added to membership suite. No live master reader, authorization verifier, coordinator, CLI or runtime wiring in this increment; no actual keys or provider requests. Current companion may serialize SQLite DateTime without timezone; real contract must be verified/fixed safely before issuance, not silently guessed. Further work: durable coordinator and recovery for unknown receipt, trusted grant resolver, private single-user rights/entitlement verification, UI, combined install/acceptance. Existing software license forbids offering retrieved content as service to others absent applicable exception; content rights separate. Installed runtime remains 59cae343. New tests and HTTP correction pending CI; no claim of test pass, release or Mac change.

## 0.5.0 combined candidate — personal catalog access boundary, 2026-12-13

2026-12-13: 0.5.0 combined candidate (no incremental install). Verified previous companion transport commit f2cc914: MySQL pull_request workflow 49131084590, job 151134102399, 195/195 runtime tests, 58/58 membership tests, 5/5 disposable integration/recovery/migration; no failures/skips. Add optional local GET-only personal catalog HTTP route /api/account/integrations/mambeno/catalog (list, categories, mambeno:<id>), no household/admin inheritance, session-derived actor, allowlisted query selectors, no-store, re-resolve session before response, HTTPS rehearsal exclusion, no import/write. Add session-scoped service wrapper which uses existing companion transport with fresh trusted-grant and session checks; maps denial/query/availability errors without leaking credentials or provider body. Production local-server does NOT provide this optional dependency: it fails closed until trusted grant, actual entitlement, permission, issuer, revocation/recovery are integrated. Existing household live route remains denied. Five new synthetic service tests and expanded existing loopback HTTP/TLS tests in npm test; not yet executed at commit creation. No real provider requests, keys, content, settings, DB changes, install or restart. Current installed runtime 59cae343 remains unchanged. Next: actual authorization scope, trusted local personal grant and issuer/revocation enforcement/recovery, then catalog UI and combined acceptance. A private permitted personal pilot is distinct from central redistribution; no live activation until applicable permissions verified.

## 0.5.0 combined candidate — companion catalog transport, 2026-12-13

2026-12-13: owner requests one final combined installation with usable catalog as the goal, no incremental deployment. Verified prior wrapping-key increment MySQL PR workflow 49130687566, job 151132806471: 189/189 full suite, 58/58 membership including four new tests, 5/5 disposable integration/recovery/migration. No Mac Keychain test yet. Added isolated server-side companion catalog transport matching actual local Recipes/Categories controller DTOs: bounded GET search/list/detail/categories, fixed loopback, strict selectors, page integrity and identity, common normalization with rights_required retained, summary-only list, sanitized errors, fresh trusted grant resolver before and after each request. No default resolver or request, no HTTP/UI wiring, no shared or master fallback, no sync, no persistence, no provider calls made. Six synthetic transport tests added to npm test; not yet executed at commit creation. Real trusted resolver, issuer and revocation enforcement, wrapping key provisioning/recovery, actual source authorization and nonzero catalog verification remain required. Reviewed companion LICENSE.txt additional condition (e): existing license explicitly restricts retrieved content to private use and forbids redistribution/service to others; even individually paid users do not remove that restriction. Owner previously reports permission; privately verify both maintainer license exception (if central distribution) and content rights holder scope for access, copy, display, retention and sharing before live wiring. A private single-user pilot under documented rights is distinct from multiuser service; do not activate or alter license. Current local runtime 59cae343 unchanged. No new D.7 package. Next: review authorization scope and implement trusted owner-specific entitlement/binding and safe issuer/enforcement/recovery before single combined acceptance.

## 0.5.0 credential storage prerequisite — 2026-12-13

2026-12-13: 0.5.0 technical prerequisite, not another D.7 package. Add isolated provider-wrapping-key.mjs to connect existing encrypted credential vault operations to a separate read-only macOS login Keychain lookup, fixed service dk.funktion360.voreskok.operator.mambeno-vault-wrap-v1, local OS account, canonical 32-byte lowercase hex password plus newline, bounded process execution, no shell/secret arguments, no fallback, fresh lookup per operation, clear returned raw and decoded buffers in finally. Existing master/standard keys are not used as wrapping keys. Keychain access errors sanitized. This is not a guarantee of full process-memory erasure; CLI only returns format validity, explicitly not recovery or API access. Four new tests cover service isolation, malformed inputs, sanitized errors and disposable encrypted-file roundtrip/wrong-key refusal using synthetic Keychain reader; added to test:membership. Tests not yet executed at commit creation; real macOS Keychain contract, provisioning, private backup/recovery, key identity/rotation and crash recovery still pending. No new key created, no production vault directory, no provider calls, no live grant, no HTTP/runtime wiring, no install or restart. Existing active runtime remains 59cae343. Separate explicit operator provisioning/recovery review needed before any actual credential storage. Permission scope, verified entitlement, live issuance and revocation enforcement remain unresolved. Next: verify CI, review trusted issuer and recovery before actual integration.

## Local browser and key-plan acceptance follow-up — 2026-12-13

2026-12-13 local acceptance follow-up for installed runtime 59cae3434fcc7737d95dd2ee8591c5b8fad4a700. Operator screenshots show authenticated demo catalog with two fixtures, expanded filters and disabled live source; Cooking Center at six portions shows 600 g pasta, 1.5 lemons, 10/15/25 minute estimates and manual 10-minute timer suggestion. Operator reports ingredient checks, timer pause/resume, navigation, rescaling and return work; reports temporary meal plan and shopping calculation work. Search behavior, expiry/cleanup and other negative cases not independently demonstrated. Personal membership status and pending CLI agree; operator screenshot verifies authenticated Management Center overview, four navigation tabs visible, read-only admin configured. Separate reviewer permissions and ordinary-account denial remain unverified in browser. Operator's successful read-only key inventory CLI confirms separate master Keychain credential accessible and actual companion metadata endpoint usable, zero active candidates, no reported issues, keys_changed=0 and ownership_verified=false. Subsequent operator CLI output verifies manual local approval transition and bounded catalog_read key plan, provider_live_verified=false, api_access_enabled=false, keys_issued=0, status awaiting_provisioning_prerequisites. No independent proof of upstream subscription or content authorization; no identifiers, expiry dates of personal records, evidence references or secrets recorded here. Existing local rollout accepted; Gate C partially verified. No reinstall, no new D.7 package. Before live issuance, review the six explicit prerequisites: central service permission, verified profile binding, operator approval for issuance, duplicate reconciliation, companion revocation enforcement and secure credential storage; read-only inventory and local approval alone do not satisfy them. Confirm previously reported permission scope privately (access/copy/cache/display, central distribution for individually entitled users, retention/revocation); finish role denial and browser checks with authorized test accounts, then review live issuer/enforcement/recovery design. No actual provider sync or key issuance authorized by this checkpoint. No code or schema changes.

## Combined local rollout verified — 2026-12-13

Operator-supplied Mac terminal evidence, 2026-12-13 15:33 UTC (16:33 CET): combined installer completed successfully at pinned candidate `59cae3434fcc7737d95dd2ee8591c5b8fad4a700`, fast-forward from `a116c370961fb746e17bf165d07aa3dd7fec43e3`. Node v24.21.0. Preflight membership 54/54 and targeted regression 85/85, full local npm test 189/189; all zero failures/skips. These suites overlap; do not report the sum as unique tests. Exact candidate [general CI 49087473165](https://github.com/Funktion360-solutions/Vores-kok/actions/runs/49087473165) and [MySQL checks 49087473159](https://github.com/Funktion360-solutions/Vores-kok/actions/runs/49087473159) both completed successfully. Service stopped, fast-forwarded and started; local deployment verifier returned verified, application/database ok, six served asset hashes matched, all eight anonymous routes denied. Existing Mambeno empty probe verified expected unsynced health, authentication required, standard-key administration denied, zero recipes/categories/imported, live integration false. Membership aggregate unchanged before/after, api_access_enabled false. Installer printed exact target and successful completion. This proves local rollout and health/assets, not independently attested running backend SHA or authenticated browser/role behavior. Gates A and B complete for candidate; C partially evidenced, browser/role acceptance outstanding. Do not reinstall or initialize register. Next: authenticated owner demo catalog, D.7A–F and normal kitchen regression; separately identify intended operator profile locally and explicitly opt in to read-only admin before Management Center role checks. Reviewer opt-in and master Keychain configuration are separate, not done by installer. No actual provider sync, key provisioning or live access; 0.5.0 remains gated by authorization, entitlement, trusted live enforcement and recovery. No new runtime or schema change in this checkpoint.

## 0.5.0 acceptance checkpoint — verified combined CI, 2026-12-13

2026-12-13: combined D.2–D.7F acceptance preparation, no new feature package. Verified [MySQL draft checks 49087473159](https://github.com/Funktion360-solutions/Vores-kok/actions/runs/49087473159) on pull_request head 59cae3434fcc7737d95dd2ee8591c5b8fad4a700, job 150996202055: npm test 189/189, test:membership 54/54, MySQL integration 1/1, backup integration 1/1, migration rehearsal 3/3; 248 total, zero failed/skipped. Logs explicitly confirm the six-asset deployment verifier and stale/missing D.7 module regression. General CI [49087473165](https://github.com/Funktion360-solutions/Vores-kok/actions/runs/49087473165) at that exact head: in_progress; final result pending. Prior head 6180b7f general CI completed successfully. Operator reconfirmed no installation. Freeze the tested runtime candidate at 59cae3434fcc7737d95dd2ee8591c5b8fad4a700; subsequent documentation-only checkpoint does not change runtime or require restart. Do not add more speculative QA/features or repeat completed installation/initialization. Next actionable gate is a single approved combined local rollout, then authenticated Mac acceptance; separately resolve actual source permission, personal entitlement, trusted live key issuance/enforcement and recovery before 0.5.0 activation. No live catalog, key provisioning, local commands, schema or runtime changes in this checkpoint.

### Consolidated acceptance checklist (use only when operator is ready)

Runtime candidate: `59cae3434fcc7737d95dd2ee8591c5b8fad4a700`. Recheck both PR workflows and current branch ancestry before any operation. If code changes after this checkpoint, review and re-pin; documentation-only commits do not require a separate installation.

| Gate | Required evidence | Current result |
|---|---|---|
| A — remote tests | Exact SHA, successful MySQL and general CI; installer syntax check | MySQL 248/248; general CI in_progress |
| B — combined rollout | Clean test and server checkouts, prior SHA recorded, existing register retained, full Mac tests pass before fast-forward, service healthy | Not attempted |
| C — local synthetic acceptance | Six asset hashes, eight anonymous denials, empty probe, owner/nonowner and administrator/reviewer separation, D.7A–F browser scenarios and normal kitchen regression | Pending |
| D — real provider authorization | Privately verified permitted source, central distribution, individual entitlement, attribution, retention, revocation and secure recovery; trusted live issuance/enforcement | Unresolved; do not activate |
| E — 0.5.0 | Authorized nonzero catalog, verified reconciliation, isolation, restart and restore tests, recorded running SHA and owner acceptance | Not released |

For B, when explicitly ready, use the existing combined installer from the detached test checkout at the reviewed candidate; do not run older installers, initialize existing membership registers, configure new master keys or restart Mambeno as part of this rollout. See the combined rollout and rollback instructions below. If a gate fails, retain the previous accepted scope and record failure; do not proceed to live access. Collect only aggregate test counts, health statuses, asset hashes, checkout/running SHA and pass/fail browser outcomes; no credentials, personal UUIDs, paid content or private logs in Git or chat.

## 0.5.0 acceptance preparation — deployment evidence, 2026-12-13

2026-12-13: 0.5.0 acceptance preparation, no added D.7 package. Verified expanded MySQL pull_request workflow [49087177187](https://github.com/Funktion360-solutions/Vores-kok/actions/runs/49087177187) at 6180b7fa8a66fcad4183bb1071bde1a70d0e8cca: job 150995273142 passed; logs explicitly show installer bash syntax check, separate membership suite 54 passed / 0 failed / 0 skipped, and successful disposable integration/recovery/migration checks. General CI [49087177231](https://github.com/Funktion360-solutions/Vores-kok/actions/runs/49087177231) was still in progress at review. This QA-only increment extends existing GET-only deployment verifier to hash three additional D.7 browser modules (catalog-plan.js, cook-center.js, cook-timing.js) against the pinned checkout; preserves existing hash fields and eight anonymous route checks, adds three hashes and matching negative tests. No runtime routes, feature expansion, schema, dependencies, keys or provider changes. New tests require fresh CI; no claim of execution at commit creation. Operator reconfirmed no combined installation. After rollout the verifier checks six assets, not three, and authenticated browser/role and actual provider authorization remain separate gates. Next: verify this exact commit's CI; one combined rollout only when operator is ready. No local actions or live catalog activation.

## 0.5.0 acceptance preparation — 2026-12-13

2026-12-13: 0.5.0 acceptance preparation (no additional D.7 package). Verified pull_request runs for D.7F head e7daf7982d52011e5f1ccedb97419a876c06b0fe: MySQL draft checks [49042726393](https://github.com/Funktion360-solutions/Vores-kok/actions/runs/49042726393) and CI [49042726419](https://github.com/Funktion360-solutions/Vores-kok/actions/runs/49042726419), both completed successfully. These are PR checks, not push checks or Mac acceptance. The MySQL workflow ran npm test and disposable database integration/recovery/migration checks but did not explicitly run the separate test:membership suite. This QA-only change adds that suite under Node 24, syntax-checks the combined installer without running it, and includes the installer in the PR path filter. No runtime, dependency, schema, credential or provider change. New workflow execution pending at commit creation; no new local test claim. Operator confirms combined bundle has not been installed; no deployment attempted. Next: verify expanded PR checks and retain single pinned rollout and authenticated Mac acceptance when operator is ready. Actual catalog activation remains blocked on documented permission, verified entitlement and live enforcement/recovery.

## Read-only checks

```bash
cd "$HOME/Funktion360/vores-kok-server"
git status --short
git log -1 --oneline
node scripts/dev/macos-service.ts status
curl --fail --silent --max-time 5 http://127.0.0.1:3100/health/local
node scripts/dev/server-manager.ts report --open
```

A checkout SHA is not proof of running version. Health JSON must report both application and database ok; identity discovery is only checked at startup. Record local verification time and exact deployed code.

## Test worktree

```bash
cd "$HOME/Funktion360/vores-kok-migration"
git status --short
git fetch origin v2/f1-baseline
# Inspect and switch --detach to the explicitly approved commit.
cd mysql/runtime
npm install --ignore-scripts --no-package-lock
node --check ui/kitchen.js
node --test mambeno-status.test.ts mambeno-empty-probe.test.ts
VK_MAMBENO_PROBE_CONFIRM=EMPTY_LOCAL_CATALOG_ONLY npm run mambeno:probe-empty
```

Use the empty probe only while the catalog is expected to be empty and sync disabled. Full npm test includes a loopback test on port 3100; avoid collision with running staging. Run database integration tests only against disposable isolated test DB, never the existing staging DB.

## Controlled staging update

1. Check target commit, CI, changed files, dependencies and schema. Confirm private backup/recovery if data changes. Ensure both checkout and index clean; preserve any untracked lockfile instead of deleting it.
2. Record prior SHA and branch; ensure fast-forward ancestry. Stop the staging LaunchAgent with `node scripts/dev/macos-service.ts stop`.
3. Advance to approved commit without force. If dependencies changed, install with `--ignore-scripts --no-package-lock` after review. Run full tests from mysql/runtime while port 3100 is free.
4. Start with `node scripts/dev/macos-service.ts start`. Verify health JSON status and database, app login, expected UI and clean Git status. If unsuccessful, stop service and restore prior code using a safe detached checkout (do not reset or discard local changes). Restore matching dependencies if changed; start and verify prior version. Schema/data rollback requires separate approved recovery plan.
5. Record exact results and any branch pointer difference after rollback. Never use a simple HTTP 200 as proof of DB or feature health.

Do not deploy merely because a documentation commit exists. See [macOS service runbook](docs/v2/f3-macos-service.md).

## 0.4.3 acceptance

Use the controlled staging update above: test new catalog in detached worktree first (`node --test recipe-catalog-demo.test.ts common-recipe.test.ts provider-service.test.ts mambeno-empty-probe.test.ts mambeno-status.test.ts`, `node --check ui/kitchen.js`); run `npm test` with port 3100 free before staging restart. Browser: owner opens Opskrifter → Åbn testkatalog, searches, filters, opens detail, returns; no import controls. Nonowner forbidden and Mambeno content still blocked. Confirm `/health/local` and empty probe. Do not restart Mambeno for this change. Record running SHA separately from checkout.

### Deployment verification (0.4.3)

Targeted Mac tests passed at `7bc97d1`. The additive `mysql/runtime/catalog-deployment-check.mjs` CLI checks real loopback application/database status, compares the exact served kitchen.js SHA-256 with the checked-out asset, and checks anonymous 401 for demo list/detail and real-provider list/status. Run `node catalog-deployment-check.mjs` in the active runtime after controlled restart. It does not use a session or prove the running backend SHA; record the checkout SHA separately and test the authenticated owner and nonowner browser flow. Its six mocked tests are in npm test. A failed check is not deployment acceptance. Do not start a second instance or reconfigure Mambeno.

## 0.4.4 synthetic reconciliation

No staging restart or schema update required. Fast-forward the detached test checkout to the approved commit and run `node --test catalog-sync-rehearsal.test.mjs` in mysql/runtime. The active 0.4.3 checkout can independently run `npm run catalog:verify-deployment` without credentials. Never turn on the .NET worker to satisfy a rehearsal. See [authorization and reconciliation](docs/v2/f4-sync-authorization.md).

## 0.4.4 B administration acceptance

Run `node --test provider-admin.test.mjs` and `node --check ui/kitchen.js` in detached test checkout. Use controlled staging update and full npm test with port 3100 free; HTTP and HTTPS tests cover route boundaries. After restart verify catalog deployment and empty probe; owner opens Opskrifter → Administration af kilder, checks connection and all four scenarios. Nonowners must be denied. No Mambeno restart, migration or sync activation. No persisted history in this increment.

## 0.4.4 C journal acceptance

Run `node --test provider-history.test.mjs provider-admin.test.mjs catalog-sync-rehearsal.test.mjs` and `node --check ui/kitchen.js` in detached test checkout. Controlled staging update, full npm test with port 3100 free; verify deployment and empty probe. Browser: owner runs synthetic scenarios and sees journal entries, issue codes, counts and timestamps. Journal is temporary and resets on restart. Nonowners denied; POST requires exact origin. No migration or Mambeno restart.

## 0.4.4 D.1 membership register

Detached test checkout: `npm run test:membership` (nonroot, disposable SQLite only); `node --check provider-membership-cli.mjs`. No server restart or MySQL migration. Operator-only optional `npm --prefix "$HOME/Funktion360/vores-kok-migration/mysql/runtime" run membership -- init` creates a private empty register outside Git on Mac; no actual membership approval or API key. Real profile identifiers and opaque evidence references must be independently reviewed privately before recording; never send them in chat. See [register runbook](docs/v2/f4-provider-membership.md). No automatic backup/purge yet.

## 0.4.4 D.2 personal membership acceptance

D.1 init confirmed; do not reinitialize. D.2 first Mac deployment failed at full suite (111/112), previous checkout 82a69b3 restarted. Syntax-only test hotfix: run `node --check local-http.test.ts` before stopping active service; require entire npm test to pass before fast-forward. Missing membership CLI on previous checkout is expected, do not install dependencies or initialize the register again to fix it. Operator clarified hotfix a116c370 was not installed. Use combined rollout below instead of the earlier individual steps. Detached test checkout: `npm run test:membership`, `node --test provider-membership-account.test.mjs`, `node --check ui/kitchen.js` and `node --check provider-membership-cli.mjs`. Controlled staging update with full npm test (port 3100 free), verify health and asset hash, empty probe. Browser: Min konto → Integrationer · Mambeno, verify status, submit only intended actual member request, confirm pending; operator queue `npm --prefix "$HOME/Funktion360/vores-kok-server/mysql/runtime" run membership -- pending` (private output, never paste identifiers in chat). Review may also use separately opted-in local browser case review as documented below. Test cross-user isolation on disposable test accounts before wider rollout. No key issuance, sync or schema changes.

## Combined D.2–D.5 first-increment rollout

Fetch active branch and pin the approved combined commit in the detached test checkout, then run `bash scripts/dev/install-membership-bundle.sh <exact-commit-sha>` from that checkout. Do not run older installers first. Requires existing private register, loaded user LaunchAgent, Node 24, clean tracked files, idle TLS test port and ancestor checks. Preflight verifies syntax, separate SQLite tests, personal account/key policy/verifier tests, and aggregate read-only register access; then stops Vores Kok and runs full npm test with port 3100 free. Failure before checkout update attempts to restart prior code; failure after update does not reset Git. Record previous SHA and follow controlled rollback above if needed. No Mambeno restart, key issuance, schema change or register initialization. After rollout verify Min konto, personal history and (if intended) submit/withdraw own pending request; verify separate test accounts and operator queue privately. `npm --prefix "$HOME/Funktion360/vores-kok-server/mysql/runtime" run membership -- overview` displays aggregate counts without IDs; `plan-key ACTOR_UUID` is read-only and not a grant. New verifier checks seven anonymous paths, served asset and health only, not authenticated browser behavior.

## Optional local membership administration

Included in combined installer; no automatic role grant. Read-only endpoint `/api/account/integrations/mambeno/admin` is denied unless the verified session actor matches the private operator-id file. After independently identifying the intended local profile UUID, the logged-in OS operator may explicitly run `npm --prefix "$HOME/Funktion360/vores-kok-server/mysql/runtime" run membership -- enable-admin ACTOR_UUID`. This creates an exclusive private file, does not overwrite existing config and does not check the UUID exists. Never paste UUIDs here. Missing file disables browser admin. Remove the operator-id file locally only if explicitly revoking that dashboard role; do not modify membership.sqlite. UI is in Min konto; filter, page and refresh. Dashboard list remains read-only. Case detail supports separate opt-in review. After explicitly configuring admin, trusted OS operator may run `npm --prefix "$HOME/Funktion360/vores-kok-server/mysql/runtime" run membership -- enable-review ACTOR_UUID` for the same verified profile, creating exclusive private reviewer-id. Missing reviewer-id leaves case detail read-only. Remove reviewer-id locally only to explicitly revoke browser review. Browser self-review denied; own review remains trusted CLI. Verify separate test accounts, same-origin POST, stale revision, expiry, no secret evidence, and secure rehearsal exclusion. Installer creates neither role file. No actual provider grants. Audit records actions/revisions/times, not reviewer identity. No keys, catalog access or external listener granted.

## Optional key inventory audit (D.6.1)

The combined installer runs mocked inventory tests only, never real inventory. After rollout and explicit operator approval, a separate macOS Keychain generic password item `dk.funktion360.voreskok.operator.mambeno-master` under the local username can be configured privately through Keychain Access using the existing authorized master credential. Never put it in chat, arguments, env, Git, service settings or browser. Do not replace the existing standard service key. Optional `VK_KEY_INVENTORY_CONFIRM=READ_ONLY_LOCAL_KEYS npm --prefix "$HOME/Funktion360/vores-kok-server/mysql/runtime" run key:inspect ACTOR_UUID` reads current membership and companion Keys/GetAll only, outputs counts/issues, no secrets. Missing credential fails closed. Candidate labels are not ownership evidence; unknown-zone expiry is flagged. No actual issuance, revocation or changes. Mac live contract and master setup pending.

## D.6.2 binding foundation (tests only)

Combined installer runs `npm run test:membership`, including disposable key-binding SQLite and D.6.3 guard/revocation preparation tests. No production guard is wired; no live remote deactivation. Do not initialize a production binding database or call the module against actual accounts yet. The separate schema is not installed by the bundle, and existing membership.sqlite is not changed. Before activation review private storage, backups, isolated restore and explicit operator approval, verify installation identity and trusted receipt/retirement inputs, and resolve interrupted issuance without retrying an unknown operation. No live key issuance or retirement occurs.

## D.6.4 membership analytics

Included in combined installer and `npm run test:membership`; optional `npm --prefix "$HOME/Funktion360/vores-kok-server/mysql/runtime" run membership -- analytics` reads existing local register and prints aggregate counts only. Administrator panel shows 14 UTC calendar dates including current partial date, and approval expiry/pending aging indicators. No live subscription verification or API traffic measurements. Verify role denial, aggregate totals and missing provider metrics in browser after rollout. No additional configuration, schema change or external access.

## D.6.5 Management Center acceptance

The combined installer includes management-state.test.mjs and management-state.js syntax preflight. After rollout, use Min konto → Management Center with the explicitly configured local operator profile. Verify four destinations, responsive layout, statistics and attention counts, status filter/pagination, case open/close and optional review with separate reviewer role. Ordinary household users must not see the link and direct admin requests remain denied. Verify session/role denial on refresh and tab navigation. No new role grant, secret, live key controls or external subscription connection is created. Integration metrics remain unavailable rather than zero. Browser and full local suite acceptance pending.

## D.6.6 credential vault foundation (tests only)

Combined installer runs disposable encrypted-file tests via test:membership. No wrapping key or credential directory is created, and no existing Keychain item is changed. Do not call vault against production bindings yet. Production integration requires separately managed wrapping key, private directory, authorized standard-key receipt, fresh trusted binding and review checks, isolated restore and interruption/rotation/recovery review. Never place secrets in Git, chat, shell arguments or environment. Existing standard service credential and operator master credential remain separate. No catalog activation.

## D.6.7 lifecycle rehearsal (tests only)

Combined installer runs provider-key-lifecycle-rehearsal.test.mjs via test:membership. Fixed synthetic scenarios use a fresh temporary directory and in-memory companion inventory; no operator input, actual credentials or existing database. Verify all eight tests; no production initialization or remote key actions. Reopen verifies local persistence within the test process, not crash/reboot or remote receipt recovery. Actual issuance and rotation remain disabled pending trusted transport, current verified entitlement, permissions, installation identity and cross-store recovery.

## D.6.8 manual review renewal

The combined installer includes verification and renewal tests in test:membership. Existing membership.sqlite schema remains unchanged. After rollout, Min konto displays a renewal warning in the final seven days of a valid local approval. An explicitly enabled reviewer can renew another account in Management Center using a newly checked membership and evidence reference distinct from the current stored reference. Trusted OS CLI supports `npm run membership -- renew ACTOR REV VALID_UNTIL_UTC EVIDENCE_UUID` in the runtime directory; optional only, never automatic, no real record mutation during installer. Validity must extend current expiry and remain within 30 days from review. Old revisions become stale. Test with disposable accounts/register only; browser/CLI acceptance pending. Upstream verification remains unconnected, no actual key grant. Do not initialize register again.

## D.6.9 combined verification hardening

The existing pinned combined installer now uses the extended `catalog:verify-deployment` script after restart. Require health/database ok, identity discovery verified at startup, `asset_sha256`, `management_asset_sha256`, `stylesheet_sha256` matching the three checked-out browser assets and `anonymous_routes_denied: 8`. This is a read-only local probe without cookies; it does not demonstrate authenticated functionality or running backend SHA. In browser, test role denial from list refresh, case open and review submit, ensure protected content clears, check pagination/filter clears case, repeated review clicks do not submit concurrently, and verify manual approval/renewal with disposable test accounts. No new configuration or production data writes by installer. Do not initialize membership register again. Full local acceptance pending.

## D.7A synthetic catalog portion preview

Existing combined installer includes catalog-portion-preview.test.mjs. After rollout verify Opskrifter → Åbn testkatalog → DEMO – Citronpasta: 4 to 6 portions should show 600 g pasta while original detail remains 400 g. Invalid and duplicate servings queries must be rejected; non-owner denied. No real Mambeno content is involved. Browser and integrated route test pending local acceptance.

## D.7B synthetic Cooking Center

Combined installer includes catalog-cooking-preview.test.mjs and syntax check. After rollout verify Opskrifter → Åbn testkatalog → DEMO – Citronpasta → Beregn 6 portioner → Start Cooking Center: 600 g pasta, unique ingredient checkboxes, step navigation, change to 2 portions (200 g pasta), reset ingredient checks, temporary timers and back navigation. Verify explicit test label, no Homey panel, nonowner denial, no saved recipe or household mutations. Return to detail restores original portions. Browser and integrated route test pending local acceptance. No new schema or initialization.

## D.7C preparation times and kitchen timers

Combined installer includes cook-timing.test.mjs and syntax check. In local browser open DEMO – Citronpasta in Cooking Center: verify 10 min kitchen, 15 min waiting and 25 min total; scaling portions must retain estimates. First step suggests 10 minutes from the explicit 8–10 minute text and requires manual start. Test pause/resume, elapsed progress, simultaneous completion announcement, repeat finished timer and cleanup when leaving. No background alarm guarantee. Verify regular saved-recipe Cooking Center still works, new cook-timing.js asset loads, and updated common-recipe test passes. No new configuration or initialization.

## Mambeno operations (0.4.1)

From companion repository root:

```bash
python3 scripts/macos-service.py status
python3 scripts/macos-service.py stop
# Back up stopped SQLite databases and verify the resulting report.
python3 scripts/macos-service.py backup
python3 scripts/macos-service.py start
python3 scripts/macos-service.py status
```

Use the current companion runbook for install, build, tests, restart, backup and permissions. Do not reprovision an existing key. Never delete WAL/SHM sidecars or overwrite local settings. Backups must be private and separately secured. Verify real login-session restart on Mac; sleep/logout/shutdown interrupt services. Expected unsynced health may be HTTP 503; verify via the dedicated empty probe rather than enabling sync.

## Backup and recovery

- Vores Kok: existing encrypted logical backup and encrypted DB/media bundle tools; verify archives, retain separate secure copy and test restore in isolation. Follow the actual CLI help and relevant migration/backup runbooks; never restore over active data for a test.
- Mambeno: stopped SQLite backup with journal-aware private copy and quick_check; isolate restore and keep original source files untouched.
- Record last verified backup timestamp and scope, archive integrity and last isolated restore test. Do not publish backup locations containing personal paths, archive contents or keys.
- Security: review OS support and Keychain access, rotate key before expiry, monitor log/disk growth. Public access/HTTPS is a later approved milestone.


## D.7D catalog acceptance

The existing combined installer includes catalog-discovery.test.mjs. Test multiword search, ingredient terms, counted category shortcuts, time filters (15/30/60 minutes), reset, empty results and return from recipe detail/Cooking Center preserving applied search and page. Confirm fixture-only results and nonowner denial. UI/service acceptance remains pending; no new installation step or database change.


## D.7E meal-plan draft acceptance

The existing combined installer includes catalog-plan.test.mjs and catalog-plan.js syntax preflight. In catalog detail choose date, meal type and portions, add test meal, verify it appears only in the temporary draft card in the selected week. Verify duplicate rejection, removal, navigation to Cooking Center at selected portions, return to week, changed/unavailable source handling, no household meal or normal shopping-list changes. Reload, logout or household switch clears draft; nonowners cannot access source. Browser and HTTP asset acceptance pending, no new configuration or initialization.


## D.7F shopping preview acceptance

The existing combined installer includes catalog-shopping-preview.test.mjs. Test an owner adding DEMO Citronpasta for 6 and 4 portions on separate days in the same week; calculate testindkøb: expect 1 kg pasta and 2.5 stk citron. Add Tomatsalat and verify its quantities; test optional toggle, stale/missing fixture warning, duplicate/invalid payload, nonowner denial and exact-origin POST. Verify HTTPS rehearsal denies route, no ordinary shopping list or pantry change, and no data persists after reload. Eight isolated adapter tests passed with injected mock engine; actual shared-engine service, HTTP/TLS and browser acceptance remain pending. No new configuration or initialization.
