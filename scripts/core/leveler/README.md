# Übernommene Logik aus PF2e Leveler

Herkunft: https://github.com/roileaf/pf2e-leveler, Version 3.13.5, Commit `bfa467d` (14.12.2026).
Lizenz: MIT, siehe `LICENSE` in diesem Ordner. Copyright (c) 2026 Roi Horowitz.

Entscheidung (Jules, 15.12.2026): Die Kernlogik von Leveler wird übernommen und in diesem Modul selbst gepflegt. Leveler selbst wird in Foundry weder installiert noch vorausgesetzt.

## Umfang (Paket L1)

`classes/`, `data/`, `prerequisites/`, `system-support/` und was sie importieren (`constants.js`, `utils/pf2e-api.js`, `utils/i18n.js`, `utils/skill-slugs.js`, `utils/flexible-spellcasting.js`). Die Dateien sind unverändert, mit folgenden Ausnahmen:

| Datei | Änderung |
|---|---|
| `context.js` | neu. Ersetzt direkte Zugriffe auf Foundry-Globals (CLAUDE.md: `scripts/core/` ohne `game`, `CONFIG` usw.) |
| `system-support/profiles.js`, `utils/skill-slugs.js` | `globalThis` durch `runtimeRoot()` ersetzt |
| `utils/i18n.js`, `prerequisites/parsers.js` | `game.i18n` über `runtimeRoot()`; ohne Foundry wird der Schlüssel zurückgegeben |
| `utils/pf2e-api.js` | Levelers eigene Welteinstellungen (`enableDualClassSupport`, `ancestralParagon`) über `moduleSetting()` statt `game.settings` |
| `utils/flexible-spellcasting.js` | `ensureFlexibleRank10Entry` entfernt, weil sie Items auf dem Actor anlegt. Dieses Modul schreibt nur über `scripts/foundry/commit.js` (POC-TXN, ADR-001) |

Textschlüssel `PF2E_LEVELER.*`, die der übernommene Code nutzt, stehen mit Levelers Übersetzungen in `lang/de.json` und `lang/en.json`; `tests/i18n.test.js` prüft sie mit.

Der Foundry-Adapter setzt beim Start `setRuntimeRoot(globalThis)` (`scripts/main.js`).

## Umfang (Paket L2)

`feats/` (Talentfilter, Talent-Cache, Archetyp-Sperren, Kinetiker-Elemente, standardisierte Abstammungstalente), `compendiums/` (Kompendium-Katalog, Index-Einträge) und ihre Abhängigkeiten `access/player-content.js`, `utils/ancestry-feat-traits.js`, `utils/logger.js`.

Kompendium-Zugriffe (`game.packs`, `fromUuid`, `game.items`, `localStorage`) laufen wie in L1 über `runtimeRoot()`. Ein eigener Adapter je Zugriff wäre sauberer getrennt, hätte aber jede Funktion umgebaut; die Injektion hält die Dateien nah am Original.

| Datei | Änderung |
|---|---|
| alle Dateien aus L2 mit Foundry-Bezug | `game`, `globalThis`, `fromUuid`, `ui.notifications` über `runtimeRoot()` |
| `access/player-content.js`, `compendiums/catalog.js`, `feats/feat-cache.js` | Levelers Welteinstellungen (Kompendien, Seltenheit, Spielerzugriff) über `moduleSetting()`; Standardwerte wie Leveler 3.13.5 in `context.js` |
| `compendiums/catalog.js` | Migration der alten Kompendium-Einstellung schreibt über `updateModuleSettings()` statt `game.settings.set` |
| `feats/feat-cache.js` | `setCachedFeatsForTests` neu, ersetzt in den Tests Jests Modul-Mock |
| `utils/logger.js` | Meldungen über `runtimeRoot().ui?.notifications?.[type]?.()`: ohne Foundry-Oberfläche passiert nichts, das Original warf |

`context.js` hat dafür `setModuleSettingsStore()`: Registriert dieses Modul später eigene Einstellungen für Kompendien oder Spielerzugriff, liest und schreibt die Logik darüber.

## Umfang (Paket L3)

`plan/` (Planmodell, Planspeicher, Planprüfung, Bauzustand, Talent-Gewährungen, Zauberbuch-Talente) und ihre Abhängigkeiten `utils/feat-aliases.js`, `feat-skill-rules.js`, `predicate.js`, `sf2e-spellcasting.js`, `signature-spells.js`, `skill-retrains.js`, `spellcasting-support.js`.

