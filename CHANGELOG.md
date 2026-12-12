# Vores Kok 2.0 — Changelog

This is a release-oriented summary plus a historical commit index. A commit describes code or documentation, not proof of installation. Dates and milestone labels describe the project record; the Git history is authoritative for exact author dates and diffs.

## Development Preview 0.4.4 D.7E — temporary synthetic meal planning, 2026-12-13

- 2026-12-13: D.7E integrates a temporary synthetic meal-plan draft into the existing weekly meal-plan screen, following the fixed owner-approved sequence. Catalog detail offers explicit date, meal slot and portions form, re-fetches owner-authorized fixture detail at target servings and checks snapshot version before adding. Browser memory holds references only (fixture ID, snapshot version, date, slot, servings and composite entry ID), at most 84 entries and 12 per slot, duplicate date/slot/recipe rejected. Draft is separate from stored household meals and ordinary shopping preview. Week view re-fetches source snapshots, labels changed/unavailable entries without exposing old titles, offers removal and Cooking Center with target servings and expected version, returns to plan after cooking. Draft cleared on boot, logout/welcome and household switch, nonowner plan view and observed catalog access denial; reload loses draft. No server-side persistence, actual meal-plan writes, provider content, Homey or new schema/dependencies. Seven of seven isolated draft-state tests executed and passed on Linux Node 22.16.0 (exact source blob edf1ef2d702c7915425920175526bffe213f979b and test blob 7d6a5d6c1013b567b1b59462e7077ea59ef6c43d verified). New browser asset registration, UI integration and full local suite not executed here; no push CI claim, Mac installation pending. The temporary draft is deliberately not a permanent household meal or actual Mambeno access grant. Next D.7F separate synthetic shopping preview from draft references, then conditional 0.5.0; do not extend the agreed sequence.

## Development Preview 0.4.4 D.7D — expanded catalog experience, 2026-12-13

- 2026-12-13: D.7D expands synthetic recipe discovery, continuing after verified existing D.7C commit 2ea73878b841a6eb75bda35c7e86c5dcc8bc1f3d. Multiword case-insensitive NFC search across title/description/categories, all ingredient search terms required, category facet counts after noncategory filters, total available and matching counts, deterministic existing sorting/pagination, unknown times excluded by time filter. UI adds counted category shortcuts, 15/30/60-minute quick filters, reset, richer recipe cards, empty-state guidance and in-memory applied filters/page passed through detail and Cooking Center back navigation. Existing two original fixtures retained; tests exercise three separate invented fixture records. No persistent search history or new access privileges. Seven of seven isolated discovery tests actually passed on Linux Node 22.16.0; source blob 2945bc85e70397c22221e9cd99441b9741c98e4e and test blob db5c0c1b33391498cc2c38a41b7dbfe09357c580 match tested files. New service integration test and UI wiring added but not executed here; full Mac suite/browser acceptance pending. Updated existing npm test and bundle preflight preserving D.7C timing tests. No new dependencies, schema, upstream calls or real content. Combined installation still pending. D.7E meal planning next, then D.7F shopping list, conditional 0.5.0. No new work packages.

## Development Preview 0.4.4 D.7C — preparation times and kitchen timers, 2026-12-13

- 2026-12-13: D.7C adds descriptive preparation/active kitchen and waiting time overview to synthetic Cooking Center, preserving source timing semantics and unknown values across portion changes. No estimated duration starts a timer automatically. Existing manually triggered step suggestions and timer state retained; individual timer progress, repeat of completed timers and consolidated simultaneous completion announcement added to single-recipe Cooking Center. Original synthetic Citronpasta step now explicitly says 8–10 minutes, so existing parser suggests 10 minutes for manual confirmation; corresponding common-recipe assertion updated. Five new timing tests and five existing cooking adapter regression tests actually passed together (10/10) on Linux Node 22.16.0, using exact source/test blobs acffbf4d0bcc6841f812bf9cba651bdae9f9b431, 9e8a7b2e8b7c251d78185466380360f0f3af76e2 and 93dad231b6aca9c1aa35a0f05a518b7863014f92; prior cooking test and portion dependency hashes matched. UI/HTTP asset registration, fixture change and updated common-recipe test not executed here; full Mac suite and browser acceptance remain pending. Existing browser timers are temporary, with no background alarm guarantee or device automation. Added new static asset and tests to existing installer/test preflight; no production writes, upstream calls, new dependencies or schema. Combined installation remains pending. Fixed roadmap next: D.7D expanded catalog experience, then D.7E meal planning, D.7F shopping, conditional 0.5.0.

## Development Preview 0.4.4 D.7B — synthetic Cooking Center bridge, 2026-12-13

- 2026-12-13: D.7B connects owner-only synthetic catalog detail with the existing single-recipe Cooking Center, following the owner's fixed D.7A–F plan. A server-side fixture-only cooking projection contains namespaced ingredient/step IDs, a canonical snapshot SHA-256 version independent of portion target, and quantities derived from D.7A. Unknown or linked quantities are explicitly manual, with original amount shown instead of a misleading scaled number. Unknown base servings permits unscaled instructions only. Existing detail endpoint returns cooking_preview for both original and scaled reads; no new endpoint or privilege, no saved recipe, meal plan, shopping or provider write. Browser opens Cooking Center from catalog using last successfully previewed portions (or original servings); reuses existing step navigation, ingredient checkboxes, portion controls, temporary timer and cleanup functionality. Explicit TESTOPSKRIFT label, no Homey panel, re-fetch on scale with source/ID checks and exit on observed 403/404. Returning to detail resets portions to original, existing ephemeral session behavior retained. Five of five new isolated adapter tests actually passed in Linux Node 22.16.0; source bcc273c8bb4857364d16e308f19834806df28ce2, test 293ef78b25b04e76db62bf0809867525ece5725e and existing portion dependency a46e1993acbe644f2da1e4a76e3ee913d8fdcbfe verified. New owner-scoped service integration test and UI wiring added, not executed here; full Mac suite/browser acceptance pending. Tests included in npm test and bundle preflight. No new dependencies/schema, upstream calls or real content. Combined installation still pending. D.7C preparation times/timers next, then D.7D catalog UX, D.7E meal planning, D.7F shopping, then conditional 0.5.0. No new work packages or scope expansion.

