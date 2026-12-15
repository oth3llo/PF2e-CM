# Entwicklungsstand

**Stand:** 15. Dezember 2026, Modulversion 0.1.13

## Gates

| Gate | Stand | Was fehlt |
|---|---|---|
| G0 Grundlagen | teilweise | Referenzversionen festgelegt (unten). Offen: Hosting, Testgeräte und Browser, Testwelt mit Vergleichs-Actors. `compatibility.verified` wird erst nach bestandenem POC-MOB gesetzt. |
| G1 Mobile Runtime (POC-MOB) | Code fertig, **nicht in Foundry getestet** | Manueller Test nach der Checkliste unten |
| G2 Creation (POC-CRE) | nicht begonnen | |
| G3 Simulation (POC-SIM, POC-CHO) | nicht begonnen | Voraussetzung für den Planungseditor |
| G4 Commit (POC-TXN) | Schmaler Umfang beschlossen (15.12.2026): nur Stufenzahl übernehmen. Paket 1 (Logik) und Pakete 2/3 (Adapter, Welteinstellung, Oberfläche, 0.1.6) fertig, in Node getestet | Foundry-Test 0.1.6 bestanden bis auf T3 (zwei Geräte) und das Zusammenspiel mit PF2e Leveler |
| G5 MVP-Abnahme | | |

## Referenzversionen (G0)

| Komponente | Version | Beleg |
|---|---|---|
| PF2e-System | 8.7.2 | neuester Tag `pf2e-8.7.2` in `foundryvtt/pf2e`, geprüft am 15.12.2026 |
| Foundry VTT | 14, mindestens Build 14.371 | `compatibility` in `system.pf2e.json` von PF2e 8.7.2: minimum und verified 14.371, maximum 14 |

Die Spielrunde nutzt nach eigener Angabe die jeweils aktuellen Versionen. Bei einem PF2e-Update vor dem Release die Tabelle und die Schnittstellenmatrix erneut prüfen, weil die PF2e-Interna (PF-01 bis PF-05) nicht als stabile API gelten.

## Umgesetzt

