# ADR-004: Stufenrücknahme und das Abgleichsziel

**Status:** Entwurf, 19. Dezember 2026, wartet auf Jules' Zustimmung (Thread „Erreichte Stufen nachträglich ändern planen“)
**Betrifft:** Paket R, Schritt R7 (Plan `plans/Erreichte-Stufen-aendern-plan.md`); ADR-003 Punkt 1 („es wird nie abgesenkt“)
**Entscheidung nötig vor:** Bau von R7. R4 bis R6 (Talente tauschen und entfernen) sind davon unabhängig und fertig.

## Ausgangslage

R7 wäre die Rücknahme einer Stufe: ein Charakter fällt von N auf N-1 zurück, und alles, was der Abgleich für Stufe N geschrieben hat (Talente, Klassenmerkmale, Fertigkeitsränge, Attribute, Zauberplätze), wird mit dem `undo`-Datensatz des Ledgers (R1) entfernt. Jules hat am 19.12. zugestimmt, dass eine Rücknahme das Abgleichsziel senkt. Offen ist die Ausgestaltung, weil ADR-003 Punkt 1 sagt, das Ziel werde nie abgesenkt, und weil die Tests an der Testwelt zwei Risiken gezeigt haben.

## Was wir wissen (Testwelt, R0b, PF2e 8.7.2)

- Das Absenken der Stufe senkt Trefferpunkte (Maximum 192 auf 178, aktuelle TP um denselben Betrag) und löscht Klassenmerkmale über der neuen Stufe, die kein `grantedBy` haben. [Sicher]
- Das erneute Anheben öffnet PF2e-Dialoge (z. B. Weapon Legend) und hängt, solange niemand antwortet. [Sicher]
- Gelöschte und neu angelegte Items sind nicht verlustfrei (übersetzte Namen gehen verloren). [Sicher]
- Ein Ledger-Eintrag mit `undo` existiert nur für Stufen, die mit Version 0.3.8 oder neuer geschrieben wurden. Ältere Stufen sind nicht rücknehmbar. [Sicher]

## Optionen

**A. Ziel mitsenken, Rücknahme je Stufe (Jules' Lesart vom 19.12.).** Die Rücknahme von N auf N-1 setzt das Ziel dieses Charakters auf N-1 (Gruppenmodus: auf den Wert des Charakters, mit Hinweis an die Spielleitung). Der Plan für N bleibt erhalten und wird wieder „offen“. Ausführung als eigene Transaktion mit Marker, Journal und Rückweg wie R5, nur vom aktiven GM, nur wenn der Plan der Stufe vollständig im Ledger steht.

**B. Ziel bleibt, Rücknahme wird beim nächsten Abgleich wieder eingespielt.** Verworfen: Der Abgleich würde die Rücknahme sofort rückgängig machen.

**C. Keine Rücknahme in der Oberfläche, nur Anleitung für den Rechner.** Das Absenken per Hand am PF2e-Bogen löscht Klassenmerkmale und TP wie oben, ohne dass das Ledger davon erfährt (Abweichung im Abgleich).

## Risiken von A

1. **Trefferpunkte.** PF2e senkt das Maximum und die aktuellen TP. Wird die Stufe später wieder angehoben, stehen die TP nicht automatisch dort, wo sie waren. Gegenmaßnahme: aktuelle TP vorher im Journal festhalten und beim Wiederanheben nachziehen (wie in B2 bei der Stufenübernahme).
2. **Dialoge beim Wiederanheben.** Der Abgleich legt Klassenmerkmale mit vorbelegten Wahlen selbst an (K1), wodurch die Dialoge entfallen, soweit der Plan die Wahl enthält. Fehlt sie, bleibt der Stufenaufstieg stehen (Regel „nur vollständig“).
3. **Nicht verlustfreie Wiederherstellung.** Die Rücknahme löscht Items, die beim Abgleich angelegt wurden; Items, die der Spieler später selbst am Bogen verändert hat, würden mitgelöscht. Gegenmaßnahme: Rücknahme nur, wenn der Bogen noch dem Ledger entspricht (`ledgerDrift` leer), sonst „nicht sauber“.
4. **Spieler hängen an der Stufe.** Spieler, die die höhere Stufe schon gesehen haben, verlieren sie wieder. Das ist gewollt, sollte aber vor der Ausführung mit Namen bestätigt werden.
5. **Zauber.** Zauberplätze, die Z5a geschrieben hat, werden über `undo.parts.spellSlots` zurückgenommen. Gewählte Zauber (Z3) sind davon nicht berührt, solange sie nur am Rechner gewählt wurden.

## Empfehlung

Option A, mit diesen Bedingungen: nur die jeweils oberste Stufe (N auf N-1, nie zwei auf einmal), nur bei vollständigem `undo` im Ledger und ohne Abweichung zwischen Bogen und Ledger, mit Bestätigung durch die Spielleitung, hinter einem eigenen Schalter (Standard aus, zusätzlich zu `commitInModule` und `reachedEdits`). Das Ziel dieses Charakters sinkt auf N-1; ADR-003 Punkt 1 wird so ergänzt: „Das Ziel sinkt nur durch eine Stufenrücknahme über R7.“ Vor dem Bau einen Schreibtest an einer Testweltkopie (Kämpfer 13 auf 12 und wieder zurück), mit Fokus auf TP und Dialoge.

## Was sich ändert, wenn Jules zustimmt

- ADR-003 Punkt 1 bekommt den Zusatz oben, dieser ADR wird „angenommen“.
- R7 wird gebaut (Kern, Adapter, GM-Fenster, Tests, Schreibtest an Kopie), als Entwurfs-PR hinter dem Schalter.

## Was sich ändert, wenn Jules ablehnt

- R7 entfällt. Rücknahme einer Stufe bleibt eine Handarbeit am Rechner, das Ledger meldet dann die Abweichung (Option C).
