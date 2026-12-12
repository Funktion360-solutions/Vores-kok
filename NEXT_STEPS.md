# Vores Kok 2.0 — Next steps

Updated baseline 2026-12-12. Work in order unless a dependency or explicit owner decision changes priority. 0.4.1 is accepted for logged-in staging; 0.4.2 accepted; 0.4.3 deployment reported; 0.4.4 A completion reported; 0.4.4 B deployment reported; 0.4.4 C temporary journal implemented. Do not repeat installation.

| ID | Priority | Task | State / acceptance |
|---|---|---|---|
| M-042-01 | P0 | Inspect actual provider DTOs and existing recipe model; define common contract | Implemented in `61b5f21`; see common model runbook |
| M-042-02 | P0 | Implement synthetic provider-to-model adapter and tests | Accepted at `61b5f21`; no live fetch; 15/15 targeted tests |
| M-042-03 | P0 | Verify adapter, access boundaries, no regression and update docs | Complete; 15/15 operator tests, empty probe and service status verified; no CI claim |
| M-043-01 | P0 | Catalog navigation, search, filters and details | First increment implemented: owner-only demo route/UI, filters, pagination, details; 20/20 targeted Mac tests passed; new deployment verifier 6/6 mocked tests; operator reports deployment complete; full-suite output, verifier report, authenticated role/UI evidence pending |
| M-044-01 | P0 | Establish documented authorized source/access and content rights | Operator reports prerequisites and maintainer permission; scope and supported per-person authentication not yet reviewed; no shared catalog distribution |
| M-044-02 | P0 | Implement authorized ingestion/sync and reconciliation | Synthetic reconciliation implemented, 7/7 isolated tests; operator reports Mac completion, exact output pending; actual content blocked by M-044-01 |
| M-044-03 | P0 | Owner-only provider administration | Implemented; 6/6 mocked tests; operator reports rollout; exact full HTTP/TLS and browser evidence pending |
| M-044-04 | P0 | Sync history and monitoring | Temporary synthetic journal implemented; 6/6 isolated tests; not yet deployed; included in combined batch; UI evidence pending; durable audit and real monitoring pending authorization |
| M-044-05 | P0 | Per-person provider connection | Central API with per-person keys selected; private operator membership register implemented; 6/6 disposable SQLite tests on Mac; CLI syntax passed; private register initialized and verified (mode 0600) |
| M-044-06 | P0 | Session-scoped personal membership request/status and platform-admin review | First increment implemented: session-bound personal status/request, operator-only pending queue and existing CLI review; 6/6 account and 7/7 SQLite tests passed on Mac; full suite 111/112 due to HTTP test duplicate declaration; hotfix not installed; batch includes personal withdrawal and history; corrected full suite and UI pending; web dashboard and separate opt-in browser review implemented; 6/6 isolated review tests; role-file/HTTP/TLS/UI pending; no reviewer attribution in audit yet |
| M-044-07 | P0 | Individual key provisioning and revocation | Read-only key plan implemented and tested 4/4; D.6.1 operator key inventory adapter/audit 8/8 mocked tests, actual companion call pending separate master setup; D.6.2 isolated durable binding metadata register and reconciliation implemented (9/9 real disposable SQLite/synthetic tests); D.6.3 isolated guard and durable revocation hold (7/7 new, 16/16 combined binding/guard tests); D.6.6 encrypted credential foundation (8/8 tests); OS wrapping-key source, verified installation identity, recovery and trusted issuance pending; D.6.7 integrates lifecycle rehearsal, actual issuer still absent; D.6.8 manual renewal implemented, no official upstream verification connector or documented contract; production init and trusted issuer/credential lifecycle pending; actual issuance and revocation enforcement pending central service permission, verified profile binding, operator approval, reconciliation and credential storage |
| M-044-08 | P0 | Combined local staging rollout | Batch includes C/D.2 hotfix, D.3 key plan, D.4 withdrawal/history, D.5 aggregate overview, admin dashboard and optional case review; D.6.1 operator key inventory audit; D.6.2 isolated binding metadata and recovery foundation; D.6.3 isolated guard/revocation preparation; D.6.4 local membership analytics (5/5 isolated SQLite tests); D.6.5 dedicated four-view Management Center (5/5 presentation model tests); D.6.6 isolated encrypted credential vault (8/8 real disposable file tests); D.6.7 integrated synthetic issuance and rotation rehearsal (8/8 disposable SQLite and encrypted file tests); D.6.8 local verification projection and manual renewal (6 new + 5 analytics tests passed); D.6.9 targeted combined regression 32/32 plus updated deployment verifier 9/9, UI denial hardening; run latest pinned installer once, full suite and browser acceptance pending |
| M-050-01 | P0 | Complete 0.5.0 acceptance | Conditional on actual permitted catalog, verified nonzero results and operational/security tests |
| OPS-01 | P0 | Record 0.4.1 actual Mac acceptance, restart/login and SQLite backup result | Logged-in acceptance and verified backup recorded; crash/reboot/login outstanding |
| OPS-02 | P0 | Verify post-import encrypted bundle and isolated restore; SQLite restore | Pending evidence; no destructive test |
| OPS-03 | P0 | Verify key expiry and implement safe rotation | Before 2027-03-12 expiry |
| OPS-04 | P1 | Consolidate local status/reporting and log rotation | Pending; no new public listener |
| VK-023 | P1 | Record actual installed shopping/runtime SHA; decide deployment of tested 2.3 | Do not assume latest development checkout is running |
| BLOG-01 | P1 | AkselsMad complete integration | Deferred until Mambeno milestone; existing bridge preserved |
| SHOP-024+ | P2 | Continue shopping center | Paused |
| RELEASE | P2 | HTTPS, mobile apps, production readiness | Later milestones |

## Work package definition of done

Code review, relevant tests, exact commit and CI evidence, local verification or explicit pending state, no unresolved destructive changes, document updates and a clear next action. For a blocked task, record the reason and continue safe independent work. No fabricated progress percentages, test results or completion dates.

## Handover note

Operator clarified D.2 hotfix was not run. Do not initialize membership register again. Run one pinned combined installer from detached test checkout as described in DEPLOYMENT.md, then verify actual browser flows and role separation. Explicitly configure read-only admin only after verifying the intended local profile; separately enable browser review if desired; test ordinary user and self-review denial. Next prepare key lifecycle and fail-closed binding/revocation enforcement; do not activate actual access before prerequisites. Actual issuance/revocation and key binding remain pending; do not treat the read-only policy plan as authorization. No sync activation. Read [HANDOVER.md](HANDOVER.md) and [AGENTS.md](AGENTS.md) first.
