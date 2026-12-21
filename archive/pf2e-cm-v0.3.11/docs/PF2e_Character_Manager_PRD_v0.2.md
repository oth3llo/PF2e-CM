# PF2e Character Manager: konsolidiertes Product Requirements Document

**Version:** 0.2, Arbeitsfassung  
**Stand:** 15. Dezember 2026  
**Status:** Konzept; Gate G1 (Mobile Runtime) in Umsetzung, siehe `docs/ENTWICKLUNGSSTAND.md`  
**Änderungen gegenüber 0.1:** Autoritätsmodell nach `docs/adr/ADR-001-autoritaetsmodell.md` (Abschnitt 4, LVL-001, LVL-004, LVL-007); Zielplattform Foundry v14 (ab 14.371) mit PF2e 8.7.2.  
**Grundlage:** `PF2e_Character_Planner_Projektbriefing.md` und die anschließend im Gespräch getroffenen Produktentscheidungen.

## 1. Zweck und Produktgrenze

Ein mobile-first Foundry-VTT-Modul für Pathfinder 2e. Die erste Produktstufe ermöglicht die Erstellung von Stufe-1-Charakteren, regelgeprüfte und lückenlose Zukunftsplanung, GM-Freigaben und kontrollierte Level-ups. Langfristig wird die Anwendung zu einer vollständigen mobilen Charakterverwaltung für Smartphones und Tablets einschließlich Charakterbogen, Ausrüstung, Zaubern und Ressourcen. **Keine eigene Würfelfunktion.** Der vorhandene PF2e-Actor bleibt die einzige verbindliche Quelle tatsächlicher Charakterdaten. Entwürfe sind keine konkurrierenden Charakterbögen.

### 1.1 Nutzergruppen
- **Spieler:** Anmeldung über Foundry, eigene Charaktere öffnen, bei Bedarf neuen Charakter entwerfen, Zukunftslevel planen, freigegebene Level-ups prüfen und bestätigen.
- **GM:** Welt einrichten, Foundry-Spielerkonten und Actor-Rechte verwalten, erlaubte Inhalte bestimmen, Level-ups freigeben, Konflikte und fehlerhafte Vorgänge untersuchen.

### 1.2 Nichtziele der ersten Produktstufe
- Eigene Würfeloberfläche, Würfelautomatisierung oder PF2e-Regelengine.
- Vollständige mobile Inventar-, Zauberplatz- und Ressourcenverwaltung außerhalb nötiger Erstellungs-/Level-up-Auswahlen.
- Automatische Reparatur beliebig veränderter oder inkonsistenter Actors.
- Zweites Login, eigene Passwortdatenbank oder eigenständiger externer Charakterdienst.

## 2. Verbindliche Produktanforderungen

**Legende:** B = fachlich beschlossen; E = ergänzender Entwurf, noch zu entscheiden; T = technisch nachzuweisen. Priorität P0 = Release-Blocker für den betreffenden Umfang, P1 = wichtig, P2 = spätere Ausbaustufe.