## Development Preview 0.4.4 D.7A — synthetic catalog portion preview, 2026-12-13

- 2026-12-13: D.7A synthetic catalog portion preview, combined bundle still pending installation. Existing owner-scoped fixture detail route accepts only one optional servings query (integer 1–1000). Original recipe remains unchanged; separate read-only preview uses exact decimal arithmetic and half-up four-decimal rounding. Known scalable ingredient quantities and ranges are calculated, fixed quantities retained; unknown amounts/units, linked recipes and rounding underflow flagged for manual review rather than guessed. No real provider source accepted. Detail UI adds portion form and calculated ingredient list, with unavailable state for unknown base servings. No persistence, import, provider requests, key changes, dependencies, schema or actual access. Six of six isolated preview tests passed in Linux Node 22.16.0; exact tested source and test Git blobs a46e1993acbe644f2da1e4a76e3ee913d8fdcbfe and 11a732b591e764859ab47a7f039c4d0baaa19cbf verified. New owner-route integration test added but not executed here; browser UI and full Mac runtime test suite also pending. Added isolated tests to npm test and bundle preflight. Existing household recipe library and provider search filters remain unchanged. Actual catalog activation still conditional on documented permission, verified entitlement and live enforcement. Next extend read-only synthetic recipe cooking workflow, preserve source boundaries and avoid duplicating existing Cooking Center.

## Development Preview 0.4.4 D.6.9 — targeted regression and deployment verification hardening, 2026-12-13

- 2026-12-13: D.6.9 combined-bundle QA; no fresh local deployment evidence, no installation performed. Inspected management navigation, HTTP case/admin/account routes and prior history-test rename. Confirmed uuidPattern exists and exact-origin POST/session checks remain. Extended read-only local deployment verifier to require SHA-256 matches for kitchen.js, management-state.js and kitchen.css against pinned checkout, content-type and feature markers, healthy DB/identity discovery and anonymous 401 on eight protected routes including individual membership case. Existing asset_sha256 remains; management_asset_sha256 and stylesheet_sha256 added. Anonymous denial does not prove authenticated route functionality or actual backend SHA. Nine of nine updated verifier tests passed with mocked HTTP responses on Linux Node 22.16.0; exact source/test blobs 212e3f2ac00b24c4c2d382c476523bfcd8897b5f and d4518991d05cadb46d9ec320850ce5add4350e01 verified. Re-ran 32 tests covering management projection, encrypted vault, lifecycle rehearsal, analytics, membership renewal together as nonroot Linux Node 22.16.0 with disposable SQLite and files: 32/32 passed, all 17 source/test blob hashes matched parent 55b1a48. Thus 41/41 targeted tests, not the full runtime suite. Hardened management UI: clear sensitive list/case and invalidate pending responses on observed 401/403 from list, case read or review submission, serialize review submissions, hide list while refreshing, clear case on pagination/filter, require manual review checkbox in approval handler. UI changes reviewed but not browser-tested or executed here. No schema/dependency change, new privileges, credentials, actual provider requests or catalog activation. Full Mac suite, authenticated browser/role/renewal acceptance and live deployment verifier still pending. D.7 remains blocked by documented rights/entitlement, secure transport and actual key enforcement. Next complete remaining cross-module tests and prepare authorized integration contract or independent product improvements; one pinned rollout only when operator ready.

## Development Preview 0.4.4 D.6.8 — local verification status and manual renewal, 2026-12-13

- 2026-12-13: combined rollout still pending, no new local installation evidence. D.6.8 first increment adds local manual-review verification projection and renewal workflow; provider_verification remains not_connected, provider_live_verified and api_access_enabled always false. A trusted operator or separately enabled browser reviewer can renew an approved membership during its final seven days, with current revision, an expiry strictly later than existing and at most 30 days from review time, and an evidence UUID different from the latest stored reference. A new reference alone does not prove upstream payment. Expired/revoked/early renewals fail closed; existing browser self-review denial and personal request payload restriction preserved. Renewal increments revision and writes distinct renew audit event atomically using existing tables; old key-binding revisions must not carry forward. Personal account shows renewal warning and unconnected automatic verification; case review adds renewal form and explicit status; analytics separates renewal from initial approval. No reminder delivery, upstream login/verification, actual key changes, schema changes, credentials or provider requests. Six new verification/renewal tests and five updated analytics tests passed together (11/11) under nonroot Linux Node 22.16.0 with real disposable SQLite and actual account/review modules, synthetic sessions; exact seven tested changed source/test blobs checked against Git. UI, CLI, full register regression suite and local Mac acceptance remain unexecuted here. Existing installer now includes tests and syntax check. No local deployment. D.7 actual catalog remains blocked by permission scope, verified entitlement and live enforcement; next prioritize combined rollout readiness, authorized provider interface requirements and useful non-live product improvements rather than claim provider integration is complete.

## Development Preview 0.4.4 D.6.7 — integrated synthetic key lifecycle rehearsal, 2026-12-13

