# Vores Kok — browser acceptance register (0.6.3 candidate)

**All checks below are pending.** This is a test specification, not executed results. Scope is the private staging candidate after branch reconciliation. Use synthetic data, least-privilege test identities and only authorized provider content. Never commit private screenshots, tokens, email, receipts or provider content to public GitHub. Reference redacted evidence in approved private storage.

## Screen inventory

| ID | Screen | Required journey | Required states |
| --- | --- | --- | --- |
| home | Overblik | Dashboard, dagens plan, opskriftsrail, genveje | standard, empty, partial error, saved shortcuts |
| recipes | Opskriftsbibliotek | Kort/liste, søgning, kategorier, lokale covers | empty, filter, image failure, denied |
| recipe-detail | Egen opskrift | Detalje, portioner, ingredienser, favoritter, print | ready, invalid portions, no media, denied |
| edit-recipe | Opskriftseditor | Opret/rediger, valider, forlad kladde | validation, dirty draft, role denied |
| personal-catalog | Personligt Mambeno-katalog | Søgning, kategori, side, medlemsadgang | ready, empty, expired, denied |
| personal-detail | Personlig opskrift | Tider, portioner, ingredienser, trin, favorit, plan | unknown time, manual quantity, changed revision, denied |
| personal-collections | Personlige samlinger og forslag | Favoritter, bøger, anbefalinger, referencer | empty, removed reference, denied |
| personal-week | Personlig madplan | Uge, datovalg, rediger/kopiér, privat indkøbsberegning | empty, changed, manual, optional, denied |
| catalog-demo | Syntetisk testkatalog | Testopskrift og testplan adskilt fra provider | fixture, empty, denied |
| workspace | Cooking Center / flere retter | Menu, tidslinje, flere retter, tilbage | empty, timer, completion, denied |
| cook | Egen madlavning | Trin, afkrydsning, timer, portioner, wake lock | ready, completion, no steps, denied |
| personal-cook | Personlig madlavning | Frisk adgang, revision, tilbagekontekst | ready, revoked, changed, denied |
| catalog-cook | Syntetisk testmadlavning | Testdata, trin, timer | fixture, completion, denied |
| events | Arrangementer | Kommende/tidligere, detaljer, menu, editor | empty, validation, role denied |
| plan | Fælles madplan | Uge, slots, quick add, print | empty, mobile rail, role denied |
| planner | Madplanforslag | Forslag, eksisterende godkendelsesflow | empty, error, role denied |
| shopping | Indkøb | Lister, detaljer, mængder, afkrydsning | empty, incomplete, role denied |
| offers | Tilbud | Registrerede tilbud, prisvisning | empty, unavailable |
| pantry | Køkkenlager | Lokationer, søgning, dato, mængder | empty, validation, role denied |
| books | Mine kogebøger | Samlinger, favoritter, private links | empty, role denied |
| heritage | Madarv | Personer, historier, lokale medier | empty, missing media, denied |
| media | Mediebibliotek | Filter, beskyttet filvisning | empty, media failure, denied |
| economy | Madøkonomi | Kendt forbrug, butik, dækning | no data, partial, denied |
| smartscan | SmartScan | Kvitteringsflow, OCR, manuel godkendelse | validation, missing data, role denied |
| assistant | Køkkenassistent | Lokale forslag og input | empty, error, denied |
| homey | Homey | Forbindelse, manuelle signaler | unconfigured, error, role denied |
| settings | Husstand | Medlemmer, roller, invitation | empty, validation, role denied |
| account | Min konto | Profil, genveje, sessioner, integration | saved, empty shortcuts, conflict, unavailable, revoked |
| management | Management Center | Interne faner, review, afgrænsede metrics | empty, role denied, unavailable |
| provider-admin | Provideradministration | Medlemskabs- og operatørkontrol | denied, validation, unavailable |
| login | Login / velkomst | Funktion360 ID, retry, brand | anonymous, error, success |
| join | Invitation | Invitation og korrekt identitetsbinding | valid, expired, invalid, wrong identity |
| search | Global søgning | Dialog, keyboard, kildeadskilte resultater | empty, partial error, Escape, cancellation |

## Cross-cutting matrix

| ID | Review | Acceptance evidence |
| --- | --- | --- |
| QA-01 | Viewports 320/375/390/768/834/900/901/1024/1440 CSS px, tablet landscape | No unintended document-level overflow; navigation, dialogs and actions reachable |
| QA-02 | System/light/dark and forced colors | Computed contrast, focus and meaningful status; no clipped logo |
| QA-03 | Keyboard and screen reader | Logical focus, visible focus, native dialog return, labels, accessible status |
| QA-04 | Reduced motion, zoom, long Danish strings | No motion required; readable and operable without clipping |
| QA-05 | Owner/admin/member/viewer, distinct accounts | Server denies unauthorized operations; no cross-account preference or personal content |
| QA-06 | Two sessions, shortcuts migration 008 | Default vs empty, persisted order, conflict and revoked session; fresh backup and restore evidence |
| QA-07 | Provider membership revocation and changed recipes | Hide unavailable content, block stale cooking/plan, no copying/export |
| QA-08 | Read-only deployment probe | Exact SHA, 10 asset hashes and 13 anonymous denials; healthy database |
| QA-09 | Installation rollback | Verified backup/copy, documented migration, restore rehearsal and rollback without deleting preferences |
| QA-10 | Owner-led final review 0.7.5.0 | Separate post-Shopping Center review, explicit approval before external access |

## Evidence record (one row per actual run)

| Screen / QA ID | Commit SHA | Environment | Browser / version | Viewport / theme / role | Result | Redacted evidence reference | Finding / priority | Retest |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| — | — | — | — | — | Not run | — | — | — |

Severity: blocker = security, data loss or inaccessible critical workflow; high = critical workflow unusable; medium = degraded but usable; low = cosmetic. Resolve blockers and high findings before staging acceptance; other findings explicitly record owner, decision and follow-up. This register does not grant release approval. No external access work before the separate 0.7.5.0 sign-off.

## Private staging installation checkpoint (2026-12-13)

Operator-reported runtime `1ec1d578d080a32785e00ea112fd6af2c8732024`: migration 008 verified; before/after backups and covered data verified; local health OK and deployment probe passed with 13 anonymous denials. This is technical smoke evidence, not authenticated browser evidence. Actual local restore rehearsal waived for this attempt only; QA06 is not fully accepted. All screen/browser checks remain pending until observed; no design sign-off. Start with login, overview, shortcuts persistence, personal recipe/plan and Cooking Center. Do not publish private screenshots.

### Owner finding NAV-01 (open)

Menu styling on open/close reported after 0.6.3 install. Source correction 506c8af6eac7edbc562afbe9c94ca861ade3d265 plus synthetic browser test in apps/web/e2e/local-navigation.spec.ts. Verify exact-head CI, then actual installed Safari and mobile: repeated open/close, switch groups/profile, selected row, Escape/focus, no header displacement or clipping. Do not mark accepted until owner retest. No additional DB migration.
