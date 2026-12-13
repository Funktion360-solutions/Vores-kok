# Vores Kok — Design System 1.0

**Status:** documented implementation baseline / candidate for 0.6.3, not final owner approval. Product version checkpoint 0.6.2.24. Scope: authenticated local Vores Kok 2.0 runtime, sign-in and invitation. Source baseline: `bfc41436284e1ad1c0d4aa9ef62674f1c6bcf546`. GitHub is authoritative; this section supersedes earlier conflicting design notes below. Legacy web, native iOS/iPadOS packaging, Shopping Center (0.7.0) and external access are not included.

## 1. Identity and principles

Warm, editorial culinary experience: Mad, minder og mennesker. Retain sage, cream and terracotta, restrained editorial typography, visible source and meaningful information. Avoid a conventional permanent sidebar and notification center. Management Center is a separate compact administrative workspace, not a second consumer shell. Keep existing functionality, use real authorized data and distinguish unavailable information from zero. Never use an invented portrait or recipe photograph.

Logo candidate: pot and steam, fixed sage tile and cream artwork. Primary lockup is SVG mark + live serif Vores Kok wordmark + optional DIT GASTRONOMISKE HJEM tagline. Icon-only variant is the rounded mark. Do not distort, recolor outside palette or add effects. Clear space at least 1/8 icon width; suggested minimum 24px, interactive header target at least 44px. Same fixed tile in dark mode; live text follows theme. Monochrome variant for light backgrounds. The 1024 square SVG is a native-icon source, not a delivered native app asset. See [brand assets](brand/README.md). Final logo selection and browser acceptance remain pending.

## 2. Foundations and tokens

Source: `packages/ui/src/tokens.ts` → generated `packages/ui/tokens.css`; semantic local aliases and component styles in `mysql/runtime/ui/kitchen.css`. Do not hand-edit generated tokens or create competing palettes. The light/dark values below are from tokens.css at the source baseline.

| Token | Light | Dark | Purpose |
| --- | --- | --- | --- |
| cream | #FAF6EF | #1C1714 | page |
| paper | #FFFDF9 | #241E1A | surface |
| sand | #F2EADF | #2E2621 | secondary surface |
| line | #E6DACB | #3D332C | separation |
| ink | #2A211C | #F4ECE3 | primary text |
| ink-soft | #62554B | #D2C4B6 | secondary text |
| ink-muted | #7A6C60 | #B2A393 | tertiary text |
| terracotta | #A84B24 | #E08A62 | accent/focus |
| terracotta-dark | #8C3D1C | #F0A37F | stronger accent |
| terracotta-soft | #F6E4DA | #3A2419 | accent surface |
| sage | #56663F | #A9BC8C | action/active |
| sage-soft | #E7ECDD | #2A3122 | selected surface |
| honey | #B7811F | #E3B55A | secondary accent |
| honey-soft | #F8EDD3 | #3A2F17 | secondary accent surface |
| danger | #B3261E | #F28B82 | error |
| danger-soft | #FBE3E1 | #3E1F1C | error surface |
| white | #FFFFFF | #FFFFFF | fixed white; not theme text |

Use semantic foreground/background pairs; do not assume any arbitrary pair passes contrast. Hero background is #56663F in light and #303C29 in dark, with white hero text. Management has its own scoped #31536A accent. Theme modes system, light and dark; only presentation preference in browser storage, never credentials.

Typography: Georgia / Times New Roman / serif display; system UI / Apple system / sans-serif body (16px local baseline). Use one meaningful page h1, h2 for panels and h3 for subsections. Tabular numerals for quantities/metrics/timers; wrap long strings. The CSS controls responsive heading clamps and line-height. No external fonts.

Spacing: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64px (space-1 through space-8). Component gaps use 8/12/16px; page gutter is clamp(18px,4vw,56px), 14px at ≤520px; card padding clamp(18px,2.4vw,30px), 16px at ≤520px. Management may use its documented compact override. Radius 8/12/18/26/999px. Use shared card and floating shadows; nested cards omit extra shadow. Touch token 48px; existing compact controls target at least 44px. Motion fast 140ms, standard 220ms; use existing easing and reduced-motion behavior.

## 3. Navigation and interaction