| Datei | Änderung |
|---|---|
| `plan/build-state.js` | `globalThis.fromUuidSync` über `runtimeRoot()`; `foundry.utils.getProperty` durch eine lokale Punktpfad-Funktion ersetzt |
| `plan/feat-grants.js` | `fromUuid` über `runtimeRoot()`; ohne Foundry liefert die Auflösung `null` statt zu werfen |
| `plan/plan-validator.js` | Einstellung `enforceSubclassDedicationRequirement` über `moduleSetting()` (Standard `false` wie Leveler); Option `deferSpells`: fehlende Zauberwahlen kommen als `deferredSpells` zurück statt als Fehler (Zauber am Rechner, 0.2.3); `validateSpells` zählt über die neue, exportierte `getSpellSelectionNeeds` (offene Zauberwahlen als Daten, gleiche Regeln und Meldungen, Paket Z1) |
| `plan/plan-store.js` | `savePlan` und `clearPlan` entfernt (schrieben Actor-Flags); `getPlan` liest null-sicher |
| `utils/spellcasting-support.js` | `ensureActorHasSpellbook` entfernt (legte ein Item am Actor an) |
| `prerequisites/prerequisite-checker.js` | `checkPrerequisites` gibt zusätzlich `evaluated` zurück (`null` = nicht prüfbar); `met` unverändert |

Die Brücke zu diesem Modul liegt außerhalb dieses Ordners in `scripts/core/plan-leveler.js`: Die Entscheidungen jeder geplanten Stufe sind Levelers Stufendaten, Levelers Prüfung bewertet sie, und `scripts/core/plan.js` erzwingt darüber die Reihenfolge (PLAN-001, keine Lücken). Voraussetzungen behandelt sie wie Levelers Talentauswahl (Entscheidung Jules, 15.12.2026): `featPrerequisites` sagt der Talentauswahl, ob die Voraussetzungen eines Talents es wählbar machen (unerfüllt: nein; nicht prüfbar: ja, mit Markierung). Levelers übrige Sperren (Archetyp-Sperren, offene Widmung, schon genommen, eigener Build-State für Zusatz-Archetypen) baut erst die Talentauswahl in L4 ein. Anders als Leveler gilt eine Oder-Voraussetzung, deren einer Zweig sicher erfüllt ist, als erfüllt, auch wenn ein anderer Zweig nicht prüfbar ist. Levelers Warnungen auf Stufenebene (z. B. eine spätere Änderung macht ein gewähltes Talent ungültig, Rang über dem Maximum) blockieren die Stufe. Nicht prüfbare Voraussetzungen blockieren nicht, sondern erscheinen in `review` als „bitte prüfen“ für die Freigabe durch den GM. Ohne Actor wird keine Stufe gültig. Dafür liefert `checkPrerequisites` zusätzlich `evaluated` (dreiwertig). Wo Pläne gespeichert werden, entscheidet ein späteres Paket.

## Tests

`tests/leveler/` enthält die zugehörigen Leveler-Tests, umgestellt von Jest auf `node:test` über `tests/leveler/_harness.js` (Jest-ähnliches `expect`). Die Testnamen sind die Originalnamen aus Leveler und beginnen deshalb nicht mit einer ID aus Testplan oder PRD. Angepasst: Importpfade und `global` zu `globalThis` in allen Dateien; inhaltlich `utils-pf2e-api.test.js` (Einstellung über `setModuleSettings`), `flexible-spellcasting.test.js` (Test der entfernten Schreibfunktion entfällt) und `feats-feat-filter.test.js` (`jest.mock` durch `setCachedFeatsForTests` ersetzt). Das Harness liest Levelers Einstellungen in Tests aus dem Namensraum `pf2e-leveler` (`setModuleSettingsStore`). Nicht gesetzte Einstellungen haben dabei Levelers echte Standardwerte, nicht `false` wie in Levelers `tests/setup.js` (betrifft `playerAllowUncommon`, `playerAllowCustomFeats`). Der Migrationstest in `compendiums-catalog.test.js` prüft deshalb den Weg mit Store; ohne Store schreibt die Migration nur in den Speicher.

L3: `plan-*.test.js`, `utils-predicate`, `utils-signature-spells`, `utils-archetype-spellcasting`. `plan-plan-store.test.js` ohne die Tests der entfernten Schreibfunktionen, dafür zwei für `importPlan`/`exportPlan`. In `plan-plan-validator.test.js` wird die Einstellung über das Harness gesetzt statt `game.settings.get` zu ersetzen; ein Test entfällt, weil er mit `jest.spyOn` einen Modul-Export ersetzt, was ES-Module unter `node:test` nicht erlauben. `utils/spellcasting-support.test.js` und `plan/impossible-magic-features.test.js` entfallen (entfernte Schreibfunktion bzw. Levelers Oberfläche).

Teilweise übernommen: `feats-feat-cache-index.test.js` (3 von 6 Tests) und `access-player-content.test.js` (1 von 3). Die übrigen prüfen Levelers Oberfläche (`FeatPicker`, Wizard-Loader), die nicht übernommen wird; `resolveFeatDocument` hat deshalb noch keinen eigenen Test. `tests/leveler/no-globals.test.js` stellt sicher, dass `scripts/core` keine Foundry-Globals direkt anspricht, weil das Harness ein globales `game` setzt.

## Pflege

Änderungen von Leveler werden nicht automatisch übernommen. Bei Bedarf gezielt nachziehen und hier mit Commit vermerken.