| ID | Priorität | Stand | Anforderung |
|---|---|---|---|
| PROD-001 | P0 | B | Mobile-first Oberfläche in Foundry, nutzbar auf Smartphones und Tablets. |
| PROD-002 | P0 | B | Phase 1 umfasst Charaktererstellung Stufe 1, Level-ups und sequenzielle Zukunftsplanung. |
| PROD-003 | P0 | B | PF2e bleibt System of Record; Planungen ändern den Actor nicht. |
| PROD-004 | P0 | B | Keine eigene Würfelfunktion. |
| PROD-005 | P1 | B | Spätere vollständige Charakterverwaltung wird architektonisch ermöglicht, aber nicht vorab implementiert. |
| SET-001 | P0 | B | GM sieht beim ersten Einstieg einen Setup-Assistenten für Quellen/Varianten, Foundry-Benutzer und Actor-Zugriffe. |
| SET-002 | P0 | B | Benutzeranlage und Anmeldung nutzen Foundry-eigene Mechanismen. |
| SET-003 | P0 | B | Vorhandene Foundry-Benutzer und Actors bleiben bei Einführung in laufender Kampagne unverändert. |
| SET-004 | P0 | B | Quellenliste wird aus tatsächlich verfügbaren PF2e-Inhalten ermittelt; GM kann zugelassene Publikationen auswählen. |
| SET-005 | P0 | B | PF2e-Varianten sollen mit Systemeinstellungen abgeglichen werden, nicht durch widersprüchliche Zweiteinstellungen. |
| SET-006 | P1 | E | Individuelle Quellenausnahmen, Rarity-/Access-Policy und Homebrew-Compendien. |
| ENTRY-001 | P0 | B | Spieler ohne eigenen Character-Actor: Entwurf fortsetzen oder Erstellung anbieten, niemals stillschweigend einen Actor erzeugen. |
| ENTRY-002 | P0 | B | Mit einem eigenen Charakter: direkt öffnen; mit mehreren: Charakterauswahl, aktiven Charakter bevorzugen. |
| ENTRY-003 | P0 | B | Actor-Ownership maßgeblich; Observer-Recht allein zählt nicht als eigener Charakter. |
| ENTRY-004 | P0 | B | Laufende Kampagnen: bestehende Actor-Zuordnung erkennen und Doppelanlage vermeiden. |
| CRE-001 | P0 | B | Gesonderter Stufe-1-Erstellungsworkflow mit Ancestry, Heritage, Background, Class, Boosts und allen erforderlichen Entscheidungen. |
| CRE-002 | P0 | B | Wizard speichert Entwurf und erlaubt Rücksprünge ohne Datenverlust. |
| CRE-003 | P0 | B | Klassen-/Abstammungswechsel prüft abhängige Entscheidungen neu, ohne sie stillschweigend zu löschen. |
| CRE-004 | P0 | B | Charakter wird erst nach Vollständigkeits-/Regelprüfung und Bestätigung in PF2e angelegt bzw. übernommen. |
| CRE-005 | P1 | E | Startausrüstung kann durch GM zur Voraussetzung für 'spielbereit' erklärt werden. |
| PLAN-001 | P0 | B | Geändert 16.12.2026 (Jules): Jede Stufe über der erreichten ist planbar, in beliebiger Reihenfolge, bis Stufe 20. Übernommen wird nur die nächste Stufe, wenn sie gültig ist. (Bisher: nur die erste noch nicht validierte Stufe, keine Planungslücken.) |
| PLAN-002 | P0 | B | Planung unabhängig von GM-Level-up-Freigabe. |
| PLAN-003 | P0 | B | Innerhalb einer Stufe Entscheidungen gemeinsam gegen den Zielzustand prüfen, nicht nach Klickreihenfolge. |
| PLAN-004 | P0 | B | Änderung früherer Stufen erhält spätere Entscheidungen und markiert Prüfungen als veraltet/prüfbedürftig. |
| PLAN-006 | P0 | B | Neu 16.12.2026 (Jules): Ändern oder Entfernen einer Wahl verlangt eine Bestätigung. Wahlen auf derselben oder späteren Stufen, deren Grundlage wegfällt, werden vorher aufgelistet und nach Bestätigung geleert (unvollständig), statt nur als veraltet markiert. Ergänzt PLAN-004. |
| PLAN-005 | P0 | B | `actualLevel`, `unlockedLevel`, `plannedLevel` getrennt; höchster lückenlos validierter Level wird abgeleitet. |
| RULE-001 | P0 | B | PF2e-Klassenprogression und Choice-Slots nach Möglichkeit aus PF2e-Daten ermitteln. |
| RULE-002 | P0 | B | Quellen, Varianten, Attribute, Fertigkeitsränge, Rarity/Access, Traits, vorhandene Talente, Archetypen, Mehrfachwahl, Abhängigkeiten prüfen. |
| RULE-003 | P0 | B | Unverifizierbare Voraussetzungen ergeben `unknown`, nicht stillschweigend `valid`. |
| RULE-004 | P0 | B | Bei unvollständiger Simulation keine vollständige Regelkonformität behaupten. |
| RULE-005 | P1 | E | Predicate-Daten aus Feat Filter als optionale Referenz/Datenquelle, mit Versionierungs- und Abdeckungsprüfung. |
| LVL-001 | P0 | B | GM gibt nur nächste zulässige Stufe pro Actor frei; Gruppenaktionen bearbeiten Actors unabhängig. Die Freigabe steuert den Weg über das Modul; sie ist laut ADR-001 keine Sperre gegen Änderungen des Besitzers am Bogen vorbei. |
| LVL-002 | P0 | B | Vor Übernahme nochmals Berechtigung, Actor-Zustand, Regeln, Freigabe und Entscheidungen prüfen. |
| LVL-003 | P0 | B | Bestätigung des Spielers vor regulärem Commit. |
| LVL-004 | P0 | B | Ein Vorgang wird nicht doppelt angewandt; alle Schreibvorgänge des Moduls sind nachvollziehbar. |
| LVL-005 | P0 | B | Tatsächliche Änderungen verifizieren; künftige Planungen niemals zusammen mit freigegebener Stufe übertragen. |
| LVL-006 | P0 | B | Fehlgeschlagene Übernahme darf keinen unbemerkten inkonsistenten Actor hinterlassen; Wiederherstellung muss nachweisbar sein. |
| LVL-007 | P0 | B | Stufenänderungen ohne passende Freigabe werden erkannt und dem GM angezeigt; der GM bestätigt sie bewusst (ADR-001). |
| UX-001 | P0 | B | Gemeinsame mobile Shell mit Charakter, Entwicklung und Mehr; zukünftige Tabs ergänzbar. |
| UX-002 | P0 | B | Touch-Bedienung, verständliche Voraussetzungen und Fehler, keine Hover-Abhängigkeit, Zwischenspeicherung. |
| UX-003 | P0 | B | Auf Handy und Tablet wirkt PF2e-CM wie eine eigenständige App: vollflächig, ohne sichtbare Foundry-Oberfläche, ohne Fensterrahmen. Maßnahmen APP-01 bis APP-06 in `docs/DESIGN.md`. |
| UX-004 | P0 | B | Gestaltung modern und an PF2e angelehnt (Schriften, Farben, Aktionssymbole des Systems), ohne generische KI-Optik; Leitlinien in `docs/DESIGN.md`. |
| GM-001 | P0 | B | GM-Übersicht zeigt tatsächliche, freigegebene, geplante Stufen, offene Entscheidungen und Transaktionsstatus. |
| GM-002 | P1 | B | GM kann korrigieren; Retraining bleibt fachlich getrennt vom Level-up. |