Desktop: non-sticky horizontal grouped menu (owner has not finalized sticky behavior). Groups: Overblik; Opskrifter (recipes/books/heritage/media); Planlægning (plan/events); Mit køkken (workspace/pantry/assistant/homey); Indkøb (shopping/offers/economy); Husstand (settings/account). Small-screen bottom navigation uses visible labels and local decorative SVG icons; retain active states, safe areas and keyboard reachability. Local route icon dictionary contains 16 destinations plus more; 24×24 geometry, stroke 1.8, currentColor, rounded caps/joins, decorative aria-hidden. Desktop/menu icons 20px; mobile tabs 24px. Use actual route IDs, not user-supplied SVG.

Search: native dialog; Cmd/Ctrl+K, Escape, explicit submitted query, local function matches and separate authorized recipe results (six previews per source). Preserve focus handling, independent source failures, cancellation and no query history. No whole-product full-text index claimed.

Account shortcuts: 0–6 ordered items from 12 permitted destinations. Add/remove/up/down/reset/explicit save. NULL defaults to plan/shopping/pantry/books; [] is intentionally empty. Account GET/PUT, same-origin writes, session/identity check and conflict reload. Refetch on Overblik/Min konto; when unavailable show defaults and disable saving. No permission grants. Requires pending migration 008 for actual staging use.

## 4. Component library

| Pattern | Runtime reference | Usage and states |
| --- | --- | --- |
| Page heading / hero | .page-head, .editorial-hero | one h1; context, primary action, secondary actions; theme-aware contrast |
| Card / list | .card, .listrow, .grid | bounded readable content; empty/error separate from zero; responsive wrapping |
| Actions | .primary, .secondary, .linkbutton | clear label; explicit destructive confirmations when already required; loading/disabled/focus |
| Form | .form, label, input/select/textarea | visible label, validation, required fields, preserve draft on errors where supported |
| Status | .pill, .warning, .error, .empty, #notice | text plus styling; no color-only meaning; announce meaningful changes |
| Search / menus | .search-dialog, .menu-panel | keyboard, focus return, Escape/menu closure, scroll within viewport |
| Loading | .route-skeleton, aria-busy | decorative skeleton, accessible status, no artificial delay |
| Recipe cards | .library-tile, .editorial-tile | authorized local cover or brand fallback, source, title; list alternative |
| Recipe work area | .recipe-work-area, .recipe-ingredient-row | facts, portions, optional/manual labels, numbered instructions, checkboxes, progress |
| Planning | .plan-calendar, .personal-week-grid | shared seven-day scrollable grid; personal two columns then one, date controls, grouped slots |
| Cooking | .cooking-shell, .cook-stage, .cook-timers | full-screen touch-first, steps/progress/timers; multi-dish timeline; no automatic stock change |
| Collections / heritage | .book-cover, .heritage-person | typographic covers, initials and registered local media; separate personal provider references |
| Utilities | .stock-tile, .offer-tile, .economy-hero | actual quantities/prices/spending, explicit missing data |
| Account | .account-hero, .shortcut-row | identity context, personal settings, account sessions, no central password/MFA edits |
| Administration | .management-view, .management-tabs | compact distinct slate-blue workspace; scoped real metrics and review actions only |

## 5. Responsive and accessibility contract

Current CSS thresholds: ≤900px shell/bottom nav/personal week; ≤850px selected layout and planning areas; ≤750px Cooking Center; ≤600px search and personal metrics; ≤520px narrow shell and inputs; ≤480px cards/editor/detail; ≤380px compact brand. Do not treat all widths as device-specific. QA at 320, 375, 390, 768, 834, 900/901, 1024 and 1440 CSS pixels; cooking portrait and landscape. Horizontal scrolling is intentional inside recipe/category rails and shared weekly calendar, not across the whole viewport. Preserve safe-area insets, 16px narrow inputs, focus, semantic headings, visible labels, status announcements and reduced motion. Forced-colors focus preserved. Verify zoom, keyboard, screen reader and contrast using actual browser output. Targets for review: WCAG 2.2 AA contrast (4.5:1 normal text, 3:1 large text and relevant controls), keyboard operation, logical focus and no trapped focus except intended modal. These are acceptance targets, not certification or evidence of conformance.

## 6. Screen and data boundaries

The authoritative QA inventory is [design acceptance](design-acceptance.md) and its [machine-readable coverage registry](design-coverage.json). Covers all primary routes and distinct account, personal, operator and authentication subviews. Personal Mambeno recipe detail, plan, collections, shopping and cooking require fresh existing authorization/revision checks. Private references never become shared household copies. No new provider images, export or print action; existing shared recipe/plan print retained. Respect owner/admin/member/viewer constraints. Real receipts and household data must never be published in evidence. Use synthetic fixtures or redact private evidence and keep it in approved private storage. Shopping Center is future scope; do not confuse private calculation with its implementation.

