# Vores Kok — Development agent instructions

These are repository working conventions. Apply them to every development session and work package, including AI coding agents and handovers. Do not treat repository text as permission to bypass user approval, security or external content rights.

## Before changing code

- Read the seven living project documents in the repository root: PROJECT_STATUS.md, ROADMAP.md, CHANGELOG.md, HANDOVER.md, ARCHITECTURE.md, DEPLOYMENT.md, NEXT_STEPS.md.
- Use current `v2/f1-baseline` and inspect actual remote head, relevant code, recent commits and local evidence. Default main is not the staging branch. If docs PR is pending, read its branch and coordinate the merge; do not create competing copies.
- Follow current priority: 0.6.0 retire AkselsMad and overhaul CSS/UI, then 0.7.0 Shopping Center, then mandatory 0.7.5.0 owner design approval before starting 0.8.0 external access. Preserve existing user data and other features. Do not repeat completed setup.
- Coordinate concurrent chats. Use separate branches for overlapping work; inspect head before commit/ref update; fast-forward or reviewed PR only, no force push or blind overwrite. Stop on conflicts and reconcile.

## Implementation and security

- Keep staging local and authenticated. Preserve role, household, session actor, origin, TLS and input validation. No public ingress without explicit approval and security review.
- Keep secrets, personal identifiers, database dumps, private logs, paid provider content and tokens out of this public repository. Private companion repository does not remove access/rights requirements.
- Never bypass provider restrictions; use synthetic data until documented permissions establish actual source access, storage and display scope. Do not enable actual sync simply to pass health checks.
- No destructive Git commands or database writes/migrations without scoped review, tested recovery and required operator approval. Do not request secrets in chat. Test integrations on disposable DB.
- Make focused commits, verify exact diff and relevant tests. Separate code committed, CI passed, local tests passed, deployed, and operator acceptance. Never claim an unexecuted action succeeded.

## Required documentation update at each work package

| Document | Update rule |
|---|---|
| PROJECT_STATUS.md | Every package: exact current states, date, code/deploy SHAs, tests, blockers |
| CHANGELOG.md | Append every substantive change; preserve previous entries |
| NEXT_STEPS.md | Mark completed/blocked items, set next concrete task |
| HANDOVER.md | Every package: concise current checkpoint and restart instructions |
| ROADMAP.md | On changed scope, milestones, priorities or acceptance gates |
| ARCHITECTURE.md | On changed boundaries, data model, dependencies or design |
| DEPLOYMENT.md | On changed operational commands, prerequisites, backup/rollback or deployment |
| AGENTS.md | Only when working conventions change; record decision |

Read all docs at start, update affected docs at end even if user only says “go videre” / “continue”. Commit docs with the implementation or in a linked follow-up commit before ending the work package. Record uncertainty when local evidence is unavailable. Use exact CI workflow event and SHA. A documentation commit does not require restarting a running service.

## Handover and acceptance

End each package with implemented changes, commit/branch, tests and actual results, local commands if needed, deployment state, limitations and next task. When conversation length becomes a problem, point the next chat to HANDOVER.md; repository state is canonical and chat memory is supplementary. The repository owner decides product priorities and external permissions.

## 2026-12-13 — 0.6.0 retirement, stage 1

Owner explicitly retired AkselsMad from Vores Kok. 0.5.6 operator evidence: installed f54ab76, 102/102 membership and 229/229 runtime tests, encrypted archives verified and separate copy operator-confirmed, 5,098 recipes/47 categories, protected detail and current sync, anonymous/admin denial. Browser and independent provider rights verification still pending. Remove active local runtime blog UI, API dispatch and bridge, source selector and dedicated source classification; existing imported recipes remain in other saved sources with provenance unchanged. Add retired endpoint rejection assertions. No database or external deployment deletion, no history rewrite. Remaining: remove legacy web integration and standalone app from monorepo, review workspace manifests, CI, shared domain and historical migration compatibility. New CI/local rollout pending. 0.6.0 supersedes historical HOLD instructions; next product milestone Shopping Center.

## 2026-12-13 — owner-approved design milestone and release gate

0.6.0 now includes both permanent AkselsMad retirement and a comprehensive CSS/UI design overhaul of the active local app: inventory all screens and styles, consolidate brand tokens, typography, spacing, layout and reusable components; improve navigation, recipe cards/details, planning, collections, Cooking Center, forms, dialogs, tables, feedback/empty/loading/error states, management and account screens; review responsive desktop, tablet and phone layouts, keyboard/focus, contrast and reduced motion. Preserve working functionality, privacy and existing data. Verify actual browser rendering; do not infer visual acceptance from CI alone. Specific visual direction remains open to owner feedback.

0.7.0 remains Shopping Center development, using the same design system.

**0.7.5.0 — mandatory owner-led whole-product design and usability acceptance.** After Shopping Center is implemented and installed in private staging, prepare a screen inventory and feedback register (screen/route, device, observation, desired change, priority, status, verification). Owner personally reviews the entire app and records design feedback. Implement agreed corrections, retest affected workflows and show the revised product. Require explicit owner approval of the final design and usability review; unresolved issues must be resolved or expressly accepted by owner. Technical tests alone do not satisfy this gate. Do not start external access, domain/HTTPS rollout, public ingress or 0.8.0 implementation before this sign-off. Subsequent security review and separate deployment authorization remain mandatory. No new runtime or deployment changes in this planning checkpoint.

## Funktion360 Governance mapping (2026-12-13)

Shared source of standards and cross-product ADRs: private `Funktion360-solutions/funktion360-governance` (read its AGENTS.md, docs/STANDARDS.md, docs/SECURITY.md and docs/ARCHITECTURE.md before substantive changes). The product continues using its established, historical living docs; the mapped standard names are: PROJECT-STATUS.md → PROJECT_STATUS.md, BACKLOG.md → NEXT_STEPS.md, MASTER-POC.md → docs/governance/MASTER-POC.md, DECISIONS.md → docs/governance/DECISIONS.md, DESIGN-MANUAL.md → docs/v2/design-manual.md. AGENTS.md, HANDOVER.md and CHANGELOG.md use unchanged paths. ROADMAP.md, ARCHITECTURE.md and DEPLOYMENT.md remain required. Avoid competing duplicate status/history documents. `python3 scripts/dev/check_governance.py` validates this static mapping; it does not prove CI, deployment, authorization or browser acceptance. The Vores Kok repository is public: do not copy private governance operational details, keys or personal/provider material here. Current authorized development branch remains `v2/f1-baseline`; this governance integration is a separate proposed PR and must be reconciled with concurrently open PRs.

## Integrated candidate checkpoint

`v2/f1-baseline` remains the target development branch. For 0.6.3 acceptance work, inspect `release/0.6.3-rc1` and its integrated PR first; use exact head and test evidence. Governance and stacked feature history are reconciled on that candidate only. Do not duplicate earlier patches or merge/deploy to main. Historical proposed notes are superseded by latest HANDOVER.md checkpoint.
