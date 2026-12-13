# Vores Kok 2.0 — Roadmap

Planning baseline: 2026-12-12. Priority is real authorized Mambeno recipes in the product, not completion of every shopping feature. These are milestone labels, not guaranteed dates or published releases.

| Version | Scope | State / exit condition |
|---|---|---|
| 0.4.0 | Local staging, migration, library and recipe workspace | Foundation established; distinguish tested vs deployed |
| 0.4.1 | Mambeno persistent local service and safe SQLite backup | Accepted for logged-in staging; crash recovery and full reboot/login pending |
| 0.4.2 | Shared recipe data model, source IDs, normalized quantities, steps, categories, attribution and rights metadata | Accepted at `61b5f21`; 15/15 targeted tests, no real content |
| 0.4.3 | Provider catalog browsing, search, filters, pagination, details and failure handling | Synthetic catalog implemented, 20/20 targeted Mac tests passed; deployment operator-reported, authenticated browser and exact verifier evidence pending; no implicit imports |
| 0.4.4 | Authorized content ingestion/sync | Synthetic reconciliation tested (7/7); provider administration rollout reported; temporary synthetic journal implemented (6/6 isolated tests), staging pending; real ingestion blocked until entitlement, permission, scope and retention verified; guarded sync, audit and recovery remain pending |
| 0.5.0 | Real Mambeno catalog available in Vores Kok | Local technical acceptance recorded: 5,098 recipes and 47 categories; private owner only; browser acceptance pending |
| 0.5.1 | Mambeno meal planning | Personal references and portions implemented; durable account workspace added; combined CI/browser pending |
| 0.5.2 | Mambeno Cooking Center | Personal recipe detail, timers and portion flow implemented; CI/browser pending |
| 0.5.3 | Mambeno shopping calculations | Personal weekly preview implemented; CI/browser pending; no persistent shared list |
| 0.5.4 | Private Mambeno favorites and cookbooks | Personal reference collections and durable account workspace implemented; combined CI/browser pending |
| 0.5.5 | AI recipe recommendations | Local rule-based recommendations implemented; generative AI not connected; CI/browser pending |
| 0.5.6 | Unified recipe library | Initial shared search and source tabs implemented early; grouped results, personal access and separate pagination; CI and browser acceptance pending |
| 0.6.0 | AkselsMad integration | HOLD: do not start without new owner direction |
| 0.7.0 | Shopping Center expansion | Merge, units, costs, budget, offers, mobile shopping, history, receipts, pantry and replenishment |
| 0.8.0 | Domain and HTTPS | Security review, identity/origin/session controls, deployment approval |
| 0.9.0 | Apple applications | iPhone/iPad/Mac acceptance, secure mobile auth; other Apple prototypes separate |
| 1.0.0 | Vores Kok 2.0 release | Full release readiness, recovery, security and approved scope |

## 0.5.6 — durable private workspace, 2026-12-13

2026-12-13: 0ebdc2c passed both CI and MySQL workflow 49145110421 (12 installer, 221 runtime, 98 membership, 5 integration test executions; 336 overlapping). Add durable personal reference-only workspace: actor scoped to current authenticated session, private catalog grant and matching approved membership revision; GET/PUT with origin, no-cache and CAS. Store in additive personal_workspace table within existing private membership SQLite database; create only on explicit authorized save; no paid recipe body or credentials in payload; existing encrypted backup captures it and isolated restore checks stored workspace. Client loads account state for personal views, saves explicit edits with version and handles conflict; no shared household persistence. Two additional tests plus HTTP assertions and anonymous probe change; CI pending. No new deployment or actual Mac data writes. AkselsMad HOLD. Before deployment verify backup and actual browser workflows; final library polish and combined non-destructive upgrade remain.

## 0.5.4 / 0.5.5 — personal collections and local recommendations, 2026-12-13

