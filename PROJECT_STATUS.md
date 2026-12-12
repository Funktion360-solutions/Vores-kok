# Vores Kok 2.0 — Project status

**Baseline:** 2026-12-12 · Development Preview 0.4.1 (accepted for logged-in staging per recorded operator evidence).  
**Active development branch:** `v2/f1-baseline`.  
**Current milestone:** 0.4.4 D.2–D.5 first increments — combined batch prepared, not deployed; D.1 local register accepted; 0.4.4 C pending rollout; actual ingestion awaits permission scope and access controls; 0.4.3 deployment operator-reported. **Priority target:** 0.5.0 — authorized Mambeno catalog.

This document is the current status register, not a release certificate. Version labels are planning milestones unless a corresponding release/tag is verified. Runtime package versioning is independent. Reconcile this record with Git and local acceptance before each work package.

## Evidence and deployments

| Component | Evidence | Status |
|---|---|---|
| Vores Kok runtime | `65fb347`; 65/65 tests, successful local health and DB check | Last log-confirmed deployed runtime |
| Shopping 2.2 | `3f7ff3f`; 15/15 targeted tests | Operator reported installation; exact deployed SHA not independently verified |
| Shopping 2.3 | `9e61104`; 18/18 targeted tests and empty Mambeno probe | Tested; included in operator-reported 0.4.3 rollout; exact running SHA unverified; feature expansion paused |
| 0.4.1 Vores Kok documentation | `50b0377` | GitHub implementation verified; documentation-only |
| 0.4.1 Mambeno service | [Recorded local acceptance](docs/v2/f4-mambeno-macos-service.md): 7/7 service tests, verified SQLite backup, managed loopback, stop/start and existing key probe verified | Accepted for logged-in staging; crash and full reboot/login untested |
| 0.4.2 common recipe model | `61b5f21`; [first increment](docs/v2/f4-common-recipe.md): pure local/fixture projection and tests | 15/15 targeted local tests passed; empty probe and managed service verified; accepted as additive model |
| MySQL migration | Reconciliation returned verified; 319 core rows verified, five locations reused, one media object verified, one historical version archived | Complete for approved migration scope |
| Funktion360 ID | Discovery verified at runtime startup; authenticated local workflows used | Not a continuous identity health or production certification |
| Mambeno standard key | Lifecycle tests and Keychain-based empty probe passed | Active when last tested; expiry 2027-03-12; rotation pending |
| Actual Mambeno catalog | Latest probe: zero recipes and categories, zero imported, live integration false | Disabled; rights and authorized access unresolved |

No fresh Mac access or CI execution is implied by this documentation change. Check exact workflow event and SHA before recording CI results.

## Current work package

2026-12-12: operator clarified that D.2 hotfix a116c370 has NOT been run/installed; earlier operator-acceptance checkpoint 2ccdb411 was a mistaken inference and is superseded. Last observed active checkout before failed deployment was 82a69b3, restart reported, health/running SHA unverified. D.1 init and 13/13 targeted Mac tests at 8ac88f46 remain verified. Owner requested a combined installation after returning to Mac. Batch includes C/D.2/hotfix and new D.3 preparation (read-only key policy caps prospective expiry at current reviewed membership, no key issued), D.4 personal audit history and pending-only withdrawal using exact-origin DELETE with optimistic revision, D.5 operator-only aggregate membership overview and deployment checks for six anonymous paths. Register schema unchanged; withdraw is audited as withdraw and uses existing revoked state. CLI overview and plan-key use existing private register. No real API provisioning, catalog access, companion changes, new dependencies or data writes by remote work. 4/4 new policy tests passed on Linux Node 22.16.0 and exact Git blob hashes checked; installer bash -n passed, exact blob checked. Other new/changed register/account/HTTP/verifier tests and browser acceptance remain pending Mac execution. Combined script tests and preflights before stopping, full suite before fast-forward, attempts previous checkout restart on pre-update error, no automatic reset after update. No actual deployment or new record creation. Next: run combined installation once, verify browser and operator workflow, then implement guarded issuance/revocation after central distribution scope and required safeguards are established.

## Superseded operator-acceptance checkpoint (incorrect inference; see above)

2026-12-12: operator replied that the D.2 hotfix works after the controlled retry instructions targeting a116c370961fb746e17bf165d07aa3dd7fec43e3. Record rollout/working behavior as operator-reported, not independently verified; corrected full-suite count, health/verifier output, precise running SHA, actual request/queue and cross-user browser results were not supplied. Earlier 13/13 targeted Mac tests and D.1 init remain verified. C included in the reported rollout. Do not repeat deployment or initialize the register. Next work is D.3 guarded individual key provisioning and revocation, with distinct operator approval, membership expiry, least privilege and central distribution permission scope. No new runtime code, keys, data changes or tests in this checkpoint.

## Prior hotfix checkpoint

