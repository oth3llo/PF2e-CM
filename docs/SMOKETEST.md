# Smoke-Test in Foundry

Kurzprüfung von Hand nach jedem Build, der in eine Welt geht. Sie deckt jeden Tab, jede Schaltfläche und die Darstellung ab, Dauer etwa 20 Minuten. Der ausführliche Abnahmetest für G1 bleibt POC-MOB (M1 bis M11 in `ENTWICKLUNGSSTAND.md`); die Spalte "M" verweist darauf, wo sich ein Schritt überschneidet.

Stand des Codes: 0.3.11. Wenn sich Tabs, Aktionen oder Texte ändern, diese Datei im selben Commit anpassen.

## Aufbau

- Testwelt mit PF2e 8.7.2 auf Foundry 14 (ab 14.371), Modul aktiv, Sprache Deutsch.
- Konten: GM, Spieler A (besitzt zwei Charaktere), Spieler B (besitzt einen, Observer auf einen von A), Spieler C (besitzt keinen).
- Ein Charakter heißt `<b>Test</b> & "Quote"`, damit die Escape-Prüfung (V8) etwas zu sehen hat.
- Geräte: Desktop-Browser für den GM, ein Smartphone hochkant, ein Tablet quer.
- Konsole (F12, am Handy über Remote-Debugging) offen lassen. Jede rote Meldung mit `pf2e-cm` ist ein Fehler, auch wenn die Oberfläche richtig aussieht.

Zum Zurücksetzen auf "nicht eingerichtet": als GM in der Konsole `game.settings.set("pf2e-cm","setup",{complete:false,revision:0,completedAt:null})`, außerdem `levelLedger`, `syncLedger` und `syncTarget` auf `{}`. Freigaben gibt es ab 0.3.3 nicht mehr (ADR-003).

## Start und Einstieg

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| S1 | M1 | GM lädt die Welt im Zustand "nicht eingerichtet" | Hinweis "Bitte zuerst die Einrichtung abschließen"; Konsole zeigt `pf2e-cm \| ready (0.3.3)` | |
| S2 | | Seitenleiste Actors, als GM und als Spieler | Schaltfläche "Character Manager" mit Handy-Symbol im Kopf der Liste, genau einmal (auch nach Wechsel zwischen Seitenleisten-Tabs) | |
| S3 | | Spieler am Desktop lädt die Welt | Shell öffnet sich nicht von selbst | |
| S4 | M4 | Spieler am Smartphone lädt die Welt | Shell öffnet sich von selbst, bildschirmfüllend | |
| S5 | | Spieler: Einstellungen, Modul, "Auf Mobilgeräten automatisch öffnen" aus, neu laden am Smartphone | Shell öffnet sich nicht; über die Seitenleisten-Schaltfläche weiter erreichbar | |

## Einrichtung (nur GM)

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| E1 | M2 | Einstellungen, Modul, "Einrichtung öffnen" | Fenster "Einrichtung" mit Hinweistext, Abschnitt "Quellen und Varianten" (nur Text), Liste aller Charaktere mit Stufe und Spieler-Besitzern | |
| E2 | | Charakter ohne Spieler-Besitzer in der Liste | Zeigt "kein Spieler als Besitzer" | |
| E3 | | Spieler C existiert | Zeile "Ohne eigenen Charakter: C" | |
| E4 | M3 | "Einrichtung abschließen" | Meldung "Einrichtung abgeschlossen.", Fenster zeigt den Status und "Einrichtung erneut öffnen". Kein Actor geändert (Änderungszeit im Actor unverändert) | |
| E5 | | "Einrichtung erneut öffnen" | Schaltfläche wechselt zurück auf "Einrichtung abschließen"; eine offene Spieler-Shell zeigt ohne Neuladen "noch nicht eingerichtet" | |
| E6 | | Wieder abschließen | Bereits erfasste Stufen bleiben, offene Abweichungen bleiben offen (LVL-007) | |
| E7 | | Als Spieler in der Konsole `game.modules.get("pf2e-cm").api.openSetup()` und "Einrichtung abschließen" | Fehler als Meldung oder in der Konsole, Einstellung `setup` bleibt unverändert | |

## Tab "Charakter", Spieler

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| C1 | | Spieler, Einrichtung nicht abgeschlossen | "Die Spielleitung hat den Character Manager noch nicht eingerichtet." | |
| C2 | M4 | Spieler A (zwei Charaktere) | "Charakter wählen", zwei Zeilen mit Bild, Name, Stufe; zuletzt geöffneter oder zugewiesener Charakter hervorgehoben | |
| C3 | | A tippt einen Charakter | Karte mit Bild, Name, Stufe, Abstammung · Klasse und "Charakter wechseln". Am Handy oder Tablet keine Schaltfläche "Charakterbogen öffnen" (seit 0.1.3) | |
| C4 | | Am Desktop: "Charakterbogen öffnen" | PF2e-Bogen erscheint vor der Shell, nicht dahinter | |
| C5 | | "Charakter wechseln" | Zurück zur Auswahl, vorher gewählter Charakter hervorgehoben | |
| C6 | | Shell schließen, neu öffnen | Auswahl wieder da, letzte Wahl hervorgehoben | |
| C7 | M5 | Spieler B (ein eigener, ein Observer) | Eigener Charakter öffnet direkt, keine Wechsel-Schaltfläche, Observer-Charakter nirgends sichtbar | |
| C8 | | Spieler C (kein Charakter) | "Du besitzt noch keinen Charakter" und Hinweis, dass die Erstellung noch fehlt | |
| C9 | | GM ändert Stufe oder Namen des offenen Charakters | Karte aktualisiert sich ohne Neuladen | |