- 2026-12-13: combined rollout still pending, no new local installation evidence. D.6.7 first increment integrates existing key policy, inventory, durable bindings, guard and encrypted vault in a disposable synthetic lifecycle rehearsal. Fixed scenario allowlist and fixture identities, fresh private temp directory, in-memory simulated issuer, random synthetic credentials, no caller-supplied transport/account/path, no external requests. Issue reserves before simulated creation, records receipt against current review, encrypts and reopens binding store before credential roundtrip and reconciliation. Rotation holds old binding, records simulated inactive observation, then reserves a distinct replacement operation/key ID; temporary unavailability is preferred to overlapping active keys. Lost receipt, changed membership, actual exclusive file-write failure and unconfirmed simulated revocation leave uncertain bindings and block repeat issuance; existing unbound candidate blocks issuance. Reports contain only scenario/counts/status, no credentials or real identifiers; actual access always false; temp files cleaned on normal completion, wrapping buffer zeroed. Eight of eight new tests passed on Linux Node 22.16.0 as nonroot, real disposable SQLite and encrypted files with in-memory fixture issuer. Exact new blobs 74525702358ff22056092a3f1774a1256edf2642 and 545c97307762c8537a7a4743d52ac491d064ae7f and all five dependency hashes verified. Included in test:membership and installer preflight. Reopen is not process-crash/reboot testing; simulated issuer state is in-memory, not durable remote proof. No actual issuance, rotation, revocation, provider calls, credential init, existing schema changes, dependencies, runtime wiring or Mac installation. Actual integration still needs verified installation identity, trusted issuer/Keychain, cross-store crash recovery and current verified upstream entitlement/permission. No new public ingress.

## Development Preview 0.4.4 D.6.6 — encrypted credential vault foundation, 2026-12-13

- 2026-12-13: operator confirms combined bundle not installed. D.6.6 first increment adds isolated encrypted credential vault using Node AES-256-GCM, random 96-bit nonce, separate supplied 32-byte wrapping key, authenticated context (actor, installation, operation, membership revision, key ID, expiry), strict recorded/nonexpired binding and standard key format, exclusive mode-0600 envelope creation in preexisting private owner-only directory, bounded file read, no symlink or hardlink reads, no overwrite or implicit initialization. Tampered/missing/partial envelopes fail closed. No master credential handling or OS Keychain wrapping-key implementation; format alone cannot establish that a credential is a standard key, and caller-supplied binding is not current authorization. No runtime, HTTP, CLI, actual credential creation/retrieval, remote calls, or production directory initialized. Eight of eight tests passed under nonroot Linux Node 22.16.0 with real temporary encrypted files and synthetic keys; exact source/test hashes 4c48bf26c5f16970f0f3e7b30a38ded437372a76 and 66327ad81fb570e5086fe224ca916248e2f02d00 checked against Git. Included in test:membership and installer syntax preflight. Existing register/schema and companion unchanged. Before production wiring: verified installation identity, fresh trusted binding/entitlement, separate OS-managed wrapping key with backup/recovery, durable cross-store reconciliation, directory and crash durability review, credential retirement/rotation/retention, and permission scope. Do not treat successful decryption as access grant. Full bundle and browser tests remain pending.

## Development Preview 0.4.4 D.6.5 — dedicated Management Center, 2026-12-13

- 2026-12-13: no new local installation evidence; combined rollout remains pending. D.6.5 adds a dedicated Management Center workspace reached from Min konto only after a successful operator-authorized admin read. Four responsive destinations (overview, members/cases, analytics, integrations/security), local total and attention cards, existing filters/pagination and case review moved from account page. Each tab reloads existing admin endpoint with current session; no new API authorization mechanism or privilege. Filtering clears open cases; failed refresh clears case detail and 403 removes protected view. Status panel explicitly labels subscription verification, key issuance, sync and traffic measurement as not connected/disabled; no actual API key register UI, master credential or provider calls. Existing brand CSS tokens used. New presentation model validates expected report and nonnegative consistent totals, does not infer unavailable metrics, projects aggregate fields only. Five of five model tests passed on Linux Node 22.16.0; exact Git blobs 47df4fa03df6ee53adf12bf62350f3b94922b4ef and 1f46317d296beb6b9aff15607c58c317e270c20e verified. Added static JS asset registration, full npm test and installer preflight. Existing endpoints/schema/dependencies unchanged. UI integration, browser layout, HTTP and full Mac test suite not executed here. No local role grants or deployment; actual membership verification and central content rights remain unresolved. Next secure credential storage and trusted installation identity, then guarded key lifecycle.

## Development Preview 0.4.4 D.6.4 — membership operational analytics, 2026-12-12

- 2026-12-12: no new local installation evidence; combined rollout remains pending. D.6.4 first increment adds actual local membership operational analytics from existing review_event and membership tables: current and preceding 13 UTC calendar dates, request/approve/reject/revoke/withdraw counts, seven-day expiring approval and aging pending counts. Aggregates use existing admin read transaction and same as_of time; no identities, evidence or secrets in aggregate output. Existing session- and operator-scoped admin route includes analytics; UI cards and expandable daily breakdown; optional trusted OS CLI membership -- analytics. Provider subscription verification explicitly not_connected; verified subscriptions, API requests, error rate and latency null, not zero. No external API or log calls, actual key traffic measurement, grants, new schema/dependencies or real data changes. Five new analytics tests passed on Linux Node 22.16.0 with real in-memory SQLite fixture tables; exact source/test hashes verified. Added actual-register integration test and UI wiring, not executed here. Full Mac suite/browser verification pending. Next build actual authorized telemetry and secure lifecycle/credential integration, not simulated activity presented as real.

## Development Preview 0.4.4 D.6.3 — fail-closed guard and revocation preparation, 2026-12-12