## 3. Entscheidungsregeln und Sonderfälle

1. **Start-Routing:** Setup unvollständig -> GM Setup bzw. Spieler-Hinweis. Sonst Ownership der Character-Actors prüfen; gespeicherten Draft vor neuer Erstellung anbieten. Bei unklarer Zuordnung in bestehender Kampagne GM-Abklärung ermöglichen. Actor-Erstellung erfordert separate Bestätigung und Berechtigung.
2. **Planung:** Startbasis ist tatsächlicher Actor auf Level N. Level N+1 darf begonnen werden. Level N+2 erst dann, wenn N+1 vollständig **und gültig** geplant ist. `unlockedLevel` steuert ausschließlich die reale Übernahme.
3. **Prüfung derselben Stufe:** Boosts, automatisch gewährte Features und Wahlen gemeinsam bewerten. Zirkuläre Voraussetzungen nicht durch gegenseitige Selbstbestätigung legitimieren.
4. **Quellen:** Neu gewählte Optionen müssen zur erlaubten Kampagnenkonfiguration passen. Bereits erworbene Items werden bei Quellenänderung nicht entfernt. Pläne verlieren gegebenenfalls ihren validierten Status.
5. **Access:** Quellenfreigabe, individuelle GM-Zulassung und Charakter-Access unterscheiden. GM-Ausnahme bei Seltenheit ist **keine** automatische Ausnahme von Talentvoraussetzungen.
6. **Besitzrechte:** `user.character` ist nicht gleich Owner-Liste; bei mehreren Actors muss ein Wechsel möglich sein. Relevante Berechtigungen bei jedem Schreibvorgang erneut prüfen.
7. **Fehler:** `unknown`, `conflict`, `failed`, `recovery-required` deutlich anzeigen; keine ungeprüften automatischen Korrekturen.

## 4. Nichtfunktionale Anforderungen

- **Sicherheit:** Keine eigenständige Authentifizierung. Freigaben und Ausgangsstand liegen in Welteinstellungen, die nur GM-berechtigte Benutzer schreiben; Actor-Flags sind keine Autorität für Freigaben. Foundry kennt keinen serverseitigen Modulcode, deshalb gilt ADR-001: Das Modul verhindert versehentliche Level-ups und macht Abweichungen sichtbar, verhindert aber keine absichtliche Änderung durch den Besitzer. Texte im Modul dürfen keine weitergehende Absicherung behaupten.
- **Datenintegrität:** Einmalige Übernahme, Konflikterkennung, Vorher-/Nachher-Prüfung, geprüfte Recovery. Snapshots sind kein garantiertes Rollback.
- **Kompatibilität:** Zielmatrix für Foundry, PF2e und unterstützte Mobilbrowser wird vor Implementierung festgelegt; interne PF2e-Schnittstellen versioniert kapseln.
- **Barrierefreiheit:** Touch-Ziele mindestens 44 x 44 CSS px (Entwurfsziel), sichtbare Labels und Fehler, Tastaturnavigation, keine reine Farbcodierung, variable Textgröße.
- **Mobile Performance:** Kein pauschales Laden vollständiger Compendien in jede Auswahlansicht; Indizes und Caching mit Invalidierung bei Updates.
- **Transparenz:** Regelverstöße mit konkretem Grund, Datenquelle und erreichbarer Korrektur benennen.
- **Betriebsfähigkeit:** Fehlerzustände rekonstruierbar, getrennte Freigaben pro Actor, nachvollziehbarer Audit-Verlauf.

