# ADR-002: Verhältnis zu pf2e-leveler

**Status:** entschieden am 15. Dezember 2026, abweichend von der Empfehlung (siehe "Entscheidung" am Ende)
**Betrifft:** PRD CRE-*, PLAN-*, RULE-*, LVL-*, Gates G2 bis G4

## Befund

Geprüft: `roileaf/pf2e-leveler`, Commit `bfa467d` (Release 3.13.5 vom 14.12.2026). Nur gelesen, kein Code ausgeführt.

| Merkmal | Befund | Beleg |
|---|---|---|
| Lizenz | MIT | `LICENSE` |
| Reife | Version 3.13.5, Foundry 13 bis 14 verifiziert, Deutsch enthalten | `module.json` |
| Umfang | etwa 53.000 Zeilen JS in 165 Dateien, 155 Testdateien, Live-Tests gegen echtes Foundry | `scripts/`, `tests/unit`, `tests/live` |
| Charaktererstellung Stufe 1 | vollständiger Wizard: Abstammung bis Ausrüstung, ChoiceSets, Zauber, Gottheit, Unterklassen | `README.md`, `scripts/creation`, `scripts/ui/character-wizard` |
| Klassen | alle 29 PF2e-Klassen inkl. Zauberwirker, dazu SF2e | `README.md`, `scripts/classes` |
| Planung 2 bis 20 | Talente, Fertigkeiten, Boosts, Zauber, Archetypen, Validierung je Stufe | `scripts/plan` |
| Varianten | Free Archetype, Ancestral Paragon, Mythic, ABP, Gradual Boosts | `README.md` |
| Unprüfbare Voraussetzungen | ergeben `met: null`, nicht erfüllt. Entspricht RULE-003 | `scripts/prerequisites/matchers.js` (`matchUnknown`) |
| Quellen/GM-Steuerung | Suggested/Disallowed je Option, Seltenheitsregeln, Compendium-Zugriff je Spieler, Publikationsfilter | `scripts/ui/content-guidance-menu.js`, `docs/plans/*issue-82*` |
| GM-Prüfanfragen | Spieler fragen Optionen beim GM an, per socketlib | `scripts/access/review-requests.js` |
| Übernahme | bei Stufenänderung des Actors, auf dem Client dessen, der die Stufe ändert; mehrere übersprungene Stufen auf einmal | `scripts/hooks/character.js` |
| Mobile | 4 Media-Queries, keine Touch-spezifische Behandlung | `styles/*.css` |
| Öffentliche API | keine; Plan liegt im Actor-Flag `pf2e-leveler.plan` | `scripts/constants.js`, `scripts/main.js` |

## Bewertung gegen das PRD

Deckt ab oder übertrifft: CRE-001 bis CRE-005, RULE-001 bis RULE-003, SET-004/006 weitgehend, Varianten (SET-005), Zauberwirker (offener Punkt im Testplan).

Weicht ab:

- **PLAN-001 (lückenlose Planung):** Leveler erlaubt Planung beliebiger Stufen und validiert je Stufe.
- **LVL-001/003/005 (GM gibt genau die nächste Stufe frei, Spieler bestätigt, nur diese Stufe):** Leveler wendet beim Stufenwechsel an, auch mehrere Stufen auf einmal. Wer die Stufe ändert, bekommt den Dialog. Erhöht der GM die Stufe, bestätigt der GM, nicht der Spieler.
- **LVL-004/006 (Idempotenz, Recovery):** keine Transaktions- oder Wiederherstellungslogik erkennbar, nur Fehlerbehandlung je Schritt.
- **PROD-001 (mobile-first):** nicht erkennbar umgesetzt. Ob es auf dem Smartphone bedienbar ist, zeigt nur ein Test.

## Optionen

| Option | Aufwand | Risiko |
|---|---|---|
| A. Eigener Neubau wie geplant | sehr hoch: Gleichstand braucht ein Vielfaches der bisherigen Planung, laufende Pflege bei jedem PF2e-Update | Projekt erreicht Gate G2 sehr spät oder nie |
| B. Fork | mittel, dann dauerhaft hoch | Upstream ändert sich sehr schnell (ein Autor, Releases im Tagesrhythmus); Fork veraltet |
| C. Leveler als Abhängigkeit, PF2e-CM als mobile Hülle und GM-Steuerung | niedrig bis mittel | Kopplung an internes Flag-Format ohne API; Brüche bei Leveler-Updates |
| D. Beiträge upstream (mobile Layouts, optional lückenlose Planung, GM-Freigabe) | mittel, abhängig von Annahme durch den Autor | Autor lehnt ab oder ändert Richtung |