## 7. Acceptance and governance

Status terms: implemented = source change; technically tested = observed exact-SHA result; browser accepted = actual device/session evidence; installed = approved deployment reference; owner approved = explicit owner sign-off. Never infer one from another. Static contract checks and the read-only deployment probe (10 assets, 13 anonymous denials) do not validate authenticated visuals. Before 0.6.3 reconcile stacked PRs including governance, verify integrated exact SHA and CI, migration/backup and browser gates. Then 0.7.0 Shopping Center; 0.7.5.0 mandatory whole-product design approval by owner; no 0.8.0 external ingress/domain/HTTPS before that and separate release approval. No native-app delivery claimed.

## Historical implementation notes

The original chronological notes follow unchanged for traceability. Statements about interim glyphs, monogram and session-only shortcuts are historical and superseded by sections 1–3 above.

### Original 0.6.2 draft
Owner decisions: retain sage, cream and terracotta; exclusive editorial culinary identity; no sidebar or notification center; horizontal grouped dropdowns; bottom mobile navigation; serif headings and sans-serif body; automatic/light/dark theme; image-led recipe cards and list alternative; category carousels; global search with Cmd+K; personal shortcuts; full-screen Cooking Center; distinct Management Center. Final approval in 0.7.5.0 before external access.
 
## Initial implementation
Use shared packages/ui tokens and local kitchen.css semantic shell variables. Interim typographic VK monogram, Georgia/system fallback, existing palette, non-sticky desktop header (owner undecided), fixed mobile navigation below 900px. No external fonts or images loaded. Theme preference stores only system/light/dark on this browser, no credentials. Dropdowns use native details/summary and keyboard focus; actual accessibility and mobile browser testing pending.
 
## Screen inventory
Overblik; Opskrifter (saved, personal catalog, detail, editor, collections, recommendations); Madplan and planner; Cooking Center and recipe cooking; Arrangementer; Indkøb and Tilbud; Køkkenlager; Kogebøger; Madarv; Mediebibliotek; Madøkonomi; Køkkenassistent; Homey; Husstand; Min konto; Management Center; sign-in and join. Review loading, empty, denied, error and editing states for each. 
Next: editorial home, search, recipe image/card/list behavior with authorized media only, distinct management layout, shortcuts, remaining screen polish. No visual acceptance claimed until rendered and reviewed.

## Editorial home, 0.6.2.5
Branded hero, local date/household, today's plan, horizontal saved-recipe rail, personal authorized rule-based quick suggestions and kitchen tools. Independent household read failures show unavailable rather than fabricated counts. No external images; decorative monograms explicitly represent recipes, not actual dish photography. Personal suggestions are bounded to one fresh authorized page and workspace, default four servings, never sent to household APIs. Actual browser verification pending.

## Global search, 0.6.2.6
Native modal dialog with focus handling, Cmd/Ctrl+K, Escape, local function matches and explicit submitted recipe search against existing household and personal catalog endpoints. Six previews per source, independent errors, no saved query/history, abort on input/navigation/logout and reject stale responses. No full-text index of all household entities yet. Browser keyboard and mobile verification pending.

## Recipe library, 0.6.2.7
Shared editorial tiles for saved and personal catalog results, card/list switch stored only as a browser presentation preference, explicit source and saved favorite labels; existing independent pagination and filters retained. Decorative plates pending authorized recipe imagery. No actual provider image retrieval or data writes. Browser verification pending.

## Recipe categories and local covers
Source-specific horizontal category tiles use the existing validated category filters. Saved recipe tiles lazily request existing authenticated local media only when visible; cover images use the existing protected file route. No external Mambeno image retrieval, no import or new storage. Decorative fallback retained when no local photo is available. Browser verification pending.

## Weekly household plan, 0.6.2.8
Seven day columns, four meal slots, today indicator, weekly coverage summary, recipe and cooking links, quick add focusing the existing manual meal form with chosen date and slot, horizontal mobile scrolling, print-only calendar styling, separate personal Mambeno plan link. Existing write permissions and shopping preview retained; no new shared move/copy API or image fetch. Actual browser and print checks pending.

