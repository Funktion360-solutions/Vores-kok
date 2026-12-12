# Vores Kok 2.0 — F1.01 baseline
Date: 2026-12-11. Status: initial baseline captured; CI verification pending.

## Reference
- Original main commit: da1e6a13a7d2c6d9aed8106949f8ea0069dd0dc0
- Node >=22, pnpm 10.28.0; Turborepo monorepo.
- Preserve apps/web, apps/mobile, apps/akselsmad and shared domain/validation/UI packages.
- Source: README, package.json, .github/workflows/ci.yml, docs/architecture.md, docs/security/rls.md, session.ts, database client and kitchen modules, mobile recipe cache, SQL migrations.

## Existing CI
Run https://github.com/Funktion360-solutions/Vores-kok/actions/runs/38567569255
Install, typecheck, lint and unit tests passed. SQL tests failed at akselsmad_editions.sql:27 with "publisher required". Subsequent legacy rehearsal, web build, iOS export and E2E steps were skipped. Local auth shim reads request.jwt.claims JSON; editions fixture used request.jwt.claim.sub instead. Branch test-only change aligns fixture with the shim and existing newsletter test. No production authorization change. A new complete CI run is required; passing cannot be inferred.

## Approved target
Simply MySQL primary database; MacBook Pro self-hosted web and TypeScript API (supersedes Vercel; see f1-self-hosting.md); Funktion360 ID; separate private licensed Mambeno .NET service; no Mors Opskrifter connector. Preserve migrated family data and Akselsmad. Mambeno ingestion and content access remain disabled pending rights and membership verification.

## Migration boundaries
| Current | Target | Gate |
|---|---|---|
| Supabase PostgREST + VKClient | Server API + typed client adapters | Web and mobile contracts preserved |
| Postgres RLS + RPC | Server authorization, composite tenant keys, transactional services | Cross-household negative tests, role parity, last-owner invariant |
| Supabase Auth + F360 pilot | Verified stable F360 subject mapping, sessions | No email-only linking, no pilot bypass; existing users retain access |
| Storage + signed URLs | Private media service | Object inventory/checksums, authorization and recovery |
| Realtime and mobile cache | Versioned delta sync and idempotent writes | Reconnect/conflict/revocation tests; external recipes excluded from cache until permitted |
| Edge functions | Server routes and bounded background jobs | AI, import, offers and newsletter feature parity |
| Akselsmad | Explicit shared-data migration or temporary bridge | No public content leaks; consent and publication history preserved |

## F1.02 next
- Confirm Simply product, MySQL version, quota, connection limit, TLS certificate validation, backup retention and restore process; do not reuse unrelated live schema.
- Provision isolated staging database only after target confirmed; no secrets in git.
- Verify MacBook Node runtime connectivity using bounded connection pools and SELECT 1; fail closed if TLS verification fails.
- Inventory actual tables, row counts, storage objects and auth mappings using read-only access. Keep data and credentials out of public repo.
- Choose media and persistent worker hosts; do not assume shared hosting runs .NET or Next SSR.
- Decide auth transition and rollback strategy before importing real data.
- No main merge or production cutover until full baseline checks and migration rehearsal pass.

## Acceptance
Frozen lockfile install; typecheck/lint/unit; all SQL/RLS tests; legacy rehearsal; web build; iOS export; web/mobile E2E. Record actual results with CI URLs. No skipped required checks. Keep source database intact and rollback documented.