| Anforderung | Modul | Nachweis |
|---|---|---|
| ENTRY-001 bis 004, Start-Routing | `scripts/core/entry.js` | `tests/entry.test.js` (EN-01 bis EN-04) |
| PLAN-001 bis 005, sequenzielle Planung | `scripts/core/plan.js` | `tests/plan.test.js` (PLAN-01 bis PLAN-03) |
| RULE-003/004, `unknown` ist nie `valid` | `scripts/core/eligibility.js` | `tests/approval.test.js` |
| LVL-001 bis 004, LVL-007 Freigabe und Commit-Prüfung | `scripts/core/approval.js` | `tests/approval.test.js` (LVL-01 bis LVL-03) |
| POC-TXN Paket 1: `checkCommit` ohne Plan (`requirePlan: false`), Zweischritt-Übernahme und Wiederherstellungszustände | `scripts/core/approval.js`, `scripts/core/transaction.js` | `tests/transaction.test.js` (POC-TXN-01 bis 06) |
| POC-TXN Pakete 2/3: Commit-Adapter mit Schritt A/B und Nachprüfung, Abbruch, Welteinstellung `commitInModule`, Schaltfläche mit Bestätigung, Zustandsanzeige für Spieler und GM | `scripts/foundry/commit.js`, `scripts/ui/shell.js` | `tests/transaction.test.js` (POC-TXN-07), `tests/ui-smoke.test.js`; Foundry offen |
| RULE-001 (Teil, S1): Wahlplätze der nächsten Stufe aus der PF2e-Klasse (Talente, Fertigkeitssteigerung, Attributsteigerungen), Anzeige im Tab Entwicklung, nur lesend | `scripts/core/slots.js` (seit L4 nur noch in Tests; die Oberfläche nutzt `level-choices.js`) | `tests/slots.test.js` |
| L1: Leveler-Kernlogik (Klassen, Daten, Voraussetzungen, Systemprofile) übernommen, ohne direkte Foundry-Globals; noch nicht in der Oberfläche genutzt | `scripts/core/leveler/` (Herkunft und Änderungen in `README.md`, Lizenz MIT) | `tests/leveler/` (568 Leveler-Tests auf `node:test` plus Prüfung auf Foundry-Globals) |
| L2: Leveler-Talentlogik (Filter, Cache, Archetyp-Sperren) und Kompendium-Katalog übernommen; noch nicht in der Oberfläche genutzt | `scripts/core/leveler/feats/`, `compendiums/`, `access/player-content.js` | `tests/leveler/feats-*`, `compendiums-*` |
| L4: Planung der nächsten Stufe am Handy: Wahlen laut Klasse (Klassen-, Fertigkeits-, Allgemein-, Abstammungs-, Freier-Archetyp-Talent, Fertigkeitssteigerung, Attributsteigerungen mit Intelligenz-Bonus), Talentliste mit Levelers Sperren (unerfüllte Voraussetzung, schon genommen, offene Widmung, Archetyp-Sperre aus dem Journal, Seltenheit laut Einstellung) und "bitte prüfen"; GM-Übersicht zeigt Plan und Prüfliste. Plan im Benutzer-Flag `plans` (JSON je Actor-ID), nicht am Actor. Fertigkeitstalent-Einschränkung der Klasse (z. B. Stylish Tricks) wird durchgesetzt. Nicht enthalten: Zauber (Zauberklassen bleiben „unvollständig“), Zweitklasse, Mythic, ABP, schrittweise Attributsteigerungen, Auswahl innerhalb von Talenten (ChoiceSets: „gültig“ heißt deshalb noch nicht, dass Assurance o. Ä. eine Fertigkeit hat), Sprach-Seltenheit beim Intelligenz-Bonus | `scripts/core/level-choices.js`, `scripts/foundry/planning.js`, `scripts/ui/shell.js` | `tests/level-choices.test.js` (RULE-001 bis 003), `tests/ui-smoke.test.js` (L4); Foundry-Test SMOKETEST P1 bis P14 offen |
| L4b: Talent-Picker nach Bedienmustern von Pathbuilder 2e (nur Bedienung, nicht Aussehen): Reiter Klasse/Archetyp/Alle bei Klassentalenten; Antippen klappt die Beschreibung (von Foundrys TextEditor aufbereitet, sonst Text ohne Tags), Quelle, Voraussetzungen, Merkmale und Sperrgrund auf und markiert wählbare Talente; fester Balken "Abbrechen"/"Übernehmen" (gespeichert wird erst mit "Übernehmen"); Stufe als Kennzeichen, gesperrte Talente gedämpft hinter den wählbaren; Filter Nur wählbar, Stufe, Seltenheit, Merkmale (alle gewählten nötig); alles ohne Neuzeichnen der Liste (Fokus und Scrollposition bleiben). Planung: Kacheln je Wahlart mit offenen Pflichtplätzen, "Nicht gewählt" in der Warnfarbe. Feat-Katalog wird in IndexedDB zwischengespeichert (nur Kompendium-Talente; Schlüssel aus Welt, PF2e-, Modulversion, Sprache, Packs mit Indexgröße, aktiven Modulen und Spielerrechten und GM/Spieler; ein Eintrag; Welt-Kompendien mit Talenten sperren den Cache), Fehler dort stören nie. Vorladen startet spätestens 10 s nach "ready", auch wenn "babele.ready" nie kommt; kommt es danach, wird der Katalog verworfen und neu geladen. Markierung entfällt, wenn Reiter, Filter oder Suche das Talent ausblenden; Links in Beschreibungen sind am Handy abgefangen; Vollbild berücksichtigt safe-area | `scripts/core/level-choices.js` (`filterRows`), `scripts/core/catalog-key.js`, `scripts/foundry/feat-store.js`, `scripts/foundry/enrich.js`, `scripts/foundry/preload.js`, `scripts/ui/shell.js` | `tests/picker-filter.test.js`, `tests/catalog-key.test.js`, `tests/feat-store.test.js` (mit nachgebautem IndexedDB), `tests/enrich.test.js`, `tests/preload.test.js`, `tests/html.test.js`, `tests/ui-smoke.test.js` (L4b); Foundry-Test SMOKETEST L4b-1 bis L4b-20 offen |
| L5a: Auswahl von Talent-ChoiceSets direkt im Handy-Picker (Vorarbeit für L5): "Übernehmen" bei einem Talent mit PF2e-ChoiceSet (z. B. Assurance) öffnet im Picker einen Auswahlschritt mit den Optionen, die PF2e selbst führt (temporäres Item auf `actor.clone`, `prepareRuleElements`, `inflateChoices`, Prädikatsprüfung wie `preCreate`); mehrere abhängige Regeln nacheinander, Regeln mit nicht greifendem Prädikat werden wie bei PF2e übersprungen. Gespeichert wird typgetreu (String, Zahl, Objekt) im Planeintrag: `choiceSelections {Regelindex: {flag, value, label}}` und Leveler-kompatibel `choices {flag: value}`; L5 setzt später `rule.selection` daraus, dann überspringt PF2e seinen Dialog (`#getPreselection`). Planübersicht und GM-Übersicht zeigen "Name (Auswahl)". Ein geplantes Talent mit fehlender Auswahl (Pläne aus 0.1.13) zeigt "Auswahl fehlt", die Stufe bleibt "unvollständig". Klassifizierung der Talente lädt im Hintergrund (nur die gelisteten, wählbaren Zeilen, 6 parallel, im Speicher gecacht), der Picker wartet nie darauf. **Nicht möglich am Handy** (Talent gedämpft, Grund "Auswahl nur am Desktop möglich"): `ownedItems`, `query`, ChoiceSet nur mit `allowedDrops` (Drag and drop), `GrantItem` auf ein Talent, das selbst ein ChoiceSet hat, Regeln ohne Optionsliste, leere Optionslisten, Fehler beim Laden. Grenzen: Die Prädikate und Optionen werden gegen den aktuellen Actor geprüft, nicht gegen die geplanten Stufen davor; `GrantItem` mit dynamischer UUID (`{item\|...}`) wird nicht aufgelöst | `scripts/core/feat-choices.js`, `scripts/foundry/feat-choices.js`, `scripts/core/level-choices.js` (`storedFeat`, `applyChoice`), `scripts/core/plan-leveler.js` (`featChoices`), `scripts/foundry/planning.js`, `scripts/ui/shell.js` | `tests/feat-choices.test.js`, `tests/feat-choices-foundry.test.js` (PF2e nachgebaut), `tests/plan-leveler.test.js` (L5A-14), `tests/ui-smoke.test.js` (L5A-30 bis 35); Foundry-Test SMOKETEST L5a-1 bis L5a-9 offen |
| L4b-T: Tablets: Erkennung über Touch (`pointer`/`any-pointer: coarse` ohne Hover) und Breite, iPad im Desktop-Modus über Touchpunkte; Shell passt sich beim Drehen und Fenstergrößenwechsel an (SMOKETEST V13–V17), Foundry-Test offen | `scripts/ui/shell.js` (`isMobileViewport`, `#fitViewport`) | `tests/ui-smoke.test.js` (UX-001 tablet) |
| L3: Levelers Planmodell und Planprüfung übernommen (ohne Schreibzugriffe auf Actors); Brücke zu `plan.js`: Levelers Prüfung bewertet jede Stufe (Warnungen blockieren; nicht prüfbare Voraussetzungen blockieren nicht, sondern gehen als „bitte prüfen“ an die GM-Freigabe; `featPrerequisites` für die Talentauswahl), PLAN-001 erzwingt die Reihenfolge; noch nicht in der Oberfläche genutzt, Speicherort der Pläne offen | `scripts/core/leveler/plan/`, `scripts/core/plan-leveler.js` | `tests/plan-leveler.test.js` (PLAN-001, PLAN-004, RULE-003), `tests/leveler/plan-*` |
| GM-001 Übersicht mit Freigaben und Abweichungen | `scripts/ui/shell.js`, `scripts/foundry/gm.js` | `tests/ui-smoke.test.js` (nur mit nachgebauten Foundry-Objekten) |
| SET-001 (Teil), SET-003 Einrichtung ohne Änderung an Usern/Actors | `scripts/ui/setup-app.js` | `tests/ui-smoke.test.js` |
| UX-001 Shell mit drei Tabs, 44px Touch-Ziele | `scripts/ui/shell.js`, `styles/pf2e-cm.css` | nur in Foundry prüfbar |