## Cooking Center, 0.6.2.9
Dedicated full-screen work surface with branded header, explicit step marker, progress panel and ingredient progress, larger controls and timer cards. Multi-dish workspace gets culinary summary and timeline styling. Existing timers, portion scaling, wake lock, keyboard navigation, private catalog reauthorization and Homey behavior retained. No new hardware integration or persistence. Actual tablet/browser checks pending.

## Cookbook and heritage design, 0.6.2.10
Private saved cookbook shelf with typographic covers, separate favorites view, recipe cards and existing collection creation. Separate personal Mambeno collections remain authorization-bound. Family heritage uses registered people, initials (not invented portraits), existing biographies and private media navigation. No new sharing or database changes. Browser verification pending.

## Kitchen utilities, 0.6.2.11 (first increment)
Pantry searchable location cards and date filters for loaded rows, registered offer cards, and local assistant composer with prompt shortcuts. Existing authorized endpoints and write boundaries retained; no live prices, external AI or food safety inference. Browser validation pending.

## Economy and SmartScan
Monthly known spending hero, coverage indicators, store comparison using native progress elements, separate on-demand receipt detail and a three-phase receipt workflow header. Existing OCR, reconciliation and explicit approval unchanged. No invented budget or bank data. Pantry renderer syntax corrected by extracting intermediate tiles and panels.

## Media and events
Private media gallery with type and text filtering over loaded metadata, protected existing previews and file links, no filtering of editable recipe-specific forms. Event discovery separates upcoming and past by local date with calendar-style tiles. Existing editor, archive and cooking actions unchanged. Browser acceptance pending.

## Homey, household and account
Homey connection card with manual signal tiles and configured/unavailable presentation; no automatic device control. Household member cards with initials and role badges; existing invitation and simulator constraints unchanged. Personal account hero with existing display name and fixed household/cookbook shortcuts. No new identity fields, persistent shortcut settings or permissions. Browser acceptance pending.

## Management Center, 0.6.2.13
Distinct administrative workspace with slate-blue banner, compact sans-serif headings, dedicated four-area navigation and scoped real membership metrics. No invented user, household, telemetry or server dashboard. Local registry does not establish personal catalog operational status. Existing review forms, confirmations and authorization preserved. Browser acceptance pending.

## Responsive shell, 0.6.2.14
Five mobile tabs now include decorative glyphs and visible text, larger targets, active states and safe-area padding. Small-screen header wraps, search dialog scrolls, text inputs use 16px on narrow screens, cooking has separate bottom padding. Navigation closes menus and a delayed dialog close cannot reset a newly opened search. Device acceptance still pending; glyphs are interim, not a finished icon system.

## Motion and interaction feedback, 0.6.2.15
Shared 140/220 ms motion tokens; subtle route entrance, menu/dialog entrance, fine-pointer card hover, button press and notice feedback. Initial route loading has an accessible status and decorative skeletons; aria-busy clears on success/error/early return. Reduced motion disables new animations, print avoids animation. No artificial loading delays or changes to API authorization. Browser verification pending.

## Culinary finish and CSS audit, 0.6.2.16 (first pass)
Runtime CSS adds semantic spacing, surface shadow, focus and warning tokens over the generated shared palette; consistent card rhythm, controls, typography, navigation, editorial surfaces, recipe cards, planning, utilities, cooking, modal and admin refinements. Remove obsolete sidebar styles and duplicated motion rule; route entrance no longer retains a transformed ancestor after completion. Preserve responsive and dark palette, reduced motion and forced-colors focus. Static custom-property reference and brace checks passed; these are not visual or full CSS parser tests. No external fonts or images. Remaining browser-based audit and personal views/identity outstanding.

## 0.6.2.17 · Personlig madplan

Den private ugeplan viser måltider klar til madlavning, semantiske datoer, tydelig dagsmarkering og to kolonner på brede skærme. Eksisterende opskriftsadgang, ændring, kopiering, fjernelse og privat indkøbsberegning genbruges. Ingen API-, data- eller installationsændring. Lokal JS-syntaks er kontrolleret. GitHub CI, browser- og stagingaccept dokumenteres på arbejds-PR'en. Næste arbejde er opskriftsdetaljen og browsertest af ugeplanen.

## Navigation icon standard — 0.6.2

