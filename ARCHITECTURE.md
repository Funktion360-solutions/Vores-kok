# Vores Kok 2.0 — Architecture

**Scope:** current local staging architecture, not the original Supabase/Vercel runtime described by older documents. See [PROJECT_STATUS.md](PROJECT_STATUS.md) for deployment evidence.

```mermaid
flowchart TD
    U[Authenticated local user] --> VK[Node / TypeScript staging :3100]
    VK --> ID[Funktion360 ID / OIDC]
    VK --> DB[(Simply MySQL / TLS)]
    VK --> FS[Private local media]
    VK --> KC[macOS Keychain]
    VK -->|Catalog-only key, loopback| M[ASP.NET Core service :5105]
    M --> S[(SQLite app and log databases)]
    LA[User-session launchd] --> VK
    LA --> M
    B[Private backup tooling] --> DB
    B --> FS
    B --> S
    VK -. Planned authorized source bridge .-> A[AkselsMad]
```

## 0.5.0 combined candidate — companion key issuer, 2026-12-13

2026-12-13: 0.5.0 combined candidate, no incremental installation. Previous personal catalog PR MySQL workflow 49131500853/job 151135407530 failed on duplicate const personal in local-http.test.ts; rename only newly added route-test variable, preserve existing assertions. Add isolated companion key issuer adapter with explicit injected installation verification and per-operation authorization, fixed loopback admin paths, bounded no-redirect requests, exact actor-derived label and operation marker, pre-create inventory duplicate check (including expired-active/ambiguous keys), one create attempt, strict receipt/key checks, hold-only disable using GET/PUT/fresh GET with exact ID/name/operation/expiry, no deletion/rollover. Never infer timezone or retry uncertain mutations. Seven synthetic contract tests added to membership suite. No live master reader, authorization verifier, coordinator, CLI or runtime wiring in this increment; no actual keys or provider requests. Current companion may serialize SQLite DateTime without timezone; real contract must be verified/fixed safely before issuance, not silently guessed. Further work: durable coordinator and recovery for unknown receipt, trusted grant resolver, private single-user rights/entitlement verification, UI, combined install/acceptance. Existing software license forbids offering retrieved content as service to others absent applicable exception; content rights separate. Installed runtime remains 59cae343. New tests and HTTP correction pending CI; no claim of test pass, release or Mac change.

## 0.5.0 combined candidate — personal catalog access boundary, 2026-12-13

2026-12-13: 0.5.0 combined candidate (no incremental install). Verified previous companion transport commit f2cc914: MySQL pull_request workflow 49131084590, job 151134102399, 195/195 runtime tests, 58/58 membership tests, 5/5 disposable integration/recovery/migration; no failures/skips. Add optional local GET-only personal catalog HTTP route /api/account/integrations/mambeno/catalog (list, categories, mambeno:<id>), no household/admin inheritance, session-derived actor, allowlisted query selectors, no-store, re-resolve session before response, HTTPS rehearsal exclusion, no import/write. Add session-scoped service wrapper which uses existing companion transport with fresh trusted-grant and session checks; maps denial/query/availability errors without leaking credentials or provider body. Production local-server does NOT provide this optional dependency: it fails closed until trusted grant, actual entitlement, permission, issuer, revocation/recovery are integrated. Existing household live route remains denied. Five new synthetic service tests and expanded existing loopback HTTP/TLS tests in npm test; not yet executed at commit creation. No real provider requests, keys, content, settings, DB changes, install or restart. Current installed runtime 59cae343 remains unchanged. Next: actual authorization scope, trusted local personal grant and issuer/revocation enforcement/recovery, then catalog UI and combined acceptance. A private permitted personal pilot is distinct from central redistribution; no live activation until applicable permissions verified.

## 0.5.0 combined candidate — companion catalog transport, 2026-12-13

2026-12-13: owner requests one final combined installation with usable catalog as the goal, no incremental deployment. Verified prior wrapping-key increment MySQL PR workflow 49130687566, job 151132806471: 189/189 full suite, 58/58 membership including four new tests, 5/5 disposable integration/recovery/migration. No Mac Keychain test yet. Added isolated server-side companion catalog transport matching actual local Recipes/Categories controller DTOs: bounded GET search/list/detail/categories, fixed loopback, strict selectors, page integrity and identity, common normalization with rights_required retained, summary-only list, sanitized errors, fresh trusted grant resolver before and after each request. No default resolver or request, no HTTP/UI wiring, no shared or master fallback, no sync, no persistence, no provider calls made. Six synthetic transport tests added to npm test; not yet executed at commit creation. Real trusted resolver, issuer and revocation enforcement, wrapping key provisioning/recovery, actual source authorization and nonzero catalog verification remain required. Reviewed companion LICENSE.txt additional condition (e): existing license explicitly restricts retrieved content to private use and forbids redistribution/service to others; even individually paid users do not remove that restriction. Owner previously reports permission; privately verify both maintainer license exception (if central distribution) and content rights holder scope for access, copy, display, retention and sharing before live wiring. A private single-user pilot under documented rights is distinct from multiuser service; do not activate or alter license. Current local runtime 59cae343 unchanged. No new D.7 package. Next: review authorization scope and implement trusted owner-specific entitlement/binding and safe issuer/enforcement/recovery before single combined acceptance.

## 0.5.0 credential storage prerequisite — 2026-12-13

2026-12-13: 0.5.0 technical prerequisite, not another D.7 package. Add isolated provider-wrapping-key.mjs to connect existing encrypted credential vault operations to a separate read-only macOS login Keychain lookup, fixed service dk.funktion360.voreskok.operator.mambeno-vault-wrap-v1, local OS account, canonical 32-byte lowercase hex password plus newline, bounded process execution, no shell/secret arguments, no fallback, fresh lookup per operation, clear returned raw and decoded buffers in finally. Existing master/standard keys are not used as wrapping keys. Keychain access errors sanitized. This is not a guarantee of full process-memory erasure; CLI only returns format validity, explicitly not recovery or API access. Four new tests cover service isolation, malformed inputs, sanitized errors and disposable encrypted-file roundtrip/wrong-key refusal using synthetic Keychain reader; added to test:membership. Tests not yet executed at commit creation; real macOS Keychain contract, provisioning, private backup/recovery, key identity/rotation and crash recovery still pending. No new key created, no production vault directory, no provider calls, no live grant, no HTTP/runtime wiring, no install or restart. Existing active runtime remains 59cae343. Separate explicit operator provisioning/recovery review needed before any actual credential storage. Permission scope, verified entitlement, live issuance and revocation enforcement remain unresolved. Next: verify CI, review trusted issuer and recovery before actual integration.

## Component boundaries

| Component | Design |
|---|---|
| Vores Kok | `mysql/runtime` on Node 24, local HTTP/UI, TypeScript shared domain packages |
| MySQL | Existing staging schema (30 tables at migration baseline), strict TLS, transactional household-scoped data |
| Identity | Central Funktion360 ID via OIDC; verified identity linkage, session-only actor, household membership roles |
| Media | Private filesystem behind authenticated access; no public storage URL assumed |
| Mambeno | Separate ASP.NET Core 10 service, SQLite catalog/logs, no upstream sync by default |
| Provider adapter | Existing empty catalog probe and owner status; synthetic provider pilot; pure common read model first increment committed; owner-only read-only synthetic catalog route/UI now implemented; metadata-only synthetic reconciliation is callable through a new owner-only administration GET route with fixed scenarios; temporary owner-and-household-scoped journal through same-origin POST and GET; no live catalog adapter or persistent history |
| Operations | Separate user LaunchAgents, local logs, health and private reports; no external listener |
| Web/mobile legacy | Next.js and Expo prototypes remain; do not mistake them for the current staging runtime |

## Data and trust boundaries

- Preserve household and personal scope in every query and mutation. Client-supplied actor IDs never authorize requests. Writer vs viewer/owner permissions and exact origin checks remain enforced.
- Never store provider secrets in browser, Git, logs, plist or documentation. Credentials belong in private configuration/Keychain. No public ingress or tunnel of loopback endpoints.
- External catalog access must be subject to explicit verified entitlements, attribution, retention, visibility and revocation rules. Local key authentication is not upstream authorization.
- 0.4.2 first increment implements a pure common read model with namespaced local/fixture identity, units/ranges/unknown values, provenance and descriptive rights metadata. Mambeno SQLite IDs are installation-local, not stable upstream IDs; future adapters must enforce access independently. See [common model](docs/v2/f4-common-recipe.md). Avoid copying real provider content into household storage unless permitted.
- MySQL remains authoritative for household recipes, plans, lists and pantry. Mambeno SQLite is a separate catalog; avoid duplication by default. Storage decisions for actual content depend on rights.
- Existing schema installation and data migration are not repeated. Any new migration requires review, scoped backup, isolated rehearsal and explicit approval.
- Backup excludes transient sessions/invites/cache as documented; media and historical archives have distinct recovery requirements.

## Planned per-person provider integration (not implemented)

Product owner chose one centrally operated companion API with individually issued keys, conditional on permitted central catalog distribution. Keep Funktion360 ID as application identity; provider entitlement is separate. A local companion key is not proof of subscription. D.1 local private SQLite review register is initialized; D.2 adds session-bound personal request/status access and an operator-only pending queue. Manual review remains possible through trusted OS CLI. An explicitly configured local profile can view the dashboard; a second private reviewer-id file must match that same verified actor to approve/reject/revoke other accounts via same-origin POST. Browser self-review denied. Existing audit records transition/revision/time but not reviewer identity. No automatic administrator grant or provider authorization grant. Separate platform-admin review from household roles. D.3–D.5 first increments add read-only provisioning policy, session-scoped pending-only withdrawal and bounded private history, plus operator-only aggregate overview and session-bound local read-only administrator dashboard. The operator-id file is private, configured explicitly by trusted OS operator, and checked on each request; no household role grants this access. D.6.1 adds optional operator-only Keys/GetAll inspection through fixed loopback, with separate master credential in OS Keychain. Candidate labels are pseudonymous metadata, not trusted bindings. No web runtime master key. D.6.2 adds a separate private SQLite metadata register design/implementation, only initialized in disposable tests: transactionally reserved operations, actor and installation scoped key ID, membership revision, expiry, unresolved hold and recorded retirement. No raw key fields. Reconciliation is informational and not a grant. D.6.3 adds a standalone deny-only guard and durable hold for a known binding before any future remote deactivation. An inactive observation must match key ID and label; trusted installation/transport and live enforcement are not yet wired. D.6.4 adds aggregate membership event/expiry analytics inside the existing operator-scoped SQLite admin snapshot; UTC calendar window, no actor/evidence in aggregates, actual provider verification and traffic metrics explicitly unavailable. D.6.5 moves the browser admin UI into an account-linked separate workspace with four views using the same session-scoped operator endpoints and report projection. Tab navigation refreshes server authorization; no new role or actual key controls. D.6.6 isolated credential vault encrypts standard-format credentials with supplied 256-bit wrapping key and authenticated binding context, private exclusive files, no raw secret in metadata. No Keychain integration or production storage; caller must verify provenance and current entitlement. D.6.7 exercises reservation, receipt, encrypted storage, reopen and guard/revocation in a disposable end-to-end rehearsal with fixed fixture-only in-memory issuer. Rotation retires the prior key before replacement; unresolved operations block retries. No live transport. D.6.8 adds a local verification projection with upstream status explicitly not_connected and a manual renewal transition in the existing membership register. Renewal requires current approval in final seven days, a longer expiry within 30 days, current revision and distinct latest evidence reference. Audit and revision change atomically; previous binding revision is stale. No official subscription verification or new authorization grant. No runtime binding store or issuer is wired; trusted observations, backup/recovery and authorization required before production init. These are not provider grants; actual key issuance, storage and companion enforcement remain pending. See [account model](docs/v2/f4-provider-account-model.md) for boundaries, planned data model and acceptance tests. No new ingress or storage migration approved.

## References

[Mac service](docs/v2/f3-macos-service.md) · [Server Manager](docs/v2/f3-server-manager.md) · [Mambeno 0.4.1](docs/v2/f4-mambeno-macos-service.md) · [Recipe library](docs/v2/f4-recipe-library.md) · [Recipe details](docs/v2/f4-recipe-detail.md) · [Shopping merge](docs/v2/f4-shopping-merge.md).

Update on actual architectural changes; preserve legacy documentation as historical context.


D.6.9: Management Center clears protected list/case and invalidates outstanding UI responses on observed authorization denial; server endpoints remain authoritative. Review submissions serialized in each view. Deployment verification matches three served UI assets to checkout and checks eight anonymous denials; neither substitutes for authenticated browser/role acceptance or proof of backend SHA. No additional authorization grants.


D.7A: owner-scoped synthetic catalog detail can return a separate read-only portion_preview via a single bounded servings query. The canonical recipe remains untouched. Fixed/unknown/linked quantities are not blindly scaled; no writes, actual provider calls or access grants. No new route or permission.


D.7B: existing owner-only fixture detail returns a separate cooking_preview projection, preserving namespaced IDs and stable source snapshot hash across portion changes. Existing single-recipe Cooking Center consumes it with explicit synthetic context and without Homey. Manual amounts flagged, no household storage or catalog access grant. Existing session and server permissions remain authoritative.


D.7C: fixture cooking projection preserves canonical timing object and source semantics; browser estimates are descriptive, not step durations. Existing single-recipe timer engine retains absolute deadlines and temporary lifetime; timer progress and simultaneous completion announcements are derived without changing timer duration. Completed timers can be repeated manually. No device or background execution guarantee.


D.7D: the owner-scoped fixture catalog delegates discovery to a pure fixture-only projection, with multiword AND search and category counts before category selection. Applied filters and page remain in transient navigation state, not persistent history. No additional permission, real provider transport or catalog storage.


D.7E: separate browser-memory fixture meal-plan references integrated in existing weekly planner, refreshed through existing owner-scoped catalog reads and snapshot version checks. Never passed to saved household meal-plan or shopping mutation endpoints. Cleared on boot/session reset/household change. D.7F may consume these bounded references for a separate synthetic shopping calculation; no actual provider content.


D.7F: separate owner-scoped, session-bound synthetic shopping-preview POST validates bounded fixture references, re-resolves the canonical server-side snapshot, checks source version and delegates original quantities and portion factors to the existing shoppingPreview engine. No client-supplied ingredient bodies, stored household meal/list writes, stock reads or real provider transport. Missing or ambiguous source data appears as partial calculation warnings. The ordinary shopping pipeline remains unchanged.
