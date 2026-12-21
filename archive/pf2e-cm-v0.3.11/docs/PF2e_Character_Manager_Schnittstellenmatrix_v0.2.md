# PF2e Character Manager: versionsspezifische Schnittstellenmatrix

**Version:** 0.2 | **Stand:** 15. Dezember 2026 | **Status:** Quellcodegestützter Entwurf, keine Foundry-Integrationstests ausgeführt

## 1. Grundlage und Grenzen

Die Matrix erweitert `PF2e_Character_Manager_PRD_v0.2.md` und `PF2e_Character_Manager_MVP_und_Testplan_v0.1.md`, ohne deren P0-Anforderungen aufzuweichen.

- **Referenzstand:** Foundry VTT API v14; PF2e-Tag `pf2e-8.7.2` (Release vom 28. November 2026).
- **Nicht als Zielinstallation bestätigt:** Versionen des Nutzers, Hosting, Browser, eingesetzte weitere Module.
- **Bewertung:** `B` = in offizieller Dokumentation/konkretem Release-Quellcode belegt, `I` = interne PF2e-Funktion mit Integrationsrisiko, `P` = PoC erforderlich, `E` = eigene Modullogik.
- Ein Quellcodebeleg beweist **Existenz und Verhalten der Code-Stelle**, aber nicht ihre Stabilität als externe API oder ihre sichere Verwendung in beliebigen Kontexten.

## 2. Schnittstellenmatrix

| ID | Fähigkeit | Referenz / Schnittstelle | Status | Vertrag im eigenen Modul | Offener Nachweis |
|---|---|---|---|---|---|
| API-01 | Mobile UI und Navigation | Foundry `ApplicationV2` | B | `MobileShell`, `EntryRouter` | Mobilbrowser, Anzeige ohne störende Foundry-Chrome, Reload, Fehlerfälle (POC-MOB) |
| API-02 | GM-Untermenü | `game.settings.registerMenu()` mit `restricted: true` | B | `SetupWizard` und `CampaignSettings` | Einstellungen in Testwelt persistieren |
| API-03 | Dynamische Quellenindizes | `CompendiumCollection.getIndex({fields:[...]})` | B | `SourceCatalogService` | Publikationsfeld in tatsächlich installierten PF2e-Packs indiziert? Fehlende Felder behandeln |
| API-04 | Login/Spieler | Foundry `User` und Benutzerverwaltung | B | `PlayerEntryResolver` | Neue User ausschließlich mit vorhandenen Foundry-Rechten anlegen; keine eigene Passwortverwaltung |
| API-05 | Actor-Ownership | `Actor.testUserPermission(user, OWNER)` | B | `OwnedCharacterResolver` | GM-Sonderfall, mehrere Actors, Observer, Aktualisierung nach Rechtemodifikation |
| API-06 | Neuer Charakter-Actor | Foundry `Actor.implementation.create()` | B | `CreationCommitCoordinator` | PF2e-charakterbezogene Item-Erstellung und Wiederholungsfall (POC-CRE) |
| PF-01 | Stufenbezogene Talent-/Skilllisten | `src/module/item/class/data.ts`, `classFeatLevels`, `skillFeatLevels`, `skillIncreaseLevels` etc. | B / I | `ProgressionReader` | Tatsächliche Class Items und Sonderregeln gegen Standard-UI vergleichen |
| PF-02 | Feat-Gruppen und Slotwahl | `src/module/actor/character/feats/collection.ts`, `CharacterFeats.insertFeat()` | I | `ChoiceGrantResolver`, `FeatSlotAdapter` | Methode kann schreiben; niemals während Planung auf echten Actor anwenden |
| PF-03 | ChoiceSet | `src/module/rules/rule-element/choice-set/rule-element.ts`, `preCreate()` | I / P | `ChoiceSetAdapter` | Präselektion, Predicate-Prüfung, keine unbeabsichtigten Prompts (POC-CHO) |
| PF-04 | GrantItem | `src/module/rules/rule-element/grant-item/rule-element.ts`, `preCreate()` | I / P | `GrantItemAdapter` | Verschachtelte Vergaben, Actor-/Item-Updates, Link-Flags, Side Effects (POC-SIM/CHO) |
| PF-05 | Item-Lifecycle / Commit | `src/module/item/base/document.ts`, `createDocuments()` | I / P | `CommitCoordinator` | Vor-/Nachoperationen und echte Writes kontrollieren (POC-TXN) |
| API-07 | Actor-Daten und Berechtigungen | Actor API, `clone`, `updateSource`, `testUserPermission` | B / P | `ActualStateReader`, `ActorSnapshot` | Clone ist nicht automatisch sichere Sandbox (POC-SIM) |
| API-08 | Batched Writes | Foundry `foundry.documents.modifyBatch()` | B / P | optional `CommitBackend` | Grenzen bei mehrstufigen PF2e-Hook-Ketten, atomare Gesamtheit nicht angenommen |
| EXT-01 | Prerequisite-Predicates | `fvtt-pf2e-feat-filter` | Externe Referenz | optional `PredicateCatalogAdapter` | Version, Lizenz, reale Vollständigkeitsquote, nicht abgedeckte Voraussetzungen |
| EXT-02 | Creation-/Level-up-Wizard | `pf2e-leveler` | Externe Referenz | nur Architektur- und Implementierungsvergleich | Sicherheitsmodell, Klassenabdeckung, Lizenz und Übernahmequalität auditieren |
| OWN-01 | Sequenzielle Zukunftsplanung | keine generische PF2e-API nachgewiesen | E | `PlanStore`, `validatedThroughLevel`, `revalidateFromLevel` | Vollständigkeits- und Invalidierungstests |
| OWN-02 | GM-Freigaben / Audit | Welteinstellungen (`scope: world`, nur `SETTINGS_MODIFY`) | E / P | `approvals`, `levelLedger`, `classifyActor` (ADR-001) | Schreibverbot für Spieler in Testwelt bestätigen; mehrere GMs |
| OWN-03 | Vollständige Zukunftssimulation | keine öffentliche End-to-End-Schnittstelle nachgewiesen | P | `SimulationBackend`, `EligibilityReport` | Nachweis ohne persistente Seiteneffekte (POC-SIM) |
| OWN-04 | Recovery | Snapshot ≠ Rollback | E / P | `RecoveryCoordinator` | Erzwungener Teilerfolg und Wiederherstellung (POC-TXN) |