- 2026-12-12: combined installation remains pending; no fresh local deployment evidence. D.6.3 first increment adds an isolated fail-closed key decision and revocation preparation module. It checks actor, installation, recorded binding, current membership revision, expiry and exact inventory reconciliation; even consistent metadata is denied with activation_not_implemented. Known binding is durably held before planning a future remote revocation; repeated preparation is idempotent and unknown key identities cannot be guessed. Retirement requires one supplied inactive observation matching known key ID and expected label, not a missing or expired-but-active key. Caller inputs must come from future trusted verified transport; observation is not independent proof of remote deactivation. No actual provider call, authorization grant, runtime wiring, credential access, new schema or database initialization. Seven new guard tests and nine existing binding tests passed together (16/16) on Linux Node 22.16.0 as nonroot, real disposable SQLite and synthetic inventory; tested source blobs checked against Git. Included in test:membership and installer syntax preflight. Existing register and companion unchanged. No Mac installation. Next build verified installation identity, trusted issuer/credential vault and actual companion-side revocation contract; no use of this module as live enforcement until integrated and tested. Full bundle acceptance remains pending.

## Development Preview 0.4.4 D.6.2 — durable key-binding register foundation, 2026-12-12

- 2026-12-12: operator again confirms no new installation. D.6.2 first increment adds standalone SQLite key-binding metadata register (new separate key-bindings.sqlite schema, not a migration or initialized on Mac). Durable operation reservation before future issuance, one open operation per actor, unique historical companion key ID per installation, membership revision and bounded expiry, receipt metadata recorded only for reserved operation, hold uncertain operation without blind retry, retirement records a supplied inactive observation only for known key ID, event history retained. Read-only reconciliation compares actor/installation, revision, expiry, explicit key ID and normalized inventory; always api_access_enabled=false and credential_verified=false. Caller-supplied review/receipt/observation are trusted internal inputs in this isolated module, not proof of actual issuance or remote revocation; no runtime/CLI wiring, no automatic recovery of unknown IDs, no live adapter, no actual credentials or API changes. Nine of nine tests passed as nonroot Linux Node 22.16.0 with real disposable SQLite and synthetic receipt/inventory. Exact source/test hashes 427dd29680d5e65d0c39cfd32fe4f82f2a0cb571 and 82ef43fd2f960ce9273b144d3739d42a23310858; tested policy/inventory dependencies matched prior Git blobs. Added to test:membership and combined preflight. Existing register/schema, MySQL and companion untouched. No new dependencies, no production init or deployment. Before wiring: reviewed binding DB backup/recovery, actual authenticated profile and installation identity, fresh entitlement reads, trusted issuer/credential vault, uncertain receipt resolution, remote revocation and central distribution scope. Inspected existing UI call/refresh/notify helpers and prior duplicate history test binding; no browser/full suite execution. Combined rollout remains pending.

## Development Preview 0.4.4 D.6.1 — operator key inventory audit, 2026-12-12

- 2026-12-12: operator again confirms no new installation. D.6.1 adds optional local operator-only read-only key inventory audit using actual companion Keys/GetAll contract reviewed at main 88bcc412. Fixed loopback GET, no redirects, 5s timeout, 2 MiB/10000-row bounds, strict normalized metadata, no key previews/contact notes or raw secrets in output. Proposed pseudonymous deterministic name convention vk-member-v1:SHA256(namespace+actor) is only a candidate label, not a binding or proof of ownership. Compare candidate keys against current review: duplicate active/possibly active candidates, missing current review, unbounded/excess expiry and ambiguous timezone flagged; no changes, no access grant. SQLite DateTime may lack zone; do not assume UTC. Separate optional master Keychain service for trusted OS CLI only, not web runtime, standard key not reused. Installer includes syntax and mock tests, never invokes live inventory or configures master key. Eight of eight isolated Node 22.16.0 tests passed with mocked HTTP responses; CLI syntax passed; exact three tested source blobs verified. No live companion call, actual keys issued, revoked or bound, database/schema changes, dependencies, new role grants or deployment. Prior bundle remains pending. Next implement durable binding and guarded lifecycle only with reviewed recovery and authorization; do not use name matching as authorization.

## Development Preview 0.4.4 D.5.1–D.5.3 — opt-in administrative case review, 2026-12-12

- 2026-12-12: operator again confirms no new installation; retain combined rollout pending (last observed previous active checkout 82a69b3). D.5.1–D.5.3 first increments add case detail and personal transition history to local admin dashboard, plus optional browser approval/rejection/revocation. Review requires both operator-id and independently explicitly configured reviewer-id matching authenticated actor; no self-review through browser, same-origin POST, strict payload and revision, existing register enforces state/expiry; opaque evidence UUID only, no evidence contents. Existing OS CLI remains trusted and can review own membership. New role config is opt-in and not installed by bundle. Existing review_event audit stores action/revision/time but not reviewer identity, so not a complete multi-admin audit. No automatic upstream verification, key issuance, sync, schema change or dependency change. Six new review service tests passed on Linux Node 22.16.0 with mocked session/register, exact two Git blobs verified. Additional role-file test and HTTP/TLS/browser integration not executed here. No actual records, role grants or deployment performed. All changes included in one eventual bundle.

## Development Preview 0.4.4 D.5 — local read-only membership dashboard, 2026-12-12

- 2026-12-12: operator explicitly confirms no new installation. Keep C, D.2 hotfix and all newer increments pending; last observed active checkout 82a69b3. Added local-only read-only membership admin panel in Min konto with explicit OS-operator-configured single profile UUID, session revalidation, private operator-id file (0600, no symlink, exclusive creation), fail-closed missing/invalid config, filtered pages of 20 and aggregate counts from one SQLite snapshot. Household roles confer no admin access. No browser approval/revocation, no credentials/evidence in responses, no actual key issuance or sync, no schema/dependency change. Operator CLI enable-admin ACTOR is explicit and optional; installer never grants admin automatically. Five new admin service/config tests passed as nonroot in Linux Node 22.16.0 with mocked session/register and real disposable private files; exact source and test blob hashes verified. Added SQLite pagination, HTTP/TLS and verifier assertions, not run here. UI and full bundle tests pending Mac. Installer includes new admin checks, verifier checks seven anonymous paths. No local deployment or role configuration performed.

