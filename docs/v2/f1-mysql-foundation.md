# F1.03 — MySQL foundation, increment 1
Status: draft SQL and synthetic smoke tests committed; validation pending. Do not apply to production.

## Source and target mapping
Source of truth: supabase/migrations/20260925210027_foundation.sql at baseline da1e6a13a7d2c6d9aed8106949f8ea0069dd0dc0.
- profiles: preserve UUID, display_name, avatar_path, locale, created_at, updated_at.
- households: preserve UUID, name, created_by, timestamps.
- household_members: preserve composite primary key, all four roles (owner/admin/member/viewer), invited_by, joined_at.
- household_invites: preserve UUID, household, role, email, SHA-256 token_hash and lifecycle timestamps. Verify old outstanding invitations and their token format; if not safely compatible, revoke explicitly and reissue with user notification. Never export plaintext tokens.
- identity_links: new mapping of verified issuer+subject to existing profile ID. Binary columns preserve exact case-sensitive identity identifiers; verified claims only. No raw tokens/passwords. Unique subject within issuer; do not infer identity by email or assign links from user input. Validate nonempty and byte-length bounds in API.

All identifiers use canonical lowercase UUID strings; server validates format and generates UUIDs for new rows. Datetimes retain microseconds and are normalized to UTC; SQL clients must set UTC session timezone. Application validators enforce legacy locale/email and token-format checks. Use strict SQL mode. MySQL >=8.0.16 is the initial design target; CI uses MySQL 8.4, not proof of Simply's server version.

## Transaction rules — required before API is enabled
The MySQL schema does not implement RLS. Every request derives user identity from a verified session and authorizes against actual membership, never a client role or cookie. Every membership/invite mutation uses a transaction and consistent lock order: household row first, then target membership/invite. Re-read actor permissions inside transaction. Create household + owner atomically. Only owner may promote/remove owner or admin; admin may manage members/viewers; invite role never owner; acceptance verifies expiry, revocation, intended email if bound and token hash, and is one-time. Reject last-owner removal/demotion including concurrent requests. Profile deletion is deliberately restricted while membership exists; explicit account deletion service must transfer ownership or handle house deletion and remove memberships safely. The draft's FK restriction alone does not enforce last-owner. Build negative API tests before exposure.

## Migration order
1. Confirm real source schema, identity mapping and count/constraint inventory (read-only).
2. Export encrypted, retain original IDs, record UTC timestamps and table counts.
3. Import profiles, verified identity links, households, memberships, invitations to disposable staging in dependency order. Preflight orphans, duplicate hashes, invalid roles and households without owners. Do not silently drop incompatible rows.
4. Compare per-table counts, canonical row hashes, membership role distributions, last-owner invariants and sample data. Keep private artifacts outside public repository.
5. Next increments: complete recipe model including people, units, categories, tags, ingredients, steps, notes, favorites, stories, media metadata, version snapshots and provenance; then kitchen, commerce, Akselsmad and remaining schema.
6. Replace PostgreSQL partial SET NULL composite FKs with transactional unlinking and RESTRICT where appropriate; replace deferrable ordering constraints with transactional reordering; rebuild search and RLS behavior. No production cutover until full parity.

## Tests
mysql/tests/identity.sh requires a new empty vk_test database and runs only synthetic fixtures. GitHub Actions MySQL draft checks uses a disposable MySQL service. Checks identity uniqueness/case sensitivity, Unicode, duplicate memberships, orphan foreign keys, invalid invite role/expiry, duplicate token hashes, restricted profile deletion. These are database constraints only, not auth or migration equivalence tests. No CI secrets or Simply credentials are used.
