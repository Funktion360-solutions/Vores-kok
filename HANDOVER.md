# Vores Kok 2.0 — AI and developer handover

Start here when continuing this project in a new chat. Last initialized 2026-12-12. This is a living record; fetch the latest development branch and reconcile before acting.

## Current mission

Continue from operator-reported Development Preview 0.4.1 to 0.4.2. The immediate objective is 0.5.0: actual permitted Mambeno recipes in Vores Kok. Pause unrelated shopping expansion. AkselsMad integration remains required later. Do not restart the migration or recreate credentials.

## Repositories and environment

- Vores Kok: `Funktion360-solutions/Vores-kok`, active `v2/f1-baseline`; default main is not the active staging branch.
- Companion Mambeno API: private project repository (see the existing [0.4.1 runbook](docs/v2/f4-mambeno-macos-service.md)); use authorized GitHub connection.
- Local Mac: Intel, 8 GB RAM, macOS 15.x, Node 24, .NET 10 SDK. Vores Kok uses local Node/TypeScript runtime, Simply MySQL staging and central Funktion360 ID. Mambeno uses ASP.NET Core and SQLite.
- Generic operator checkout locations: `~/Funktion360/vores-kok-server` (running staging), `~/Funktion360/vores-kok-migration` (detached test worktree), `~/Funktion360/mambeno-api` (companion service).
- Loopback only: Vores Kok `http://127.0.0.1:3100/app`; Mambeno `http://127.0.0.1:5105/swagger/index.html`.

## Last known checkpoints

Vores Kok baseline `50b0377216775e86a227fe545004f8a07753b936`; latest targeted tested runtime `9e61104` (18/18); last log-confirmed installed `65fb347` (65/65, DB ok); `3f7ff3f` installation reported without exact runtime log. 0.4.1 service is reported complete in the separate development conversation; Git confirms implementation and backup hotfix. Revalidate exact local evidence before marking additional operational tests complete. Do not confuse checkout SHA with running SHA.

Migration already reconciled successfully; preserve all data. Catalog is empty at last probe, sync disabled, key catalog-only and stored in macOS Keychain. No actual recipe content is authorized by the technical setup itself.

## Required start procedure

1. Read [AGENTS.md](AGENTS.md), [PROJECT_STATUS.md](PROJECT_STATUS.md), [ROADMAP.md](ROADMAP.md), [CHANGELOG.md](CHANGELOG.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DEPLOYMENT.md](DEPLOYMENT.md) and [NEXT_STEPS.md](NEXT_STEPS.md).
2. Inspect current remote head, recent commits, relevant source/test files and exact CI event/results. Check companion repository when relevant.
3. Reconcile new operator evidence and parallel changes; do not overwrite or reset another agent's work.
4. Continue first uncompleted P0 task. Use synthetic data for catalog development until rights/access are verified.
5. Implement, test and commit. Give bounded local commands and rollback instructions when necessary.
6. Update governance docs with evidence, status, next step and blockers before concluding the work package. If documentation is in a pending governance PR, coordinate integration before creating duplicate files.

## Remaining operational evidence

Capture 0.4.1 restart and login/boot acceptance, key expiry/rotation, backup/restore, current deployed SHA; do not assume completion of unreported subtests. See [NEXT_STEPS.md](NEXT_STEPS.md). No secret material or actual paid recipes may be committed to this public repository.
