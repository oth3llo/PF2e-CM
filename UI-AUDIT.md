# UI Audit I / v0.5.1

Scope: existing ten tabs and shared shell, German and English, mobile-first. The 18 user-provided Pathbuilder references remain the functional reference; modern dark fantasy RPG interfaces (BG3) guide visual hierarchy. The audit uses synthetic Foundry fixtures, not a live game world.

## Findings and changes

| Finding | Implemented | Remaining |
|---|---|---|
| Async spell list restores scroll before content exists | Restore after loading, per actor/tab; stable spell slot anchor and pixel offset. Inventory rows also have stable anchors. | Confirm on real iPhone with GM updates and long spell lists. |
| Repeated CSS color values and inconsistent surfaces | Central `styles/tokens.css`; component rules in `styles/design-system.css`; existing CSS references the palette with compatibility fallbacks. | Legacy component CSS still contains some literal colors and sizes; migrate remaining values in later audit. |
| Text-only navigation | Ten consistent, original inline SVG line icons; translated text and accessible pressed state retained. | Evaluate PF2e action glyphs, richer item/ability illustrations, tab discoverability. |
| Weak distinction between casting and posting cards | Gold primary cast button, neutral chat button; blue accent on spell cards; consumed state retains native disabled semantics and labels. | Full semantic action hierarchy for every inventory/character operation and native dialog theming. |
| Small-screen layout and long German labels | Shared wrapping, focus outlines, 44px minimum control height, reduced-motion support. | Measure every touch target, especially resource controls at 320px; screen-reader and contrast audit on actual Foundry. |
| Tablet space underused | Wider bounded content area at 768px; portrait and landscape fixture tests. | Actual adaptive sidebar, multi-column views and tablet-specific selection dialogs are scheduled for 0.10.0. |
| Native dialog styling and desktop escape | Existing native dialog overlay retained. | Exclusive mobile routing, logout, recovery, native dialog theming, and permission separation remain planned; no change in security model. |

## Token policy
Use `--mp-*` tokens in new components: obsidian background, dark steel panel, ivory text, antique gold selection/primary actions, muted crimson damage, pale blue spell accent. System sans for dense body copy; Georgia for headings as a local fallback, no network fonts. Keep existing native item imagery and translations. SVG navigation icons are original simple geometry, 20px, stroke 1.7; do not use emoji icons. No additional runtime dependencies. Primary action color is not the sole indicator; labels and native disabled states remain.

## Test evidence
See `tests/results.txt` for exact runs. Long-list regression: 35 prepared spells, delayed group loading, cast slot index 23, GM refresh; same card offset within 3 CSS pixels at 320x700, 393x671, 768x1024 and 1024x768. Layout audit: all ten tabs on those four viewports in German and English, no horizontal overflow in root/main with the mock content, one active tab, ten navigation icons. The spellbook screenshot and audit contact sheet are actual mock browser captures, not live Foundry screenshots. Empty mock tabs and native third-party dialogs do not provide full real-world coverage. Full accessibility and visual regression baseline remain open.

## Roadmap constraints
0.5.2 bilingual compendium browser (both names searchable; inventory/character view active language, never mutate stored names); 0.6 planner; 0.7 boosts/skills; 0.8 creator; 0.9 advanced rules and companions; 0.9.1 UI audit II; 0.10 adaptive tablets; 0.11 exclusive mobile player mode, native logout, desktop/GM escape; 0.12 stabilization; 0.13 final UI polish/accessibility; 1.0 stable. Exclusive mobile UI is not a permission barrier. No changes to native spellcasting, inventory, combat, or warning filter logic in this release.


## v0.6.0 Ergänzung nach den iPhone-Screenshots

- Defense-Informationshierarchie an Pathbuilder-Referenz IMG_2358 orientiert: RK und TP gemeinsam; Ressourcenbearbeitung aufklappbar, Rettungswürfe und Rüstungskompetenzen unmittelbar sichtbar; Zustände direkt zugänglich. Heldenpunkte nur About.
- Regelbeschreibungen nicht mehr in flachen Klartext transformieren. Bereinigte Struktur und einheitliche Tabellenabstände, Dialogkopf ausserhalb Scrollbereich.
- Kompaktes Layout aller Tabs: 15px Body, 17px Abschnittstitel, 50px Navigation, 8–10px Kartenabstand/Innenabstand, 44px Mindest-Touchhöhe.
- Bildschirmaufnahmen in tests/defense-v060.png, tests/description-v060.png, tests/planner-v060.png. Simulierte Daten, keine echten iOS-/Foundry-Screenshots.
- Offen: vollständige Tablet-Mehrspaltenansicht, weitere Accessibility-Prüfung, native Custom Buffs/Runen, bessere Planvisualisierung und vollständige Voraussetzungsprüfung.
