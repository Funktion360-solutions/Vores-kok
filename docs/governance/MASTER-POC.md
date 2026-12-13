# Vores Kok 2.0 — Master PoC

Status: product-specific source of truth for scope; living plan, not a release certificate. Active development branch: `v2/f1-baseline`. Shared governance: private `Funktion360-solutions/funktion360-governance`.

## Product outcome
A private family kitchen supporting saved recipes and family heritage, meal planning, Cooking Center, shopping and kitchen inventory, with securely separated personal authorized recipe sources. Preserve all existing data and household authorization.

## Existing implementation and evidence
Read `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `HANDOVER.md` and `DEPLOYMENT.md`. These distinguish implemented features, CI, operator-reported local install and browser acceptance. Do not equate development branch with default `main`.

## Current release sequence
- 0.6.0: permanently retire AkselsMad runtime integration and complete culinary UI/CSS redesign. Local staging and browser acceptance pending.
- 0.7.0: Shopping Center; additive, permission-aware, with deterministic quantities and explicit user confirmation.
- 0.7.5.0: mandatory owner-led whole-product visual/usability acceptance with feedback register and explicit sign-off.
- 0.8.0: domain/HTTPS and external access, only after owner sign-off, separate security and deployment authorization.
- 0.9.0: Apple app work.
- 1.0.0: release-readiness gates.

## Boundary and acceptance
Existing private local service remains authoritative for local runtime; Funk­tion360 ID authenticates, but resource-specific permission decisions remain in product. Mambeno catalog access is separately permissioned and membership-revalidated; do not copy paid bodies into Git or a shared household without rights. Do not deploy or migrate production while working on PoC. No feature is accepted solely on static source inspection or green CI: record SHA, tests, browser device coverage and operator acceptance in product status.

## 0.6.3 candidate checkpoint

The active release candidate branch is `release/0.6.3-rc1`, targeting `v2/f1-baseline`. It includes the personal plan, navigation icons, personal detail, account shortcuts with pending additive schema migration, visual identity candidate, CSS consolidation and Design System 1.0. See [design manual](../v2/design-manual.md), [acceptance register](../v2/design-acceptance.md) and root HANDOVER.md for exact integration and tests. The candidate is not installed or accepted; technical checks, migration/backup and browser evidence remain distinct. Remaining legacy retirement and provider rights review are not waived.

## Upgrade preparation

See [upgrade-063.md](../v2/upgrade-063.md). Read-only preflight and disposable migration/restore rehearsal are separate from approved operator installation. No automatic deployment or schema write is authorized.

## Installed 0.6.3 checkpoint

Private staging installation operator-reported successful at `1ec1d578d080a32785e00ea112fd6af2c8732024`; additive migration 008 verified, before/after backups and covered data verified, local health and 13 anonymous denials passed. See root HANDOVER.md. This is not authenticated browser acceptance, real-data recovery certification or public release. Next private staging acceptance, then Shopping Center.

0.6.3.1 is a targeted local navigation presentation and disclosure correction in response to owner browser feedback, not a new feature or external release. See latest HANDOVER.md and NAV-01 in design acceptance.