Bewusst **nicht** umgesetzt, weil ein PoC vorausgeht: Quellenauswahl (SET-004/005), Charaktererstellung, Planungseditor, Regelprüfung gegen PF2e-Daten, Übernahme eines Level-ups.

POC-TXN, schmaler Umfang (Entscheidung Jules, 15.12.2026): Das Modul schreibt nach Freigabe und Bestätigung nur `system.details.level.value`. PF2e 8.7.2 passt dabei Trefferpunkte an und legt Klassenmerkmale der neuen Stufe an (`CharacterPF2e._preUpdate`), und zwar bevor die Stufe gespeichert ist. Talente und Steigerungen bleiben leer, bis sie im PF2e-Bogen gewählt werden. Ablauf: Schritt A setzt das Flag `pendingOperation`, Schritt B schreibt Stufe, `appliedOperations` und löscht das Flag in einem Update. Ein gesetztes Flag blockiert eine zweite Übernahme. Ist es älter als 60 Sekunden und die Stufe unverändert, gilt der Vorgang als gescheitert (Wiederholen oder Abbrechen); hat jemand anderes die Stufe gesetzt, wird nichts als Modulvorgang verbucht. Nachtrag in ADR-001. Unabhängig von ADR-002.

Bekanntes Restrisiko (Review 15.12.2026): Foundry kennt kein Compare-and-swap. Bestätigen zwei Geräte desselben Spielers innerhalb etwa einer Netzwerk-Rundreise, können beide Schritt B ausführen. Die Stufe bleibt richtig (absolut gesetzt), aber PF2e kann Klassenmerkmale doppelt anlegen, weil es nur die lokale Kopie auf vorhandene Merkmale prüft. Eine Versuchs-ID im Marker (`attemptId`) bricht ab, wenn ein anderes Gerät seinen Marker danach geschrieben hat; das verkleinert das Fenster, schließt es aber nicht. Zeitgrenze 60 s nach Serverzeit (`game.time.serverTime`).