## Development Preview 0.4.4 D.2–D.5 — combined membership batch, 2026-12-12

- 2026-12-12: operator clarified that D.2 hotfix a116c370 has NOT been run/installed; earlier operator-acceptance checkpoint 2ccdb411 was a mistaken inference and is superseded. Last observed active checkout before failed deployment was 82a69b3, restart reported, health/running SHA unverified. D.1 init and 13/13 targeted Mac tests at 8ac88f46 remain verified. Owner requested a combined installation after returning to Mac. Batch includes C/D.2/hotfix and new D.3 preparation (read-only key policy caps prospective expiry at current reviewed membership, no key issued), D.4 personal audit history and pending-only withdrawal using exact-origin DELETE with optimistic revision, D.5 operator-only aggregate membership overview and deployment checks for six anonymous paths. Register schema unchanged; withdraw is audited as withdraw and uses existing revoked state. CLI overview and plan-key use existing private register. No real API provisioning, catalog access, companion changes, new dependencies or data writes by remote work. 4/4 new policy tests passed on Linux Node 22.16.0 and exact Git blob hashes checked; installer bash -n passed, exact blob checked. Other new/changed register/account/HTTP/verifier tests and browser acceptance remain pending Mac execution. Combined script tests and preflights before stopping, full suite before fast-forward, attempts previous checkout restart on pre-update error, no automatic reset after update. No actual deployment or new record creation. Next: run combined installation once, verify browser and operator workflow, then implement guarded issuance/revocation after central distribution scope and required safeguards are established.

## Superseded Development Preview 0.4.4 D.2 — operator acceptance checkpoint, 2026-12-12 (incorrect inference)

- 2026-12-12: operator replied that the D.2 hotfix works after the controlled retry instructions targeting a116c370961fb746e17bf165d07aa3dd7fec43e3. Record rollout/working behavior as operator-reported, not independently verified; corrected full-suite count, health/verifier output, precise running SHA, actual request/queue and cross-user browser results were not supplied. Earlier 13/13 targeted Mac tests and D.1 init remain verified. C included in the reported rollout. Do not repeat deployment or initialize the register. Next work is D.3 guarded individual key provisioning and revocation, with distinct operator approval, membership expiry, least privilege and central distribution permission scope. No new runtime code, keys, data changes or tests in this checkpoint.

## Development Preview 0.4.4 D.2 — HTTP test hotfix, 2026-12-12

- 2026-12-12: Mac operator log at 8ac88f46: 7/7 SQLite membership tests and 6/6 account tests passed, full npm test 111 passed / 1 failed (112 total). local-http.test.ts failed to parse because the C journal assertions redeclared const history within the existing recipe history test scope. Deployment aborted before fast-forward; previous active checkout 82a69b3 restarted (Loaded message; health not independently checked). Missing membership npm script is expected on that prior checkout. Fixed only test identifier (providerHistoryPath), preserved all assertions and URL, added early syntax preflight to npm test. No production runtime, dependency, SQLite or MySQL schema change. Review of exact diff completed; full corrected HTTP test and Mac full suite not executed here, must pass before deployment. No Mambeno restart or register reinit. D.2 and C not deployed yet.

## Development Preview 0.4.4 D.2 — personal membership requests, 2026-12-12

- 2026-12-12: operator confirmed successful private register init on Mac at e693ce7: initialized true, api_access_enabled false, membership.sqlite 20K mode 0600. D.1 accepted for local register. D.2 first increment adds local-only authenticated personal GET/POST /api/account/integrations/mambeno, re-resolves session and uses actor from server, exact-origin POST with declaration and optimistic revision, no passwords or approval input; Danish account panel and operator-only pending queue (first 100, has_more). Existing CLI performs review, no new web platform admin yet. 6/6 account tests with mocked session/store and 7/7 disposable SQLite register tests passed on Linux Node 22.16.0 (nonroot SQLite); CLI syntax passed and five tested blob hashes verified. HTTP/TLS assertions added but not executed here; real MySQL/session integration, full suite, UI and deployment pending. No new schema or dependencies, no new API keys, no catalog activation. Existing register not modified by remote code/test execution. Prior C deployment still unconfirmed.

## Development Preview 0.4.4 D.1 — membership review register, 2026-12-12

- 2026-12-12: operator verified detached checkout e693ce77e698d3515eb2d7ea9f9bb2e63e7d3f7d on Mac: membership tests 6/6 passed and CLI syntax check passed. Subsequent init invocation from home directory failed with npm ENOENT (package.json absent); CLI did not run. Retry with `npm --prefix "$HOME/Funktion360/vores-kok-migration/mysql/runtime" run membership -- init`. Register initialization not yet verified. No runtime or schema changes in this documentation update.

- 2026-12-12: owner clarified target is one centrally operated companion API with individual API keys for separately entitled Funktion360 ID users, not per-user installations. Central catalog distribution remains conditional on permission scope, including companion license restrictions. Existing KeysController is master-only and has no membership check. Implemented operator-only local SQLite membership review register and CLI; individual actor UUID, pending/approved/rejected/revoked/expired state, optimistic revision, transactional audit, 30-day maximum manual review, opaque evidence reference. Local approval does not prove upstream subscription or enable API access. No key issuance, HTTP route, profile lookup, catalog activation or MySQL migration; no actual records created. 6/6 real disposable SQLite tests passed on Linux Node 22.16.0 as nonroot after initial root run was correctly refused; CLI syntax check passed, exact Git blob hashes checked. Separate test:membership command (nonroot); Mac Node 24/CLI acceptance pending. Prior 0.4.4 C installation not confirmed.