## Empfehlung

**C, ergänzt durch D.** PF2e-CM baut keine eigene Erstellung, Planung und Regelprüfung. Es konzentriert sich auf das, was Leveler nicht hat:

1. die mobile Shell (Routing, Charakterauswahl, Charakterbogen-Ersatz für das Smartphone als langfristiges Ziel PROD-005),
2. GM-Freigaben, Ausgangsstand und Abweichungserkennung (ADR-001),
3. eine Übersicht, die Leveler-Pläne nur liest und anzeigt.

Was Leveler selbst mobil bedienbar machen müsste (Wizard und Planer), geht als Issue oder Pull Request an Leveler, nicht in einen eigenen Nachbau.

Folgen bei Annahme:

- PRD: CRE-*, RULE-*, PLAN-002 bis 005 werden an Leveler delegiert. PLAN-001 und LVL-005 entfallen oder werden als Upstream-Vorschlag geführt. Neu: Leveler als `relationships.requires`.
- Gates: G2 bis G4 entfallen als eigene PoCs. Neu ist ein Gate "Leveler auf Smartphone und Tablet" (Bedienbarkeit von Wizard und Planer, Ergebnis als Grundlage für Upstream-Issues).
- Code: `scripts/core/plan.js` wird nicht weiterentwickelt. Routing, Shell, Freigaben und Ledger bleiben.

## Abgrenzung zur späteren Charakterverwaltung

Charakterbogen, Inventar, Zauber und Ressourcen (PROD-005) bleiben Kern von PF2e-CM; Leveler bietet davon nichts. Für diese Bereiche liegt die Regellogik bereits im PF2e-System (abgeleitete Werte, Zauberplätze, Traglast, Ausrüsten). PF2e-CM liefert dort eine mobile Oberfläche über die vorhandenen PF2e-Dokumentmethoden, keine eigene Regelberechnung. Erstellung und Level-up dagegen erfordern eigene Regellogik oberhalb des Systems; genau die bringt Leveler mit.

Kosten dieser Aufteilung: ein Bruch in der Bedienung, weil Erstellung und Level-up in Levelers Fenstern stattfinden. Umgang damit, in dieser Reihenfolge:

1. Mobile Anpassungen als Beitrag an Leveler.
2. Leveler-Fenster aus der PF2e-CM-Shell öffnen und mit eigenem CSS für kleine Bildschirme ergänzen (bricht möglicherweise bei Leveler-Updates).
3. Eigene mobile Oberfläche auf Levelers Logik, sobald Leveler eine öffentliche API anbietet (heute nicht vorhanden; als Upstream-Anfrage stellen).

## Was die Entscheidung noch braucht

1. Ein Test von Leveler 3.13.5 in der Testwelt am Smartphone. Ist es dort unbrauchbar und lehnt der Autor mobile Anpassungen ab, wird B wieder interessanter.
2. Deine Einschätzung, wie wichtig dir PLAN-001 (lückenlose Planung) und die Spielerbestätigung bei GM-Freigabe sind. Beides gibt es in Leveler nicht.

## Entscheidung (Jules, 15. Dezember 2026)

Weder C noch D. Leveler wird in Foundry nicht installiert und nicht vorausgesetzt; es war nur Referenz für den gewünschten Umfang. Stattdessen:

- **Zielbild:** PF2e-CM kann langfristig alles, was Leveler kann, soweit sinnvoll, mit einer Oberfläche für Smartphone und Tablet.
- **Weg:** Die Kernlogik von Leveler (MIT) wird einmal übernommen und in PF2e-CM selbst gepflegt, die Oberfläche wird neu gebaut. Faktisch ist das Option B ohne Laufzeitabhängigkeit. Ihr Risiko (Leveler entwickelt sich weiter, unsere Kopie nicht) ist bewusst in Kauf genommen. Änderungen ziehen wir bei Bedarf gezielt nach.
- **Einstieg:** nächste Stufe (N+1), zuerst Klassen ohne Zauber.
- **Umsetzung:** Pakete L1 bis L5 (`docs/ENTWICKLUNGSSTAND.md`), Herkunft und Änderungen in `scripts/core/leveler/README.md`.

Folgen: G2 bis G4 bleiben als eigene Gates bestehen und werden mit der übernommenen Logik nachgewiesen. Zum Planformat (Leveler erlaubt Lücken, PLAN-001 nicht) entscheidet Paket L3.