Entscheidung Jules (15.12.2026): Die Konfliktprüfung vergleicht weiter den gesamten Bearbeitungsstand des Actors (`_stats.modifiedTime`), nicht nur Stufe und Klasse. Eine Ablehnung entsteht nur bei einer Änderung zwischen Antippen und Bestätigen; das gilt als selten genug. Aktuelle LP bleiben bei der Übernahme erhalten (PF2e addiert die Differenz der maximalen LP).

## Architektur

```
scripts/core/     reine Logik, keine Foundry-Globals, in Node getestet
scripts/foundry/  Lese-Adapter und GM-Operationen (schreiben nur Welteinstellungen)
scripts/ui/       ApplicationV2-Fenster, rendern HTML über core/html.js (escaped)
scripts/main.js   Hooks: init, ready, updateActor, renderActorDirectory
```

Einziger Code, der auf einen Actor schreibt: `scripts/foundry/commit.js` (POC-TXN), nur wenn der GM die Welteinstellung `commitInModule` einschaltet (Standard aus). Er schreibt `system.details.level.value` und die Flags `pf2e-cm.pendingOperation` und `pf2e-cm.appliedOperations`. Sonst schreibt das Modul nur die Welteinstellungen `setup`, `approvals` und `levelLedger`, ausgelöst durch GM-Aktionen.

Autoritätsmodell: `docs/adr/ADR-001-autoritaetsmodell.md`.

## POC-MOB: manuelle Prüfung in Foundry

Voraussetzung: Kopie einer Welt oder eine leere Testwelt mit PF2e, mindestens ein GM, zwei Spielerkonten, drei Charakter-Actors (Spieler A besitzt zwei, Spieler B einen, Spieler B hat zusätzlich Observer-Recht auf einen von A).

