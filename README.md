# PF2e Character Manager

Mobile Charakterverwaltung für Pathfinder 2e in Foundry VTT v14 mit PF2e 8.7.2 oder neuer.

**Entwicklungsstand 0.1.0:** Login-Routing für Spieler, GM-Einrichtung, GM-Übersicht mit Stufenfreigaben und Erkennung von Stufenänderungen ohne Freigabe. Charaktererstellung, Planungseditor und Übernahme von Level-ups fehlen noch. Details und offene Prüfungen: [`docs/ENTWICKLUNGSSTAND.md`](docs/ENTWICKLUNGSSTAND.md).

Die GM-Freigabe ist eine Bedienführung, keine Sperre: Spieler mit Besitzrecht können ihren Actor weiterhin am Modul vorbei ändern. Das Modul zeigt solche Änderungen dem GM an. Begründung: [`docs/adr/ADR-001-autoritaetsmodell.md`](docs/adr/ADR-001-autoritaetsmodell.md).

## Installation

Nach dem ersten öffentlichen Release in Foundry unter **Setup > Add-on Modules > Install Module > Manifest URL**:

```
https://github.com/oth3llo/PF2e-CM/releases/latest/download/module.json
```

Erst in einer separaten Testwelt installieren.

## Entwicklung

Voraussetzungen: Node.js 20 oder neuer, Python 3.10 oder neuer. Keine npm-Abhängigkeiten.

```sh
npm test                                   # Unit- und Rauchtests
python3 tools/build_release.py v0.1.0      # Paket bauen, Tag muss zur Version in module.json passen
```

Aufbau:

| Pfad | Inhalt |
|---|---|
| `scripts/core/` | Reine Logik ohne Foundry-Abhängigkeit (Routing, Planung, Freigaben) |
| `scripts/foundry/` | Adapter zu Foundry und PF2e, GM-Operationen |
| `scripts/ui/` | ApplicationV2-Fenster |
| `tests/` | `node:test`, Testnamen verweisen auf IDs aus dem Testplan |
| `docs/` | PRD, Testplan, Schnittstellenmatrix, Briefing, ADRs |
| `tools/` | Release-Build, Publish-Skript für Windows |

## Release

1. `version` in `module.json` erhöhen und auf `main` bringen.
2. Tag `vX.Y.Z` mit derselben Version pushen. Der Workflow testet, baut `module.zip` und erstellt das GitHub Release.

Ein Tag, der nicht zur Version in `module.json` passt, bricht den Build ab. Veröffentlichte Tags nicht überschreiben, sondern eine höhere Version taggen.

Alternativ aus einem ZIP unter Windows: `tools/Publish-PF2eCM.ps1 -ZipPath <datei.zip> -Preview`.