## Tab "Entwicklung", Spieler

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| D1 | | Tab antippen, ohne gewählten Charakter (A in der Auswahl) | "Wähle zuerst einen Charakter." | |
| D2 | | Charakter mit Klasse auf Stufe N, Stufe N+1 in der Liste "Stufen" aufklappen (ab 0.3.0, vorher Überschrift "Stufe N+1 planen") | Eine Zeile je Wahl laut Klasse (z. B. Stufe 2: Klassentalent, Fertigkeitstalent; Stufe 5: Abstammungstalent, Fertigkeitssteigerung, 4 Attributsteigerungen), jeweils "offen" und "Wählen". Zauber und andere nicht unterstützte Wahlen zeigen "am Rechner wählen" | |
| D3 | | Keine Zielstufe über der Bogenstufe (ab 0.3.3) | "Die Spielleitung hat noch keine neue Stufe festgelegt. Du kannst trotzdem vorausplanen." Keine Schaltfläche "Stufe übernehmen" | |
| D4 | | GM setzt die Gruppenstufe auf N+1, Spieler hat den Tab offen | Ohne Neuladen: "Zielstufe: N+1." und "Plane bis Stufe N+1. Die Spielleitung spielt deine Planung beim nächsten Abgleich in den Bogen ein." | |
| D5 | | Eine Stufe bis zur Zielstufe ist im Plan ungültig (z. B. Talent geplant, dessen Voraussetzung auf einer früheren geplanten Stufe wegfällt) | Zusätzlich in Warnfarbe: "Stufe X ist im Plan ungültig. Überarbeite sie, sonst spielt der Abgleich nur die Stufen davor ein." | |

## Stufen 1 bis 20 und Folgen von Änderungen (M1, M2, ab 0.3.0)

Am Handy im privaten Tab, Tab "Mehr" zeigt 0.3.0. Testcharakter: Kämpfer auf Stufe 5 (nach dem L5-Test), Klasse ohne Zauber. Kämpfer haben Fertigkeitssteigerungen auf ungeraden Stufen ab 3, Fertigkeitstalente auf geraden Stufen, Attributsteigerungen auf 5, 10, 15, 20.

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| ST1 | | Tab "Entwicklung" öffnen | Oben "Stufenaufstieg" mit der Zielstufe (ab 0.3.3). Darunter "Stufen": 20 Zeilen untereinander. Nur Stufe 5 ist aufgeklappt, Rahmen und Titel in der Akzentfarbe, Marke "aktuelle Stufe". Stufen 1 bis 4 zeigen "erreicht", 6 bis 20 "planbar" oder ihren Stand | |
| ST2 | | Stufe 5 ansehen | Talente der Stufe aus dem Bogen (z. B. Klassentalent, Abstammungstalent) und die 4 Attributsteigerungen. Bei "Fertigkeitssteigerung" steht "PF2e speichert nicht, auf welcher Stufe gesteigert wurde". Keine Schaltflächen zum Ändern | |
| ST3 | | Stufe 1 aufklappen | Abstammung, Herkunft, Hintergrund, Klasse; Talente der Stufe 1 und die Attributsteigerungen der Erstellung | |
| ST4 | | Nach unten scrollen, Stufe 12 antippen, erneut antippen | Klappt auf und wieder zu, die Liste bleibt an derselben Stelle (ab 0.3.1); Stufe 5 bleibt offen | |
| ST5 | | Stufe 9 aufklappen, ohne Stufe 6 bis 8 zu planen; Abstammungstalent wählen (Kämpfer: Klassentalente nur auf geraden Stufen) und "Übernehmen" | Kein Popup (erste Wahl ohne Folgen). Zurück in der Liste ist Stufe 9 offen, die Zeile zeigt das Talent | |
| ST6 | | Stufe 7: Fertigkeitssteigerung auf eine Fertigkeit, die im Bogen "Geübt" ist (z. B. Athletik → Experte). Stufe 8: Fertigkeitstalent mit Voraussetzung "Experte in Athletik" (über "Nur wählbare" prüfen, dass es wählbar ist). Stufe 9: Fertigkeitssteigerung Athletik → Meister | Alle drei gespeichert, kein Popup | |
| ST7 | | Stufe 7, Fertigkeitssteigerung "Ändern", "Athletik" durch eine andere Fertigkeit ersetzen | Popup "Änderung bestätigen": "Stufe 7, Fertigkeitssteigerung: „Athletik: Experte“ wird durch „…“ ersetzt." Darunter die Liste: Stufe 8 Fertigkeitstalent (Name), Stufe 9 Fertigkeitssteigerung (Athletik: Meister) | |
| ST8 | | Im Popup abbrechen | Nichts geändert, die Auswahl bleibt offen; "Zurück" zeigt Stufen 7 bis 9 wie vorher | |
| ST9 | | ST7 wiederholen und bestätigen | Stufe 7 zeigt die neue Fertigkeit. Stufen 8 und 9 sind aufgeklappt, das Fertigkeitstalent und die Steigerung stehen auf "Nicht gewählt", Marke "unvollständig" und "1 offen" im Titel | |
| ST10 | | Ein gewähltes Talent ohne Folgen über "Auswahl entfernen" löschen | Popup "Auswahl entfernen?" mit "… wird entfernt.", ohne Liste. Abbrechen ändert nichts, Bestätigen leert die Zeile | |
| ST11 | | Stufe 10, Attributsteigerungen mit Intelligenz, Zusatzfertigkeit und Sprache wählen, speichern. Dann Intelligenz abwählen und speichern | Popup listet "Stufe 10 · Zusatz durch Intelligenz: (Fertigkeit), (Sprache)" | |
| ST12 | | Stufe 6 vollständig planen, GM setzt Zielstufe 6 und gleicht ab (ab 0.3.3, wie S2-5) | Eingespielt. Danach ist Stufe 6 die aktuelle Stufe (aufgeklappt, hervorgehoben), die Pläne für 7 bis 10 bleiben erhalten | |
| ST13 | | Entwicklung, Stufe 9 aufklappen, bis zu einer offenen Wahl scrollen, Picker öffnen, "Zurück" | Die Liste steht an derselben Stelle, Stufe 9 ist noch offen (ab 0.3.2) | |
| ST14 | | Wie ST13, im Picker ein Talent markieren, "Übernehmen" (Popup mit Ja bestätigen) | Die Liste steht an derselben Stelle, Stufe 9 offen, Talent eingetragen (ab 0.3.2) | |

