# Vores Kok 2.0 — AI and developer handover

Start here when continuing this project in a new chat. Last initialized 2026-12-12. This is a living record; fetch the latest development branch and reconcile before acting.

## Current mission

0.4.1 and 0.4.2 are accepted for their tested scope; 0.4.3 deployment operator-reported; 0.4.4 A completion reported; 0.4.4 B deployment reported; 0.4.4 C temporary journal implemented. 0.4.4 C included in D.2 operator-reported rollout; specific journal UI evidence pending. Product owner selected central companion API with individual keys. D.1 register initialized and verified on Mac; D.2 hotfix reported working; proceed to guarded key provisioning, no repeat deployment. Permission scope still required before central actual catalog access. The immediate objective is 0.5.0: actual permitted Mambeno recipes in Vores Kok. Pause unrelated shopping expansion. AkselsMad integration remains required later. Do not restart the migration or recreate credentials.

## Repositories and environment

- Vores Kok: `Funktion360-solutions/Vores-kok`, active `v2/f1-baseline`; default main is not the active staging branch.
- Companion Mambeno API: private project repository (see the existing [0.4.1 runbook](docs/v2/f4-mambeno-macos-service.md)); use authorized GitHub connection.
- Local Mac: Intel, 8 GB RAM, macOS 15.x, Node 24, .NET 10 SDK. Vores Kok uses local Node/TypeScript runtime, Simply MySQL staging and central Funktion360 ID. Mambeno uses ASP.NET Core and SQLite.
- Generic operator checkout locations: `~/Funktion360/vores-kok-server` (running staging), `~/Funktion360/vores-kok-migration` (detached test worktree), `~/Funktion360/mambeno-api` (companion service).
- Loopback only: Vores Kok `http://127.0.0.1:3100/app`; Mambeno `http://127.0.0.1:5105/swagger/index.html`.

## Latest checkpoint

2026-12-12: operator replied that the D.2 hotfix works after the controlled retry instructions targeting a116c370961fb746e17bf165d07aa3dd7fec43e3. Record rollout/working behavior as operator-reported, not independently verified; corrected full-suite count, health/verifier output, precise running SHA, actual request/queue and cross-user browser results were not supplied. Earlier 13/13 targeted Mac tests and D.1 init remain verified. C included in the reported rollout. Do not repeat deployment or initialize the register. Next work is D.3 guarded individual key provisioning and revocation, with distinct operator approval, membership expiry, least privilege and central distribution permission scope. No new runtime code, keys, data changes or tests in this checkpoint.

## Prior hotfix checkpoint

2026-12-12: Mac operator log at 8ac88f46: 7/7 SQLite membership tests and 6/6 account tests passed, full npm test 111 passed / 1 failed (112 total). local-http.test.ts failed to parse because the C journal assertions redeclared const history within the existing recipe history test scope. Deployment aborted before fast-forward; previous active checkout 82a69b3 restarted (Loaded message; health not independently checked). Missing membership npm script is expected on that prior checkout. Fixed only test identifier (providerHistoryPath), preserved all assertions and URL, added early syntax preflight to npm test. No production runtime, dependency, SQLite or MySQL schema change. Review of exact diff completed; full corrected HTTP test and Mac full suite not executed here, must pass before deployment. No Mambeno restart or register reinit. D.2 and C not deployed yet.

## Previous personal membership checkpoint

2026-12-12: operator confirmed successful private register init on Mac at e693ce7: initialized true, api_access_enabled false, membership.sqlite 20K mode 0600. D.1 accepted for local register. D.2 first increment adds local-only authenticated personal GET/POST /api/account/integrations/mambeno, re-resolves session and uses actor from server, exact-origin POST with declaration and optimistic revision, no passwords or approval input; Danish account panel and operator-only pending queue (first 100, has_more). Existing CLI performs review, no new web platform admin yet. 6/6 account tests with mocked session/store and 7/7 disposable SQLite register tests passed on Linux Node 22.16.0 (nonroot SQLite); CLI syntax passed and five tested blob hashes verified. HTTP/TLS assertions added but not executed here; real MySQL/session integration, full suite, UI and deployment pending. No new schema or dependencies, no new API keys, no catalog activation. Existing register not modified by remote code/test execution. Prior C deployment still unconfirmed.

## Previous membership checkpoint

2026-12-12: operator verified detached checkout e693ce77e698d3515eb2d7ea9f9bb2e63e7d3f7d on Mac: membership tests 6/6 passed and CLI syntax check passed. Subsequent init invocation from home directory failed with npm ENOENT (package.json absent); CLI did not run. Retry with `npm --prefix "$HOME/Funktion360/vores-kok-migration/mysql/runtime" run membership -- init`. Register initialization not yet verified. No runtime or schema changes in this documentation update.