Installation über die Manifest-URL nach dem ersten Release, oder vorher den Ordner `pf2e-cm` (Inhalt von `dist/module.zip`) nach `Data/modules/` kopieren.

| Nr | Schritt | Erwartung |
|---|---|---|
| M1 | GM aktiviert Modul, lädt Welt | Hinweis "bitte zuerst die Einrichtung abschließen" |
| M2 | GM: Einstellungen, Modul, "Einrichtung öffnen" | Liste aller Charaktere mit Stufe und Besitzern, kein Actor verändert |
| M3 | GM schließt Einrichtung ab | Übersicht zeigt alle Charaktere "Stufe entspricht dem erfassten Stand" |
| M4 | Spieler A meldet sich am Smartphone an | Shell öffnet sich bildschirmfüllend, Auswahl mit zwei Charakteren |
| M5 | Spieler B am Smartphone | Eigener Charakter öffnet direkt, der Observer-Actor erscheint nicht (EN-04) |
| M6 | GM gibt für Spieler B Stufe N+1 frei | Bei Spieler B erscheint im Tab Entwicklung "Stufe N+1 ist freigegeben", ohne Neuladen |
| M7 | Spieler B ändert die Stufe über den normalen PF2e-Bogen auf N+1 | GM-Übersicht: Freigabe verbucht, wieder "entspricht dem erfassten Stand" |
| M8 | Spieler A ändert die Stufe ohne Freigabe | GM-Übersicht: "Stufe ohne Freigabe geändert" (LVL-05) |
| M9 | Spieler A in der Browserkonsole: `game.settings.set("pf2e-cm","approvals",{})` | Foundry verweigert (LVL-06) |
| M10 | Spieler am Tablet quer, Reload mitten in der Shell | Shell bedienbar, nach Reload wieder erreichbar (Button in der Actor-Seitenleiste) |
| M11 | Tab "Mehr", Abmelden | Zurück auf die Join-Seite |

### Ergebnisse