## Zielstufen und Vorschau des Abgleichs (M3 S1, ab 0.3.1, nur GM am Rechner)

Schreibt nichts in Bögen. Vorher: ein Spieler hat für seinen Charakter die nächste Stufe teilweise geplant.

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| Z1 | | Einstellungen, Modul, "Zielstufen und Vorschau" (oder in der Shell, Tab "Charakter", gleichnamiger Knopf) | Fenster mit "Gruppenstufe" ausgewählt, Auswahl "Gruppenstufe: keine". Je Charakter der Gruppe "Bogen: Stufe N → Ziel: Stufe N" und "Nichts zu tun" | |
| Z2 | | Gruppenstufe auf N+1 stellen | Ohne Speichern-Knopf gespeichert. Je Charakter "Ziel: Stufe N+1", darunter Stufe N+1 mit den geplanten Wahlen (z. B. "Klassentalent: …"), offene Wahlen in Warnfarbe "offen: …", nicht planbare als "am Rechner: …". Bei offenen Wahlen der Hinweis, dass die Stufe trotzdem gesetzt wird | |
| Z3 | | Gruppenstufe unter die Stufe eines Charakters stellen | Dieser Charakter zeigt "Nichts zu tun" (es wird nie abgesenkt) | |
| Z4 | | "Stufe je Charakter" wählen | Je Charakter eine eigene Auswahl 1 bis 20; ein Charakter auf N+2 zeigt zwei Stufen in der Vorschau | |
| Z5 | | Spieler ändert am Handy eine Wahl, GM-Fenster ist offen | Vorschau zeigt nach kurzem Neuladen des Fensters die neue Wahl | |
| Z6 | | Bogen prüfen | Kein Charakter hat sich verändert | |

## Planung der nächsten Stufe am Handy (L4, ab 0.1.8)

Vorher am Handy einen privaten Tab nutzen oder die Seite neu laden, damit 0.2.3 läuft (Tab "Mehr" zeigt die Version).

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| P1 | | Bei "Klassentalent" auf "Wählen" | Kurz nach dem Weltstart ggf. Hinweis "Talente werden geladen", "Zurück" und Tabs bleiben bedienbar (ab 0.1.10). Dann Liste mit Suchfeld, Filtern, Talentname und Stufe; höchstens 80 Einträge, Hinweis "x von y Talenten". Klassentalente haben Reiter "Klasse" (Start), "Archetyp" (Widmungen und Archetyp-Talente) und "Alle" (ab 0.1.12; vorher Gruppenüberschriften); Genaueres unter L4b | |
| P2 | | Ins Suchfeld tippen, auch schnell mehrere Buchstaben | Liste filtert sich beim Tippen, kein Zeichen geht verloren, die Tastatur bleibt offen (auch auf dem iPhone) | |
| P2b | | Swashbuckler auf einer Stufe mit Stylish Tricks, Fertigkeitstalent | Talente anderer Fertigkeiten ausgegraut mit "auf dieser Stufe nur Fertigkeitstalente für: ..." | |
| P3 | | Ein Talent mit unerfüllter Voraussetzung suchen (z. B. ein Talent, das "Experte in ..." verlangt, bei geübter Fertigkeit) | Eintrag gedämpft und hinter den wählbaren, darunter "Voraussetzung fehlt: ..."; ab 0.1.12 lässt er sich zum Lesen aufklappen, aber nicht markieren | |
| P4 | | Ein Talent mit Freitext-Voraussetzung suchen (z. B. Magier Stufe 1 → 2, Klassentalent "Enhanced Familiar", Voraussetzung "a familiar"; auf Deutsch "Verbesserter Vertrauter", "Ein Vertrauter") | Englisch: Eintrag wählbar, Markierung "bitte prüfen" mit dem Voraussetzungstext. Deutsch (ab 0.1.11): ohne Talent "Vertrauter" gesperrt mit "Ein Vertrauter", mit Talent "Vertrauter" wählbar. Konsole: `feat catalog: … translated prerequisites on`. Außerdem auf Deutsch: "Vertraute Seltsamkeiten" bleibt gesperrt mit "Vertrautenmeister-Widmung" (übersetzter Talentname wird weiter geprüft) | |
| P5 | | "Nur wählbare" antippen | Gesperrte Talente verschwinden; erneut antippen zeigt sie wieder; die Zeile "x von y" zählt das Gefilterte | |
| P6 | | Ein wählbares Talent antippen, dann unten "Übernehmen" | Ab 0.1.12 klappt das Antippen die Beschreibung auf und markiert nur; erst "Übernehmen" geht zurück zur Übersicht, die Zeile zeigt den Talentnamen und "Ändern" | |
| P7 | | Fertigkeitssteigerung wählen (Charakter auf Stufe 2, 4, 6 ...) | Liste aller Fertigkeiten mit "Rang → neuer Rang"; Steigerungen über das Maximum der Stufe sind ausgegraut (Meister erst ab 7, Legende ab 15) | |
| P8 | | Attributsteigerungen (Charakter auf Stufe 4, 9, 14 oder 19) | Sechs Schalter, "Speichern" erst bei genau 4. Wird Intelligenz gewählt und steigt der Modifikator, erscheinen zusätzlich Fertigkeiten und Sprachen zur Auswahl; "Speichern" erst, wenn beide vollständig sind | |
| P9 | | Alle Wahlen der Stufe gefüllt (Klasse ohne Zauber) | "Stand: gültig". Zauberklassen bleiben "unvollständig", weil Zauber noch am Rechner gewählt werden. Fehlt etwas, "unvollständig" und ausklappbar "x Punkte offen oder fehlerhaft" (englische Texte) | |
| P10 | | Ein gewähltes Talent hat eine nicht prüfbare Voraussetzung | Unter der Liste "Bitte prüfen: ..." mit Talent und Voraussetzung | |
| P11 | | Seite neu laden, Tab wieder öffnen | Auswahl ist noch da (gespeichert beim Spieler, nicht am Charakter) | |
| P12 | | GM öffnet die Übersicht | Beim Charakter: "Plan für Stufe N+1 von (Spieler): (Stand)" und, falls vorhanden, "Bitte prüfen, bevor du freigibst:" mit Talent und Voraussetzung | |
| P13 | | Welt mit Variante "Freier Archetyp" | Zusätzliche Zeile "Archetyp-Talent (Freier Archetyp)" auf geraden Stufen, als "optional, frei" | |
| P14 | | (ab 0.3.3 entfallen: „Stufe übernehmen“ gibt es nicht mehr, siehe S2) | | |