2026-12-12: owner clarified target is one centrally operated companion API with individual API keys for separately entitled Funktion360 ID users, not per-user installations. Central catalog distribution remains conditional on permission scope, including companion license restrictions. Existing KeysController is master-only and has no membership check. Implemented operator-only local SQLite membership review register and CLI; individual actor UUID, pending/approved/rejected/revoked/expired state, optimistic revision, transactional audit, 30-day maximum manual review, opaque evidence reference. Local approval does not prove upstream subscription or enable API access. No key issuance, HTTP route, profile lookup, catalog activation or MySQL migration; no actual records created. 6/6 real disposable SQLite tests passed on Linux Node 22.16.0 as nonroot after initial root run was correctly refused; CLI syntax check passed, exact Git blob hashes checked. Separate test:membership command (nonroot); Mac Node 24/CLI acceptance pending. Prior 0.4.4 C installation not confirmed.

See [membership register](docs/v2/f4-provider-membership.md).

## Previous account-model checkpoint

2026-12-12: product owner clarified intended integration is per-person bring-your-own Mambeno account or authorized API, not sharing the operator's catalog/key with household users. Prerequisites and prior maintainer permission are reported by operator; supporting scope is not independently reviewed. Do not commit membership or correspondence details. Companion main 88bcc412 inspected: ApiKeyAuthenticationHandler checks locally issued key hash/active/expiry; MambenoHttpClientFactory and MambenoService use installation-wide upstream configuration and unauthenticated public WordPress GETs, not provider account login or subscription validation. A separate local key is not proof of subscription. Existing LICENSE.txt additional conditions (b), (e), (i) distinguish membership, private/noncommercial/no service redistribution, and content rights. Public app terms and FAQ do not document third-party account authorization. Next determine supported upstream authentication/entitlement or approved per-user self-hosted connection contract and permission scope (including multiuser application, retention and any commercial use). Keep local sync disabled until scope is established. This is a product/architecture decision only; no code, tests, deployment or installation changes; 0.4.4 C local acceptance remains pending.

See [personal provider connection model](docs/v2/f4-provider-account-model.md).

## Previous journal checkpoint

2026-12-12: operator reports completion of 0.4.4 B deployment instructions targeting `82a69b3777bffc089053efb95ce2cc2b180a78c1`; raw full-suite/verifier/browser evidence and running SHA not supplied. 0.4.4 C adds bounded process-memory synthetic journal (20 entries per actor/household, 256 globally, 24-hour logical retention, cleared on restart). Owner membership is rechecked through providerAdmin; GET reads, explicit same-origin POST runs fixed scenario and records metadata only. UI shows counts, timestamps and issue categories. 6/6 new isolated service tests actually passed in Linux Node 22.16.0 with mocked admin; exact code/test Git blobs verified. HTTP/TLS assertions added, not run here. No persistent DB/file writes, schema changes, scheduler or Mambeno changes. User asked which permission is missing: companion LICENSE.txt additional conditions require paid membership, private/noncommercial use, and grant no recipe content rights. Public Mambeno FAQ describes free recipe viewing, not bulk reuse. Clarify authorized bulk access/local retention/display via provider terms or confirmation; no actual request has been sent to Mambeno. Actual sync remains disabled. No new runtime deployment yet.

## Previous administration checkpoint

2026-12-12: operator confirmed completion ('Done') of 0.4.4 A rehearsal instructions targeting `b6b8167af4c6cbbfa98fdf49de833499b0c44d47`; exact Mac output not supplied. 0.4.4 B adds an owner-only local GET administration route and Danish UI from recipe sources. Manual connection check reuses existing empty probe; authorization checklist remains unverified; four fixed synthetic reconciliation scenarios, no writes/deletions/imports or persisted history. Six new service tests passed on Linux Node 22.16.0 with mocked membership DB; code/test blob hashes match the executed files, reconciliation dependency matches prior blob. HTTP and HTTPS assertions added but not executed here; browser, full suite and staging rollout pending. No schema, new dependencies or Mambeno changes. Actual ingestion remains blocked pending documented permission; no new scheduler.

## Previous reconciliation checkpoint