## Development Preview 0.4.4 D — account-linking architecture decision, 2026-12-12

- 2026-12-12: product owner clarified intended integration is per-person bring-your-own Mambeno account or authorized API, not sharing the operator's catalog/key with household users. Prerequisites and prior maintainer permission are reported by operator; supporting scope is not independently reviewed. Do not commit membership or correspondence details. Companion main 88bcc412 inspected: ApiKeyAuthenticationHandler checks locally issued key hash/active/expiry; MambenoHttpClientFactory and MambenoService use installation-wide upstream configuration and unauthenticated public WordPress GETs, not provider account login or subscription validation. A separate local key is not proof of subscription. Existing LICENSE.txt additional conditions (b), (e), (i) distinguish membership, private/noncommercial/no service redistribution, and content rights. Public app terms and FAQ do not document third-party account authorization. Next determine supported upstream authentication/entitlement or approved per-user self-hosted connection contract and permission scope (including multiuser application, retention and any commercial use). Keep local sync disabled until scope is established. This is a product/architecture decision only; no code, tests, deployment or installation changes; 0.4.4 C local acceptance remains pending.

## Development Preview 0.4.4 C — synthetic history, 2026-12-12

- 2026-12-12: operator reports completion of 0.4.4 B deployment instructions targeting `82a69b3777bffc089053efb95ce2cc2b180a78c1`; raw full-suite/verifier/browser evidence and running SHA not supplied. 0.4.4 C adds bounded process-memory synthetic journal (20 entries per actor/household, 256 globally, 24-hour logical retention, cleared on restart). Owner membership is rechecked through providerAdmin; GET reads, explicit same-origin POST runs fixed scenario and records metadata only. UI shows counts, timestamps and issue categories. 6/6 new isolated service tests actually passed in Linux Node 22.16.0 with mocked admin; exact code/test Git blobs verified. HTTP/TLS assertions added, not run here. No persistent DB/file writes, schema changes, scheduler or Mambeno changes. User asked which permission is missing: companion LICENSE.txt additional conditions require paid membership, private/noncommercial use, and grant no recipe content rights. Public Mambeno FAQ describes free recipe viewing, not bulk reuse. Clarify authorized bulk access/local retention/display via provider terms or confirmation; no actual request has been sent to Mambeno. Actual sync remains disabled. No new runtime deployment yet.

## Development Preview 0.4.4 B — provider administration, 2026-12-12

- 2026-12-12: operator confirmed completion ('Done') of 0.4.4 A rehearsal instructions targeting `b6b8167af4c6cbbfa98fdf49de833499b0c44d47`; exact Mac output not supplied. 0.4.4 B adds an owner-only local GET administration route and Danish UI from recipe sources. Manual connection check reuses existing empty probe; authorization checklist remains unverified; four fixed synthetic reconciliation scenarios, no writes/deletions/imports or persisted history. Six new service tests passed on Linux Node 22.16.0 with mocked membership DB; code/test blob hashes match the executed files, reconciliation dependency matches prior blob. HTTP and HTTPS assertions added but not executed here; browser, full suite and staging rollout pending. No schema, new dependencies or Mambeno changes. Actual ingestion remains blocked pending documented permission; no new scheduler.

## Development Preview 0.4.4 — synthetic reconciliation, 2026-12-12

- 2026-12-12: operator replied completion ('done') after controlled 0.4.3 deployment instructions targeting `a918b199175225be6522d49943ac351acc4c59ce`. Deployment reported; exact full-suite counts, actual verifier output, authenticated browser/role results and running SHA not supplied. Earlier 20/20 targeted Mac tests remain verified. 0.4.4 first increment: metadata-only synthetic reconciliation rehearsal (added/updated/unchanged/conflicts/missing), duplicate rejection, strict counts and UTC timestamps, zero writes/deletions/imports; 7/7 tests passed in Linux Node 22.16.0, Git blobs match tested files. No live adapter, network, runtime route, scheduler or DB changes. Existing Mambeno worker already has schedule/retry logic; do not duplicate or enable it. Actual ingestion remains blocked until source rights, active paid membership, private scope, retention and access are verified; companion software license does not grant content rights. No push workflow run returned for a918b199. Mac rehearsal tests pending; no service restart needed.

## Development Preview 0.4.3 — deployment readiness, 2026-12-12

- 2026-12-12: operator detached test checkout `7bc97d167509d38b125556f73bda6c72ac0cf206`: all 20 targeted tests passed on Mac Node runtime; kitchen.js syntax, empty Keychain probe (zero recipes/categories, no imports, live integration false), Mambeno LaunchAgent loaded and loopback verified. This is not a staging deployment. Added read-only catalog deployment verifier and six mocked-response unit tests, 6/6 passed in Linux Node 22.16.0 (exact Git blob hashes checked); no new runtime routes, schema or dependencies. The verifier checks application/database readiness, served kitchen.js hash versus checkout, and four anonymous GET denials. It does not independently prove server code SHA or authenticated role/UI behavior. Full npm test, actual staging restart, real local verifier and authenticated UI acceptance remain pending. No push CI run was returned for d1a7164 at this check. Mambeno main remains 88bcc412; no actual content authorization.

## Development Preview 0.4.3 — first increment, 2026-12-12

