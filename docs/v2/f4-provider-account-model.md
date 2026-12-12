# Personal Mambeno connection — 0.4.4 D design decision

Status: approved product direction; technical contract and permission scope unresolved; not implemented. 2026-12-12.

## Current vs intended
Current private companion installation has one SQLite catalog and locally generated standard/master API keys. Authentication verifies local key hash, active state and expiry; upstream HTTP factory configures a base URL, user agent and timeout, not an individual Mambeno account. Upstream recipe service uses public WordPress GET requests with installation-wide settings. No verified membership introspection, delegated provider login or per-account catalog separation is implemented. Sources: companion main 88bcc412, README.md, LICENSE.txt, api/services/Authentication/ApiKeyAuthenticationHandler.cs, api/services/Mambeno/MambenoHttpClientFactory.cs, MambenoConfigurationProvider.cs, MambenoService.Recipes.cs. No actual provider requests were made for this review.

## Target
- Funktion360 ID remains the app identity; authenticated actor is the only owner of personal provider connections. Household membership is a separate authorization layer.
- Preferred: provider-supported delegated login or official account-scoped API token with verified entitlement and allowed operations. Never collect provider passwords or emulate unsupported login.
- Alternative: individually operated, authorized self-hosted API with its own catalog and key. The key authenticates the local installation only, not membership; require separate evidence and an approved connection method. Do not expose the operator's existing instance as a catalog service for other users. Do not accept arbitrary server URLs without SSRF/network boundary design and testing.
- Proposed logical model: provider_connection(id, actor_id, provider, mode, issuer_or_installation_id, provider_subject_reference, credential_reference, verification_state, verified_at, expires_at, revoked_at); permissions and retention determined from reviewed scope. No raw secrets in DB/Git/browser/logs. No schema change in this decision.
- Future read routes resolve actor from verified session and authorize each operation against own connection; namespaced recipe keys include installation or provider identity. No cross-user fallback. Caches, logs, backups and references isolated; disconnect/expiry/revocation immediately block access and invalidate cache; delete retained content where required. No recipe bodies in shared household lists, exports or AI requests without permission.
- Keep provider-specific usage optional; other recipe features work without provider connection. Initial personal local pilot precedes any multiuser release.

## Open dependency
Operator reports permission from original maintainer and that provider permission exists. Review the permission's scope privately, not in Git: permitted access method, personal vs service redistribution, whether other individually entitled users can connect, caching/retention, and any commercial usage. Companion license restricts private/noncommercial use and does not license content; separate API keys alone do not resolve this. Public subscription terms do not document a third-party login/token contract. Ask maintainer for the existing approval scope and supported integration details rather than assuming a new permission request is required.

## Acceptance
Separate two-user tests: own connection succeeds only with verified entitlement; other actor/household cannot read it; missing/expired/revoked/invalid entitlement denied; standard key not treated as subscription; no secret leakage; no shared operator key or fallback; provider errors fail closed. Verify real account-scoped access with permitted test content only after contract established. No runtime routes, tests or deployments in this design commit.


## Superseding product decision, 2026-12-12

The owner clarified one central companion API with individual locally issued keys, not separate installations. Central catalog distribution is conditional on scope of permission; existing license restrictions are unchanged. Keep personal Function360 ID identity and manual entitlement review separate from key validity. D.1 standalone register is implemented; see f4-provider-membership.md. No provider login contract or actual issuance is implemented.