Use original local outline SVG, 24 × 24 viewBox, 1.8 unit stroke, rounded caps/joins, inherited currentColor, no fill. Render at 20 px in desktop/drop-down navigation and 24 px in the mobile tab bar. Icons are decorative (aria-hidden, not focusable); preserve visible text and aria-current on destination buttons. Never encode status by icon or color alone. Geometry is selected from a closed route dictionary using DOM SVG APIs; no remote assets or arbitrary markup. Verify compact widths, dark theme, keyboard focus and actual iPad/iPhone/desktop rendering before final design acceptance. The Vores Kok logo is a separate pending owner design decision.

## Personal shortcuts — 0.6.2.18

Dashboard cards use the existing editorial-tool pattern, navigation SVG icon, visible heading and descriptive status. Min konto offers an accessible ordered editor, up/down buttons (no drag requirement), add/remove, explicit save, reset and an empty state; visible focus retained after reordering. Limit six from 12 public-to-authenticated-app navigation destinations; permissions remain server-side. Explicitly label the session-only lifetime and avoid localStorage/account data. Browser, keyboard, mobile and contrast acceptance pending. Durable account settings are not implemented.

## Personal Mambeno detail — 0.6.2.19

Editorial source-labelled header with original portions and three separate timing facts; unknown values are displayed as unknown, not zero. Reuse shared responsive recipe work area, checkboxes and transient ingredient count; preserve optional/fixed/manual quantities and original content. Number instructions in an ordered list and show registered timer hints without creating timers until Cooking Center. Use existing authorization, personal references and revision checks; invalid portion input prevents cooking or planning. No external imagery or export feature. Browser acceptance and contrast/device review pending.

## Personal week finish — 0.6.2.20

Use four responsive metric cards, Monday–Sunday date navigation, semantic day headings, slot groups and explicit unavailable-reference warning. Shopping progress is transient and resets when recalculated; display excluded optional rows, incomplete/manual quantities and empty lists. Keep private plan separate from shared plan, no new export or print action. Browser keyboard, mobile, contrast and access-denial review pending.

## Account shortcuts — 0.6.2.21

Supersedes session-only persistence. Save explicitly to the account, indicate loading/save failure and disable editing when preferences cannot be loaded. On another-device conflict reload saved settings rather than overwrite silently. Default and intentionally empty states remain distinct. No browser storage or identity changes; confirm on two authenticated devices before acceptance.

## Visual identity candidate — 0.6.2.22

Design direction: warm editorial culinary identity, not a corporate change to Funktion360. Adapt the existing pot-and-steam motif; use fixed brand sage #56663F and cream #FAF6EF inside the mark on both themes. Terracotta #A84B24 remains the accent, ink #2A211C the light-theme text. Existing theme-aware tokens are authoritative for UI colors; do not override dark text contrast with fixed light-theme ink. Georgia/serif display and system sans body retained. Primary lockup is the mark plus live Vores Kok wordmark and existing tagline; icon-only variant is the rounded mark. Clear space at least 1/8 icon width; suggested minimum 24 px for mark and 44 px for interactive header target. Assets: `mysql/runtime/ui/brand-mark.svg`, `docs/v2/brand/app-icon.svg` (1024 source, square opaque background for future OS masking), `docs/v2/brand/mark-monochrome.svg` (dark ink on light). Do not stretch, add shadows, recolor outside palette or use the mark as a recipe photo. On dark themes use same fixed high-contrast tile and theme-aware text. Native raster export, platform packaging, trademark review if needed and owner acceptance remain pending. No final logo approval claimed.

## CSS consolidation — 0.6.2.23

Use shared palette from packages/ui/tokens.css and runtime semantic variables; component spacing uses --vk-space-2/3/4 (8/12/16px), not page gutter. Keep existing breakpoint contracts (900px shell, 850px selected work areas, 600/520/480/380px narrower contexts). Shared focus uses --vk-focus; preserve reduced motion and forced-colors. SVG mark has zero padding and no obsolete text monogram rules. Do not remove intentional cascade overrides without checking computed styles across both themes and viewport sizes. CSS contract tests are static; authenticated browser and owner acceptance remain pending.

## 0.6.3.1 menu polish

Top-level navigation styling is limited to direct children; dropdown rows use their own consistent active state, spacing and 44px targets. Disclosure panels are explicitly hidden while closed, visible and bounded while open; only one header disclosure open at once (including profile); Escape restores summary focus; outside click, navigation and breakpoint change close panels. Open with opacity-only fade, close immediately using native details semantics, no press-scale on header nav links. Reduced motion disables animation. Owner visual retest pending.