## 5. Vorgeschlagene Systemarchitektur (noch nicht freigegeben)

```text
Foundry Login / User Context
         |
      Entry Router ---- GM Setup Wizard
         |
    Mobile Application Shell
         |
    +----+---------------------------+
    |                                |
Character Builder                 Character Sheet (später)
    |
Creation Draft / Level Plan / Choice Grants
    |
Rules & Eligibility --- Campaign Policy / Predicate Adapter
    |
PF2e Integration Adapter --- Simulation/Preview (PoC offen)
    |
Authorized Commit Coordinator --- Audit / Recovery (PoC offen)
    |
Foundry PF2e Actor (System of Record)
```

**Achtung:** `ChoiceGrant`, `simulateLevel()`, `applyLevelUp()` und die beschriebenen Resolver sind eigene Architekturbegriffe, **keine** bestätigten öffentlichen PF2e-APIs.

## 6. Status und offene Entscheidungen

**Fachlich beschlossen:** erstes Produktziel, keine Würfelfunktion, GM-Setup, Foundry-Login, Ownership-Routing, Quellenwahl, sequenzielle Planung, Erstellungswizard, GM-Freigabe, mobile Erweiterbarkeit.

**Auszuwählen:** exakte Foundry-/PF2e-Versionen; Browser- und Hostingmatrix; unterstützte Klassen und Zauber-/Archetypenfälle im ersten Release; Freigabepolitik bei neuem Actor; genaue Rarity-/Access-Ausnahmepriorität; Startausrüstung als Pflicht; Grad der Homebrew-Abdeckung; Exportoptionen.

**Technisch zu beweisen:** sichere temporäre PF2e-Simulation, ChoiceSet-/GrantItem-Vorbelegung, zuverlässige Eligibility-Abdeckung, autorisierte Ausführung, einmalige Transaktion, Recovery, mobile Foundry-Laufzeit.

## 7. Releases und Freigabegates

| Gate | Mindestnachweis | Konsequenz bei Fehlschlag |
|---|---|---|
| G0 Grundlagen | Versionen, Test-World, Vergleichs-Actors und Mobilgeräte festgelegt | Keine belastbare Implementierungsbasis |
| G1 Mobile Runtime | Anmeldung, Routing und Application-Shell auf echten Geräten bedienbar | Mobile Strategie überarbeiten |
| G2 Creation PoC | Kompletter einfacher Stufe-1-Charakter gegen PF2e-Referenz geprüft | Creation-Umfang oder Adapter anpassen |
| G3 Simulation PoC | Gewählte und automatische Features ohne produktive Nebenwirkungen ausgewertet | Nur nachweisbar unterstützte Fälle freigeben |
| G4 Commit PoC | Idempotenz, Konflikt, Fehler/Wiederherstellung nachgewiesen | Keine produktiven Level-ups erlauben |
| G5 MVP-Abnahme | P0-Fälle und definierte Klassen-/Feature-Matrix bestanden | Noch nicht freigeben |

## 8. Referenzen und Provenienz

- Ursprüngliches Briefing: `PF2e_Character_Planner_Projektbriefing.md`, insbesondere Abschnitte 1-3, 4-9, 12-18, 19-22.
- Ergänzungen nach Upload im Gespräch: sequenzielle Levelplanung; GM-Quellen-/Variantenverwaltung; mobile Vollverwaltung als langfristiges Ziel; separate Stufe-1-Erstellung; Setup-Wizard; Foundry-Spielerprofile; Ownership-Routing; Navigationsstruktur.
- Technische Prüfquellen für die nächste Phase: https://github.com/foundryvtt/pf2e ; https://github.com/Cuingamehtar/fvtt-pf2e-feat-filter ; https://github.com/roileaf/pf2e-leveler ; https://foundryvtt.com/api/ ; https://2e.aonprd.com/ .

**Diese Version konsolidiert Anforderungen, ersetzt aber noch keine versionsspezifische Quellcode- und Integrationstestdokumentation.**
