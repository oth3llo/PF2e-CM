# Hinweise für Arbeit an diesem Repository

- Fachliche Grundlage: `docs/PF2e_Character_Manager_PRD_v0.2.md`, Testplan `docs/PF2e_Character_Manager_MVP_und_Testplan_v0.1.md`. Stand und nächste Schritte: `docs/ENTWICKLUNGSSTAND.md`. Nach jeder Änderung am Umfang dort nachtragen.
- `scripts/core/` darf keine Foundry-Globals (`game`, `foundry`, `ui`, `Hooks`, `CONST`) verwenden. Neue Regeln dort umsetzen und mit `node:test` testen; Testnamen beginnen mit der ID aus Testplan oder PRD.
- Kein Code schreibt auf Actors, bevor POC-TXN abgeschlossen ist. Freigaben nur in Welteinstellungen, nie in Actor-Flags (ADR-001).
- HTML nur über `html`-Template aus `scripts/core/html.js` erzeugen, damit Namen escaped werden.
- Neue Textschlüssel in `lang/de.json` und `lang/en.json` anlegen; `tests/i18n.test.js` prüft das.
- Neue Paketordner in `PACKAGE_DIRS` (`tools/build_release.py`) und `$managedFolders` (`tools/Publish-PF2eCM.ps1`) eintragen.
- Zielplattform: Foundry v14 (ab 14.371) mit PF2e 8.7.2. Keine Rücksicht auf v13-APIs nehmen.
- `npm test` vor jedem Commit.
