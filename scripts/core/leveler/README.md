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

## Tests

`tests/leveler/` enthält die zugehörigen Leveler-Tests, umgestellt von Jest auf `node:test` über `tests/leveler/_harness.js` (Jest-ähnliches `expect`). Die Testnamen sind die Originalnamen aus Leveler und beginnen deshalb nicht mit einer ID aus Testplan oder PRD. Angepasst: Importpfade und `global` zu `globalThis` in allen Dateien; inhaltlich `utils-pf2e-api.test.js` (Einstellung über `setModuleSettings`) und `flexible-spellcasting.test.js` (Test der entfernten Schreibfunktion entfällt). `tests/leveler/no-globals.test.js` stellt sicher, dass `scripts/core` keine Foundry-Globals direkt anspricht, weil das Harness ein globales `game` setzt.

## Pflege

Änderungen von Leveler werden nicht automatisch übernommen. Bei Bedarf gezielt nachziehen und hier mit Commit vermerken.