2026-12-12: Mac operator log at 8ac88f46: 7/7 SQLite membership tests and 6/6 account tests passed, full npm test 111 passed / 1 failed (112 total). local-http.test.ts failed to parse because the C journal assertions redeclared const history within the existing recipe history test scope. Deployment aborted before fast-forward; previous active checkout 82a69b3 restarted (Loaded message; health not independently checked). Missing membership npm script is expected on that prior checkout. Fixed only test identifier (providerHistoryPath), preserved all assertions and URL, added early syntax preflight to npm test. No production runtime, dependency, SQLite or MySQL schema change. Review of exact diff completed; full corrected HTTP test and Mac full suite not executed here, must pass before deployment. No Mambeno restart or register reinit. D.2 and C not deployed yet.

## Previous personal membership work package

2026-12-12: operator confirmed successful private register init on Mac at e693ce7: initialized true, api_access_enabled false, membership.sqlite 20K mode 0600. D.1 accepted for local register. D.2 first increment adds local-only authenticated personal GET/POST /api/account/integrations/mambeno, re-resolves session and uses actor from server, exact-origin POST with declaration and optimistic revision, no passwords or approval input; Danish account panel and operator-only pending queue (first 100, has_more). Existing CLI performs review, no new web platform admin yet. 6/6 account tests with mocked session/store and 7/7 disposable SQLite register tests passed on Linux Node 22.16.0 (nonroot SQLite); CLI syntax passed and five tested blob hashes verified. HTTP/TLS assertions added but not executed here; real MySQL/session integration, full suite, UI and deployment pending. No new schema or dependencies, no new API keys, no catalog activation. Existing register not modified by remote code/test execution. Prior C deployment still unconfirmed.

## Previous membership work package

2026-12-12: operator verified detached checkout e693ce77e698d3515eb2d7ea9f9bb2e63e7d3f7d on Mac: membership tests 6/6 passed and CLI syntax check passed. Subsequent init invocation from home directory failed with npm ENOENT (package.json absent); CLI did not run. Retry with `npm --prefix "$HOME/Funktion360/vores-kok-migration/mysql/runtime" run membership -- init`. Register initialization not yet verified. No runtime or schema changes in this documentation update.

2026-12-12: owner clarified target is one centrally operated companion API with individual API keys for separately entitled Funktion360 ID users, not per-user installations. Central catalog distribution remains conditional on permission scope, including companion license restrictions. Existing KeysController is master-only and has no membership check. Implemented operator-only local SQLite membership review register and CLI; individual actor UUID, pending/approved/rejected/revoked/expired state, optimistic revision, transactional audit, 30-day maximum manual review, opaque evidence reference. Local approval does not prove upstream subscription or enable API access. No key issuance, HTTP route, profile lookup, catalog activation or MySQL migration; no actual records created. 6/6 real disposable SQLite tests passed on Linux Node 22.16.0 as nonroot after initial root run was correctly refused; CLI syntax check passed, exact Git blob hashes checked. Separate test:membership command (nonroot); Mac tests and syntax check passed; register initialization pending. Prior 0.4.4 C installation not confirmed.

## Previous account-model work package

2026-12-12: product owner clarified intended integration is per-person bring-your-own Mambeno account or authorized API, not sharing the operator's catalog/key with household users. Prerequisites and prior maintainer permission are reported by operator; supporting scope is not independently reviewed. Do not commit membership or correspondence details. Companion main 88bcc412 inspected: ApiKeyAuthenticationHandler checks locally issued key hash/active/expiry; MambenoHttpClientFactory and MambenoService use installation-wide upstream configuration and unauthenticated public WordPress GETs, not provider account login or subscription validation. A separate local key is not proof of subscription. Existing LICENSE.txt additional conditions (b), (e), (i) distinguish membership, private/noncommercial/no service redistribution, and content rights. Public app terms and FAQ do not document third-party account authorization. Next determine supported upstream authentication/entitlement or approved per-user self-hosted connection contract and permission scope (including multiuser application, retention and any commercial use). Keep local sync disabled until scope is established. This is a product/architecture decision only; no code, tests, deployment or installation changes; 0.4.4 C local acceptance remains pending.

## Previous journal work package

2026-12-12: operator reports completion of 0.4.4 B deployment instructions targeting `82a69b3777bffc089053efb95ce2cc2b180a78c1`; raw full-suite/verifier/browser evidence and running SHA not supplied. 0.4.4 C adds bounded process-memory synthetic journal (20 entries per actor/household, 256 globally, 24-hour logical retention, cleared on restart). Owner membership is rechecked through providerAdmin; GET reads, explicit same-origin POST runs fixed scenario and records metadata only. UI shows counts, timestamps and issue categories. 6/6 new isolated service tests actually passed in Linux Node 22.16.0 with mocked admin; exact code/test Git blobs verified. HTTP/TLS assertions added, not run here. No persistent DB/file writes, schema changes, scheduler or Mambeno changes. User asked which permission is missing: companion LICENSE.txt additional conditions require paid membership, private/noncommercial use, and grant no recipe content rights. Public Mambeno FAQ describes free recipe viewing, not bulk reuse. Clarify authorized bulk access/local retention/display via provider terms or confirmation; no actual request has been sent to Mambeno. Actual sync remains disabled. No new runtime deployment yet.

