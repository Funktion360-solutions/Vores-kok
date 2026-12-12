# F1.06 — MySQL server runtime
The user confirmed the MacBook (Darwin x86_64, macOS 15.8.1, Node 24.21.0) connects with mysql2 3.26.4, strict TLS configuration, 18 tables, 23 units, TLS_AES_256_GCM_SHA384. Homebrew installer refused Intel; no CLI or Docker is required for this increment. Existing CLI probe remains optional.

The new standalone npm package in mysql/runtime is outside the pnpm workspace. It does not replace the live web/mobile data layer. Node 24 executes the TypeScript directly; no public HTTP endpoint, sessions, writes or background processes yet. The driver is pinned; transitive npm lockfile still needs to be generated, reviewed and committed before deployment. Tests use synthetic data in disposable CI only; CI has no live Simply credentials. Runtime creates a lazy pool of max 3 connections, 10 queued requests, strict TLS with hostname verification, no multi-statements, UTF-8 and UTC date handling. A queue cap is not a request deadline: query/acquisition deadlines, cancellation, lifecycle and monitoring still need implementation before public service.

## Local read-only check on MacBook
From root on v2/f1-baseline, after rotating the disclosed database credential (coordinate other schemas sharing the same user):
```sh
cd mysql/runtime
npm install --ignore-scripts --no-audit --no-fund
npm test
```
Set MYSQL_HOST, MYSQL_USER, MYSQL_DATABASE, MYSQL_PORT for the known staging connection. Enter MYSQL_PASSWORD in a hidden local shell prompt, only pass it to the process, never include it in chat, logs, git or shell command text. Optional MYSQL_SSL_CA must point to a trusted CA file. Run npm run probe. Expect ready=true, tableCount=18, unitCount=23 and nonempty TLS cipher. Probe reports infrastructure details only locally. No schema writes. No auth session test until identity service exists.

## Read repositories
listHouseholds returns only memberships of the server-resolved actor. listRecipes joins current membership and filters household, excludes archived recipes, limits result to 100. Parameterized SQL. Actor IDs must come from verified server session, never client input. This is not a complete authorization layer or full RLS replacement. CI verifies real SQL on disposable MySQL with test-only local connection, including cross-household denial and membership revocation. No actual user records in CI. No write services, public API, live app integration or migrations in this increment.

## Gates
Review npm lockfile, typecheck, test production TLS and bounded load, add deadlines and session-to-actor resolution, write transaction services and tests, backup/restore and separate credential boundary. Do not merge or deploy simply because the probe passes. Existing Supabase app unchanged.