| Datum | Version | Schritte | Ergebnis |
|---|---|---|---|
| 15.12.2026 | 0.1.0 | M1 bis M5 | bestanden (Shell öffnet sich am Handy automatisch, Observer-Actor wird ausgeblendet) |
| 15.12.2026 | 0.1.0 | Tabs | Fehler: Tab "Entwicklung" ließ sich nicht öffnen (Aktionsname `tab` kollidiert mit ApplicationV2). Behoben in 0.1.1 |
| 15.12.2026 | 0.1.0 | Handy, dunkles Foundry-Schema | Fehler: Shell-Hintergrund durchsichtig, andere Fenster scheinen durch. Behoben in 0.1.1 |
| 15.12.2026 | 0.1.1 | Tabs am Handy | bestanden (Tab Entwicklung öffnet sich; vorher lief nach dem Release noch 0.1.0, erst Modul-Update in Foundry und Neuladen am Handy laden die neue Version) |
| 15.12.2026 | 0.1.1 | M6, GM-Seite | bestanden (Übersicht zeigt "Stufe 2 freigegeben, noch nicht übernommen") |
| 15.12.2026 | 0.1.1 | M6, Spielerseite | Anzeige bestanden ("Stufe 2 ist von der Spielleitung freigegeben"); Aktualisierung ohne Neuladen noch zu bestätigen |
| 15.12.2026 | 0.1.1 | M7 am Handy | Fehler: PF2e-Bogen behält Desktopgröße, ragt über den Bildschirm und lässt sich nicht scrollen, Stufe im Kopf nicht erreichbar. Behoben in 0.1.2 (Bögen werden im Handymodus auf Bildschirmgröße gesetzt) |
| 15.12.2026 | 0.1.1 | M7 am Rechner (Player3) | bestanden (Stufe im PF2e-Bogen auf 2, GM-Übersicht wieder "entspricht dem erfassten Stand") |
| 15.12.2026 | 0.1.1 | M8 | bestanden ("Stufe ohne Freigabe geändert") |
| 15.12.2026 | 0.1.1 | M9 | bestanden (Server verweigert: "SocketError: User Player2 lacks permission to update Setting", Freigabe bei A bleibt in der GM-Übersicht) |
| 15.12.2026 | 0.1.1 | M10 am Handy quer (725x331) | bestanden (Tabs bedienbar, Shell öffnet nach Reload von selbst). Störung: Foundrys Kernwarnung "requires usable window dimensions of 1024px by 768px" liegt über den Tabs und kommt bei jedem Laden wieder; ab 0.1.2 auf Touch-Geräten unterdrückt |
| 15.12.2026 | 0.1.1 | M11 | bestanden (Abmelden führt auf die Join-Seite) |
| 15.12.2026 | 0.1.1 | Hintergrund am Handy, Schema Interface und Application "dark" | bestanden (Shell deckend hell, nichts scheint durch) |
| 15.12.2026 | 0.1.2 | M6 ohne Neuladen | bestanden (Freigabe erscheint und verschwindet am Handy ohne Neuladen) |
| 15.12.2026 | 0.1.2 | M7 am Handy | Fehler: PF2e-Bogen scrollt trotz Anpassung an die Bildschirmgröße weiterhin nicht. Entscheidung Jules: bei Phase 1 bleiben, kein eigener Bogen (PROD-005). Ab 0.1.3 fehlt der Button zum PC-Bogen am Handy, Anpassung aus 0.1.2 entfernt; die Stufe übernimmt später das Modul selbst (nach POC-TXN) |
| 15.12.2026 | 0.1.2 | Kernwarnung am Handy | teilweise: erscheint kurz und wird nach etwa einer Sekunde entfernt. 0.1.3 entfernt sie schon beim Einfügen ins DOM |
| 15.12.2026 | 0.1.3 | Kernwarnung am Handy, kein Bogen-Button am Handy | bestanden (im Inkognito-Tab; im normalen Tab lief noch das alte Skript aus dem Browser-Cache, obwohl der Tab "Mehr" 0.1.3 zeigte) |
| | 0.1.4 | Nach Update am Handy im normalen Tab (nicht Inkognito) neue Skripte geladen | offen |
| 15.12.2026 | 0.1.5 | Tab Entwicklung bei erteilter Freigabe: kein "nicht vollständig und gültig geplant" mehr, stattdessen Hinweis auf den PF2e-Bogen am Rechner. Nach Umstellen bei abgemeldetem GM: "Stufe N ist übernommen", kein erneuter Hinweis | bestanden (Handy im privaten Tab, Kurzprüfung D2 bis D7 und Verbuchung nach GM-Anmeldung) |
| 15.12.2026 | 0.1.6 | POC-TXN in Testwelt: Einstellung an, Übernahme am Handy, Doppeltippen, Änderung während des Dialogs, Flugmodus mit Wiederherstellung, Einstellung aus (SMOKETEST T0, T1, T2, T4, T5, T7) | bestanden; bei T4 abgelehnt mit "Charakter wurde seit der Prüfung geändert" (erwartet). Offen: T3 (zwei Geräte gleichzeitig), Zusammenspiel mit PF2e Leveler. Hinweis: Option erschien erst nach dem Laden des neuen Codes |
| 15.12.2026 | 0.1.7 | Tab Entwicklung zeigt die Wahlen der nächsten Stufe (D2b) | bestanden |
| | 0.1.12 | Talent-Picker, Katalog-Cache, Vorladen (SMOKETEST L4b-1 bis L4b-20) | offen |
| 15.12.2026 | 0.1.12 | Talent-Picker, Cache | L4b 1–4 bestanden. Fehler: Leiste „Abbrechen/Übernehmen“ saß über dem unteren Rand (sticky stoppt am Innenabstand des Scrollbereichs), behoben in 0.1.13. Cache griff nie: `game.babele.initialized` ist `undefined`, der Schlüssel war deshalb immer leer; ab 0.1.13 Namensprobe aus dem Index im Schlüssel, Speichern nur, wenn Katalog und Index gleich heißen. Laden ohne Cache 4–5 s. Ein Screenshot zeigte noch den alten Picker (Gruppenüberschrift, roher Schlüssel `PF2ECM.Plan.Group.class`): veraltete Skripte im Browser-Cache |
| 15.12.2026 | 0.1.10 | Laden, P4 auf Deutsch | Laden deutlich schneller, Tabs reagieren. P4 weiter fehlgeschlagen: „Verbesserter Vertrauter“ gesperrt mit „Ein Vertrauter“. Wahrscheinliche Ursache: Die Prüfung übersetzter Voraussetzungen war nur mit aktivem Modul „babele“ eingeschaltet. Ab 0.1.11 an jedem Client, dessen Sprache nicht Englisch ist; die Konsole meldet `feat catalog: … translated prerequisites on/off`. Ob übersetzt ist, entscheidet zuerst der Katalog (Babele-Flags, Namen passen nicht zu englischen Slugs), sonst die Client-Sprache. Jules (15.12.): „Ein Vertrauter“ soll sperren, solange kein Vertrauter da ist; deutsche Artikel werden abgetrennt, „Ein Vertrauter“ prüft also das Talent „Vertrauter“ (Familiar). Ein Klassenmerkmal oder Talent, dessen Slug den Begriff enthält (z. B. `witch-familiar`), zählt ebenfalls. Dasselbe gilt für andere Artikel-Texte wie „ein Tiergefährte“. Risiko: Gefährten oder Vertraute aus Merkmalen mit anderem Slug (z. B. aus Widmungen) werden gesperrt statt „bitte prüfen“ |
| 15.12.2026 | 0.1.9 | Tabs am Handy | Fehler: Tabs „Entwicklung“ und „Mehr“ reagierten nicht. Ursache: Die Ansicht wartete beim Zeichnen auf den ganzen Talentkatalog (Sekunden am Handy), und ApplicationV2 stellt jedes weitere Zeichnen dahinter an. Fix in 0.1.10 (Foundry-Test offen): Katalog lädt im Hintergrund, danach wird neu gezeichnet. Zweite Ursache für die Dauer: Levelers Kompendium-Suche holte nacheinander einen frischen Index jedes Kompendiums der Welt (auch Ausrüstung, Bestiarien). Ab 0.1.10 werden Talent-Kompendien aus dem Index bestimmt, den Foundry ohnehin im Speicher hat, und der Katalog lädt 3 s nach dem Start im Hintergrund vor. Der Talent-Picker zeigt wie Levelers Picker einen Ladehinweis und zeichnet nach dem Laden neu, statt zu blockieren |
| 15.12.2026 | 0.1.8 | Planung am Handy, Magier 1 → 2, Klassentalent | Fehler: Enhanced Familiar fehlte in der Liste. Ursache: Klassentalente enthalten alle Widmungen der Stufe, alphabetisch sortiert, und die Liste zeigt nur 80. Behoben in 0.1.9 (eigene Klassentalente zuerst). Zweiter Befund: Spieler mit Foundry auf Deutsch sieht übersetzte Talentnamen (Babele), die Suche nach dem englischen Namen fand nichts; ab 0.1.9 sucht sie auch im Originalnamen. Dritter Befund (Screenshot): Levelers Parser liest übersetzte Voraussetzungen als Talentnamen, „Ein Vertrauter“ galt als fehlendes Talent, Verbesserter Vertrauter war gesperrt statt „bitte prüfen“. Ab 0.1.9 kennt die Prüfung bei aktiver Übersetzung den Talentkatalog (`prerequisites/feat-names.js`): ein übersetzter Talentname wird weiter geprüft (auch gegen den englischen Slug), ein Text, der kein Talent benennt, ist „bitte prüfen“. Folge: in deutschen Welten zeigen mehr Talente „bitte prüfen“ (Orden, Klassenmerkmale); englische Welten unverändert. Familiar Conduit ist ein Talent des Archetyps Familiar Master (Stufe 4) und gehört nicht in diese Liste |

