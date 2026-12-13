# Vores Kok 0.6.3 — private staging upgrade preparation

Status: preparation only. No live upgrade, migration, backup or recovery operation has been run by this work package. The old 0.5.6 installer is pinned to its historical target and must not be reused to deploy 0.6.3. The new preflight has no upgrade mode. Use the existing private Mac runtime, companion and Keychain; no new public ingress or credentials.

## Gate A — review and exact source

Review integrated PR #14 and all exact-head CI/MySQL/governance results. Obtain the exact reviewed SHA from GitHub. From the existing runtime repo, fetch `origin release/0.6.3-rc1` (does not change checked-out code). Use a separate clean checkout/worktree of that reviewed candidate for the new preflight script, leaving installed code untouched. Run from that candidate:

```sh
python3 scripts/dev/prepare-upgrade-063.py plan --candidate REVIEWED_SHA
python3 scripts/dev/prepare-upgrade-063.py preflight --candidate REVIEWED_SHA
```

Replace REVIEWED_SHA with the actual 40-character commit. Preflight expects the documented 0.5.6 installed SHA; if different, stop and reconcile. It inspects fetched candidate, ancestry, dependency versions, local service agents and old served asset probe, key-operation lock and encrypted MySQL session, 30-table schema and absence of 008. It does not retrieve provider content, stop/start services, install dependencies, apply SQL, write backups or authorize deployment. A pass is not approval.

## Gate B — isolated recovery evidence

CI provisions two fresh schemas through drafts 001–007. Rehearse exact old-schema logical restore, encrypt/decrypt snapshot, apply 008 to fixture, compare all backup-covered old fields, assert mismatch with old restore target, migrate target, test ordered/empty/null preferences and CHECK rejects invalid JSON shape/length, rehearse exact new-schema logical restore and roll back inserts. This is synthetic logical-data evidence; private media and provider recovery still require actual local verification. Do not copy real data into CI.

## Gate C — operator release approval (not granted here)

After reviewed preflight, agree maintenance window, ensure no other writers or unresolved catalog/key operations. Record previous SHA, exact target, service state and migration state privately. Stop local runtime using existing macOS service tool; coordinate coherent companion/provider backup under existing approved backup workflow. Do not activate/reconfigure provider or issue keys. Capture and verify fresh encrypted MySQL/media and private catalog archives using existing CLIs, confirm independently stored secure copies. No passphrase in shell history or chat. Rehearse recoverability in a separate approved compatible schema/environment; old backup cannot be restored directly into a changed schema. Verify backup age and scope before DDL.

## Gate D — staged apply and rollback

Authorized DDL operator checks exact database and TLS, MySQL 8.0.16+ (8.x), correct absent column, constraint, reviewed migration and backup. Apply mysql/install/staging-account-shortcuts.sql in one connection only after authorization; inspect output and actual column/constraint. DDL auto-commits. If already present or any ambiguity, stop for review. Never grant DDL to ordinary runtime account. Do not drop column to roll back. After verified migration, fast-forward installed runtime only to approved descendant, with no companion change, and start existing service. If error before code change, restart old runtime only after verifying schema compatibility and data state. If after code change, stop and review; restore old application checkout with separately reviewed operator procedure, retaining additive column and backups; never automatically reset/delete or restore live DB. Fresh post-migration encrypted backup and independent copy required. No automatic apply script exists in this package.

## Gate E — acceptance

Run the candidate's read-only catalog-deployment-check.mjs (10 asset hashes and 13 anonymous denials), verify service health, then authenticated smoke checks including two independent account sessions, persisted order, explicit empty preferences, conflicts, revoke and role denial. Use design-acceptance.md for all 33 screen views and themes/devices. Record exact SHA, CI evidence, backup and migration verification, actual installation and findings separately. No secrets or private screenshots in public repository. Separate remaining provider rights and legacy retirement review. Shopping Center only after staging acceptance; no external access until 0.7.5.0 owner gate and later release approval.
