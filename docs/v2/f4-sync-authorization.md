# 0.4.4 — authorization and synthetic reconciliation

## Authorization gate (open, not approved)

Before actual content access, privately document: active paid membership of the operator; provider-authorized access method and scope; evidence of permitted local copying, caching, updates and retention; private single-user visibility and revocation/deletion obligations; attribution and restrictions on commercial use or sharing. Do not commit membership/account details or correspondence. A public endpoint, local API key, or software license is not authorization for the content. Companion LICENSE.txt requires active paid membership even to run the software, restricts use to private noncommercial purposes and grants no content rights. If membership is not active, stop the companion service until it is active. If permission is unclear, obtain clarification from provider; do not activate sync. No license alteration.

## Rehearsal

`catalog-sync-rehearsal.mjs` only processes synthetic metadata manifests, up to 10,000 entries, with strict schema, namespaced fixture IDs, SHA-256 metadata digests and canonical UTC timestamps. Rejects duplicates and malformed data. Reports additions, revisions, unchanged items, conflicts and missing entries. Partial catalogs or missing entries require review, never deletion. No source requests, no persisted audit history, no database writes or actual content; the availability function cannot enable live access. It is not a content authorization implementation or a live sync engine. Existing .NET RecipeSyncWorker already has daily schedule/retry; retain its disabled state. Future authorized work must validate installation-bound identity, actual source counts, snapshot consistency, guarded storage, recovery, entitlement rechecks and revocation; no schedule duplication.

Tests: `node --test catalog-sync-rehearsal.test.mjs` (7/7 Linux Node 22.16.0, exact tested Git blobs). Mac test pending. No runtime deployment required.


Operator reported completion of rehearsal commands for b6b8167; raw Mac evidence not supplied. New provider administration exposes only the checklist, fixed synthetic scenarios and manual existing empty probe. See f4-provider-admin.md. No changes to authorization gate.

2026-12-12 clarification: official FAQ (https://mambeno.dk/faq-app/) describes free access to recipes within app; public subscription terms (https://mambeno.dk/shoppen/vilkaar-betingelser/) do not by themselves establish permission for a bulk automated local copy. Contact https://mambeno.dk/kontakt-mambeno/ for clarification if needed. No inquiry sent, no authorization received. Companion software's paid-membership condition is separate from rights in content. User need not share credentials or private correspondence in Git.

2026-12-12 product clarification: operator reports prerequisites and prior maintainer permission. User chooses a personal account or authorized API connection per person, not a shared operator catalog. Scope of the permission is not independently reviewed. Public app terms: https://mambeno.dk/vilkaar-betingelser-app/ . See f4-provider-account-model.md. No personal records in Git; no actual sync activation.


Owner clarified central companion API with personal keys for separately entitled users. Confirm the already reported permission covers operating a central service for others; local key creation or manual approval is not evidence of provider entitlement. No sync activation or license change. D.1 local review register implemented.