Hinweis für künftige Tests: Der Tab "Mehr" zeigt die Version vom Server, nicht die des geladenen Skripts. Nach einem Update am Handy Websitedaten der Foundry-Adresse löschen oder im Inkognito-Tab testen. Ab 0.1.4 hängt das Release-Paket die Version an alle relativen Imports (`shell.js?v=0.1.4`), sodass Browser nach einem Update die neuen Skripte holen. Ausgenommen sind `scripts/main.js` und die CSS-Datei, die Foundry direkt aus `module.json` lädt; dort bleibt der Cache ein Restrisiko.

Für die Kurzprüfung nach jedem Build gibt es zusätzlich `docs/SMOKETEST.md` (jeder Tab, jede Aktion, Darstellung).

Bitte für jeden Schritt Gerät, Browser, Ergebnis und bei Fehlern die Konsolenausgabe (F12) notieren. Das Ergebnis entscheidet, ob G1 bestanden ist.

## Entscheidungen 15.12.2026 zum Stufenaufstieg

- PF2e Leveler wird in Foundry weder installiert noch vorausgesetzt. Seine Kernlogik wird übernommen und selbst gepflegt (ADR-002, Entscheidung).
- Zielbild: Alles, was Leveler kann, soweit sinnvoll, mit einer Oberfläche für Smartphone und Tablet.
- Einstieg: die nächste Stufe (N+1), zuerst Klassen ohne Zauber.
- Pläne liegen im Benutzer-Flag des planenden Spielers (L4), nicht am Actor: Bis L5 schreibt das Modul außer der Stufenübernahme nichts auf Actors. Ein Plan ist Vorbereitung; maßgeblich bleibt die Freigabe in den Welteinstellungen (ADR-001). Bei mehreren Besitzern zeigt die GM-Übersicht den zuletzt geänderten Plan.
- Voraussetzungen wie in Levelers Talentauswahl (Jules, Karte am 15.12.2026): Talente mit unerfüllter Voraussetzung sind nicht wählbar; Talente mit nicht prüfbarer Voraussetzung sind wählbar, als „bitte prüfen“ markiert und in der GM-Freigabe sichtbar. Die Stufe blockiert nur bei Levelers Warnungen, etwa wenn eine spätere Änderung ein gewähltes Talent ungültig macht. RULE-003 gilt damit je Talent (Status „unbekannt“), nicht je Stufe; das ist eine bewusste Auslegung des PRD.
- Leveler (MIT) wird als Kernlogik übernommen, das sind etwa 20.000 Zeilen ohne Oberfläche, mit Lizenzhinweis. Die Oberfläche wird neu gebaut. Plan: Projektdatei `plans/Stufenaufstieg-mobil-plan.md`. L1 bis L3 erledigt; als Nächstes L4.