2026-12-13: 552c4ee MySQL PR workflow 49144799048 passed 12 installer, 218 runtime, 98 membership and 5 integration test executions (333, overlapping suites). Implement 0.5.4 personal Mambeno favorites and named cookbooks as transient references only, fresh detail retrieval by page, explicit removal, limits and duplicate prevention; navigation from shared library and detail. Implement 0.5.5 initial local deterministic recommendations from up to 36 authorized search matches, time/portion filters, favorites and already planned exclusion; no generative AI or external transfer. Fix shopping optional node rendering. Three new synthetic tests pending. No new schema or content persistence, no Mac deployment or authenticated browser test. Durable private storage, generative AI scope approval, final integrated catalog polish and combined deployment remain. AkselsMad 0.6.0 HOLD until explicit owner direction; no AkselsMad work.

## 0.5.2 / 0.5.3 — private cooking and shopping, 2026-12-13

2026-12-13: 9720e87 MySQL PR workflow 49144472660 passed 12 installer, 215 runtime, 98 membership and 5 integration test executions (330, overlapping suites). Implement 0.5.2 personal Mambeno Cooking Center via existing component, stable recipe revision and portion projection, step/ingredient IDs, timers and 60-second authorization/detail recheck plus visibility recheck, no Homey or household writes. Implement first 0.5.3 personal shopping preview from current weekly references, fresh authenticated details, exact decimal metric-unit aggregation, upper range quantities, explicit manual rows for unknown/linked/package units, optional ingredient switch, transient checkmarks. No shared shopping-list writes, stock deduction, persisted plan or external transmission. Three additional synthetic tests pending. Owner expressly instructed to stop before further AkselsMad work at 0.6.0 until owner provides guidance; no AkselsMad changes. Next 0.5.4 favorites/cookbooks, 0.5.5 local recommendations, 0.5.6 completion and one combined user-facing update. No live Mac deployment or authenticated browser test in this increment.

## 0.5.6 unified library navigation — initial implementation, 2026-12-13

2026-12-13: ad6561a MySQL PR workflow 49143992596 passed 12 installer, 213 runtime, 98 membership and 5 integration test executions (328, overlapping suites). Owner requested version 0.5.6 unified recipe catalog and prominent filtering; implement the navigation portion early alongside 0.5.1. Main Opskrifter screen defaults to all sources, has All / household / Mambeno source tabs, shared search/time/ingredient/sort, source-namespaced categories and advanced filters, separate result groups with independent pagination and honest source-specific sort, direct personal detail navigation, filter preservation in browser memory, no content copy or new data access. Personal endpoints independently enforce current entitlement; denied provider panel cannot affect saved recipes. AkselsMad saved copies remain in household results, public blog remains linked. Two additional synthetic query tests pending. No new Mac deployment; no companion change, schema change or full installer. Remaining 0.5.6 scope: browser acceptance, optional globally ordered federated results (not claimed), coherent favorites/collections and navigation after further features. Personal meal planning still session-only.

## 0.5.0 technical acceptance / 0.5.1 private meal planning, 2026-12-13

2026-12-13: operator supplied actual local 0.5.0 acceptance: installed runtime e72d740, companion fe65d67; 98 membership and 209 runtime local tests, verified encrypted backups and independent recovery copy, deployment verifier seven assets and 11 anonymous denials. After interrupted installation, resumed successfully: personal key verified, source activation, local catalog verified (5,098 recipes, 47 categories, protected matching detail, current sync, anonymous/admin denial); source rights and membership based on operator attestation, not provider independently verified; authenticated browser acceptance still pending. Final installer a1d7fdc CI both green (12 installer, 209 runtime, 98 membership, 5 integration test executions). Preserve running installation; no repeat installer. Begin 0.5.1 private session-only Mambeno meal planning and portion preview: browser-memory recipe ID, revision, date, slot, servings only; re-fetch authenticated catalog details for each weekly view, clear on session/household change or denial, no shared household persistence, no provider content in repository. Portion calculation from canonical normalized amount, preserve unknown units/linked ingredients/manual quantities. Four new synthetic tests pending CI. No actual deployment or browser test of new code; persistent private planning and shopping/cooking integrations remain next.

