# Hinweise für Arbeit an diesem Repository

Stand 21.12.2026: Das Repository liefert jetzt das Modul `pf2e-mobile-player` (Variante aus ChatGPT-Entwicklung, v0.7.2.1). Das bisherige Modul `pf2e-cm` (0.3.11) liegt unverändert in `archive/pf2e-cm-v0.3.11/` (inklusive `docs/`, PRD, Testplan, ältere CLAUDE.md-Regeln unten) und wird nicht gebaut.

- Aktueller Code: `src/`, `styles/`, `lang/` (Ordner ohne Versionsnummer, damit parallele PRs nicht kollidieren; die Version steckt nur in `module.json` und im Release-Build, der Einstiegsdatei, Stylesheets und Sprachdateien mit `-X.Y.Z` im Namen ausliefert), Tests in `tests/` (`npm test`, `node:test`, `*.test.mjs`). Übergabedokumente: `README.md`, `CHANGELOG.md`, `TESTPLAN.md`, `PLANNER-ARCHITECTURE.md`, `ADVANCEMENT.md`.
- Gestaltung: `DESIGN-SYSTEM.md` ist verbindlich (Tokens nur in `styles/tokens.css`, neue Gestaltung in `rpg.css`, keine Hex-Werte in Komponenten-CSS).
- Release: `tools/build_release.py vX.Y.Z[.W]` (Workflow release.yml). Neue Paketordner in `PACKAGE_DIRS` und in `$managedFolders` (`tools/Publish-PF2eCM.ps1`) eintragen. Manifest-URL bleibt `.../PF2e-CM/releases/latest/download/module.json`.
- Zielplattform: Foundry v14 (ab 14.371) mit PF2e 8.7.2.
- Die Browser-Tests (`tests/*_browser_test.py`) laufen nicht in CI; `npm test` vor jedem Commit.
- Modell-Agenten in `.claude/agents/` (`sucher`, `umsetzer`, `reviewer`) gelten weiter, sofern die Projektanweisungen sie erlauben.

Die Regeln für das archivierte Modul (ADR-001, `scripts/core/` ohne Foundry-Globals usw.) gelten für den neuen Code nicht automatisch.