## 3. Quellcodebelege, direkte Pfade

1. Foundry ApplicationV2: https://foundryvtt.com/api/v14/modules/foundry.applications.html
2. Foundry Settings / `registerMenu`: https://foundryvtt.com/api/v14/classes/foundry.helpers.ClientSettings.html
3. Compendium-Indizes: https://foundryvtt.com/api/v14/classes/foundry.documents.collections.CompendiumCollection.html
4. Foundry Actor API: https://foundryvtt.com/api/v14/classes/foundry.documents.Actor.html
5. Foundry User API: https://foundryvtt.com/api/v14/classes/foundry.documents.User.html
6. Foundry `modifyBatch`: https://foundryvtt.com/api/v14/functions/foundry.documents.modifyBatch.html
7. PF2e-Class-Progression: https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.2/src/module/item/class/data.ts
8. PF2e-Feat-Collection: https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.2/src/module/actor/character/feats/collection.ts
9. PF2e-Item-Lifecycle: https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.2/src/module/item/base/document.ts
10. PF2e-ChoiceSet: https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.2/src/module/rules/rule-element/choice-set/rule-element.ts
11. PF2e-GrantItem: https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.2/src/module/rules/rule-element/grant-item/rule-element.ts
12. PF2e-Release: https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.7.2
13. Externe Referenz: https://github.com/Cuingamehtar/fvtt-pf2e-feat-filter
14. Externe Referenz: https://github.com/roileaf/pf2e-leveler

## 4. Umsetzungs-Gates und Reihenfolge

| Reihenfolge | Gate | Minimaltest | Freigabekriterium |
|---|---|---|---|
| 0 | Versionen und Testumgebung | Foundry-, PF2e-, Browser- und Modulliste erfassen; Backups/Testwelt | Reproduzierbare Basis |
| 1 | POC-MOB | Spielerlogin, Owner-Erkennung, 0/1/n-Actor-Routing, ApplicationV2, Reload, Tablet und Telefon | Alle vorgesehenen mobilen Kernaktionen erreichbar |
| 2 | POC-CRE | Stufe-1-Fighter mit ABC-Daten und notwendigen Entscheidungen | Gleichheit relevanter Daten und Grants mit Foundry-Referenz |
| 3 | POC-CHO | ChoiceSet plus GrantItem auf isoliertem Prüfstand | Auswahl ohne unerwartete Dialoge; alle erwarteten Links/Items |
| 4 | POC-SIM | Temporären Zustand stufenweise vorbereiten, mit Test-Actor vergleichen | Keine Writes auf Ursprungs-Actor und nachvollziehbare Resultate |
| 5 | POC-TXN | Freigabe, Bestätigung, einmaliger Commit, Doppelaufruf und Teilerfolg | Autorisierung, Idempotenz, Konflikterkennung, Recovery nachgewiesen |

**Stop-Kriterien:** Keine produktive automatische Übernahme ohne POC-TXN; keine Behauptung vollständiger Regelgültigkeit ohne Prüfabdeckung; keine Freigabe weiterer Zukunftsstufen auf Basis von `unknown`/`partial`/`stale`.

## 5. Priorisierte Schnittstellenentscheidungen

- **Festhalten:** Foundry-Nutzerverwaltung, Ownership-Prüfung, native Compendien und Versionierung des PF2e-Adapters.
- **Vorläufig:** `CharacterFeats.insertFeat`, Rule-Element-`preCreate` und interne PF2e-Funktionen. In eigene Adapter kapseln, nicht direkt von UI-Komponenten aufrufen.
- **Keinesfalls annehmen:** `clone()` garantiert isolation, `modifyBatch()` umfasst alle indirekten PF2e-Hook-Nebenwirkungen, Predicate-Prüfung umfasst alle veröffentlichten Regeln.
- **Auftrag nach Gate 0:** In einer realen Testwelt pro PF2e-Aufruf konkrete Eingabe-/Ausgabedaten, Hook-Reihenfolge, Seiteneffekte, Fehlerszenarien und Vergleiche mit Standard-Foundry protokollieren.

## 6. Offene Architekturfragen

1. Exakte Hosting- und Zielbrowsermatrix; Verhalten der Foundry-Oberfläche auf realen Mobilgeräten.
2. Sicherer GM-kontrollierter Persistenz- und Autorisierungsweg einschließlich konkurrierender GM-Sitzungen.
3. Prerequisite-Abdeckung offizieller Feats; unbekannte Regeln.
4. Regelkonformer Stufe-1-Commit für auswählbare Klassen sowie die anfängliche Zauberprogression.
5. Definitive unterstützte Klassen- und Variantenmatrix für Release 1.

**Arbeitsentscheidung:** Das PRD bleibt fachliche Grundlage. Diese Matrix ist ein Prüfdokument, keine Freigabe zur Implementierung des gesamten Moduls.
