# Vores Kok — design manual (draft 0.6.2)
Owner decisions: retain sage, cream and terracotta; exclusive editorial culinary identity; no sidebar or notification center; horizontal grouped dropdowns; bottom mobile navigation; serif headings and sans-serif body; automatic/light/dark theme; image-led recipe cards and list alternative; category carousels; global search with Cmd+K; personal shortcuts; full-screen Cooking Center; distinct Management Center. Final approval in 0.7.5.0 before external access.
 
## Initial implementation
Use shared packages/ui tokens and local kitchen.css semantic shell variables. Interim typographic VK monogram, Georgia/system fallback, existing palette, non-sticky desktop header (owner undecided), fixed mobile navigation below 900px. No external fonts or images loaded. Theme preference stores only system/light/dark on this browser, no credentials. Dropdowns use native details/summary and keyboard focus; actual accessibility and mobile browser testing pending.
 
## Screen inventory
Overblik; Opskrifter (saved, personal catalog, detail, editor, collections, recommendations); Madplan and planner; Cooking Center and recipe cooking; Arrangementer; Indkøb and Tilbud; Køkkenlager; Kogebøger; Madarv; Mediebibliotek; Madøkonomi; Køkkenassistent; Homey; Husstand; Min konto; Management Center; sign-in and join. Review loading, empty, denied, error and editing states for each. 
Next: editorial home, search, recipe image/card/list behavior with authorized media only, distinct management layout, shortcuts, remaining screen polish. No visual acceptance claimed until rendered and reviewed.