- 2026-12-12: operator verified 0.4.2 at 61b5f213dd05caf35fd3548604b49c80a35e15f4, 15/15 targeted tests, empty Keychain probe and LaunchAgent loaded. Checkout contains shopping 2.3; running SHA still not established. PR #3 merged at 04daada041d73a4001fbbf8f5e60e15011c3fdac. 0.4.3 first increment: read-only owner-only synthetic catalog UI/HTTP, filters, pagination, details and five new unit tests plus HTTP assertions. No live sync or imports; no schema/dependency changes. Code commit `d1a716496cebc8cea02a0b72d8857d4cdb3b4389`. Isolated Linux Node 22.16.0 run: 5/5 catalog tests passed using blob-hash-verified copies of catalog code/tests, common model, fixtures and unit registry; RecipeError class extracted verbatim from recipe-service (not full runtime). Mock membership DB. No full HTTP suite, real MySQL, browser or Node 24 Mac execution in this environment. No push workflow run returned at check. Staging deployment and local acceptance pending.

## Unreleased — governance

- Establish persistent project status, roadmap, handover, architecture, deployment runbook, next steps and AI development rules.
- Record 0.4.1 local acceptance and concurrent 0.4.2 implementation; distinguish local evidence, implementation and deployment.

## Development Preview 0.4.2 — first increment, 2026-12-12

- `61b5f21`: pure shared recipe read model (`vk-common-recipe-v1`), local and synthetic DTO mapping, explicit namespaced identity, provenance and descriptive rights metadata. Unknown values preserved. No live requests, imports, schema or UI changes. Operator subsequently verified all 15 targeted tests and empty probe; accepted.

## Development Preview 0.4.1 — 2026-12-12

- Mambeno: login-session LaunchAgent, operational tooling and private SQLite backup with quick_check; stopped-database journal-aware copy hotfix.
- Existing loopback port and Keychain catalog-only key retained; sync remains disabled.
- Vores Kok `50b0377`: cross-repository operating instructions and acceptance criteria; no runtime/schema change.
- [Recorded local acceptance](docs/v2/f4-mambeno-macos-service.md): 7/7 service tests, verified SQLite backup, explicit stop/start and catalog key probe. Accepted for current logged-in staging. Crash recovery and full reboot/login untested; no assertion of actual catalog availability.

## 0.4.0 baseline and shopping iterations

- `97368ac`, `1af4269`, `7549d09`: local empty Mambeno connectivity, catalog-only key and owner-only status.
- `403db82`: paginated stored-recipe search with source, ingredient, category, favorites and time filters.
- `16b5972`, `a178875`: recipe detail workspace, private media, collections, favorites, planning and print layout.
- `65fb347`: stock-aware recipe shopping preview and atomic new list creation (65/65 local suite at deployment).
- `3f7ff3f`: append recipe requirements without overwriting existing lines (15/15 targeted; deployment reported).
- `9e61104`: exact-unit merge preview and explicit approval (18/18 targeted; installation not confirmed).
- Mambeno companion repository previously added .NET security updates, secret/file protection, fixed catalog-only role, disabled sync default and Keychain provisioning.

## Migration and earlier foundations

- Verified scoped Supabase-to-MySQL migration using encrypted archives, rollback-only rehearsal, explicit import, reconciliation and post-import backup-bundle tooling.
- MySQL household isolation, identity/session mapping, invites, recipes, taxonomy, pantry, meal plans, commerce, favorites, collections, private media, heritage, event plans, local assistant and provider fixtures.
- macOS LaunchAgent, local health/reporting, encrypted backup, isolated TLS/recovery rehearsals.
- AkselsMad public bridge, offer comparisons, planner, receipt review, Cooking Center/multi-dish timeline, Homey and Apple pilots.
- Existing legacy web/mobile code remains in repository; not all historical features are available in current staging.

## Git history index

