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

## Tests

`tests/leveler/` enthält die zugehörigen Leveler-Tests, umgestellt von Jest auf `node:test` über `tests/leveler/_harness.js` (Jest-ähnliches `expect`). Die Testnamen sind die Originalnamen aus Leveler und beginnen deshalb nicht mit einer ID aus Testplan oder PRD. Angepasst: Importpfade und `global` zu `globalThis` in allen Dateien; inhaltlich `utils-pf2e-api.test.js` (Einstellung über `setModuleSettings`), `flexible-spellcasting.test.js` (Test der entfernten Schreibfunktion entfällt) und `feats-feat-filter.test.js` (`jest.mock` durch `setCachedFeatsForTests` ersetzt). Das Harness liest Levelers Einstellungen in Tests aus dem Namensraum `pf2e-leveler` (`setModuleSettingsStore`). Nicht gesetzte Einstellungen haben dabei Levelers echte Standardwerte, nicht `false` wie in Levelers `tests/setup.js` (betrifft `playerAllowUncommon`, `playerAllowCustomFeats`). Der Migrationstest in `compendiums-catalog.test.js` prüft deshalb den Weg mit Store; ohne Store schreibt die Migration nur in den Speicher.

Teilweise übernommen: `feats-feat-cache-index.test.js` (3 von 6 Tests) und `access-player-content.test.js` (1 von 3). Die übrigen prüfen Levelers Oberfläche (`FeatPicker`, Wizard-Loader), die nicht übernommen wird; `resolveFeatDocument` hat deshalb noch keinen eigenen Test. `tests/leveler/no-globals.test.js` stellt sicher, dass `scripts/core` keine Foundry-Globals direkt anspricht, weil das Harness ein globales `game` setzt.

## Pflege

Änderungen von Leveler werden nicht automatisch übernommen. Bei Bedarf gezielt nachziehen und hier mit Commit vermerken.