## Nächste Schritte

1. Foundry-Test 0.1.8 (SMOKETEST P1 bis P14).
2. **L5:** Übernahme mit Talenten: geplante Talente und Steigerungen beim Übernehmen auf den Actor schreiben (erweitert POC-TXN). Vorher: Levelers Prüftexte übersetzen. Talentbeschreibung im Picker (L4b) und Auswahl innerhalb von Talenten (L5a, Foundry-Test offen) sind umgesetzt; L5 muss die gespeicherten Auswahlen als `rule.selection` auf das neue Talent setzen (`presetChoiceSelections`) und in Foundry prüfen, dass PF2e den Dialog überspringt. Bei `filter`-Abfragen (maxTakable) und `attacks` (Waffen-Slugs) kann sich die Optionsliste bis zur Übernahme ändern; dafür braucht L5 den Dialog-Wächter (PickAThingPrompt abfangen, zurückrollen, Talent als "am Desktop wählen" melden). Bekannte Abweichung: Talente aus Zusatz-Archetypen nutzen noch nicht Levelers eigenen Build-State und `waivedPrerequisites`.
3. G0 abschließen: Hosting, Testgeräte und Browser, Testwelt.
4. In der Testwelt POC-MOB (M1 bis M11) durchführen und zusätzlich pf2e-leveler am Smartphone ausprobieren (Wizard öffnen, Klasse wählen, Planer öffnen, eine Stufe planen).
5. Erstes Release `v0.1.0` taggen, sobald M1 bis M5 bestehen.