## Previous administration work package

2026-12-12: operator confirmed completion ('Done') of 0.4.4 A rehearsal instructions targeting `b6b8167af4c6cbbfa98fdf49de833499b0c44d47`; exact Mac output not supplied. 0.4.4 B adds an owner-only local GET administration route and Danish UI from recipe sources. Manual connection check reuses existing empty probe; authorization checklist remains unverified; four fixed synthetic reconciliation scenarios, no writes/deletions/imports or persisted history. Six new service tests passed on Linux Node 22.16.0 with mocked membership DB; code/test blob hashes match the executed files, reconciliation dependency matches prior blob. HTTP and HTTPS assertions added but not executed here; browser, full suite and staging rollout pending. No schema, new dependencies or Mambeno changes. Actual ingestion remains blocked pending documented permission; no new scheduler.

## Previous reconciliation work package

2026-12-12: operator replied completion ('done') after controlled 0.4.3 deployment instructions targeting `a918b199175225be6522d49943ac351acc4c59ce`. Deployment reported; exact full-suite counts, actual verifier output, authenticated browser/role results and running SHA not supplied. Earlier 20/20 targeted Mac tests remain verified. 0.4.4 first increment: metadata-only synthetic reconciliation rehearsal (added/updated/unchanged/conflicts/missing), duplicate rejection, strict counts and UTC timestamps, zero writes/deletions/imports; 7/7 tests passed in Linux Node 22.16.0, Git blobs match tested files. No live adapter, network, runtime route, scheduler or DB changes. Existing Mambeno worker already has schedule/retry logic; do not duplicate or enable it. Actual ingestion remains blocked until source rights, active paid membership, private scope, retention and access are verified; companion software license does not grant content rights. No push workflow run returned for a918b199. Mac rehearsal tests pending; no service restart needed.

## Prior deployment work package

2026-12-12: operator detached test checkout `7bc97d167509d38b125556f73bda6c72ac0cf206`: all 20 targeted tests passed on Mac Node runtime; kitchen.js syntax, empty Keychain probe (zero recipes/categories, no imports, live integration false), Mambeno LaunchAgent loaded and loopback verified. This is not a staging deployment. Added read-only catalog deployment verifier and six mocked-response unit tests, 6/6 passed in Linux Node 22.16.0 (exact Git blob hashes checked); no new runtime routes, schema or dependencies. The verifier checks application/database readiness, served kitchen.js hash versus checkout, and four anonymous GET denials. It does not independently prove server code SHA or authenticated role/UI behavior. Full npm test, actual staging restart, real local verifier and authenticated UI acceptance remain pending. No push CI run was returned for d1a7164 at this check. Mambeno main remains 88bcc412; no actual content authorization.

## Previous work package

2026-12-12: operator verified 0.4.2 at 61b5f213dd05caf35fd3548604b49c80a35e15f4, 15/15 targeted tests, empty Keychain probe and LaunchAgent loaded. Checkout contains shopping 2.3; running SHA still not established. PR #3 merged at 04daada041d73a4001fbbf8f5e60e15011c3fdac. 0.4.3 first increment: read-only owner-only synthetic catalog UI/HTTP, filters, pagination, details and five new unit tests plus HTTP assertions. No live sync or imports; no schema/dependency changes. Code commit `d1a716496cebc8cea02a0b72d8857d4cdb3b4389`. Isolated Linux Node 22.16.0 run: 5/5 catalog tests passed using blob-hash-verified copies of catalog code/tests, common model, fixtures and unit registry; RecipeError class extracted verbatim from recipe-service (not full runtime). Mock membership DB. No full HTTP suite, real MySQL, browser or Node 24 Mac execution in this environment. No push workflow run returned at check. Staging deployment and local acceptance pending.

## Scope and priorities

- P0: Mambeno data contract, permitted catalog UI, service resilience, rights gate and verified acceptance.
- P1 after Mambeno: AkselsMad blog integration (existing bridge foundation, full integration not complete).
- Paused: Shopping 2.4–2.15 and recipe economics.
- Existing features to preserve: recipe library/detail/editor, private media, favorites, cookbooks, meal plan, shopping, pantry, events, Cooking Center, opt-in Homey and mobile pilots.
- No production release, external ingress, public access or automatic provider activation is approved by this status.

## Open risks / technical debt

Confirm current deployed SHA and Shopping 2.3 deployment decision; retain 0.4.1 backup evidence and verify crash recovery and full reboot/login; verify encrypted post-import database/media bundle and isolated restore; verify Mambeno SQLite restore and key rotation; track OS security, sleep/login, disk/log rotation; document entitlement and content permission before actual sync; reconcile legacy README architecture with staging architecture. See [NEXT_STEPS.md](NEXT_STEPS.md).

## Update protocol

For every completed work package record date, milestone, code SHA, test counts and failures, CI evidence, deployment SHA or unknown, acceptance result, limitations and next step. Do not upgrade a status merely because code was committed. Keep historical details in [CHANGELOG.md](CHANGELOG.md) and current handover in [HANDOVER.md](HANDOVER.md).
