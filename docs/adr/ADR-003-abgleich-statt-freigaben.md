# ADR-003: Abgleich durch den GM statt Freigabe je Stufe

**Status:** angenommen, 16. Dezember 2026 (Jules, Thread „Charaktere über alle Stufen planen“)
**Ersetzt:** ADR-001 Punkte 1, 3 und 4 (Freigaben, Commit auf dem Client des Besitzers, Verbuchung). Punkt 2 (Ausgangsstand) und 5 (Erkennung) bleiben.
**Betrifft:** PRD LVL-001 bis LVL-007, GM-001; Plan `plans/M3-Sync-plan.md` (Projektdatei)

## Ausgangslage

Am Tisch bekommen die Spieler zum Sitzungsende die Hausaufgabe, die nächste Stufe vorzubereiten. Bisher plante jeder in Pathbuilder, und der GM übertrug die Änderungen zu Beginn der nächsten Sitzung von Hand. Das Modul soll das ersetzen: planen am Handy, einspielen auf Knopfdruck durch den GM. Spieler sollen ihre Pläne jederzeit ändern können, auch für erreichte Stufen (Retraining, Flexibilität am Tisch).

Der Weg aus ADR-001 (GM gibt N+1 frei, Spieler übernimmt am Handy) passt dazu nicht: Er braucht zwei Schritte je Stufe und Charakter, kennt nur N+1, und der Spieler schreibt selbst.

## Entscheidung

1. **Zielstufe statt Freigabe.** Der GM legt in der Welteinstellung `pf2e-cm.syncTarget` fest, welche Stufe die Gruppe (ein Wert) oder jeder Charakter der Gruppe (ein Wert je Charakter) haben soll. Es wird nie abgesenkt, außer durch eine Stufenrücknahme über R7 (ADR-004).
2. **Nur der GM-Client schreibt.** Der Abgleich läuft auf dem aktiven GM-Client (`game.users.activeGM`). „Stufe übernehmen“ am Handy und die Welteinstellung `approvals` entfallen; die Welteinstellung `commitInModule` schaltet künftig den Abgleich frei.
3. **Vorschau vor dem Schreiben.** Der GM sieht je Charakter, was sich auf welcher Stufe ändert, und wählt Charaktere ab. Die Vorschau wird aus Bogen und Ledger gegen den Plan berechnet, nicht aus Angaben des Spielers.
4. **Nur vollständige, gültige Stufen werden geschrieben** (Jules, 18.12.2026, ersetzt „Offene Wahlen halten nicht auf“ vom 16.12.). Der Abgleich schreibt die bereiten Stufen von der Bogenstufe aufwärts und endet unter der ersten Stufe, die nicht bereit ist (ungültig, veraltet, offene Pflichtwahl oder offene Wahl innerhalb eines Talents); ab dort wird nichts mehr geschrieben, der Grund steht in Vorschau, Bericht und Protokoll. Kein zweiter Versuch ohne ein Talent. Zauber und nicht planbare Wahlen am Rechner (z. B. schrittweise Attributssteigerungen) sperren nicht, „bitte prüfen“ (unbekannt) auch nicht. Erreichte Stufen, die ungültig geworden sind, bekommen einen Hinweis zur Überarbeitung; Änderungen an alten Stufen schreibt der Abgleich nur, wenn alles vollständig und regelkonform ist (S4).
5. **Ledger.** Der GM-Client hält je Charakter und Stufe fest, was das Modul geschrieben hat (Welteinstellung `pf2e-cm.syncLedger`). Damit sind Fertigkeitssteigerungen ab dem ersten Abgleich stufengenau bekannt, und der Abgleich weiß, welche Lücken er noch füllen muss.
6. **Protokoll.** Ein einziges Journal „PF2e-CM Protokoll“, nur für den GM sichtbar, eine Seite je Gruppencharakter, angelegt beim ersten Schreiben. Jeder Abgleich hängt einen Eintrag an: Datum, Spieler, je Stufe alt → neu.

## Folgen

- Spieler mit OWNER-Recht können weiter am Modul vorbei im Bogen ändern (wie in ADR-001, Option C). Der Abgleich erkennt Abweichungen zwischen Bogen und Ledger und zeigt sie in der Vorschau, statt sie zu überschreiben.
- Pläne bleiben im Benutzer-Flag des Spielers. Der GM-Client liest bei mehreren Besitzern den zuletzt geänderten Plan (`readOwnersPlan`).
- Ein Abgleich über mehrere Stufen ist mehrere Transaktionen hintereinander (eine je Stufe, Rückweg je Stufe wie in L5). Scheitert Stufe k, bleiben die Stufen davor geschrieben, und die Vorschau meldet, wo es hängt.
- GM muss online sein, damit geschrieben wird. Das entspricht dem Ablauf am Tisch (Einspielen zu Sitzungsbeginn).