2026-12-12: operator replied completion ('done') after controlled 0.4.3 deployment instructions targeting `a918b199175225be6522d49943ac351acc4c59ce`. Deployment reported; exact full-suite counts, actual verifier output, authenticated browser/role results and running SHA not supplied. Earlier 20/20 targeted Mac tests remain verified. 0.4.4 first increment: metadata-only synthetic reconciliation rehearsal (added/updated/unchanged/conflicts/missing), duplicate rejection, strict counts and UTC timestamps, zero writes/deletions/imports; 7/7 tests passed in Linux Node 22.16.0, Git blobs match tested files. No live adapter, network, runtime route, scheduler or DB changes. Existing Mambeno worker already has schedule/retry logic; do not duplicate or enable it. Actual ingestion remains blocked until source rights, active paid membership, private scope, retention and access are verified; companion software license does not grant content rights. No push workflow run returned for a918b199. Mac rehearsal tests pending; no service restart needed.

## Previous deployment checkpoint

2026-12-12: operator detached test checkout `7bc97d167509d38b125556f73bda6c72ac0cf206`: all 20 targeted tests passed on Mac Node runtime; kitchen.js syntax, empty Keychain probe (zero recipes/categories, no imports, live integration false), Mambeno LaunchAgent loaded and loopback verified. This is not a staging deployment. Added read-only catalog deployment verifier and six mocked-response unit tests, 6/6 passed in Linux Node 22.16.0 (exact Git blob hashes checked); no new runtime routes, schema or dependencies. The verifier checks application/database readiness, served kitchen.js hash versus checkout, and four anonymous GET denials. It does not independently prove server code SHA or authenticated role/UI behavior. Full npm test, actual staging restart, real local verifier and authenticated UI acceptance remain pending. No push CI run was returned for d1a7164 at this check. Mambeno main remains 88bcc412; no actual content authorization.

## Previous checkpoint

2026-12-12: operator verified 0.4.2 at 61b5f213dd05caf35fd3548604b49c80a35e15f4, 15/15 targeted tests, empty Keychain probe and LaunchAgent loaded. Checkout contains shopping 2.3; running SHA still not established. PR #3 merged at 04daada041d73a4001fbbf8f5e60e15011c3fdac. 0.4.3 first increment: read-only owner-only synthetic catalog UI/HTTP, filters, pagination, details and five new unit tests plus HTTP assertions. No live sync or imports; no schema/dependency changes. Code commit `d1a716496cebc8cea02a0b72d8857d4cdb3b4389`. Isolated Linux Node 22.16.0 run: 5/5 catalog tests passed using blob-hash-verified copies of catalog code/tests, common model, fixtures and unit registry; RecipeError class extracted verbatim from recipe-service (not full runtime). Mock membership DB. No full HTTP suite, real MySQL, browser or Node 24 Mac execution in this environment. No push workflow run returned at check. Staging deployment and local acceptance pending.

## Historical checkpoints

Vores Kok latest observed development head `61b5f213dd05caf35fd3548604b49c80a35e15f4` (0.4.2 first increment); latest targeted tested runtime `9e61104` (18/18); last log-confirmed installed `65fb347` (65/65, DB ok); `3f7ff3f` installation reported without exact runtime log. 0.4.1 local acceptance is recorded in [the service runbook](docs/v2/f4-mambeno-macos-service.md): 7/7 service tests, verified SQLite backup, explicit stop/start and existing key probe. Crash recovery and full reboot/login remain untested. 0.4.2 [common model](docs/v2/f4-common-recipe.md) was subsequently verified by 15/15 targeted operator tests. Do not confuse checkout SHA with running SHA.

Migration already reconciled successfully; preserve all data. Catalog is empty at last probe, sync disabled, key catalog-only and stored in macOS Keychain. No actual recipe content is authorized by the technical setup itself.

## Required start procedure

1. Read [AGENTS.md](AGENTS.md), [PROJECT_STATUS.md](PROJECT_STATUS.md), [ROADMAP.md](ROADMAP.md), [CHANGELOG.md](CHANGELOG.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DEPLOYMENT.md](DEPLOYMENT.md) and [NEXT_STEPS.md](NEXT_STEPS.md).
2. Inspect current remote head, recent commits, relevant source/test files and exact CI event/results. Check companion repository when relevant.
3. Reconcile new operator evidence and parallel changes; do not overwrite or reset another agent's work.
4. Continue first uncompleted P0 task. Use synthetic data for catalog development until rights/access are verified.
5. Implement, test and commit. Give bounded local commands and rollback instructions when necessary.
6. Update governance docs with evidence, status, next step and blockers before concluding the work package. If documentation is in a pending governance PR, coordinate integration before creating duplicate files.

## Remaining operational evidence

Capture 0.4.1 crash recovery and full login/boot acceptance, key expiry/rotation, isolated restore, current deployed SHA; do not assume completion of unreported subtests. See [NEXT_STEPS.md](NEXT_STEPS.md). No secret material or actual paid recipes may be committed to this public repository.
