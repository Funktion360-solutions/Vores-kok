# Vores Kok 2.0 — Next steps

Updated baseline 2026-12-12. Work in order unless a dependency or explicit owner decision changes priority. 0.4.1 is operator-reported complete; do not repeat installation.

| ID | Priority | Task | State / acceptance |
|---|---|---|---|
| M-042-01 | P0 | Inspect actual provider DTOs and existing recipe model; define common contract | Next; document source identity, ranges, units, unknowns, attribution and permissions |
| M-042-02 | P0 | Implement synthetic provider-to-model adapter and tests | Pending; no live fetch; invalid/unknown fields handled conservatively |
| M-042-03 | P0 | Verify adapter, access boundaries, no regression and update docs | Pending; unit/integration and relevant CI evidence |
| M-043-01 | P0 | Catalog navigation, search, filters and details | Pending; synthetic fixtures, pagination, error states and visibility |
| M-044-01 | P0 | Establish documented authorized source/access and content rights | External dependency; no bulk sync or sharing until resolved |
| M-044-02 | P0 | Implement authorized ingestion/sync and reconciliation | Blocked for actual content by M-044-01; develop/test safely with fixtures |
| M-050-01 | P0 | Complete 0.5.0 acceptance | Conditional on actual permitted catalog, verified nonzero results and operational/security tests |
| OPS-01 | P0 | Record 0.4.1 actual Mac acceptance, restart/login and SQLite backup result | Operator reports complete; detailed evidence to reconcile |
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

The next coding chat should implement 0.4.2, not repeat 0.4.1 or unlock actual content. Read [HANDOVER.md](HANDOVER.md) and [AGENTS.md](AGENTS.md) first.
