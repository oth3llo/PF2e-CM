# ADR-001: Autoritätsmodell für GM-Freigaben und Level-ups

**Status:** angenommen, 15. Dezember 2026
**Betrifft:** PRD LVL-001 bis LVL-006, Briefing Abschnitt 14, Schnittstellenmatrix OWN-02

## Ausgangslage

Briefing und PRD verlangen, dass Spieler keine Level-ups selbst freigeben können und dass GM-Freigaben "serverseitig bzw. durch eine vertrauenswürdige Autorität" abgesichert sind.

Foundry VTT führt Modulcode ausschließlich im Browser der verbundenen Clients aus. Es gibt keinen serverseitigen Modulcode. Ein Benutzer mit OWNER-Recht auf einem Actor darf diesen Actor ändern, über den PF2e-Charakterbogen, über Makros oder über die Browserkonsole. Kein Modul kann das verhindern, ohne dem Benutzer das OWNER-Recht zu nehmen.

## Geprüfte Optionen

| Option | Durchsetzung | Preis |
|---|---|---|
| A. Spieler verlieren OWNER-Recht, nur GM schreibt | echt | Spieler können ihren eigenen Bogen nicht mehr bedienen (Trefferpunkte, Inventar, Zauber). Widerspricht ENTRY-003 und dem Ziel einer vollständigen mobilen Charakterverwaltung. |
| B. Commit läuft per Socket auf einem GM-Client | nur für den Modulweg | Für jedes Level-up muss ein GM online sein. Umgehung über den normalen Bogen bleibt möglich, solange Spieler OWNER sind. Mehr Komplexität (Socket-Protokoll, Zeitüberschreitung, GM-Wechsel). |
| C. Freigabe als Bedienführung plus Erkennung | keine | Spieler können am Modul vorbei leveln. Das Modul erkennt es und zeigt es dem GM. |

## Entscheidung

**Option C.** Die GM-Freigabe ist eine Bedienführung gegen versehentliche oder verfrühte Level-ups, keine Sicherheitsgrenze gegen absichtliche Manipulation durch den Besitzer des Actors. Das Bedrohungsmodell ist eine Spielrunde mit gegenseitigem Vertrauen, nicht ein Spieler, der aktiv betrügt.

Umsetzung:

1. **Freigaben** liegen in der Welteinstellung `pf2e-cm.approvals`. Welteinstellungen dürfen nur Benutzer mit `SETTINGS_MODIFY` schreiben (standardmäßig GM und Assistant GM). Spieler können Freigaben deshalb nicht über das Modul fälschen.
2. **Ausgangsstand**: Bei Abschluss der Einrichtung speichert der GM-Client die Stufe jedes Charakters in `pf2e-cm.levelLedger` (ebenfalls Welteinstellung).
3. **Commit** (ab POC-TXN) läuft auf dem Client des Besitzers, nach erneuter Prüfung von Freigabe, Plan, Actor-Revision und Bestätigung (`checkCommit`). Die angewandte `operationId` wird als Actor-Flag vermerkt, um Doppelanwendung zu verhindern.
4. **Verbuchung**: Der aktive GM-Client (`game.users.activeGM`) bemerkt über `updateActor`, dass ein Actor die freigegebene Stufe erreicht hat, schreibt den Ledger fort und entfernt die Freigabe.
5. **Erkennung**: Weicht die tatsächliche Stufe vom Ledger ab, ohne dass eine passende Freigabe existiert, zeigt die GM-Übersicht "Stufe ohne Freigabe geändert". Der GM bestätigt bewusst.

Option B bleibt als späterer Ausbau möglich (zum Beispiel als Welteinstellung "Commit nur bei anwesendem GM"), ändert aber nichts an der Umgehbarkeit über den normalen Bogen.

## Nachtrag 15.12.2026: schmaler Umfang von POC-TXN

Entscheidung Jules: Die erste Übernahme im Modul schreibt nur die Stufenzahl. Die Prüfung des Plans in Punkt 3 entfällt dafür (`checkCommit` mit `requirePlan: false`), alle anderen Prüfungen bleiben. PF2e legt Trefferpunkte und Klassenmerkmale selbst an; Talente und Steigerungen wählt der Spieler danach im PF2e-Bogen. Sobald ein Planungseditor existiert, gilt Punkt 3 wieder vollständig. Ablauf in Schritten: `scripts/core/transaction.js`.

## Folgen für die Anforderungen

- LVL-001 bis LVL-005 gelten für den Weg über das Modul. Das PRD formuliert sie entsprechend.
- Freigabeblocker 1 im Testplan ("keine nachgewiesene sichere Ausführungsinstanz") wird ersetzt durch: Freigaben nur durch GM-berechtigte Benutzer schreibbar, Abweichungen werden erkannt und angezeigt.
- Das Modul darf in Texten nie behaupten, Level-ups seien gegen Spieler abgesichert.
- Ein Spieler-Client, der die Welteinstellung nicht schreiben kann, kann eine Freigabe nicht selbst verbrauchen. Deshalb bucht der GM-Client nach. Ist kein GM online, bleibt die Freigabe bis zur nächsten GM-Anmeldung als "übernommen, wird verbucht" sichtbar. `checkCommit` verhindert in dieser Zeit eine zweite Anwendung, weil die Freigabe nicht mehr zur aktuellen Stufe passt.

## Offene Nachweise

- [ ] In einer echten Testwelt bestätigen, dass ein Spieler `game.settings.set("pf2e-cm", "approvals", ...)` nicht ausführen kann (Teil von POC-MOB).
- [ ] Verhalten bei zwei gleichzeitig angemeldeten GMs (nur `activeGM` verbucht).