## Talent-Picker und Katalog-Cache (L4b, ab 0.1.12)

Am Handy, Charakter mit offenem Klassentalent. Für L4b-7 und L4b-8 einen normalen Tab verwenden (privater Tab hat womöglich keinen IndexedDB-Speicher, das ist ein erlaubter Ausfall: dann nur Konsolenwarnung).

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| L4b-1 | | Entwicklung: Stufe aufklappen | Ab 0.3.1 keine Kachelzeile mehr (doppelt, Test 0.3.0). Jede Wahl steht einmal als Zeile; offene Pflichtplätze zeigen "Nicht gewählt" in der Warnfarbe, die Zahl offener Plätze steht im Stufentitel ("1 offen"). Freie, optionale Plätze zählen nicht | |
| L4b-2 | | Klassentalent "Wählen" | Oben Reiter "Klasse", "Archetyp", "Alle", Start "Klasse". Wählbare Talente zuerst, gesperrte gedämpft danach. Rechts in jeder Zeile die Stufe. Unten fester Balken "Abbrechen" und "Übernehmen" (grau, solange nichts markiert ist). Balken bleibt beim Scrollen sichtbar | |
| L4b-3 | | Reiter wechseln | Liste wechselt sofort, ohne Neuladen der Seite; Suchfeld behält Text und Fokus. Bei Fertigkeits-, Allgemein- und Abstammungstalenten gibt es keine Reiter | |
| L4b-4 | | Ein wählbares Talent antippen | Zeile klappt auf: Merkmale, Quelle, Voraussetzungen, Beschreibung (kurz "wird geladen", dann formatierter Text mit Links); die Zeile ist markiert, "Übernehmen" aktiv. Scrollposition bleibt | |
| L4b-5 | | Dieselbe Zeile erneut antippen | Klappt zu, Markierung bleibt, "Übernehmen" bleibt aktiv | |
| L4b-6 | | Anderes Talent antippen | Markierung wandert dorthin; das erste bleibt aufgeklappt, bis man es zutippt | |
| L4b-7 | | Gesperrtes Talent antippen | Klappt auf mit Beschreibung, Voraussetzungen und Grund ("Voraussetzung fehlt: ..."); keine Markierung, die alte bleibt | |
| L4b-8 | | "Übernehmen" | Zurück zur Übersicht, Zeile zeigt das Talent, "x offen" im Stufentitel zählt herunter. Erneut öffnen: Talent ist vormarkiert, "Auswahl entfernen" ist da | |
| L4b-9 | | Markieren, dann "Abbrechen" | Zurück ohne Änderung; erneut öffnen: Reiter wieder "Klasse", nichts aufgeklappt, alte Auswahl markiert | |
| L4b-10 | | Filter: "Nur wählbare", "Nur Stufe N" (N = höchste Stufe der Liste), Seltenheit, "Merkmale" | Chips unter dem Suchfeld; Stufe und Seltenheit nur, wenn es mehr als eine gibt. Merkmale aufklappen: Liste ohne Klassennamen, "general" und "skill", Mehrfachwahl (Talent braucht alle gewählten), Beschriftung auf Deutsch. "x von y" zählt das Gefilterte | |
| L4b-11 | | Beschreibung mit Link oder Wurf (z. B. Talent mit @UUID-Verweis) | Link ist sichtbar. Am Handy und Tablet tut Antippen eines Links in der Beschreibung nichts (kein Bogen hinter der Shell); am Desktop öffnet es wie gewohnt das Dokument. Schlägt die Aufbereitung fehl, steht der Text ohne Tags da | |
| L4b-12 | | Seite neu laden, Welt wieder betreten, Konsole öffnen | Zeile `pf2e-cm \| feat catalog cache: saved N feats` beim ersten Mal (danach `miss` nur bei geänderter Welt), zusätzlich `feat catalog: N feats, language ...` | |
| L4b-13 | | Ab 0.2.1 steht mit Babele zuerst `babele.ready seen`, dann erst `miss`/`hit`. Erstes Laden: Konsole zeigt `feat catalog cache: loaded N feats in X ms` und danach `saved N feats` (ab 0.1.13; mit Babele vorher `babele.ready seen`. `not saved: Babele had not finished…` oder `not saved: names differ…` heißt, der Katalog wurde vor der Übersetzung geladen; dann einmal neu laden). Dann neu laden, Klassentalent sofort öffnen | Liste ist ohne Ladehinweis da; Konsole `feat catalog cache: hit, N feats in X ms` | |
| L4b-21 | | Talent-Picker mit langer Liste, ganz nach unten und in die Mitte scrollen (ab 0.1.13) | Leiste "Abbrechen/Übernehmen" liegt bündig am unteren Rand, darunter scrollen keine Talente durch | |
| L4b-14 | | Sprache wechseln oder ein Modul aktualisieren/aktivieren, neu laden | Konsole `miss (key changed)`, Katalog lädt neu und überschreibt den Eintrag | |
| L4b-15 | | Welt mit Babele, kurz nach dem Weltstart Konsole beobachten | Vorladen läuft nach "babele.ready" oder spätestens 10 s nach "ready"; kein Cache-Eintrag, solange Babele nicht fertig ist (ab 0.1.13 erkannt über Namensproben aus dem Kompendium-Index, weil `game.babele.initialized` in Jules' Welt `undefined` ist). Konsole: Zeile `preload: babele active ..., game.babele?.initialized = ...` (einmal); den Wert hier eintragen (`true`, `false` oder `undefined`: `undefined` heißt, das Feld gibt es nicht) | |
| L4b-16 | | Babele-Welt, `babele.ready` kommt erst nach 10 s (oder nie) | Katalog lädt nach 10 s trotzdem. Kommt `babele.ready` danach, steht in der Konsole `babele.ready after the fallback, reloading the feat catalog`, und der Katalog hat danach übersetzte Namen | |
| L4b-17 | | Als Spielleiter und als Spieler im selben Browser neu laden | Beide bekommen bei Änderung der Rolle `miss (key changed)` statt eines fremden Katalogs; Welt mit eigenem Kompendium, das Talente enthält: kein `saved`, kein Cache-Eintrag | |
| L4b-18 | | Talent markieren, dann Reiter oder Filter so wechseln, dass es verschwindet | Markierung weg, "Übernehmen" ausgegraut | |
| L4b-19 | | Talent A gespeichert, B markieren, "Übernehmen" | Im Plan steht B | |
| L4b-20 | | Merkmale aufklappen, Liste scrollen, ein Merkmal wählen | Liste behält die Scrollposition, das angetippte Merkmal behält den Fokus | |

## Englische Voraussetzungen (P4-EN)

Deutscher Client mit Babele und lang-de-pf2e, Namen zweisprachig, Handy oder PC, **privater Tab**. Das Modul prüft Voraussetzungen von Kompendium-Talenten gegen die englischen Originaltexte aus `data/prerequisites-en.json`; angezeigt wird weiter Deutsch.

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| P4-EN-1 | | Welt laden, Konsole (F12) ansehen | Zeile `pf2e-cm | english prerequisites: N feats (PF2e 8.7.2)` mit N über 3000; keine Warnung "not loaded" und keine Versionswarnung | |
| P4-EN-2 | | Magier 1 → 2, Fertigkeitstalent oder Allgemeines Talent wählen, Routine (Assurance) suchen | Wählbar (nicht gesperrt), Voraussetzung auf Deutsch ("Geübt in mindestens einer Fertigkeit"); Auswahl der Fertigkeit wie L5a-1 | |
| P4-EN-3 | | Magier ohne Vertrauten, Klassentalent "Verbesserter Vertrauter" (Enhanced Familiar) suchen | Gesperrt, Sperrgrund und Voraussetzung auf Deutsch ("Ein Vertrauter"); mit Talent "Vertrauter" wählbar | |
| P4-EN-4 | | Ein Talent mit Voraussetzung wie "Experte in Überlebenskunde" (Survival) bei Charakter ohne bzw. mit dieser Fertigkeit suchen | Ohne Rang gesperrt, mit Rang Experte wählbar; Text deutsch | |
| P4-EN-5 | | Dateien der Welt: `Data/modules/pf2e-cm/data/prerequisites-en.json` fehlt oder Modul-Update ohne die Datei (nur wenn leicht möglich) | Warnung `english prerequisites not loaded, translated texts are used`; Planung läuft wie vor 0.2.2 weiter | |

## Auswahl innerhalb von Talenten (L5a)

Deutscher Client mit Babele, Handy, **privater Tab** (sonst läuft womöglich noch das alte Skript aus dem Browser-Cache). Charakter mit offenem Fertigkeitstalent oder Allgemeinem Talent (Routine (Assurance)/Assurance muss wählbar sein). Der Plan wird nur im Benutzer-Flag gespeichert, am Charakter ändert sich nichts.

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| L5a-1 | | Fertigkeitstalent "Wählen", Routine (Assurance) antippen, "Übernehmen" | Statt zu speichern öffnet sich im selben Picker ein Auswahlschritt: Überschrift mit der Frage von PF2e (deutsch), darunter die Fertigkeiten mit Bild bzw. Name, unten derselbe feste Balken "Abbrechen"/"Übernehmen" (grau, solange nichts markiert ist) | |
| L5a-2 | | Eine Fertigkeit (z. B. Athletik) antippen, "Übernehmen" | Zurück zur Planübersicht; die Zeile zeigt "Routine (Assurance) (Athletik)", keine Warnung "Auswahl fehlt" | |
| L5a-3 | | Dasselbe Talent erneut über "Ändern" öffnen, Auswahlschritt, "Abbrechen" | Zurück zur Talentliste (Suche, Reiter und Markierung wie vorher); der gespeicherte Stand in der Übersicht bleibt "(Athletik)" | |
| L5a-4 | | Ein Talent mit Auswahl aus einer festen Liste (Array, z. B. eine Abstammung oder ein Talent mit "Wähle eine Option"-Liste) wählen und übernehmen | Auswahlschritt zeigt genau die Optionen aus PF2e; nach "Übernehmen" steht die Option in Klammern hinter dem Namen | |
| L5a-5 | | Talent mit zwei aufeinanderfolgenden Auswahlen (falls vorhanden) | Nach der ersten Auswahl folgt die zweite im selben Picker, erst danach wird gespeichert | |
| L5a-6 | | Ein Talent, dessen Auswahl sich auf eigene Gegenstände bezieht (z. B. "Wähle eine Waffe aus deiner Ausrüstung") oder ein Talent, das ein anderes mit Auswahl gewährt, in der Liste suchen | Nach wenigen Sekunden steht die Zeile gedämpft unten bei den gesperrten, Grund "Auswahl nur am Desktop möglich"; Antippen klappt auf, aber "Übernehmen" bleibt grau. Die Liste bleibt dabei bedienbar (kein Warten auf die Prüfung) | |
| L5a-7 | | Plan aus 0.1.13 mit einem Talent, das eine Auswahl braucht (z. B. Routine (Assurance) ohne Fertigkeit) | Nach kurzer Zeit zeigt die Zeile "Auswahl fehlt", oben steht ein Hinweis, die Stufe gilt als "unvollständig". Erneutes Wählen und Übernehmen behebt das | |
| L5a-8 | | Als Spielleiter die Übersicht öffnen | Beim Plan steht "Geplante Talente: Routine (Assurance) (Athletik); ...", bei fehlender Auswahl der Hinweis "Auswahl im Talent fehlt" | |
| L5a-9 | | Konsole beobachten | Keine roten Fehler beim Öffnen des Pickers oder des Auswahlschritts; Warnung `feat choice options failed` nur, wenn ein Talent als Desktop-Talent markiert wird | |

Vor dem Release prüfen, ob PF2e den gespeicherten Wert unverändert als `rule.selection` annimmt (L5-1 und L5-5).

## Abgleich in die Bögen (M3 S2, ab 0.3.3, GM am Rechner)

Ersetzt die Abschnitte L5 und POC-TXN (Freigabe und „Stufe übernehmen“ am Handy gibt es nicht mehr, ADR-003). Nur in einer Testwelt oder an **Duplikaten** (S2-0). Einstellung „Abgleich in die Bögen erlauben (Test)“ an. Spieler planen am Handy im **privaten Tab**.

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| S2-0 | | Kämpfer auf Stufe 5 duplizieren, Duplikat Spieler A geben; zweiten Charakter (Spieler B) duplizieren. In der Shell bei beiden „Aktuelle Stufe übernehmen“ | Beide „Stufe entspricht dem erfassten Stand.“ | |
| S2-1 | | Welt als GM neu laden | Im Makroverzeichnis gibt es das Makro „Stufenaufstieg“ (einmalig; gelöscht wird es nicht neu angelegt). Kein Login-Popup, solange keine Zielstufe über einer Bogenstufe liegt | |
| S2-2 | | Spieler A plant am Handy für den Kämpfer Stufe 6 (Klassentalent, Fertigkeitstalent, z. B. „Routine“ mit Auswahl) und Stufe 7 (Allgemeines Talent, Fertigkeitssteigerung). Spieler B plant nichts | Pläne gespeichert | |
| S2-2b | | Spieler B plant gar nichts. Zielstufe wie in S2-3 | Charakter B ist gesperrt und nicht angehakt, Hinweis „… nicht bereit … offen: Klassentalent …“ (Kämpfer 6). Auch Stufen ohne Pflichtwahl wären bereit; nur offene Pflichtwahlen sperren | |
| S2-3 | | Zielstufen: Gruppenstufe 7. Welt als GM neu laden | Popup „Charaktere aktualisieren?“ mit beiden Charakteren und „Bogen: Stufe N → Ziel: Stufe 7“. „Überspringen“ schließt es; nach erneutem Laden kommt es wieder | |
| S2-4 | | „Charaktere aktualisieren“ | Fenster „Abgleich“: je Charakter ein Haken (an), Vorschau je Stufe wie bei den Zielstufen | |
| S2-5 | | Haken bei Charakter B wegnehmen, „Übernehmen“ | Knopf zeigt „Läuft …“, Kennzeichen „läuft“ → „fertig“. Danach Zusammenfassung: Kämpfer Stufe 5 → 7, je Stufe Talente, Fertigkeit mit Rang. Charakter B unverändert (Stufe wie vorher) | |
| S2-6 | | Kämpfer-Bogen am Rechner prüfen | Stufe 7, Talente an den Plätzen Klasse 6, Fertigkeit 6, Allgemein 7, Routine mit Auswahl, Fertigkeit gesteigert, Klassenmerkmale 6 und 7 je einmal, TP gestiegen. Kein PF2e-Dialog während des Abgleichs (Ausnahme: Klassenmerkmal mit eigener Auswahl, bekannte Grenze) | |
| S2-7 | | Journal-Verzeichnis | Journal „PF2e-CM Protokoll“, für Spieler nicht sichtbar (als Spieler prüfen). Seite „<Kämpfer>“ mit Datum, Spieler, je Stufe was geschrieben wurde. Keine Seite für Charakter B | |
| S2-0b | | GM (Desktop) startet die Welt neu (ab 0.3.5), Welteinstellung „Abgleich in die Bögen erlauben“ an, Zielstufe über Bogenstufe gesetzt. Einstellungen des Moduls lesen | Das Makro „Stufenaufstieg“ liegt im Makroverzeichnis der Seitenleiste, nicht auf der Makroleiste (ein von 0.3.4 gesetzter Platz ist weg, eigene Leistenplätze bleiben); der Hinweis zur Einstellung nennt das Makroverzeichnis. Popup „Charaktere aktualisieren“ nur, wenn Einstellung an und ein Charakter unter seiner Zielstufe liegt; sonst Konsolenhinweis `sync prompt skipped: …` | |
| S2-0c | | Fenster „Zielstufen und Vorschau“ am PC öffnen, Fenster niedrig ziehen oder Browser klein machen, mit dem Mausrad scrollen, Gruppenstufe ändern | Der Inhalt scrollt im Fenster, Gruppenstufe und Charakterliste sind erreichbar, nach dem Ändern springt die Liste nicht nach oben; je Charakter steht die Vorschau unter dem Namen (nicht daneben) | |
| S2-2c | | Rangsprung: Der GM hebt im Bogen von Spieler A eine geplante Fertigkeit nicht an, Spieler A plant aber auf Stufe 8 „Meister“ in einer Fertigkeit, die im Bogen ungeübt ist (oder eine Steigerung auf den Rang, den der Bogen schon hat). Zielstufe 8, Vorschau | Stufe 8 ist „ungültig“ mit Hinweis zum Fertigkeitsrang (erwartet Rang X), Charakter gesperrt, nichts im Bogen, Protokoll ohne Eintrag | |
| S2-8 | | Spieler A plant Stufe 8 unvollständig (z. B. Fertigkeitstalent offen) und setzt eines mit fehlender Innenwahl (Altplan, „Routine“ ohne Auswahl). Makro „Stufenaufstieg“, „Der ganzen Gruppe“, Ja | Gruppenstufe +1 (8), Abgleich-Fenster öffnet. Der Kämpfer ist abgehakt-gesperrt, Hinweis „Stufe 8 ist nicht bereit: Die Stufe ist nicht vollständig geplant, offen: Fertigkeitstalent“ („Nichts wird geschrieben, …“, wenn schon die nächste Stufe betroffen ist). Nach „Übernehmen“ (anderer Charakter) steht für den Kämpfer nichts im Bogen und nichts im Protokoll | |
| S2-9 | | Makro, einen einzelnen Charakter wählen | Modus wechselt auf „Stufe je Charakter“; nur dieser Charakter bekommt +1, die anderen behalten ihre Zielstufe (in „Zielstufen und Vorschau“ prüfen) | |
| S2-10 | | Spieler plant Stufen N+1 (vollständig) und N+2 (vollständig), danach ändert er N+1 so, dass N+2 ungültig wird (Talent mit Voraussetzung aus N+1). Zielstufe N+2 | Vorschau: „Stufe N+2 ist nicht bereit: Die Stufe ist im Plan ungültig. Der Abgleich endet auf Stufe N+1.“ Nach „Übernehmen“ steht der Bogen auf N+1, Bericht und Protokoll nennen Stufe N+2 und den Grund. Ist schon N+1 nicht bereit: Haken aus und gesperrt, nichts wird geschrieben | |
| S2-11 | | Charakter auf Stufe N, Zielstufe N+2. Konsole: `PF2ECM_FAIL_AFTER_B1 = N+2` (die Zahl, z. B. `7`), dann abgleichen | Stufe N+1 geschrieben, N+2 zurückgesetzt („Abgebrochen auf Stufe N+2 …“), keine Reste von N+2 im Bogen, Bogen auf N+1. Danach `PF2ECM_FAIL_AFTER_B1 = false` | |
| S2-12 | | Zweiter GM-Client (oder Assistent) öffnet über die Shell „Abgleich öffnen“ | „Den Abgleich führt nur die aktive Spielleitung aus.“ | |
| S2-13 | | Einstellung „Abgleich in die Bögen erlauben“ aus, Abgleich öffnen | Hinweis „Schreiben ist aus …“, „Übernehmen“ ausgegraut; kein Login-Popup | |
| S2-14 | | Kämpfer Stufe 4 → 5 abgleichen (Weapon Mastery wählt PF2e selbst, ab 0.3.6) | Während „Läuft …“ steht im Abgleich-Fenster der Hinweis, dass PF2e ein eigenes Fenster öffnet und der Abgleich dort auf die Wahl wartet. Der Hinweis erscheint nur während des Laufs, nicht davor oder danach | |
| K1-1 | | Spieler (Handy) mit Kämpfer auf Stufe 4 öffnet Entwicklung, Stufe 5 | Neben Klassentalent usw. eine Kachel „Fighter Weapon Mastery“ (Nicht gewählt, rot), Stufe zeigt „offen“ | |
| K1-2 | | Kachel „Wählen“ | Auswahlschritt „Waffengruppe“ mit den Gruppen aus PF2e, nach „Übernehmen“ steht die Gruppe (z. B. „Schwert“) in der Kachel, kein Bestätigungsdialog | |
| K1-3 | | GM: Zielstufe 5, Abgleich öffnen, **bevor** der Spieler gewählt hat | Vorschau: Stufe 5 nicht bereit, offen: Fighter Weapon Mastery; Charakter gesperrt | |
| K1-4 | | Nach der Wahl: Abgleich „Übernehmen“ | **Kein PF2e-Fenster**, Abgleich meldet „fertig“. Bogen: Stufe 5, Klassenmerkmal „Fighter Weapon Mastery“ einmal, mit der gewählten Gruppe, Waffenmeisterschaft wirkt im Bogen (Rang in der Gruppe) | |
| K1-5 | | Protokoll/Konsole prüfen, Bogen auf doppelte Klassenmerkmale ansehen | Jedes Klassenmerkmal der Stufe 5 genau einmal, TP wie bei 0.3.6 | |
| K1-6 | | Abbruch: Konsole `PF2ECM_FAIL_AFTER_B1 = 5`, Kämpfer-Kopie auf 4 abgleichen | Stufe 5 zurückgesetzt, auch „Fighter Weapon Mastery“ ist wieder weg (vorher blieb ein von PF2e angelegtes Merkmal stehen) | |

## Tab "Charakter", GM-Übersicht

Jede Zeile: Bild, Name, Spieler-Besitzer, Stufe, Statustext, passende Schaltfläche.

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| G1 | | GM öffnet Shell vor der Einrichtung | Überschrift "Einrichtung", Schaltfläche "Einrichtung öffnen" öffnet das Einrichtungsfenster | |
| G2 | M3 | Nach der Einrichtung | Oben Knöpfe "Zielstufen und Vorschau" und "Abgleich öffnen". Alle Charaktere "Stufe entspricht dem erfassten Stand.", keine Freigabe-Schaltflächen (ab 0.3.3) | |
| G5 | | Nach einem Abgleich (S2-5) | Kämpfer "entspricht dem erfassten Stand" mit der neuen Stufe, ohne Zutun | |
| G7 | M8 | Stufe am PF2e-Bogen von Hand ändern | "Stufe außerhalb des Abgleichs geändert: N auf M.", Schaltfläche "Aktuelle Stufe übernehmen" | |
| G8 | | "Aktuelle Stufe übernehmen" | Status "entspricht dem erfassten Stand" mit der neuen Stufe | |
| G9 | | Neuen Charakter nach der Einrichtung anlegen | "Kein Ausgangsstand erfasst.", "Aktuelle Stufe übernehmen" erfasst ihn | |
| G10 | | GM-Tab "Entwicklung" | Nur der Hinweis, dass die Gruppenansicht später kommt | |
| G11 | M9 | Spieler in der Konsole `game.settings.set("pf2e-cm","syncTarget",{mode:"group",groupLevel:20})` | Foundry verweigert, Zielstufen unverändert | |

## Tab "Mehr"

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| X1 | | Als Spieler öffnen | Angemeldet als (Name), Modulversion 0.2.3, PF2e-Version, Foundry-Version, Hinweis zum Entwicklungsstand; nur "Abmelden", keine Einrichtung | |
| X2 | | Als GM öffnen | Zusätzlich "Einrichtung öffnen", öffnet das Einrichtungsfenster | |
| X3 | M11 | "Abmelden" | Zurück auf der Join-Seite | |

## Darstellung

| Nr | M | Schritt | Erwartung | ok |
|---|---|---|---|---|
| V1 | | Tabs nacheinander antippen | Aktiver Tab hervorgehoben, Inhalt wechselt sofort, kein Fehler in der Konsole (Fehler aus 0.1.0) | |
| V2 | | Foundry dunkles Schema, Handy | Shell-Hintergrund deckend hell, nichts scheint durch, Text gut lesbar (Fehler aus 0.1.0) | |
| V3 | | Helles Schema, Desktop | Gleiche Farben wie V2, normales verschiebbares Fenster 480 × 760 | |
| V4 | | Smartphone hochkant | Tableiste bleibt beim Scrollen oben, keine waagrechte Scrollleiste, Schaltflächen mit dem Daumen gut treffbar (mindestens 44 px) | |
| V5 | M10 | Tablet quer, dann drehen | Shell füllt nach dem Drehen weiter den Bildschirm, bleibt bedienbar | |
| V6 | M10 | Reload mitten in der Shell | Shell wieder da (automatisch oder über die Seitenleiste), gleicher Charakter vorgewählt | |
| V7 | | Shell am Handy schließen | Fensterkopf mit Schließen erreichbar; danach Seitenleisten-Schaltfläche erreichbar | |
| V8 | | Charakter `<b>Test</b> & "Quote"` in Auswahl, Karte, GM-Übersicht und Einrichtung | Name erscheint wörtlich mit Klammern und Anführungszeichen, nichts fett | |
| V9 | | Foundry auf Englisch umstellen, alle Tabs durchgehen | Überall englische Texte, nirgends ein roher Schlüssel wie `PF2ECM.…` | |
| V10 | | Handy hochkant und quer, Welt laden und drehen | Foundrys Warnung "requires usable window dimensions of 1024px by 768px" erscheint nicht, auch nicht kurz | |
| V11 | | Desktop-Browser schmal ziehen (unter 1024 px) | Die Warnung erscheint dort weiterhin, sie wird nur auf Touch-Geräten unterdrückt | |
| V12 | | Nach einem Modul-Update am Handy im normalen Tab (nicht Inkognito) neu laden | Netzwerk-Tab der Entwicklertools zeigt `shell.js?v=` mit der neuen Version. "Mehr" reicht als Beleg nicht, dort steht die Serverversion | |
| V13 | | Tablet hochkant, Shell öffnen | Vollbild-Shell wie am Handy, kein Knopf "Charakterbogen öffnen" | |
| V14 | | Tablet quer (breiter als 1024 px), Shell öffnen | Weiter Vollbild-Shell, nicht als kleines Desktop-Fenster | |
| V15 | | Tablet mit offener Shell mehrmals drehen, auch im Talent-Picker | Shell füllt jedes Mal den Bildschirm, Balken "Abbrechen/Übernehmen" bleibt unten sichtbar, nichts abgeschnitten | |
| V16 | | iPad: Safari mit "Desktop-Website anfordern" oder mit Tastatur mit Trackpad | Trotzdem Vollbild-Shell (iPad meldet sich dann als Mac) | |
| V17 | | Desktop-Browser breit, dann schmal ziehen und wieder breit | Schmal: Vollbild-Shell; breit: wieder normales Fenster in Standardgröße 480 × 760, mittig | |
| V18 | | iPhone mit Notch oder Gestenleiste, Talent-Picker | Balken "Abbrechen/Übernehmen" liegt über der Gestenleiste, Inhalt nicht unter Notch oder seitlicher Aussparung (setzt `viewport-fit=cover` voraus; sonst sind die Abstände 0, dann bitte notieren) | |
| V19 | | Desktop mit Touchscreen und Maus | Normales Fenster, kein Vollbild | |

## Ergebnis festhalten

Pro Durchgang eine Zeile in die Ergebnistabelle in `ENTWICKLUNGSSTAND.md`: Datum, Version, Geräte und Browser, Nummern der fehlgeschlagenen Schritte mit Konsolenausgabe.