Latest 100 commits reachable from the recorded baseline `50b0377216775e86a227fe545004f8a07753b936`, newest first. For complete earlier history, see [Git history](https://github.com/Funktion360-solutions/Vores-kok/commits/v2/f1-baseline/) or `git log v2/f1-baseline --oneline`.

- `50b0377` docs(ops): link Development Preview 0.4.1 Mambeno service and acceptance
- `9e61104` feat(shopping): preview and approve exact-unit duplicate consolidation
- `3f7ff3f` feat(shopping): append recipe needs to existing household lists without overwriting items
- `65fb347` feat(shopping): recipe-level pantry preview and atomic shopping list creation
- `a178875` test(recipes): verify private collection state and scope print layout
- `16b5972` feat(recipes): detail workspace with private media, favorites, collections and meal planning
- `403db82` feat(library): paginated household recipe search with source and ingredient filters
- `97368ac` feat(mambeno): owner-only local catalog connection status in recipe library
- `1af4269` feat(mambeno): verify local catalog service key from macOS Keychain on port 5105
- `7549d09` feat(mambeno): pinned private source preparation and empty local API probe
- `4bebfaf` feat(backup): encrypted post-import database and media bundle
- `1df9e2a` feat(migration): read-only post-import reconciliation against both archives
- `e2d0155` feat(migration): encrypted source archive and explicitly approved staging import
- `5188615` fix(migration): enforce strict SQL mode per rehearsal connection
- `b15a6f2` feat(migration): guarded rollback-only rehearsal on existing staging
- `1409a9e` feat(migration): guarded rehearsal schema installer and private export normalization
- `2518c9f` feat(migration): rollback-only isolated core import rehearsal
- `6a12968` feat(migration): private media verification and historical snapshot inspection
- `0965898` feat(migration): read-only target conflict inspection and pantry reuse plan
- `6f8c671` feat(migration): scoped PostgreSQL export and read-only core conversion report
- `9d88071` feat(release): read-only staging readiness report and explicit Mambeno source status
- `9501a97` feat(homey): opt-in owner-only manual kitchen event webhook bridge
- `c2a8812` feat(apple): safe navigation shortcuts and isolated WidgetKit/watchOS source prototypes
- `9f55a1f` feat(mobile): native kitchen overview, scaled recipes and tablet cooking pilot
- `b0afd20` feat(smartscan): local Vision OCR, receipt review and duplicate protection; fix planner test
- `baf1cce` feat(planner): approved week shopping preview with stale-calculation protection
- `15eb5e9` feat(planner): local weekly dinner suggestions and consent-based AI ordering with atomic approval
- `1076f2e` feat(offers): household flyer registration and whole-pack price comparison; fix blog typecheck
- `5b4e8b9` feat(akselsmad): public blog catalog and explicit private recipe import bridge
- `42fc190` feat(events): saved household event plans and Cooking Center handoff
- `7919c6a` feat(cooking): multi-dish workspace, serving timeline and shared timers
- `3c10f95` feat(media): private recipe file storage and household media library
- `bdd9a71` feat(recipes): structured local editor, household taxonomy and version history
- `1bdec85` feat(identity): verified invitation onboarding and household invite UI
- `6eb2144` feat(identity): local account profile and self-service session revocation
- `938a7af` feat(security): isolated TLS rehearsal and explicit origin boundary
- `63aca00` feat(ops): encrypted staging backups and isolated recovery rehearsal
- `dfff2d1` feat(ops): local server manager, cached database health and private reports
- `fba1643` feat(ops): macOS user LaunchAgent with Keychain-backed staging credentials
- `292b175` feat(migration): read-only source and staging inventory preflight
- `3f922f7` fix(mobile): clear expired views and discard stale session responses
- `27df26f` feat(mobile): opt-in read-only local iOS simulator pairing pilot
- `36c5e12` feat(ui): touch-first cooking center with deadline timers and portion previews
- `9661d00` feat(ui): authenticated local kitchen dashboard and connected workflows
- `355347e` feat(mysql): local kitchen assistant and consent-gated AI pilot
- `d4c33a5` feat(mysql): synthetic provider contract pilot with live integration disabled
- `a56348f` feat(mysql): approved commerce documents, atomic stock intake and shopping economics
- `1e99a9e` feat(mysql): pantry batches, stock consumption and date summaries
- `7f334b3` feat(mysql): intelligent shopping list generation and scoped shopping operations
- `8e71dc2` feat(mysql): transactional meal planning and non-destructive week copying
- `f54583b` chore(mysql): guarded staging collections installer after passing CI
- `8a8cfac` feat(mysql): family heritage, recipe provenance and private notes
- `676140b` feat(mysql): private recipe collections and scoped favorites
- `8c454ec` feat(mysql): household membership management and single-use invitations
- `c1718a3` feat(mysql): structured ingredients, cooking steps and portion previews
- `9bac2c7` feat(mysql): transactional recipe header CRUD and optimistic version checks
- `2598b2a` feat(mysql): guarded first staging owner bootstrap
- `d8515f7` feat(mysql): local OIDC pilot and authenticated read HTTP API
- `bd50e51` feat(mysql): opaque session foundation for verified Funktion360 identities
- `9f0b2f7` chore(mysql): guarded staging commerce installer after passing CI
- `4442f8b` feat(mysql): commerce schema and scoped reads; guarded kitchen installer
- `d671952` feat(mysql): add scoped kitchen reads and compatible foreign key checks
- `1d493e0` feat(mysql): draft kitchen core schema and integrity tests
- `f496e1d` fix(mysql): trust isolated CI fixture CA and improve safe config diagnostics
- `c28b54d` docs: record verified MacBook TLS and staged runtime rollout
- `66662b0` docs: keep runtime example free of account identifiers
- `fcafc77` ci: exercise MySQL repository isolation on disposable service
- `b9969c2` feat(mysql): add .env.example
- `6700282` feat(mysql): add repositories.integration.test.ts
- `55073f8` feat(mysql): add config.test.ts
- `7a3e39b` feat(mysql): add probe.ts
- `14822a0` feat(mysql): add repositories.ts
- `f7edcf2` feat(mysql): add database.ts
- `ae5dff0` feat(mysql): add config.ts
- `c1cd530` feat(mysql): add package.json
- `7ff7983` ci: verify self-host scripts and staging opt-in guard
- `40f95b5` docs: align migration runbook with MacBook hosting decision
- `0288027` docs: align migration runbook with MacBook hosting decision
- `4a8ff81` docs: replace Vercel runtime with MacBook self-hosted architecture
- `723bbde` feat: add loopback-only self-hosted web staging runner
- `e43fd5a` feat: add read-only self-host readiness check
- `61cf110` chore: provide guarded staging foundation installation script
- `143e41f` docs: record recipe migration parity and remaining service gates
- `0febf4e` ci: include recipe schema smoke tests
- `d3e84ab` test: cover recipe constraints, tenant relationships and unit seed
- `0ecd435` feat: draft MySQL recipe library and preserve source data model
- `a1d14dd` docs: record identity migration mapping and authorization invariants
- `f666b75` ci: validate MySQL draft against disposable MySQL 8.4
- `b278ee3` test: add isolated identity schema smoke checks
- `e39db7b` feat: draft MySQL identity and household foundation
- `7ad0376` docs: define isolated Simply staging and verification runbook
- `75d078e` feat: add read-only verified TLS staging database probe
- `3b0c6c0` fix: retain cook step arrow navigation after starting a timer
- `5d64a9e` docs: record Vores Kok v2 baseline and migration gates
- `cb30d25` test: align edition fixtures with local JWT claims shim
- `da1e6a1` Improve Funktion360 linking feedback
- `b12a87a` Add precise account linking diagnostics
- `d2d8891` Style Funktion360 account linking and add account status
- `91fdc2e` Require MFA verification for Funktion360 account linking
- `656d076` Enable hosted Funktion360 account linking

## New entry template

### YYYY-MM-DD — milestone / change
- Added / Changed / Fixed / Security:
- Code SHA(s), repository and branch:
- Tests and exact CI evidence:
- Local acceptance and deployed SHA (or unknown):
- Known limits / blockers:
- Next milestone:
