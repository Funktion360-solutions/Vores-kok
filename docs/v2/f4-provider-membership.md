# 0.4.4 D.1 — operator membership review register

Standalone CLI, not an HTTP endpoint or platform admin UI. Uses Node built-in SQLite; no npm dependency. Fixed Mac private directory under ~/Library/Application Support/dk.funktion360.voreskok.memberships. Owner-only OS permissions; nonroot, no symlinks at the dedicated directory/database, strict tables, serialized transactions and revision checks. Existing runtime, MySQL and companion database untouched. Operator OS account is trusted; no tamperproof audit or multiple admin identities. Register currently holds actor UUID, state, revision, review time, expiry and opaque evidence UUID (current approval only); audit stores transition and timestamp, returns last 50. No passwords, tokens, receipt images or real content. No automatic purge/backup, at-rest encryption or runtime role check; review retention and secure backups before actual production use. Initial 30-day maximum review window is a conservative proposed policy, not provider terms.

Test as nonroot with npm run test:membership (disposable temporary SQLite DB). CLI syntax checked; 6/6 tests passed as nonroot Linux Node 22.16.0; initial root invocation correctly refused all DB opens. Mac CLI not executed here. No server restart needed. Explicit optional npm run membership -- init creates an empty private DB; idempotent on valid existing register. No real data is automatically registered.

Operator commands (only after independently identifying the correct existing local profile UUID and reviewing evidence privately):

- npm run membership -- status ACTOR_UUID
- npm run membership -- request ACTOR_UUID CURRENT_REVISION
- npm run membership -- approve ACTOR_UUID CURRENT_REVISION VALID_UNTIL_UTC EVIDENCE_UUID
- npm run membership -- reject ACTOR_UUID CURRENT_REVISION
- npm run membership -- revoke ACTOR_UUID CURRENT_REVISION
- npm run membership -- audit ACTOR_UUID

Use revision from status, zero for absent. Approve only pending requests, canonical UTC timestamp with milliseconds, at most 30 days and not beyond known subscription end. Evidence UUID references privately reviewed evidence; the CLI does not verify it or confirm profile existence. No membership credentials in arguments. All operations are local; no API access is granted, provider_live_verified and api_access_enabled remain false. Revocation affects this register only; existing companion keys are not changed. Before connecting runtime: session-bound actor lookup, distinct administrator authorization, tested expiry/revocation at companion, no raw keys in logs or Git, permission for central multiuser catalog, retention/backup controls.


2026-12-12: operator verified detached checkout e693ce77e698d3515eb2d7ea9f9bb2e63e7d3f7d on Mac: membership tests 6/6 passed and CLI syntax check passed. Subsequent init invocation from home directory failed with npm ENOENT (package.json absent); CLI did not run. Retry with `npm --prefix "$HOME/Funktion360/vores-kok-migration/mysql/runtime" run membership -- init`. Register initialization not yet verified. No runtime or schema changes in this documentation update.


2026-12-12: operator confirmed successful private register init on Mac at e693ce7: initialized true, api_access_enabled false, membership.sqlite 20K mode 0600. D.1 accepted for local register. D.2 first increment adds local-only authenticated personal GET/POST /api/account/integrations/mambeno, re-resolves session and uses actor from server, exact-origin POST with declaration and optimistic revision, no passwords or approval input; Danish account panel and operator-only pending queue (first 100, has_more). Existing CLI performs review, no new web platform admin yet. 6/6 account tests with mocked session/store and 7/7 disposable SQLite register tests passed on Linux Node 22.16.0 (nonroot SQLite); CLI syntax passed and five tested blob hashes verified. HTTP/TLS assertions added but not executed here; real MySQL/session integration, full suite, UI and deployment pending. No new schema or dependencies, no new API keys, no catalog activation. Existing register not modified by remote code/test execution. Prior C deployment still unconfirmed.

D.2: local session-bound GET and same-origin POST `/api/account/integrations/mambeno`; POST accepts only revision and confirms_paid_membership:true. Re-resolves cookie session and compares actor; no household or client actor. The declaration is not verified by provider and only creates pending. Operator `membership -- pending` lists first 100 pending actor UUIDs, revisions, timestamps and has_more; private output. Review via existing operator CLI, not a browser admin. On inaccessible register account panel fails independently. No evidence or key material in responses; approved state still api_access_enabled=false.