## 0.5.0 combined installation — authorization confirmed and activation integrated, 2026-12-13

2026-12-13: owner expressly confirmed developer authorization for Funktion360 to use existing source method to retrieve, store and display recipes; oral owner report, not independent provider verification. No more isolated work packages. Companion branch fe65d67 adds bounded local source authorization, existing 03:30 worker, loopback managed-key-only recipe/category reads and expiry cancellation; tests pending. Combined installer now supports final install path: exact pinned code, all backup stages, local operator attestation, current membership, separate wrapping key recovery copy, local private permit, key issue and proof, source enable, first sync health and nonzero catalog verification, browser acceptance remains local. Fix prior c8871ab Python test syntax failure (workflow 49137976715), previous e72d740 MySQL suite 319 passed. Source authorization bounded by current paid membership (maximum 30 days), owner-only pilot, no multiuser/public access. Keychain security -i first-time setup is unverified on actual Mac; no secret in argv or output; verify recovered bytes. Existing sync scheduler unchanged in timing/rate; no external source calls from development. Final candidate still needs both CI checks and actual Mac acceptance, no installation performed. Never run old install-disabled package. Do not claim release before nonempty catalog and browser acceptance.

## 0.5.0 combined candidate — pinned installer core, 2026-12-13

2026-12-13: combined candidate, no incremental installation. Previous d91d923 passed MySQL PR workflow 49134417247/job 151144769514: 205/205 runtime, 91/91 membership, 5/5 disposable integration/recovery/migration, zero failures/skips (301 suite executions, overlapping tests not unique count). Companion c7dea4b remains green. Owner supplied a written individual software-license permission covering code changes, integration, central operation, sync/display tooling, keys and documented paid-user access, up to four people per Mambeno household; original attribution and individual active paid membership retained, three-month notice for withdrawal. Written permission expressly excludes third-party content rights. Owner separately reports oral confirmation that original developer has a confidential provider agreement; onward rights for Funktion360 not independently established. Keep actual document and communications private; do not publish names, identifiers, contract or secrets. No original license alteration, no content activation or multiuser grant. Add pinned two-repository combined candidate installer (Python): nonmutating plan, separate explicit install-disabled mode for internal review only, exact known deployed baselines and verified candidate SHAs, clean tracked checkout checks, disposable companion archive build/tests, private staging MySQL/media backup and verification, offline encrypted membership/key-state backup and verification, stopped companion SQLite backup, retained previous Release directory, fast-forward VK and detached pinned companion, start and seven-asset/eleven-denial verifier plus empty-source probe. No automatic destructive reset; attempt old service restart only before code changes. Four pure installer tests and workflow integration pending CI. This is the deployment core, not the final installer: deliberately no source activation, permit creation, key issuance or independent Keychain recovery. Do not execute install-disabled now because owner wants one complete installation. Next complete authorized source contract/activation and private permit/wrapping-key recovery, then integrate final interactive acceptance and retest. Existing Mac runtime remains 59cae343, companion 88bcc412 operator baseline; no local changes.

## 0.4.4 D increments

