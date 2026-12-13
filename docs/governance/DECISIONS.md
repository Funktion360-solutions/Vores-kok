# Vores Kok — Product decision register

Authoritative for this product's approved decisions; reconcile with `ROADMAP.md`, `AGENTS.md` and prior chronological history. Active development branch: `v2/f1-baseline`.

| ID | Date | Decision | Status | Evidence / owner |
| --- | --- | --- | --- | --- |
| VK-001 | 2026-12-13 | Permanently retire AkselsMad integration while retaining historical saved recipes, provenance and user data. | Approved; implementation/acceptance in progress | Owner instruction; ROADMAP.md 0.6.0 |
| VK-002 | 2026-12-13 | Comprehensive culinary UI/CSS redesign during 0.6.0 without removing existing functionality. | Approved; implementation in progress | Owner instruction; ROADMAP.md 0.6.0 |
| VK-003 | 2026-12-13 | Build Shopping Center in 0.7.0 after 0.6.0. | Approved; planned | ROADMAP.md |
| VK-004 | 2026-12-13 | Require owner-led complete design/usability sign-off in 0.7.5.0 before any 0.8.0 external access work. | Approved; mandatory gate | AGENTS.md; ROADMAP.md |
| VK-005 | 2026-12-13 | Map existing seven living repository documents into shared Funktion360 Governance conventions, without replacing chronology or creating competing status documents. | Implemented in candidate; parent contract CI passed; integrated CI pending | Governance docs/STANDARDS.md; product AGENTS.md |

Changes affecting shared identity, API, status, administration or infrastructure require a separate cross-product ADR in the private governance repository and linked review. No such cross-system architecture change is made by this documentation integration.

## Implementation decision (not a new owner approval)

VK-006 (2026-12-13): preserve both feature and governance commit histories in a single release candidate targeting `v2/f1-baseline`. Resolve append-only documentation conflicts without discarding history; review one integrated PR before branch promotion. No production authorization or new cross-system dependency. Evidence: merge `8813c0db717f7d23901e708fd11a8412ed8374af`; latest handover records the remaining gates.

VK-007 (2026-12-13): owner authorized one private 0.6.3 installation without local real-data restore rehearsal; limited exception VK-EX-063-01 consumed by operator-reported successful install. Existing provider-managed account used with local approval, no grant changes. Exact SHA and compensating evidence in HANDOVER.md. No precedent, public release approval or waiver of future recovery testing.

VK-008 (2026-12-13): implementation correction in response to owner menu styling feedback: preserve horizontal desktop and bottom mobile native disclosure navigation, isolate dropdown styles and coordinate one open menu. No new product-direction approval, schema or shared-system change. Owner retest pending.