D.1 accepted on Mac; D.2 personal requests/status and CLI operator queue implemented, hotfix not installed; D.3 read-only key policy first increment (4/4 isolated tests, no issuance); D.4 personal withdrawal and audit history implemented, Mac/UI pending; D.5 operator aggregate membership overview and opt-in local read-only admin dashboard implemented (5/5 isolated tests); D.5.1–D.5.3 case detail/history and separately opt-in browser review implemented (6/6 isolated review tests), full UI/HTTP tests and reviewer attribution pending; actual key analytics pending; D.6.1 operator key inventory/audit implemented (8/8 mock tests); D.6.2 isolated durable binding metadata foundation (9/9 tests), actual trusted issuance/rotation and production storage initialization pending; D.6.3 isolated fail-closed decision and revocation hold implemented (7/7 new tests), live authorization/remote deactivation enforcement pending; D.6.4 local membership operational analytics implemented (5/5 SQLite fixture tests); actual provider traffic metrics and verification unavailable; D.6.5 dedicated four-view Management Center implemented (5/5 presentation model tests), browser acceptance and actual key controls pending; D.6.6 isolated encrypted credential vault foundation (8/8 disposable file tests); OS wrapping key, trusted installation identity and recovery pending; D.6.7 integrated synthetic issuance and rotation rehearsal (8/8 tests), actual trusted transport and crash recovery pending; D.6.8 local verification status and manual renewal implemented (6/6 new tests plus 5/5 analytics); actual upstream account verification blocked pending supported authorized interface; D.6.9 targeted combined QA and deployment verification hardening (41/41 targeted tests); full Mac acceptance pending; D.7A synthetic portion preview implemented (6/6 isolated tests); D.7B synthetic Cooking Center bridge implemented (5/5 isolated tests); actual D.7 authorized catalog activation remains conditional. Later increments remain pending. No shared key or self-approved access.

## 0.5.0 acceptance (all required)

- Document permitted content source, account scope, access, copy/cache/display rules and retention; a paid account or source-code license alone is not evidence of permission for a bulk catalog.
- Actual permitted recipe count is nonzero and verified against the authorized source; record reconciliation counts and failures, not recipe bodies in Git.
- Authorized users can browse/search and open recipes with ingredients, steps, categories, portions and source attribution.
- No unauthorized account/household access or public exposure; provider credentials remain server-side. Each user has a separately authorized provider connection; no access via another member's connection or an unverified local API key.
- Sync is authorized, observable, repeatable and safe under interruption, duplicates and revocation.
- Recipes remain available after service restart within the permitted storage scope; backup/recovery tested.
- Relevant unit, integration, CI and Mac UI acceptance tests pass. Record exact code and deployed SHAs.
- If permission/access cannot be established, mark 0.4.4/0.5.0 blocked, keep synthetic mode and offer a lawful authorized alternative. Never relabel fixtures as real recipes.

## Deferred shopping work

2.1 installed; 2.2 installation reported; 2.3 tested; 2.4–2.15 paused: advanced unit conversions, recipe/portion economics, offer optimization, budgets, shopping mode, store grouping, purchase history, SmartScan, pantry intake, consumption, replenishment. Preserve existing behavior during Mambeno work.

## Change control

Update this plan only with an explicit decision or a clearly documented dependency. Do not promise completion times based on external approvals. Version and scope changes must be reflected in status and handover.


## Fixed D.7 product sequence (owner-approved 2026-12-13)

| Package | Scope | State |
|---|---|---|
| D.7A | Portion preview | Implemented, isolated tests passed |
| D.7B | Existing Cooking Center bridge | Implemented, isolated tests passed; UI/service acceptance pending |
| D.7C | Preparation times and kitchen timers | Implemented; 5/5 new tests and 5/5 adapter regression; browser acceptance pending |
| D.7D | Expanded catalog experience | Implemented; 7/7 isolated discovery tests, UI/service acceptance pending |
| D.7E | Meal planning integration | Temporary fixture draft implemented; 7/7 state tests, UI acceptance pending |
| D.7F | Shopping list integration | Synthetic weekly preview implemented; 8/8 adapter tests, real-engine/HTTP/UI acceptance pending |
| 0.5.0 | Authorized Mambeno catalog | Next milestone: combined acceptance, conditional on documented entitlement/rights, live enforcement and full acceptance |

Follow this order, reuse existing features, no additional work packages without owner decision. Continue using synthetic data until authorized. One combined installation remains pending.
