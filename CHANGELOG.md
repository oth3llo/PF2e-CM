# 0.15.3

## 0.17.6

- Tab Entwicklung: der große Knopf "Umlernen planen" entfällt. Ein bereits gewähltes Talent früherer Stufen ist eine antippbare Zeile (Art und Name, Pfeil rechts). Antippen öffnet direkt die Auswahlliste (Vorbild Pathbuilder).
- Echter Talenttausch: Die Wahl ersetzt das Talent auf dem Charakter (Ort und Stufe des alten Platzes bleiben). Ablauf: Prüfung, Bestätigung mit Warnungen, automatische Sicherung, neues Talent anlegen und prüfen, altes löschen und nachprüfen; bei Fehlern Rücknahme (auch der umgehängten Gewährungen und der TP), bei teilweisem Schreiben Hinweis auf die Sicherung.
- Schutzregeln: gesperrt sind gewährte Talente, Talente mit nicht sicher entfernbaren Kindern, ein Talent, das nicht auf den Platz passt oder schon vorhanden ist, und jedes Talent, dessen Voraussetzungen durch den Tausch nachweislich brechen (dieselbe Prüfung wie im Plan, einmal ohne und einmal mit Tausch, inklusive mitgelöschter Kinder). Nicht mehr prüfbare Voraussetzungen und mögliche Altlasten (Fertigkeitsränge, Sprachen, Zauber aus dem alten Talent) erscheinen als Warnung vor der Bestätigung. Ist die Regel "Voraussetzungen erzwingen" aus, werden gebrochene Voraussetzungen zur Warnung.
- Schreibt das Modul nicht (Schalter des SL aus oder kein Besitzer), bleibt die Wahl ein Umlernentwurf wie bisher. Nach einem Tausch verschwindet der Entwurf zu diesem Talent; Entwürfe zu nicht mehr vorhandenen Talenten blockieren nichts mehr. Fehler behoben: Das Verwerfen eines Entwurfs löschte den Schlüssel nur lokal.
- Aktionskosten (1 bis 3 Aktionen, freie Aktion, Reaktion) stehen als PF2e-Aktionszeichen hinter dem Talentnamen, in der Stufenliste und in der Talentauswahl (vorher in der Auswahl davor).

## 0.17.3

- Trage-Knöpfe (Tragen, Einhändig halten, Zweihändig halten): entweder Text oder Zahl, nie beides. Ab 700 px Breite steht der Text, ohne Zahl über dem Wort; darunter nur die Zahl 1 oder 2 am Handsymbol. Inhalt der Knöpfe mittig ausgerichtet.

## 0.17.2

- Kopfbereich: Bildrahmen und Namenskasten stehen nebeneinander und sind gleich hoch (kein Rahmen mehr im Rahmen).
- Hintergrund, Abstammung und Klasse im Tab Übersicht folgen der Modulsprache (keine Mischung aus deutsch/englisch mehr im Namen).
- Aktionszeichen (1 bis 3 Aktionen, freie Aktion, Reaktion, Bereiche wie 1 bis 3) kommen aus der PF2e-Schrift; ohne diese Schrift gilt der bisherige eigene Ersatz.
- Charakteraktionen: die Zeile "Ability" unter dem Namen entfällt.

## 0.17.1

- Inventarzeile: unter Typ und Trageart stehen Kurzwerte. Waffe: Schaden mit Schadensrune und Schadensart; Rüstung: RK mit Verbesserungsrune, GE-Obergrenze, Rüstungsmalus; Schild: RK, Härte, TP. Gilt auch im Tab "Gruppe".
- Keine Symbole mehr vor Abschnittstiteln: Menü-Überschrift und Angriffskarten ohne Waffenbild verlieren ihr Relief-Symbol. Waffenbilder (PF2e) und Knöpfe bleiben.
- Symbole: die komplette Art.4-Icon-Familie (icons-v2) ersetzt alle bisherigen Relief-Symbole. Eisen & Glut nutzt die Rolle eisen, Pergament die Rollen pergament (helle Flächen, aktiver Tab) und pergament-leder (dunkles Leder, inaktive Tabs, farbige Knöpfe). Tab "Gruppe" zeigt die Gruppentruhe (relief-party-inventory). Nur 128-px-Dateien ausgeliefert, Größen und Layout unverändert.

## 0.17.0

- Gruppeninventar: eigener Tab "Gruppe" (PF2e-Party-Actor), gebaut wie das Inventar: Münzen, Kompendium mit Kaufen (zahlt aus der Gruppenkasse), eigener Gegenstand, Menge, Verkaufen (Geld in die Gruppenkasse), Wegwerfen, Bearbeiten-Fenster. Zusätzlich "Nehmen" (Gruppe → Charakter, Teilmengen) und im Charakter-Inventar "In die Gruppe legen"; Münzen einzahlen und abheben. Spieler ohne Schreibrecht sehen die Gruppe nur.
- Rechte: Neue Welteinstellung "Schreiben · Gruppeninventar" (Standard an). Das Modul setzt für Spieler, die ein Mitglied der Gruppe besitzen (ohne Mitglieder: irgendeinen Charakter), Besitzer (3) auf dem Gruppen-Actor (ADR: nie `ownership.default`; alte Werte je Gruppe in der Welteinstellung `partyGrant`, beim Ausschalten wird nur zurückgenommen, was das Modul selbst gesetzt hat und noch 3 ist). Nur der aktive GM schreibt das.
- Gleichzeitigkeit (Berater-Befund zu PF2e 8.7.2): PF2e schreibt Mengen absolut und Quelle vor Ziel. Darum pro Client nacheinander, frisch lesen, nach dem Schreiben prüfen, bei Abbruch nur das Fehlende nachbuchen, Verkauf zahlt nur, wenn genau dieses Stück gelöscht wurde (auch im Charakterinventar), Münzen werden nie über `transferItemToActor` bewegt, und Fehler schreiben bei der Gruppe nie die ganze Kasse zurück. Ist die Einstellung aus, können Besitzer die Gruppe nur ansehen. Jede Bewegung wird an die SL geflüstert (Chat). Gefüllte Behälter und Gegenstände aus Merkmalen lassen sich nicht bewegen.
- Last: Charakter-Inventar zeigt Balken mit Marke (belastet ab 5 + ST, Maximum 10 + ST) und den Satz, was PF2e daraus macht. Die Wirkung (Ungeschickt 1, Tempo −10 Fuß) wendet PF2e selbst an, wenn die PF2e-Einstellung "Automatisierung: Belastung" an ist; das Modul wendet für Einzelne nichts an.
- Gruppenlast (Jules, 2.1.2027): Jedes Mitglied kann bis zur Belastungsschwelle noch etwas tragen, die Gruppe hat die Summe dieser Reste (wer drüber ist, zählt 0); das Gruppeninventar verbraucht davon. Unter 0: alle Mitglieder bekommen den Zustand Belastet, aber nur wenn PF2e-Belastungsautomatik und Moduleinstellung "Schreiben · Gruppenlast" an sind und ein GM online ist. Wer schon selbst belastet ist, bekommt nichts (nie doppelt). Zweiter Wert: Rest bis zum Maximum. Ändert sich die Kapazität oder Last eines Einzelnen, ändert sich die Gruppe mit. Mitglieder sind die Charaktere in der PF2e-Party (Mitgliederliste der Gruppe).
- Nicht gebaut: Rückgängig für das Verschieben zwischen Charakter und Gruppe (Bestätigung bei Verkauf, SL-Protokoll im Chat). Die PF2e-Belastungsautomatik (Einstellung Automatisierung: Belastung) ist im Testserver aus; ohne sie wirkt weder die Einzel- noch die Gruppenbelastung.

## 0.16.2

- Waffen, Rüstungen und Schilde: Antippen im Inventar zeigt Aktionsleiste und Beschreibung. Der Ausklapper "Gegenstand bearbeiten" fällt weg; ein Bearbeiten-Knopf (Stift) zwischen Info und Chat öffnet ein Fenster.
- Fenster: Name, Menge, Verkaufen/Wegwerfen, Verbesserungs-/Schadens-/Widerstands-/Verstärkungsrune, Eigenschaftsrunen, Spezialmaterial mit Güte (nur Güten, die es für das Material im Kompendium gibt) und, nur lesend, Schadenswürfel und weitere Werte (Schaden mit Schadensrune, Zusatz-/Flächenschaden, Reichweite, Nachladen; Rüstung RK-Bonus, GE-Obergrenze, Malus; Schild Härte, TP). SL-Felder gibt es in der mobilen Ansicht nicht.
- Eigenschaftsrunen als Dropdown je freiem Platz. Waffen: alle 89 Runen aus den PF2e-Übersetzungen; sieben ohne deutsche Übersetzung haben eigene Namen. Rüstungen: 23 Runen, deren Schlüssel PF2e sicher kennt; deutsche Namen teils eigene Übersetzung. Weitere Rüstungsrunen fehlen, weil PF2e 8.7.2 keine Liste bereitstellt.
- Menge, Menge setzen, Verkaufen und Wegwerfen stehen in einer Zeile. Bei mehreren Stück öffnet Verkaufen (und Wegwerfen) ein Fenster mit Mengenfeld und Live-Erlös.
- Nicht enthalten: Merkmale, Preis, Last, Stufe, Seltenheit, Kategorie/Gruppe, Regelelemente, Unterposten.

## 0.16.1

- Rüstungsgrade (ungerüstet, leicht, mittel, schwer): die Rangkästchen sitzen auf gleicher Höhe, auch wenn eine Beschriftung umbricht.
- Erledigt-Anzeige: Kacheln zeigen entweder ✓ oder den Zähler, nie beides. Start-Fertigkeiten zeigen bei vollständiger Auswahl nur ✓, sonst "n / m".
- Archetyp-Talente ohne eingetragene Voraussetzung zeigten "erfüllt" (z. B. Gestalt des Rächenden Bären). Jetzt strikt ja/nein: Talente eines Artefakt-Archetyps brauchen den Gegenstand im Besitz (Name aus der Talentbeschreibung, in der Liste vorerst nur "irgendein Artefakt"), andere Archetyp-Talente ohne Voraussetzung brauchen mindestens ein Widmungstalent. Das gilt bei der Talentplanung.
- Archetyp-Talente: Zuordnung zum richtigen Basistalent (Schneezauberei-Gruppe verlangt Schneezauberei, Bären-Gruppe verlangt Gestalt des Rächenden Bären). Das Kompendium verknüpft sie nicht, die Tabelle steht in `src/archetype-gate.mjs`. Fünf Talente (Rachsüchtige Geister, Seelensenke, Branding Spell, Liberated Mind, Unfettering Strike) fallen auf "irgendeine Widmung".
- Angriffe: Waffenbild (PF2e) statt gekreuzter Schwerter.
- Runen und Material: zwei Felder je Zeile ab 520 px, darunter volle Breite, Speichern-Knöpfe volle Breite.
- Charakterplanung: unter "Aktuelle Stufe" stehen alle Stufen, die unvollständig oder regelwidrig sind (gleiche Prüfung wie die Talentauswahl, inklusive Archetyp-Zugang). Antippen springt zur Stufe.
- Zustände alphabetisch (Auswahl und aktive Zustände, nach übersetztem Namen).
- Fertigkeiten: Antippen zeigt den Infotext (Kenntnis-Beschreibung) und nur zusätzliche Boni/Mali; ohne beides klappt nichts auf.

## 0.16.0

- Einrichtungsassistent für den GM (Moduleinstellungen > Menü "Einrichtungsassistent", erscheint beim GM-Login von selbst, solange die Einrichtung offen ist). Schritt 1 legt von jedem einem Spieler zugewiesenen Charakter (auch Eidolon, Tiergefährte, Vertrauter) eine Kopie im Akteur-Ordner "PF2e Mobile Player Sicherung" an. Die Kopien gehören nur dem GM, tragen keine Modul-Flags des Originals und tauchen im Modul nicht als Charaktere auf (Markierung `flags.pf2e-mobile-player.backupCopy`). Vorhandene Kopien werden nie überschrieben, ein zweiter Lauf legt keine Duplikate an. Schritt 2 zeigt die Schreibschalter, Schritt 3 schließt ab (nur möglich, wenn jede Quelle eine Kopie hat).
- Solange die Einrichtung offen ist (Welteinstellung `setupDone`, Standard aus, auch in Bestandswelten), schreibt das Modul nichts auf Bögen: Stufenaufstieg, Ränge und Steigerungen, EP, Klassen-/Abstammungswechsel, Gegenstände, Kenntnisfertigkeiten, Eidolon, Vertrauter, Porträt-Übernahme, Wiederherstellung und Neuanlage von Charakteren und Begleitern ruhen, und das Foundry-Recht "Actors erstellen" wird nicht angefasst. Trefferpunkte, Ressourcen, Zustände und Würfe laufen weiter. Spieler sehen einen Hinweis im Menü.
- Nach dem Abschluss müssen Spieler die Seite einmal neu laden.
- Nicht enthalten: Kopie "aktivieren" (Rückimport), Sicherung später angelegter Charaktere außer über erneutes Öffnen des Assistenten.

Aus PR 159 (vorher als 0.15.9 geplant):

- Entwicklung, vergangene Stufen: jede Stufe bis zur aktuellen zeigt ihre Talentplätze (Klassen-, Fertigkeits-, allgemeines, Abstammungstalent). Belegte Plätze stehen mit dem Talent auf dem Bogen (Zuordnung über den Platz im PF2e-Talent, nicht mehr nur über die Stufe, auf der es genommen wurde); fehlende als "Nicht gewählt". Ein belegtes Talent antippen: Beschreibung und "Umlernen planen" (wie bisher). Ein leerer Platz lässt sich direkt befüllen (Talentauswahl, Bestätigung, vorher Sicherung; nur mit eingeschaltetem Schreiben des Aufbaus, nur Klassen-, Fertigkeits-, allgemeine und Abstammungstalente, keine Varianten-Plätze). Das Talent wird mit Platz und Stufe am Bogen angelegt; Zauberwahlen aus dem Talent ergänzt dieser Weg nicht.
- Klassenmerkmale: bereits erhaltene Merkmale zeigen den deutschen Namen des Actors. Für zukünftige Stufen steht weiter der englische Name aus den Klassendaten.
- Attributsverbesserungen und Start-Fertigkeiten zeigen beide ✓, wenn sie erledigt sind (Start-Fertigkeiten darunter "5 / 5").
- Lange Namen (Hintergrund) laufen nicht mehr aus der Zeile, sondern brechen um.
- Aufschlüsselung (Wahrnehmung usw.): inaktive Modifikatoren werden ausgeblendet, Zustände stehen deutsch.

## 0.15.8

- Entwicklung: alle Stufen 1 bis 20 stehen als lange Liste untereinander (wie in Pathbuilder), jede Stufe mit ihren Platzhaltern, Kacheln und Klassenmerkmalen. Die Stufenleiste mit Kreisen, Legende und Stufenwahl entfällt. Jede Stufe beginnt mit einem Banner in voller Breite (Art.4-Grafiken je Theme, Endstücke unverzerrt, nur die Mitte wird gestreckt).
- Verteidigung: Rüstungs-Kompetenzgrade stehen schon ab 600 px Breite (iPad hochkant) neben den Rettungswürfen.
- Schrift am Handy (bis 600 px) kleiner: Grundschrift 14 px, Überschriften 18 px, Einträge 16 px.
- Scrollbalken sind auf Touchgeräten und schmalen Fenstern ausgeblendet (auch der rote in der Menüleiste).

## 0.15.7

- Verteidigung: die Rüstungs-Kompetenzgrade (ungerüstet, leicht, mittel, schwer) stehen auf dem Tablet neben den Rettungswürfen. Rüstung und Schild stehen wieder untereinander.
- Zustände unter Verteidigung zeigen nur aktive Zustände, mit dem Namen aus dem PF2e-System.
- Kenntnisfertigkeiten: Spieler legen sie jederzeit selbst an, setzen und ändern den Kompetenzgrad (ungeübt bis Legende) und entfernen sie wieder. Die Einstellung "Kenntnisfertigkeiten schreiben" entfällt.
- Grundaktionen klappen ihre Beschreibung beim Antippen inline auf.
- Übersicht zeigt Klassen-SG und Sinne (z. B. Dunkelsicht).
- Ausgeklappte Gegenstände: Trage-Knöpfe in einer kompakten Zeile (44 px Tippfläche).
- Kompetenzgrade und Aufschlüsselung (Attribut, Übung, Gegenstand) sitzen in Fertigkeiten, Rettungswürfen, Zauber-SG/-Angriff, Initiative und Klassen-SG in festen Spalten exakt untereinander.
- Listen (Talente, Aktionen, Zauber, Zauberauswahl, Kompendium): Aktionssymbol (1 bis 3 Aktionen, freie Aktion, Reaktion) links vom Namen, Stufe/Grad als Zahl rechts, Kastenfarbe = Seltenheit. Aufklapp-Pfeile entfallen.
- Zauberauswahl: der Sprungknopf zum Zauberbuch entfällt (der Buchknopf reicht).
- Deutsche Begriffe an die offizielle PF2e-Übersetzung angeglichen: Verbesserungsrune (Potency), Schadensrune (Striking), Kränkelnd, Kraftlos, Todgeweiht, Ausgelaugt, Religionskunde, Überlebenskunde, Fortstoßen, Beschädigtwert, Attributsverbesserungen, Freie Archetypen, Herkunft, Natur (Tradition), Zauberei, Legende.

## 0.15.6

- Übersichtsbox (Kopf mit Porträt und Name) und Fußleiste nutzen dieselbe Textur wie alle anderen Boxen statt der streifigen Hero-Textur. Rahmen unverändert.
- Rettungswürfe, Wahrnehmung, Zauber-SG und Zauberangriff sowie der Initiative-Modifikator haben dasselbe Zeilendesign wie die Fertigkeiten: Rang, Aufschlüsselung, eine Zeile, kein Umbruch, einheitliche Schrift. Angriffskarten bleiben eigene Karten (drei Angriffsmali plus Schaden passen nicht in eine Zeile).
- Alle Würfel-Knöpfe sind gleich groß (40 px Knopf, 28 px Symbol). Vorher waren die Symbole im Aktionen-Tab 44 px.
- Zustände: Zeile = Name, Wert mit −/+ (nur bei Zuständen mit Wert), Schalter ganz rechts. Wert 0 oder Schalter aus entfernt den Zustand. Gleiche Zeile im Verteidigungs- und im Kampf-Tab, auch für Verwundet und Todgeweiht. Von Effekten vergebene Zustände bleiben gesperrt.
- Rüstung/Schild ohne Eintrag: der Auswahlknopf überlappte auf schmalen Geräten die Überschrift, jetzt steht er darunter.

## 0.15.5

- Seitenleiste (Tablet quer): Charaktername und Klasse nutzen die helle Navigationsschrift, im Pergament-Theme war der Name dunkel auf dunklem Grund.
- Zustände: Blind, Geblendet, Taub und weitere (Verdeckt, Unsichtbar, Verwirrt, Fasziniert, Fliehend, Gepackt, Festgehalten, Bewegungsunfähig, Gelähmt, Versteinert, Beschleunigt, Bewusstlos) lassen sich hinzufügen und mit „−“ entfernen. Von Effekten vergebene oder schreibgeschützte Zustände bleiben gesperrt, bereits aktive wertlose Zustände werden nicht doppelt angelegt.
- Zauberseite (Pergament): Gruppenüberschriften (Zaubertricks, 1. Grad) waren fast unlesbar hell, jetzt Überschriftenfarbe.
- Fenster: Die Kopfzeile trägt jetzt dieselbe Fläche wie der Fensterkörper. Vorher hatte sie die Hero-Textur und zeichnete eine sichtbare Naht.

## 0.15.4

- Fertigkeitszeilen brechen nie um, weder auf Deutsch noch auf Englisch: Name samt Wert (+9, +10) bleibt in einer Zeile. Keine Kürzung: alle Zeilen teilen sich eine einheitliche, gerade ausreichend kleinere Schrift (mindestens 10,5 px). Wird es noch enger, ersetzt ein Rangbuchstabe (U, T/E, M, L; U steht für untrainiert/untrained) die vier Rangkreise. Nur ein sehr langer, frei vergebener Kenntnisname (über 24 Zeichen) verkleinert allein seine Zeile.

## Porträt im eigenen Fenster, einzeilige Fertigkeiten

- Porträt: Der Knopf im Block "Charakter" entfällt. Tippen auf das Bild (Kopf der Übersicht, Seitenleiste im Querformat) öffnet es groß in einem Fenster, unten "Bearbeiten" (Bild wählen) und ggf. "Bild verwerfen". Das geparkte Bild bleibt sichtbar, bis die SL es übernimmt.
- Fertigkeiten: jede Zeile einzeilig wie in Pathbuilder: Name und Wert, Rang (G/E/M/L), darunter beschriftet Attribut, Übung und Item, am Ende ein kleinerer Würfelknopf. Bis 320 px geprüft. Tippen auf die Zeile zeigt weiter die Einzelheiten.

# 0.15.2

## Layout und Bedienung nach 0.15.0 (Jules' Liste vom 01.01.2027)

- Die Überlappung im Kompendium (0.15.1, PR 151) ist enthalten.
- Schnitt: Auswahlfelder (Sprache, Darstellung, Kategorien) bekommen ausdrückliche Zeilenhöhe und Innenabstand, damit Unterlängen wie das "g" nicht abgeschnitten werden. Auf einem echten iPad noch nicht bestätigt (im Emulator trat der Fehler nicht auf).
- Pergament: Die Zeile "Stufe · Klasse" im Kopf ist dunkel und fett statt hellgold.
- Symbole vor Abschnittstiteln (Kampf-Begegnung, Zustände, Trefferpunkte, Haltungen) entfallen. Das Buchsymbol steht auf jedem Knopf, der das Kompendium öffnet.
- Kompendium-Knopf: nur noch in Ausrüstung (Inventar) und Angriff, als kompakter Knopf rechts in der Titelzeile des Blocks. Auf Talente und Zauber entfällt er.
- Verteidigung ab 768 px: Rettungswürfe links, Rüstung und Schild rechts.
- Talente und Aktionen klappen in der Zeile auf (kein Fenster unten mehr), die Auswahl bleibt über das Neuzeichnen offen.
- Zauber vorbereiten: Tippen auf einen Zauber klappt die Beschreibung auf, dort steht "Zauber vorbereiten". Zauberbücher haben einen Buchknopf (nur ins Zauberbuch schreiben). Steht der Zauber nicht im Zauberbuch, fragt das Modul vor dem Vorbereiten nach ("Unbekannter Zauber").
- Fertigkeiten zeigen immer Übungsrang (G/E/M/L) und Zusammensetzung (Attribut, Übung, Gegenstand, ggf. Sonstiges), auf Handy und Tablet.
- Kenntnisfertigkeit hinzufügen (Fertigkeiten-Tab): die SL immer, Spieler nur mit der neuen Welteinstellung "Schreiben · Kenntnisfertigkeiten" (Standard aus, Hausregel). Die Kenntnis beginnt geübt.
- Stufenstrahl: Der Zustand steht in der Farbe des Felds (grün vollständig, bernstein unvollständig, rot regelwidrig) statt in Zusatzzeichen. Das Rot gesperrter Einträge ist im Eisen-Thema kräftiger (von Blassrosa auf Rot, klar von der Glut-Farbe getrennt).
- Fenster (Auswahl, Würfel, SL-Fenster) nutzen dieselbe Fläche wie die Blöcke statt der Seitenfläche. Mehr Seitenabstand in Fenstern, lange Kachelbeschriftungen brechen um.
- Porträt: Im Block "Charakter" der Übersicht wählt der Spieler ein Bild (wird auf 512 px verkleinert) und sieht es sofort im Modul, auf jedem Gerät (Kopie im eigenen Benutzer-Flag). Das Bild des Bogens bleibt Standard, solange nichts Neues gewählt wurde. Neues GM-Menü "Porträts übernehmen" (Modul-Einstellungen): lädt hoch (worlds/<Welt>/pf2emp-portraits), schreibt Bogen und Prototype-Token, aktualisiert platzierte Token mit Standard- oder altem Bild (eigene Token-Kunst bleibt) und löscht danach die Kopie. Hat sich das Bogenbild zwischenzeitlich geändert, wird nicht still überschrieben ("Trotzdem übernehmen").

# 0.15.1

## Kompendium-Zeilen überlappen nicht mehr

- Im Kompendiumfenster (Ausrüstung, Zauber, Talente) überlagerten sich auf Tablets die Zeilen: eine feste Knopfhöhe von 44 px hielt die Zeile klein, Name, Zweitname und Meta liefen in die Nachbarzeile. Die Zeile wächst jetzt mit dem Inhalt.

# 0.15.0

## Zwei Themes: Eisen & Glut und Pergament & Leder

- Neue Auswahl "Darstellung" im Menü (Block "Menü"): Eisen & Glut (dunkel, Standard) und Pergament & Leder (hell). Gespeichert pro Gerät (Client-Einstellung `theme`, unsichtbar in den Foundry-Einstellungen), wirkt sofort ohne Neuladen. Ein lokaler Zwischenspeicher setzt das Thema schon beim Laden des Moduls, damit der Start nicht kurz im falschen Design erscheint.
- Nur die visuelle Schicht ändert sich (Designstand Art.4, von Jules freigegeben): `styles/art-themes.css` (Farben, Materialflächen, Schaltflächen, Reliefsymbole, Schriften) und `styles/art-frame-fix.css` (Rahmen als getrennte Ebenen mit Füllmasken und Portraitfassung) liegen als letzte Schichten über den bestehenden Stilen. Inhalte, Anordnung, Navigation, Funktionen und die Verbesserungen aus A/B bleiben. Es gibt keine Änderung an Datenhaltung, Regeln oder Markup.
- Schriften lokal eingebunden (SIL OFL, ohne CDN): Cinzel und Alegreya für Überschriften, Source Sans 3 für Text und Werte. Dateien und Lizenzen in `assets/fonts/`.
- Neues Bildmaterial in `assets/themes/` (rund 1,6 MB). Rechte: siehe `assets/themes/README.md`.
- Stand Art.4 ersetzt die früheren Rasterrahmen durch hochaufgelöste Rahmen mit Füllmasken. Die zwischenzeitlichen SVG-Rahmen aus dem Entwurf entfallen.
- Der bisherige Platzhalter "Hell" aus dem Entwurf (PR 143) entfällt.

## Aufgeklappter Ausrüstungsgegenstand aufgeräumt (vormals Entwurf 0.14.3, PR 150)

- Die Handzahl (1 oder 2) sitzt am Handsymbol und überlagert nicht mehr den Text "Hold in one hand" / "Hold in two hands".
- Tragen-Knöpfe und Symbolknöpfe (Beschreibung, Chat) liegen in denselben drei Spalten. Verbrauchen und Investieren stehen als eigene Zeile darüber.
- Menge und "Menge setzen" stehen in einer Zeile (auch bei 320 px), Verkaufen und Wegwerfen teilen sich die Breite, das Mengenfeld hat normale Höhe.

# 0.14.2

## Kompendium bleibt nach Kaufen und Hinzufügen offen

- Nach Kaufen oder Hinzufügen schließt sich das Kompendium nicht mehr. Die Fußleiste zeigt einen deutlichen Hinweis ("Gekauft: 1 × … für … Münzen jetzt: …" bzw. "Zum Inventar hinzugefügt: …") und das neue Guthaben. Fehler (z. B. zu wenig Münzen) erscheinen ebenfalls dort. Beim nächsten Antippen einer Zeile verschwindet der Hinweis.

# 0.14.1

## Start mit dem letzten Charakter

- Beim Start lädt das Modul direkt den zuletzt benutzten Charakter, wenn er noch existiert und dem Spieler zugänglich ist. Gibt es keinen, erscheint wie bisher das Startmenü. Über Menü > "Zurück zum Startmenü" bleibt es erreichbar (Neuer Charakter, anderer Charakter). Ein neu angelegter Charakter gilt danach als zuletzt benutzt.

## Zauberschritt ohne Hinweis auf den PF2e-Bogen

- Sorcerer mit Blutlinie Drache, Elementar oder Dschinn: Die Rangzauber der gewählten Variante (Tradition, Element, Dschinn-Art) werden beim Anlegen und Aufstieg selbst hinzugefügt. Vorher stand dort der Hinweis, die Zauber am Bogen einzutragen. Gegen die vollen Beschreibungen vom Testserver geprüft (Fixture sorcerer-bloodline-variants.json).
- Kleriker mit Advanced Domain und mehreren Domänen: Das Modul fragt beim Übernehmen der Stufe, zu welcher Domäne der fortgeschrittene Zauber gehört. Abbruch nimmt den Aufstieg vor dem Schreiben zurück.
- Geplante Talente mit offener Auswahl (z. B. Witch Basic Lesson mit Filter-Wahl): Sie blockieren den Aufstieg nicht mehr, sondern werden beim Übernehmen in der Modul-Maske gefragt. Nur Fragen, die PF2e nur aus eigenen Gegenständen beantworten kann, bleiben gesperrt.
- Weiter offen (selten): fehlender Fokuszauber-Eintrag wird nicht neu angelegt, Hexenlektion-Fokuszauber kommt erst beim nächsten Aufstieg. Nur per Unit-Test geprüft, nicht im Emulator.

## Entwicklungstab

- Klasse, Abstammung, Erbe und Hintergrund wechseln läuft über den Entwicklungstab: Zeile antippen (Stufe 1: Zeilen im Entwurf, sonst unter "Aktueller Aufbau"), dann "… wechseln". Die vier Knöpfe im Menü sind weg, dort bleibt "Charakter anlegen".
- Zweizeilige Texte in den Bildknöpfen (z. B. "Zurück zum Startmenü", "Charakter-Sicherung") bleiben innerhalb des Rahmens.

## Kompaktere Tabs

- Kampf: Der Trefferpunkte-Block ist etwa halb so hoch (Wert und Balken in einer Zeile, Rückgängig daneben, Menge/Schaden/Heilung in einer Zeile).
- Kompendium: Eine Zeile antippen klappt sie auf und wählt sie aus. Die feste Fußleiste zeigt Name, Preis, Münzen sowie Kaufen und Hinzufügen. Keine (i)-Knöpfe mehr. Die Seltenheit steht nur noch als Farbe des Stufenkästchens (Wort als Label für Screenreader).
- Fertigkeiten, Rettungswürfe, Feats, Aktionen, Zauber: Die Zeile selbst ist antippbar (Pfeil rechts), der (i)-Knopf entfällt. Zauberkarten stehen einzeilig (Name, Wirken, Chat).
- Ausrüstung: Münzen als schmale Reihe. Begleiter: Erstellformular zweispaltig (ab 360 px).
- Nach Kaufen oder Hinzufügen schließt sich das Kompendium weiterhin (Änderung folgt in 0.14.2).

# 0.14.0

## Kein Klassenmerkmal und kein Talent braucht mehr den PF2e-Bogen

- Verschachtelte Wahlen: Gewährt ein Klassenmerkmal oder Talent ein weiteres Merkmal mit eigener Frage (Gate's Threshold der Kineticists, Runelord, Bloodrager, Battle Creed, First Doctrine des Cloistered Clerics, Wand-Initiate, Energized Spark und weitere; Archetyp-Dedikationen; im Emulator mit Cleric Dedication und der Deity-Frage geprüft), beantwortet das Modul die Frage von PF2e beim Anlegen in seiner eigenen Maske. Vorher blieb das Merkmal gesperrt ("am Desktop-Bogen wählen") oder der Aufstieg brach beim ersten PF2e-Dialog ab. Ein Abbruch in der Maske nimmt den ganzen Aufstieg zurück.
- Das gilt auch für Eidolon-Entwicklungstalente, Begleiter und Vertraute (dort brach bisher der erste PF2e-Dialog ab).
- Ein Talent mit solcher Frage ist im Planer wieder wählbar (vorher als "nur am Bogen" gesperrt; geändert im Code, im Emulator nicht eigens geklickt).
- Manuelle Attribute mit schrittweisen Steigerungen: Fehlen die früheren Boosts der Gruppe im Spiegelfeld des Bogens, füllt der Plan sie auf, wenn er für jede frühere Stufe der Gruppe genau eine Wahl kennt. Sonst bleibt die bisherige Sperre.
- Bestandsaufnahme: Alle 882 Klassenmerkmale und 296 Talente mit Wahlen wurden gegen das PF2e-Kompendium gezählt (Wegwerf-Actor am Testserver). Unter den Dialogen, die PF2e beim Anlegen öffnet, bleibt nur "Wahl aus eigenen Gegenständen ohne passenden Gegenstand" (Exemplar-Ikonen, Implements): der Charakter muss den Gegenstand erst haben. Offen bleiben Hinweise im Zauberschritt (Blutlinien-Zauber von Drache, Elementar und Dschinn, fortgeschrittene Domäne bei mehreren Domänen, Fokuseintrag fehlt); siehe plans/Bogen-Bestandsaufnahme-0.14.0.md.

# 0.13.9

## Seltenheit und offene Punkte

- Seltenheit: Die Kürzel (UNG, SEL und so weiter) sind überall entfernt. Ein farbiger Punkt zeigt die Seltenheit (für Vorlesehilfen als Beschriftung hinterlegt, am Desktop auch als Hinweis beim Überfahren). In der Kompendiumzeile steht das Wort weiterhin in der Metazeile. Die Punktfarben für selten und einzigartig sind heller als die Kartenfarben, damit sie auf dunklem Grund sichtbar sind.
- Exemplar-Ikonen: Die Wahl "vorhandenen Gegenstand nutzen" lässt sich jetzt am Handy treffen. PF2e liefert die passenden eigenen Gegenstände selbst (Schwert für Gleaming Blade, Bogen für Unfailing Bow und so weiter), vorgelagerte Fragen ("neuer oder vorhandener Gegenstand", "Waffe oder unbewaffnet") werden der Reihe nach gestellt. Hat der Charakter keinen passenden Gegenstand, erscheint ein Hinweis mit "Neu wählen". Im Emulator mit einem Test-Exemplar geprüft (Optionen, Reihenfolge, Überspringen); das Schreiben beim Stufenaufstieg selbst nutzt den bestehenden Weg und ist hier nur per Test belegt.
- Noch am PF2e-Bogen: 17 Klassenmerkmale, die ein anderes Merkmal mit eigener Wahl gewähren (Gate's Threshold-Reihe, Runelord, Bloodrager, Battle Creed, First Doctrine (Cloistered Cleric) und weitere).
- Archetyp-Zauberer: Zwei Zaubereinträge gleicher Art und Tradition werden anhand der Plätze unterschieden; ein Test belegt den Fall, ein Echtcharakter mit Archetyp wurde nicht geprüft.
- Manuelle Attribute: Der Weg mit manuellen Attributen ist seit 0.13.0 im Modul; nur die Kombination mit schrittweisen Attributssteigerungen (nicht genutzt) bleibt am Bogen.

# 0.13.8

## Klarheit statt Material (Prüfung design/Design-Audit-Pruefung-0.13.7.md, Pakete A und B)

- Reiterleiste: Ein Verlauf am Rand zeigt, wenn weitere Reiter verborgen sind.
- Planer: Offene Entscheidungen (Nicht gewählt) sind Gold statt Rot, Rot bleibt für blockierte Zustände. Die Stufenleiste hebt nur gewählte und aktuelle Stufe hervor, übrige Stufen sind ruhige Punkte.
- Kompendium: Filter nennen ihren Geltungsbereich (Alle Kategorien, Beliebige Stufe, Beliebige Seltenheit und so weiter) statt überall "Alle Gegenstände". Ergebniszeilen sind kompakter: Info beim Namen, Kaufen und Hinzufügen nebeneinander, Preis steht in der Zeile.
- Ausrüstung: Tragezustände haben sichtbaren Text, die Menge hat eine Beschriftung und einen benannten Knopf, die Infoschaltfläche steht oben bei den Aktionen.
- Verteidigung: Leere Rüstung und leerer Schild sind je eine kompakte Zeile. Die TP-Bedienung ist in zwei benannte Gruppen geteilt (Schaden oder Heilung, Werte direkt setzen). Schaden und Heilung sehen in Verteidigung und Kampf gleichrangig aus.
- Zauber: Leere Ritualabschnitte werden ausgeblendet. Karten zeigen Name, Grad und Wirkzeit vor der Aktion, "Wirken" ist ein kompakter Knopf statt der Reliefflächen. "Zauber vorbereiten" ist ein erkennbarer Knopf. Im Vorbereitungsdialog springt ein Knopf direkt zu "Ins Zauberbuch aufnehmen" bzw. zur Zauberliste.
- Kampf: Ohne gestartete Begegnung steht ein klarer Satz, was zu tun ist, und die Liste heißt "Bereits im Kampf".
- Startmenü: Auf dem Tablet hat das Startmenü eine begrenzte Breite.
- Gemessen, keine Änderung: Kontrast der Hinweis- und Statustexte liegt bei 6:1 bis 8,7:1.
- Nicht gebaut (Entscheidung Jules nach Mockups): Ornamentarmut, Relief-Hierarchie, Tablet-Zweispaltigkeit (Paket C). Nicht änderbar: PF2e-eigene Würfeldialoge.

# 0.13.7

## Funde aus dem UI/UX-Audit (Prüfbericht design/Audit-Pruefung-0.13.6.md)

- Zähler (TP, Heldenpunkte, Fokuspunkte, Begleiter-TP): Mehrere schnelle Taps werden nacheinander ausgeführt statt still verworfen. Andere Aktionen während eines laufenden Schreibvorgangs melden "Eine andere Änderung läuft noch" und sind gedämpft.
- Meldungen: Spezifische Meldungen (z. B. Begleiter angelegt oder Anfrage gesendet) werden nicht mehr von "Aktualisiert" überschrieben. Abbruch der Wiederherstellung meldet nichts mehr als Erfolg.
- Neuanlage: Beim Wechsel der Abstammung wird das Erbe zurückgesetzt (vorher blieb ein Erbe der alten Abstammung gewählt und wurde geschrieben). Magische Tradition leert die Zauberauswahl nur noch bei echter Änderung. Pflichtzauber (Harm) wird über den Slug erkannt, nicht über den übersetzten Namen. Während des Schreibens lässt sich der Dialog nicht schließen. Fehlermeldungen stapeln sich nicht mehr.
- Startmenü: Abmelden ist erreichbar. Auf dem Tablet quer nutzt das Startmenü die volle Breite.
- Zauberbuch: Magier, Hexe, Magus und ähnliche Klassen nehmen gelernte Zauber beim Vorbereiten ins Zauberbuch auf (Liste der Tradition mit Suche), ohne PF2e-Bogen. Die Zaubersuche blendet die Vorbereitung nicht mehr aus. Fokuspunkte lassen sich im Zauber-Tab ändern.
- Begleiter: Würfe von Begleitern und Vertrautem erscheinen in der Ergebnisleiste. Begleiter-TP haben eine Betragseingabe. Ein offener Begleiter-Antrag sperrt nur den betroffenen Charakter. Fehler beim Laden von Spezialisierungen und Stufenplänen werden angezeigt.
- Ausdauervariante (Stamina): Schaden und Heilung laufen über die PF2e-Berechnung (temporäre TP, dann Ausdauer, dann TP). Ausdauer wird in Verteidigung und Kampf angezeigt, ist setzbar und im Rückgängig enthalten.
- Touch und Beschriftung: TP-Plus/Minus 44 px, Münz- und Eigener-Gegenstand-Formular mit dauerhaft sichtbaren Beschriftungen und Validierung, Verkauf startet mit Menge 1 und nennt Stückzahl und Erlös, Kontrast der Ergebnis-Chips, Begleiterformular beschriftet.
- Sonstiges: Notausstieg schon nach dem ersten Startfehler. Sicherungen vor Änderungen am Charakteraufbau tragen ihren Grund. SL-Zielstufen überschreiben sich bei schnellen Änderungen nicht mehr. Tägliche Sicherung meldet einen Fehler. Nicht auflösbarer Fokuszauber meldet sich. Rast- und Refokus-Text erklärt Sicherung und Fokuspunkte. Zwei Klassen heißt "experimentell".
- Nicht umgesetzt: Exemplar-Ikons (verkettete ChoiceSets mit eigenen Gegenständen), Archetyp-Zauberer mit mehreren gleichartigen Einträgen und manuelle Attribute importierter Charaktere. Siehe Prüfbericht.

# 0.13.6

- Stufenaufstieg von zwei Geräten gleichzeitig: Das unterlegene Gerät meldet jetzt "Ein anderes Gerät oder die SL wendet diese Stufe gerade an. Prüfe den Bogen, bevor du es erneut versuchst." statt nur "Operation failed.". Geschrieben wird weiterhin nur einmal.
- Initiative, Zug beenden, Ruhe und Kampfanzeige nutzen den aktiven Kampf der Welt. Ein alter, nicht gestarteter Kampf, den Foundry dem Spieler noch anzeigt, fängt sie nicht mehr ab.

# 0.13.5

## Funde aus den offenen 1.0-Tests

- Talente mit Talentwahl (z. B. Basic Flair und die Basic-Talente der Archetypen): Der Plan zeigt ein Auswahlfeld mit den Optionen von PF2e, die Stufe lässt sich anwenden (vorher "Feat choice open" ohne Auswahl).
- Ohne Verbindung zum Server meldet das Modul "Keine Verbindung zum Server. Es wurde nichts geändert." und schreibt nichts (vorher lief das Schreiben nach dem Wiederverbinden still nach).
- Neuer Vertrauter startet mit vollen Trefferpunkten.
- GM-Überblick: Talente erscheinen als Stufe statt als Rohwert.

# 0.13.4

## Eidolon

- Eidolon: Fehlende Entwicklungstalente des Beschwörers (Alacritous Action, Hulking Size, Energy Heart ...) legt der Spieler im Pets-Tab per Taste auf den Eidolon, ohne PF2e-Bogen. Wahlen (Schadensart, Angriff) im Modul, Talente mit Voraussetzung (z. B. Blood Frenzy nach Bloodletting Claws) erst danach. Braucht die Einstellung für Begleiter-Schreiben.
- Fix: Nimble Form wurde als "fehlt" gemeldet, obwohl der Eidolon es hatte (Gegenstück heißt nimble-form).
# 0.13.3

## Funde aus dem Mechanik-Test

- Stufenaufstieg: Nach einer im Modul angewendeten Stufe zeigt der Dialog "Fertigkeitssteigerungen" die echten Ränge (vorher "—" oder "≈ Geübt").
- Sicherungen und Stufenprotokoll tragen die richtige Zeit (vorher 1970).
- Klassenwechsel: Gewährte Aktionen (z. B. Reactive Strike) werden nicht mehr als "bleibt" gemeldet, nur echte Gegenstände.
- Neuer Begleiter (Tiergefährte, Eidolon) startet mit vollen Trefferpunkten (vorher 12 von 16).
- Pets-Tab: Der Hinweis verweist nicht mehr auf den PF2e-Bogen. Tiergefährte: "Nutze die Knöpfe bei den Zeilen mit Fehlt." Eidolon: "Den Rest ergänzt die SL."

# 0.13.2

## Funde aus dem Abschlusstest

- Kleriker, Druide und Animist: Beim Vorbereiten gibt es eine Zauberliste mit Suche. Der gewählte Zauber wird im Zaubereintrag angelegt und der Platz belegt (vorher blieb der Eintrag leer).
- Hintergrund-Lore (z. B. Scribing Lore) wird bei der Neuanlage geschrieben.
- Über: Geschwindigkeit zeigt den Wert (vorher immer ein Strich).
- Gear: Münz- und Eigener-Gegenstand-Formulare brechen um, Felder sind auf Handys tippbar.
- Hinweis, wenn XP-Eingabe oder Klassen-/Abstammungswechsel vom SL abgeschaltet sind.
- Begleiter: Die SL kann einen Begleiter für einen Spieler anlegen (Spieler wird Besitzer). Bei Ablehnung steht der Grund in der Meldung.

# 0.13.1

## Champion und Wahlzauber

- Neuanlage Champion: Im Stufe-1-Assistenten wählt der Spieler den Weihezauber (Shields of the Spirit, Lay on Hands bei Heilungs-Quelle der Gottheit, Touch of the Void bei Schadens-Quelle). Er kommt in einen neuen Fokuseintrag (göttlich, Charisma). Ist die Gottheit noch nicht gewählt, stehen alle drei zur Wahl.
- Qi-Zauber (Mönch) und Warden-Zauber (Waldläufer: Initiate, Advanced, Masterful, Peerless Warden): Im Zauberplan der Stufe gibt es für jedes dieser Talente einen Platz "Fokuszauber" mit der Liste des Talents. Beim Aufstieg wird der Zauber in den Fokuseintrag geschrieben. Waldläufer ohne Fokuseintrag bekommen ihn (primal, Weisheit) angelegt, bei Mönchen nur, wenn schon ein Fokuseintrag da ist (Tradition göttlich oder okkult nicht erkennbar), sonst Hinweis.
- Hexenlektionen: Der Hex-Zauber einer Lektion am Bogen wird beim nächsten Aufstieg in den Fokuseintrag nachgetragen.
- Der Zauberschritt läuft jetzt auch für Klassen ohne Zauberwirken, wenn der Plan einen Fokuszauber enthält.

# 0.13.0

## Manuelle Attribute beim Stufenaufstieg

- Bögen mit manuellen Attributen steigen auf: Die Wahl der Stufen 5/10/15/20 hebt `system.abilities.<k>.mod` direkt an (unter 4 um 1, ab 4 um 0,5), die Wahl wird zusätzlich nach `build.attributes.boosts` gespiegelt. Vorher/Nachher steht in der Vorschau, die Rücknahme stellt die Werte aus dem Marker wieder her.
- Int-Fertigkeiten und -Sprachen folgen dem Mod der Quelle. Erreichte Stufen bleiben bei manuellen Bögen unberührt (keine Übernahme, keine Rekonstruktion).
- Mitten in einer Gruppe schrittweiser Boosts bleibt der Aufstieg gesperrt (`boosts-gap-manual`).

## Talente jeder Seltenheit wählbar

- Spieler können Talente jeder Seltenheit planen. Die Sperre "Nur mit Freigabe der SL" gilt für Talente nicht mehr. Voraussetzungen und der Schalter "Voraussetzungen erzwingen" bleiben unverändert.
- Seltenheit ist wie in Pathbuilder erkennbar: Stufenkästchen in der Talentliste orange (ungewöhnlich), dunkelblau (selten) oder violett (einzigartig), dazu das Kürzel Ung, Sel, Einz (englisch Unc, Rare, Uniq), damit es auch ohne Farbsehen lesbar ist. Gewählte Talente tragen die Markierung im Planer und im Detailfenster; bei Plänen, die vor dieser Änderung gespeichert wurden, erscheint sie nach erneutem Wählen.
- Dasselbe gilt für Zauber (Jules, 29.12.): Seltenheit sperrt keinen Zauber mehr, die Markierung steht in der Zauberliste und im gewählten Platz. Die beiden Einstellungen `accessUncommon` und `accessSlugs` (Talent-/Zauberzugang) haben damit keine Wirkung mehr, sind aus den Moduleinstellungen ausgeblendet und bleiben nur registriert, damit gespeicherte Werte nicht verloren gehen.

## Neuanlage immer möglich (Entwurf)

- Die Neuanlage hängt nicht mehr an der Einstellung `writeCharacterBuild` (sie steuert nur noch den Klassen- und Abstammungswechsel). Das Startmenü bietet "Neuer Charakter" immer an.
- Neue Einstellung `playerCreateCharacters` (Schreiben · Neue Charaktere, Standard an): setzt das Foundry-Recht "Actors erstellen" für die Spielerrollen (gilt in ganz Foundry). Beim Ausschalten nimmt das Modul nur zurück, was es selbst ergänzt hat (versteckte Einstellung `createPermissionGrant`). Nur der aktive GM schreibt.
- Ohne das Recht bleibt der Weg über eine Anfrage an den aktiven GM. Der Assistent wartet jetzt im selben Fenster auf den leeren Charakter und schreibt danach die Wahlen weiter (vorher: Fenster zu, alles neu). Ist kein GM online, sagt er das; schließt der Spieler, erscheint "Charakter nicht fertig" im Tab Info.
- GM-Weg gehärtet: Anfrage-Schlüssel muss der Anfrage-ID entsprechen, ID-Format und Zeitstempel werden geprüft, Name wird beim Anlegen erneut bereinigt, vorhandener Actor gilt als erledigt statt abgelehnt, Anfragen während eines laufenden Durchlaufs gehen nicht mehr verloren, Chat-Ausgabe ist escaped. Tageslimit 10 statt 3.


## Fokuszauber weiterer Klassen

- Stufe 1 (Neuanlage): Orakel (Anfangszauber des Geheimnisses, göttlich, Charisma), Druide (Ordenszauber, Natur, Weisheit), Magus (Konfluxzauber der Studie, arkan, Intelligenz) und Barde (Counter Performance als Fokuszauber, Courageous Anthem als Fokus-Zaubertrick, okkult, Charisma) bekommen ihren Fokuszauber im Fokuseintrag. PF2e 8.7.2 legt keinen davon an (am Testserver geprüft: keine GrantItem-Regel auf Zauber bei Klassenmerkmalen).
- Stufenaufstieg (Zauberschritt): Advanced Revelation und Greater Revelation des Orakels legen den erweiterten bzw. mächtigen Zauber des Geheimnisses an.
- Talente mit Zauberwahl (Qi-Zauber, Initiate/Advanced Warden, Lektionen der Hexe) legen nichts selbst an, der Schritt meldet `focus-choice-needed`.
- Die Hinweise des Zauberschritts erscheinen in der Level-up-Vorschau jetzt mit eigenem Text statt immer als "Zauberplätze werden nicht automatisch geändert".
- Deutsche Beschreibungen (Paket lang-de-pf2e): Offenbarungszauber des Orakels (Grundlagen-, Vertiefter, Mächtiger Zauber) und Ordenszauber des Druiden werden erkannt. Die Studien des Magus sind im deutschen Paket größtenteils unübersetzt ("Conflux Spell" bleibt englisch), dort greift die bestehende Erkennung.
- Nicht gebaut: Champion (Weihezauber, Wahl aus drei Zaubern, Klasse ohne Zaubereintrag), Zauberwahl der Talente selbst, Fokuszauber von Orakel-/Druiden-Talenten außer den Offenbarungen, deutsche Beschreibungen von Orakel, Druide und Magus.

# 0.12.2

## Einstellungen geordnet

- Moduleinstellungen sind gruppiert (Schreiben, Regeln, Variante, Talentzugang, Gerät) und in dieser Reihenfolge registriert. Namen tragen die Gruppe als Präfix, Hinweise sind vereinheitlicht und ohne den überflüssigen Satz "Nur der GM kann das ändern". Menüs: Test-Öffner zuletzt.
- Schlüssel, Standardwerte und Scopes sind unverändert, gespeicherte Werte bleiben erhalten. Übersicht in `SETTINGS.md`, Absicherung durch `tests/settings-layout.test.mjs`.

# 0.12.1

## Abstammungsliste und Begleiter-Regel

- Neuanlage und Wechsel von Abstammung, Erbe, Hintergrund und Klasse bieten keine Vorlagen aus dem Paket PF2e Companion Compendia mehr an (Tiere wie Ankylosaurus, Eidolons wie Air Elemental, Konstrukte, die Klassen Eidolon und Tiergefährte). Gefiltert wird nach Paket und nach den Merkmalen eidolon/minion.
- Begleiter-Regel: Der Slug für "Commander's Companion" war falsch (`commander-s-companion`, in PF2e 8.7.2 `commanders-companion`); die Animal Trainer Dedication gewährt einen Tiergefährten und zählt jetzt. Ein Magier bekommt weiterhin keinen Tiergefährten, außer er besitzt ein gewährendes Talent (im Testserver trägt "Magier" ein künstliches Talent "Animal Companion").

# 0.12.0

## Charakter-Sicherung im Moduldesign

- Das Fenster "Charakter-Sicherung" im Menü der Modulansicht ist ein Blatt im Codex-Stil: unten am Handy, zentriert am Tablet, im Top-Layer (kein Verdecken durch die Hülle mehr), 44/48 px Touch-Ziele, Meldungen als Statuszeile. Die Moduleinstellungen öffnen weiter das Foundry-Fenster mit demselben Inhalt.

## Kampfansicht Teil 2: Haltungen und Effekte, Rast, Zaubervorbereitung

- Kampf-Tab, Block "Haltungen und Effekte": Aktionen und Talente mit Selbsteffekt (Haltungen zuerst) mit "Haltung einnehmen" / "Effekt anwenden" und "beenden". Eine neue Haltung wird zuerst angelegt, danach werden die bisherigen Haltungen entfernt (Aura-Effekte bleiben). Auswahlfragen von PF2e (z. B. Arcane Cascade) erscheinen im Modulfenster; bei Abbruch bleibt die alte Haltung. Aktive Effekte mit Zähler (+/-, nie unter das Minimum), Dauer und Entfernen. Aktionen mit Häufigkeit zählen herunter.
- Block "Rast": "Nachtruhe" ruft PF2es Rast auf (mit Rückfrage, vorheriger Sicherung, ohne Rückgängig; gesperrt bei sterbend und im laufenden Kampf). "Neu fokussieren" gibt 1 Fokuspunkt zurück.
- Zauber-Tab: bei vorbereiteten Einträgen "Zauber vorbereiten" je Zaubergrad (Platz belegen, ändern, leeren). Angeboten werden nur Zauber, die schon im Eintrag liegen; flexible Einträge sind ausgenommen.

## Vertraute, Meister-Link und Tiergefährte

- Vertraute: Werte, Meisterattribut, Fähigkeiten hinzufügen und behalten, Zuordnung vertrauter Actors ohne Meister, "Vertrauten lösen". Begleiter-Stufe heben, Gegenstück und Spezialisierung hinzufügen (Einstellung `writeCompanion`, Standard an, mit Sicherung vorher).

## EP eintragen, Stufe freigeben, Schreibschalter standardmäßig an

- Spieler tragen EP im Reiter "Über" ein (Einstellung `writeXp`, Standard an; Sicherung vorher, negative Zahl korrigiert). Die Stufe ergibt sich aus den EP: je volle `xp.max` (1000) eine Stufe. Ohne Freigabe steigt niemand auf.
- Der GM bekommt beim Start und bei neuen EP ein Fenster "Stufe durch EP erreicht" mit "Freigeben" je Charakter und "Alle freigeben". Freigeben hebt die Zielstufe (`levelTarget`) auf die EP-Stufe, nie darunter. Im Gruppenmodus wechselt es auf "je Charakter" und behält für alle anderen die bisherige Zielstufe.
- Beim Anwenden einer Stufe zieht das Modul einmal `xp.max` ab, im selben Update wie die Stufe (frisch gelesen, kein Abzug bei Anhebung ohne EP, Rücknahme gibt sie zurück). Ein zweites Gerät, das schon fertig war, wird erkannt und schreibt nichts mehr.
- Standard an: `writeBuild`, `writeLevelUp`, `writeCompanion`, `writeXp` und `writeCharacterBuild` (alle mit Sicherung vor dem Schreiben). Auf dem Testserver geprüft: Klassenwechsel Kämpfer auf Schurke an einer Kopie und danach Sicherung zurückgespielt, alle 28 Items samt Ids, Stufe, EP, TP, Attribute, Ränge und Besitzrechte wieder wie vorher. Gilt nur für Welten, in denen die Einstellung noch nie gespeichert wurde.

- Münzen: "Münzen ändern" im Gear-Tab (erhalten, ausgeben, mit Wechselgeld durch PF2e).
- Gegenstände wegwerfen (auch Teilmenge) und verkaufen (halber Preis, Schätze voll). Behälter mit Inhalt, Gewährtes und Unidentifiziertes sind gesperrt.
- Kaufen im Compendium (Preis wird abgebucht, Stapel wird zusammengelegt). "Zum Inventar hinzufügen" bleibt kostenlos.
- Eigener Gegenstand (Name, Preis, Last, Menge, Text).
- Schild: heben/senken (Effekt "Raise a Shield"), Schild-TP Schaden und Reparatur.
- Gegenstand bearbeiten: Name, Stärkungs-/Wucht-/Widerstands-/Verstärkungsrune, Eigenschaftsrunen mit Platzprüfung, Material und Güte. Spezielle magische Gegenstände sind gesperrt.
- Aktivieren: schickt die Gegenstandskarte in den Chat (der Zähler wird nicht angefasst, PF2e füllt ihn bei der Rast nicht auf).
- Alles wird sofort geschrieben, vor jeder Änderung läuft die Sicherung (30-Minuten-Takt). "Rückgängig" nimmt die letzten 10 Änderungen zurück, solange sich der Charakter nicht anders verändert hat.

## Fehlende Klassenzauber

- Befund (PF2e 8.7.2, am Testserver geprüft): Blutlinien, Schulen, Domänen und Apparitionen legen weder Zauber noch Lore-Fertigkeiten an. Die Listen stehen in den Beschreibungen (`src/focus-spells.mjs`), die Domänenzauber im Journal "Domains" (als Tabelle `src/domain-spells.mjs`, 61 Domänen).
- Stufe 1, Zauberer: Tradition aus der Blutlinie, Fokuszauber (initial) im Fokuseintrag, gewährter Zaubertrick und Zauber des 1. Grades im Repertoire. Der Spieler wählt entsprechend weniger (4 Zaubertricks, 2 Zauber). Elementar, Drache und Dschinn: von der Wahl abhängige Ränge bleiben frei wählbar.
- Stufe 1, Animist: die Lore-Fertigkeiten der beiden Apparitionen werden als Lore-Items (geübt) angelegt.
- Stufenaufstieg (Zauberschritt, nur mit `writeLevelUp`): gewährter Blutlinienzauber eines neu geöffneten Rangs, Fokuszauber durch die Talente der Stufe (Advanced/Greater Bloodline, Advanced School Spell, Advanced Domain, Domain Initiate und Expanded Domain Initiate mit vorbelegter Domäne) in den vorhandenen Fokuseintrag passender Tradition, Zusatzplatz je Rang für Magier mit Lehrplan. Alles im Journal der Rücknahme und in der Prüfung nach dem Schreiben.
- Fehler behoben: Der Zauberbedarf zog den gewährten Zauber der Unterklasse bei jedem weiteren Platz ab, nicht nur beim Öffnen eines Rangs (Zauberer Stufe 2 und 4 wählten nichts).
- Lehrplanzauber des Magiers (Schule mit Lehrplan, nicht Einheitliche Theorie): Beim ersten Platz eines neuen Rangs (Stufen 3, 5, 7 ... 17) gibt es im Zauberplan einen eigenen Platz "Lehrplanzauber", der nur Zauber aus der Lehrplanliste dieses Rangs annimmt (Liste aus der Schulbeschreibung gelesen). Er wird zusätzlich zu den 2 Zauberbuchzaubern ins Zauberbuch geschrieben.
- Nicht gebaut: Fokuszauber anderer Klassen (Orakel, Druide, Hexe, Champion u. a.), Domäne beim Klassenwechsel nachtragen, Anzeige der Hinweise (`granted-variable`, `focus-entry-missing`, `focus-domain-pending`) in der Vorschau.

# 0.11.3

## Popups im Moduldesign

- Alle Rückfragen der Modulansicht (Tod abwenden, Verbrauchen, Gegenstand hinzufügen, Stufe übernehmen, Änderungen übernehmen, Abmelden, Sicherung wiederherstellen) nutzen ein Modulfenster statt des Browserdialogs: unten als Blatt am Handy, zentriert am Tablet, Abbrechen hat den Fokus, 48 px hohe Knöpfe.
- Der PF2e-Wurfdialog (Modifikatoren bei Angriff, Fertigkeit, Rettungswurf, Schaden) erscheint in der Modulansicht im Codex-Stil (dunkle Fläche, Gold für die Hauptaktion, 44 px Touch-Ziele). Nur wenn die Modulansicht ihn markiert; der GM-Desktop bleibt unverändert.

# 0.11.2

## Wiederholen mit Heldenpunkt, Tod abwenden

- Unter dem letzten sichtbaren Wurf erscheint der Knopf "Mit Heldenpunkt wiederholen (n übrig)" (Fertigkeits-, Wahrnehmungs-, Rettungs-, Angriffs- und Flat-Checks sowie Initiative; nicht bei Schaden, nicht bei schon wiederholten Würfen). Dahinter steckt PF2es `Check.rerollFromMessage`, das den Punkt abzieht. Beim Erholungswurf wirkt das neue Ergebnis automatisch (das erste wird zurückgenommen).
- "Tod abwenden" (Player Core S. 413): bei 0 TP, im Block "Sterbend und verwundet": alle Heldenpunkte ausgeben (mindestens 1), sterbend endet, der Charakter bleibt bei 0 TP stabil bewusstlos, verwundet ändert sich nicht. Mit Rückfrage und Rückgängig (Heldenpunkte werden zurückgegeben).
- Rückgängig im Kampf-Tab nimmt jetzt auch ausgegebene Heldenpunkte zurück.

# 0.11.1

## Würfe wirken sofort

- Erholungswurf bei sterbend: der Knopf würfelt und wendet das Ergebnis sofort an (kritischer Erfolg -2, Erfolg -1, Fehlschlag +1, kritischer Fehlschlag +2). Bei 0 endet sterbend, verwundet steigt um 1 und der Charakter bleibt bei 0 TP bewusstlos. Sterbend am Maximum zeigt nur "Tot. Sag deinem SL Bescheid.".
- Der Wurf liest den Erfolgsgrad aus dem Wurfergebnis (inklusive natürliche 20/1). Hat sich der Charakter während des Wurfs geändert oder ist der Grad nicht lesbar, wird nichts angewendet und der Hinweis nennt die Handknöpfe.
- Wiederholung mit Heldenpunkt: das erste Ergebnis wird zurückgenommen, das neue angewendet (nur bei eigenem Ergebnis der letzten 10 Minuten, jede Nachricht einmal).
- Die vier Ergebnisknöpfe bleiben eingeklappt unter "Ergebnis von Hand eintragen" (für echte Würfel und Korrekturen).
- Anhaltender Schaden: Zeile mit Knopf "Erholungswurf" im Kampf-Tab. PF2e würfelt den Flat Check selbst und entfernt den Zustand bei Erfolg.
- Bewusst nicht automatisch: Fertigkeits- und Rettungswürfe, Angriffe, Schaden, Zauber und Basisaktionen (Ziel oder SL entscheidet, das Modul kennt keinen SG), Stabilisieren eines anderen, Initiative (macht der PF2e-Tracker schon).

# 0.11.0

## Kampfansicht, Teil 1

- Neuer Tab "Kampf" (`src/combat.mjs`, `src/combat-ui.mjs`): Initiative würfeln (legt den Combatant ohne Canvas aus dem verknüpften Token an), Rundenanzeige, "Du bist dran", Zug beenden, Reihenfolge (Namen nur für Spielercharaktere).
- Trefferpunkte mit Schaden und Heilung und modulinternem Rückgängig (bis 10 Schritte pro Charakter, nur im Speicher; verweigert, wenn sich TP oder Zustände inzwischen geändert haben).
- Sterbend, verwundet, verhängnisvoll: Knopf bei 0 TP (normaler oder kritischer Treffer), Erholungswurf mit Ergebnisknöpfen, Heilung von 0 TP entfernt sterbend und erhöht verwundet. Bei sterbend = Maximum erscheint nur "Tot. Sag deinem SL Bescheid.".
- Zustände mit Plus und Minus. Rückgängig nimmt TP, sterbend und verwundet als eine Gruppe zurück.
- Spätere Schritte: Haltungen und Effekte, Rast, Zauber vorbereiten.

# 0.10.2

Zusammenfuehrung der Entwuerfe Stufe-1-Zauber und Eidolon-Stufenanhebung.

## Zusaetzliche Zauber der Stufe 1 (Neuanlage)

- PF2e 8.7.2 vergibt Schul-, Patron-, Apparitions- und Link-Zauber nicht selbst (die Klassenmerkmale haben keine GrantItem-Regeln fuer Zauber). Die Stufe-1-Auswahl legt sie jetzt an (`src/l1-extras.mjs`, Schreiben in `writeLevelOne` ueber `more`). Die Zauberlisten werden zur Laufzeit aus den Beschreibungen der gewaehlten Schule, des Patrons und der Apparitionen gelesen.
- Magier: Lehrplan der Schule. Ein Zaubertrick und zwei Zauber des 1. Grades aus dem Lehrplan kommen ins Zauberbuch (Regel: Journal Wizard, "Curriculum Spells"), je ein zusaetzlicher Platz bei Zaubertricks und Grad 1, der Schulzauber (initial) als Fokuszauber. Schule der Einheitlichen Theorie: kein Lehrplan, nur Schulzauber.
- Hexe: Tradition aus dem Patron (kein Handwahl-Schritt mehr), Hex-Zaubertrick im Fokuseintrag, Zauber des Vertrauten aus der Lektion im Zauberbuch (bei Wahl, z. B. Wilding Steward, waehlt der Spieler).
- Animist: zwei Apparitionen und Hauptgeist waehlen. Spontaner Apparitionseintrag (goettlich, ein Platz Grad 1, Zauber alle als Signaturzauber), Gefaessezauber des Hauptgeistes im Fokuseintrag. Der vorbereitende Eintrag hat jetzt 2 Zaubertricks und 1 Zauber (die Klassentabelle mischt die Apparitionsplaetze darunter und hatte 4 und 2).
- Beschwoerer: Evolution Surge (Fokuszauber) und Boost Eidolon (Link-Zaubertrick) im Fokuseintrag, Tradition aus dem Eidolon.
- Fokuspunkte: der Pool waechst mit den Fokuszaubern von selbst, nach dem Anlegen wird er aufgefuellt.
- Nicht gebaut: Lore-Fertigkeiten der Apparitionen, Fokuszauber anderer Klassen (Blutlinie, Domaene, Orden), Schulzauber ab Stufe 2.

## Eidolon auf die Stufe des Beschwoerers heben

- Neue Welteinstellung `writeCompanion` (Standard aus, nur GM). Ist sie an, zeigt der Pets-Tab bei einem Eidolon, dessen Beschwoerer hoeher ist, den Block "Eidolon-Stufe anheben" (`src/eidolon-levelup.mjs`, `src/eidolon-levelup-wire.mjs`). Nur Besitzer des Eidolons sehen ihn. Angehoben wird per Tippen, nie automatisch.
- Wahlen im Modul: vier verschiedene Attributssteigerungen auf Stufe 5, 10, 15 und 20, eine Attributserhoehung bei Eidolon Transcendence (Stufe 17). Alle anderen Stufenmerkmale (Symbiosis, Spezialisierungen, Verteidigung, Typfaehigkeiten) haben keine Wahl und kommen von PF2e selbst.
- Ablauf je Stufe: Merkmale mit Wahl werden mit vorbelegter Auswahl eingebettet, danach wird die Stufe gesetzt. PF2e ueberspringt vorhandene Merkmale und oeffnet keinen Dialog. Oeffnet doch einer, wird er geschlossen und der Vorgang abgebrochen. Vorher immer eine Sicherung (`guardedWrite`, riskant).
- Am Testserver geprueft (28.12.2026): Stufe 1 auf 13 und 13 auf 20 mit Beast Eidolon, ohne PF2e-Dialoge, keine doppelten Klassenmerkmale, Sicherung vorhanden.

# 0.10.1

## Startmenue

- Beim Start der mobilen Ansicht erscheint ein Menue mit "Neuer Charakter" und "Charakter laden" (`src/start-menu.mjs`). Es ersetzt die automatische Uebernahme beim Login.
- "Charakter laden": bei genau einem eigenen Charakter wird er direkt geoeffnet, bei mehreren erscheint eine Liste mit Portrait (zuletzt benutzter zuerst). Begleiter und Eidolons zaehlen nicht mit.
- "Neuer Charakter" oeffnet den Neuanlage-Assistenten. Ist `writeCharacterBuild` aus, ist der Knopf gesperrt und ein Hinweis nennt den Grund. Ohne Actor-Erstellrecht erklaert ein Hinweis, dass der GM den leeren Charakter anlegt. Ohne eigenen Charakter gibt es "GM informieren".
- Zurueck ins Startmenue: Tab "Menue", Knopf "Zurueck zum Startmenue".

# 0.10.0

Zusammenfuehrung der Entwuerfe PR 110, 111 und 112. Die neuen Schreibfunktionen (Neuanlage, Wechsel, Stufenaufstieg) bleiben hinter ihren Welteinstellungen, Standard aus.

## Voraussetzungen, Archetyp-Regel, Abstammungsfilter, Varianten

- Neue Welteinstellung "Voraussetzungen von Talenten erzwingen" (Standard an, nur GM), nach dem Vorbild von PF2e Leveler. An: ein klares Nein sperrt das Talent, was das Modul nicht lesen oder pruefen kann (zum Beispiel Erzaehltexte) bleibt waehlbar und zeigt den Hinweis "Von der App nicht pruefbar, bitte selbst pruefen". Aus: nichts wird durch Voraussetzungen gesperrt, der Hinweis nennt, was nicht erfuellt ist. Der Zugang nach Seltenheit bleibt eine eigene GM-Entscheidung. Das gilt im Picker, in der Planpruefung und beim Schreiben des Stufenaufstiegs (`passesRules` in `src/prerequisite-policy.mjs`). Das bisherige "unbekannt = gesperrt" ist damit abgeloest.
- Vorausberechneter Zustand je Planstufe (`src/build-projection.mjs`): heutiger Bogen plus unbedingte Regeln der Klassenmerkmale bis zu dieser Stufe und der geplanten Talente. Gerechnet werden Raenge (Ruestung, Rettungswuerfe, Wahrnehmung, Klassen-SG; Waffenraenge nur als Untergrenze, weil Waffenmeisterschaft nicht auf die Kategorien abgebildet ist), Geschwindigkeiten (BaseSpeed), Groesse (CreatureSize) und hoechster Zauberplatz-Grad (Klassentabelle). Ein klares Nein gibt es nur, wenn alle Klassenmerkmale gelesen wurden und der Plan nichts Unbenanntes vergibt, sonst bleibt es bei "erfuellt, wenn heute schon erfuellt". Sprachen, Sinne, Lore, Gottheit und Zauberlisten bleiben heutiger Stand. Idee nach Levelers computeBuildState (MIT, `LICENSE-LEVELER.txt`).
- Archetyp-Regel: Ein neues Weihe-Talent (Dedication) braucht zuerst zwei andere Talente des Archetyps, dem der Charakter schon folgt (`src/dedication.mjs`, wie bei PF2e Leveler). Ein Talent gehoert zu einer Weihe, wenn seine Voraussetzung die Weihe oder ein Talent davon nennt; Archetyp-Talente ohne Voraussetzungstext zaehlen nur bei genau einer Weihe. Ausnahme Cavalier. Schaltbar durch die GM-Einstellung "Archetyp-Regel fuer Weihe-Talente" (Standard an). Nicht gebaut: Archetyp-Talente ohne Voraussetzungstext, deren Weihe nur im Archetypen-Journal steht.
- Abstammungstalent-Plaetze nehmen nur Talente der Abstammung oder des Erbes des Charakters (auch Adoptierte und Gemischte Abstammung) und Talente ohne Abstammungs-Merkmal (`src/ancestry-access.mjs`). Ohne bekannte Abstammung oder ohne Merkmalkatalog wird nichts gefiltert. GM-Einstellung "Abstammungstalente nach Abstammung filtern" (Standard an).
- Stufenaufstieg mit Gradual Boosts: ein Boost je Stufe wird in den Eimer der Gruppe geschrieben (Schluessel 5, 10, 15, 20), wie PF2e ihn liest. Fehlt ein frueherer Boost der Gruppe am Bogen, sperrt der Aufstieg ("boosts-gap"). Ruecknahme stellt den Eimer wieder her. Vorher war das Schreiben bei Gradual Boosts gesperrt.
- Ablageort geschriebener Talente: Paragon-Zusatzplaetze als `ancestryParagon-<Stufe>` (wenn der GM den PF2e-Kampagnenabschnitt hat) sonst `bonus-<Stufe>`, statt ein zweites Talent auf `ancestry-1`; Mythic-Berufung als `mythic-calling` (PF2e-Platz-ID).
- Keine zweiten Schalter fuer Free Archetype und Gradual Boosts: sie kommen aus den PF2e-Variantenregeln (siehe VARIANTS.md).

## Neuanlage, Klassen- und Abstammungswechsel, Login-Zuordnung

- Stufe 1: Voraussetzungen der Stufe-1-Talente werden im Planer-Browser streng geprueft. Zauber der Stufe 1: Zauberliste (Zaubertricks, Grad 1) und Eintrag fuer spontane Kasten, leerer Eintrag fuer vorbereitende. Zauberbuch-Klassen (Magier 10+5, Hexe 10+5, Magus 8+5, Nekromant 8+5 mit Harm) bekommen einen vorbereitenden Eintrag mit dem Zauberbuch als Inhalt, Animist einen leeren goettlichen Eintrag, Beschwoerer einen spontanen Eintrag (5 Zaubertricks, 1 Zauber, Tradition von Hand). Technomancer gibt es im System 8.7.2 nicht.

- Login: Wer mindestens einen Charakter besitzt, bekommt beim Login automatisch einen (zuletzt benutzter, sonst Foundry-Charakter, sonst erster). Wer keinen hat, sieht "Willkommen": Charakter anlegen (nur mit Einstellung `writeCharacterBuild`) oder GM informieren (Fluestern an alle GMs, einmal je Stunde).
- Neuanlage (Menue, "Charakter anlegen", hinter `writeCharacterBuild`, Standard aus): Assistent fuer Name, Abstammung, Erbe, Hintergrund, Klasse, Attributswahlen (Abstammung, Hintergrund, Schluesselattribut, vier freie Steigerungen Stufe 1). Der leere Actor entsteht auf dem Spieler-Client (Recht ACTOR_CREATE) oder per Anfrage im User-Flag `characterRequests` durch den aktiven GM; den Inhalt traegt immer der Spieler-Client ein.
- Wechsel (Menue: Klasse, Abstammung, Erbe, Hintergrund wechseln): Bestaetigungsfenster nennt nur, was neu zu waehlen ist. PF2e loescht das Alte zuerst (wie in Pathbuilder, von Jules bestaetigt). Fragen von PF2e (ChoiceSets) werden nicht als PF2e-Dialog gezeigt, sondern im Modul gestellt (Dialogwaechter setzt `selection` und schliesst), auch verschachtelte (Kleriker: Gottheit, Doktrin, Heilquelle). Aktuelle TP behalten den Schaden (max minus Schaden). Abbruch: neuer Actor verliert die angelegten Items, bestehender wird aus der Sicherung wiederhergestellt.
- Getestet am Testserver (27.12.2026, Klick auf iPhone-Groesse, Testactors danach geloescht): Neuanlage Zwerg/Akolyth/Kleriker, Klassenwechsel Kleriker zu Magier, Abstammungswechsel Zwerg zu Elf mit Erbe, Abbruch mit Wiederherstellung. Nach der Neuanlage folgt "Auswahl fuer Stufe 1": Talente der Plaetze (Abstammung, Klasse, ggf. Fertigkeit/Allgemein; nur haeufige Talente bis Stufe 1, Voraussetzungen werden nicht geprueft, Wahlen im Talent beantwortet das Modul) und zusaetzliche geuebte Fertigkeiten (Klasse plus Intelligenz). Getestet am Testserver bis "fertig". Der Wechsel meldet im Bestaetigungsfenster, was am Charakter liegen bleibt (z. B. Clan-Dolch der alten Abstammung), und loescht es nicht. Offen: Zauber der Stufe 1 (Zaubereintrag, Zauber waehlen) fuer Zauberwirker; Zauber und Klassentalente nach einem Klassenwechsel muss der Spieler pruefen.

# 0.9.1

## Sprachwahl durch Intelligenz

- Jeder Punkt Intelligenz, den eine Stufe bringt, gibt eine Sprache. Im Plan (Kachel "Intelligenz-Fertigkeiten", jetzt mit Abschnitt "Sprachen") waehlt der Spieler sie aus Dropdown-Listen: uebliche und ungewoehnliche Sprachen der Kampagne (PF2e-Einstellung `homebrew.languageRarities`), ohne schon bekannte, bei der Kampagne nicht verfuegbare oder anderswo geplante. Der Stufenaufstieg verlangt die Wahl, schreibt `system.details.languages.value` und nimmt sie bei Abbruch zurueck. Der Zeitstrahl zaehlt offene Sprachen als unvollstaendig. Neu: `src/languages.mjs`. Nicht enthalten: Sprachen bei Erstellung (Abstammung, Stufe 1), Talente die Sprachen geben, seltene Sprachen.

## Voraussetzungen D1, Korrektur

- Fehler aus PR 104 behoben: Die eigenen Voraussetzungs-Phrasen (Sprachanzahl, Geschwindigkeit, Groesse, Zauberplatz-Grad, Waffen- und Rettungswurfrang, Haltungen) und Sprachen kamen im Adapter (`leveler-adapter.mjs`) nie als Ja/Nein an, sondern immer als "?". Auf der aktuellen Stufe sind sie jetzt entschieden. Auf geplanten Stufen gilt nur "erfuellt" fuer Sprachen als bewiesen, alles andere bleibt "?" bis der Zustand pro Planstufe vorausberechnet wird.
## Eidolon anlegen

- Das Anlegen eines Eidolons ist wieder frei, ohne PF2e-Dialoge. Das Modul fragt die Wahlen selbst ab (Schluesselattribut, Primaer- und Sekundaerangriff mit Merkmal und Schadensart, Groesse, Typ bei Elementar und Schwarm, Tradition und Atemwaffe beim Drachen, Element beim Elementar) und traegt sie als Vorbelegung in die PF2e-Regeln ein. Der Spieler schickt nur stabile Schluessel, der ausfuehrende Client (Spieler oder aktiver GM) loest sie gegen das Compendium auf und lehnt Unbekanntes ab, bevor ein Actor entsteht.
- Einbettreihenfolge: Waffen, Klasse, Abstammung (Klasse per allowDuplicate=false erkannt, grantedBy der Waffen zeigt auf die Klasse); Elementar nativ (Klasse ueber die Abstammung), Schwarm mit Klasse zuerst. Startmerkmal (Dragon Breath ueber "Eidolon Ability", Elemental Core direkt) wird mit Vorbelegung eingebettet. Abbruch setzt der GM fort (anlegender Actor mit gleicher Anfrage-ID wird wiederverwendet).
- Eidolon entsteht auf Stufe 1; Anheben auf die Stufe des Beschwoerers ist ein eigenes Paket (Plan: Plans/Eidolon-Entwicklung-Vorschlag.md).
- Getestet am Testserver (27.12.2026): alle 15 Eidolon-Typen ueber den echten Anlegeweg, ohne Dialog, Items und Groesse stimmen, Spielerweg (Klick auf Handygroesse) und GM-Weg (Spieler ohne Berechtigung).

# 0.9.0

Stufenaufstieg auf den Bogen schreiben (PR 97, Einstellung `writeLevelUp`, standardmaessig aus): Klassenmerkmal-Wahlen vorab (Kaempfer-Waffenmeisterschaft), Zauberschritt (Zauber, Plaetze, Signaturzauber), Intelligenz-Fertigkeiten, Ruecknahme bei Abbruch. Am Testserver per Klick auf iPhone-, iPad- und Android-Groesse geprueft. Weiter gesperrt: Gradual Boosts und manuelle Attribute; Sprachen aus Intelligenz bleiben Handarbeit. Einzelheiten in den folgenden Abschnitten.

# Unveroeffentlicht: Intelligenz im Stufenaufstieg (Entwurf, PR 97)

- Ein Intelligenz-Boost sperrt den Aufstieg nicht mehr pauschal. Bringt er einen Modifikatorpunkt, muss der Plan die gewonnenen Fertigkeiten benennen (Kachel "Intelligenz-Fertigkeiten"), genau so viele, ungeuebt und nicht zugleich gesteigert; sonst Sperrgrund `intskills-open` bzw. `intskills-invalid`. Die Faehigkeit wird mit der Stufe geuebt (Rang 1), die Ruecknahme stellt sie zurueck. Sprachen gibt PF2e ebenfalls: sie werden nicht geschrieben, der Block "Stufenaufstieg bereit" weist darauf hin. Kann die Zahl nicht bestimmt werden (Verlauf unvollstaendig), bleibt `boosts-int`.

# Unveroeffentlicht: Stufenaufstieg getestet (PR 97) und GM-Uebersicht korrigiert

- Test auf Kopien im Testserver (27.12.2026): Kaempfer 4 auf 5 (Waffenmeisterschaft vorab gewaehlt, kein PF2e-Dialog, Merkmal einmal, Wahl gesetzt), Abbruch im Stufen-Update (alles zurueck, Marker weg), Magier 4 auf 5 (zwei Zauber im Zaubereintrag, Plaetze wegen Talent "Zauber verbinden" bewusst nicht geaendert und gemeldet). Dabei gefunden und behoben: Klassenwahlen standen als Objekt mit UUID-Schluesseln im Benutzer-Flag, Foundry zerlegt die Punkte, die Wahl kam leer zurueck. Jetzt Liste.
- GM-Uebersicht: "Stufe ueber der Zielstufe" ist keine Unstimmigkeit mehr (eine Gruppenzielstufe unter einem Charakter ist normal, das Modul senkt nie eine Stufe).

# Unveroeffentlicht: Zauber im Stufenaufstieg (Entwurf, PR 97)

- `applyLevelUp` fuehrt den Zauberschritt (`prepareSpellStep`) aus: gewaehlte Zauber werden mit den Talenten angelegt, Zauberplaetze nach dem Anlegen und vor dem Stufen-Update angehoben, Signaturzauber markiert, danach `verifySpellWrites`. Der Marker traegt das Journal; die Ruecknahme stellt Plaetze nur zurueck, wenn sie noch dem geschriebenen Wert entsprechen, und loescht die angelegten Zauber. Die Pruefung (`checkLevelUp`) meldet offene Zauberwahlen, fehlenden oder mehrdeutigen Zaubereintrag als Sperrgrund. Hinter `writeLevelUp`, nicht in Foundry getestet.

# Unveroeffentlicht: Klassenmerkmal-Wahlen im Stufenaufstieg (Entwurf, PR 97)

- Im Block "Stufenaufstieg bereit" steht zu jedem Klassenmerkmal mit offener Wahl (z. B. Waffenmeisterschaft des Kaempfers) die Schaltflaeche "Waehlen". Die Optionen liefert PF2e selbst, die Wahl liegt im Benutzer-Flag `classchoices-<id>`. Beim Aufstieg wird das Merkmal mit vorbelegter Wahl angelegt, PF2e fragt nicht mehr. Neue Sperrgruende: Wahl nur am Desktop loesbar, gespeicherte Wahl passt nicht mehr. Hinter `writeLevelUp` (Standard aus), noch nicht in Foundry getestet.
# 0.8.2

Korrekturen zu 0.8.1 (PR 106): Dual Class zweite Klasse wählbar, Eidolon anlegen gesperrt. Einzelheiten in den folgenden Abschnitten.

# Unveroeffentlicht: Eidolon anlegen gesperrt

- Beim Anlegen eines Eidolons öffnet PF2e fünf Auswahldialoge über der Handy-Ansicht, der Actor bliebe halbfertig. Anlegen ist deshalb für beide Wege (Spieler und GM) gesperrt (`validateRequest`, Grund `eidolon-unavailable`), die Oberfläche zeigt einen Hinweistext. Aufheben, sobald die Auswahl vorbelegt wird.

# Unveroeffentlicht: Dual Class, Auswahl der zweiten Klasse (Fehler aus 0.8.0)

- "Zweite Klasse wählen" zeigte immer "0 results": die Auswahl filterte mit "Maximale Stufe 20", Klassen haben aber keine Stufe und fielen heraus. Der Filter entfällt. Außerdem erscheinen die Pseudo-Klassen des Pakets PF2e Companion Compendia (Animal Companion, Eidolon u. a.) nicht mehr, und der Knopf heißt "Zweite Klasse wählen" statt "Plan feat". Auf dem Testserver nachgestellt (Player2, Handy-Emulation): vorher 0 Treffer, nachher 28 Klassen, Wizard wählbar, danach Klassentalent-Plätze beider Klassen auf Stufe 8 und 10.

# 0.8.1

Korrektur zu 0.8.0 (PR 105): Begleiter im Pets-Tab und Anlegen nur mit gewaehrendem Talent. Einzelheiten im folgenden Abschnitt.

# Unveroeffentlicht: Begleiter im Pets-Tab (Fehler aus 0.8.0)

- Im Modul angelegte Begleiter (z. B. ein gezähmter Bär bei einem Kämpfer) erschienen nicht im Pets-Tab, weil die Zuordnung nur nach Klasse oder Talent des Charakters suchte, das die Begleiter erlaubt. Jetzt zählt zuerst die Meister-Kennung, die beim Anlegen am Begleiter gespeichert wird (`companions.mjs`, Quelle "created"). Begleiter ohne diese Kennung werden wie bisher zugeordnet.
- Anlegen ist gesperrt, wenn der Bogen keine Klasse und kein Talent hat, das den Begleiter gewährt (Jules 27.12.2026: keine gezähmten Tiere ohne Talent). Gilt für den Spieler- und den GM-Weg (`validateRequest`), die Oberfläche zeigt statt des Formulars den Grund. Die Art heißt jetzt "Animal companion" statt "Tamed animal". Vorhandene Begleiter wie Jens bleiben sichtbar. Auf dem Testserver mit dem Bären "Jens" nachgestellt und mit dem Fix behoben (Emulation, Handy-Ansicht).

# 0.8.0

Zusammenfuehrung von PR 102 (ABP-Kacheln und Dual Class im Planer, Begleiter anlegen; PR 94 und 95 mit main zusammengefuehrt), PR 103 (GM-Uebersicht beim Login) und PR 104 (Voraussetzungs-Parser D1). Einzelheiten in den folgenden Abschnitten. Nicht im Foundry getestet: GM-Weg beim Anlegen von Begleitern (Spieler ohne Recht), Eidolon (ChoiceSet-Dialoge noch nicht vorbelegt). Schreibt nicht auf den Bogen: ABP, Dual Class.

# Unveroeffentlicht: Varianten ABP und Dual Class im Planer

- ABP (nur wenn in PF2e aktiv): Kacheln "Fertigkeits-Potenz" und "Attributs-Apex" im Planer, Wahl im Nutzer-Flag, geprueft gegen die GM-Core-Tabelle. Der PF2e-Bogen wendet Fertigkeits-Potenz nicht an, der Plan zeigt das an.
- Dual Class: Weltoption (Standard aus), zweite Klasse im Plan (Kachel auf Stufe 1), Klassentalente beider Klassen, allgemeine Talente, Fertigkeitstalente und Fertigkeitssteigerungen einmal pro Stufe. Nicht gebaut: HP und Schluesselattribut.

# Unveroeffentlicht: Begleiter anlegen (C3)

- Pets-Tab: Block "Begleiter anlegen". Mit dem Foundry-Recht "Actors erstellen" legt der Spieler-Client direkt an, sonst schreibt er eine Anfrage in sein User-Flag und der aktive GM-Client baut Actor, Besitzer und Items nach erneuter Pruefung (`src/companion-create*.mjs`).

# Unveroeffentlicht: GM-Uebersicht beim Login (Entwurf, ADR-005 Paket 4)

- Neu: `src/gm-overview.mjs` (Kern) und `src/gm-overview-ui.mjs` (Fenster). Beim Login des GM vergleicht das Modul je Spielerfigur eine Faktenliste aus dem Bogen (Stufe, Klasse, Abstammung, Erbe, Hintergrund, Attributssteigerungen, Fertigkeitsraenge, Kenntnisse, Sprachen, Talente mit Platz, Zaubereintraege, Plan der Besitzer) mit dem zuletzt gezeigten Stand (Welteinstellung `gmSeen`) und zeigt nur Unterschiede und Unstimmigkeiten. Der erste Lauf je Charakter speichert still. Das Schliessen des Fensters setzt den gezeigten Stand als gesehen.
- Unstimmigkeiten: unterbrochener Stufenaufstieg (Marker offen), Bogen weicht vom letzten Modul-Eintrag (Ledger) ab, Stufe ueber der Zielstufe, PF2e-Version gewechselt.
- Auch ueber Moduleinstellungen, Menue "Aenderungen seit dem letzten Login" aufrufbar. Schreibt nie auf einen Actor. Nicht enthalten: gebrochene Talent-Voraussetzungen (asynchrone Pruefung), "Plan gilt".

# Unveroeffentlicht: Voraussetzungen D1

- Neu gemessen (PF2e 8.7.2, 4024 Talente mit Voraussetzung, englische Tabelle): vor der Aenderung blieb bei 294 Talenten (262 verschiedene Texte) mindestens eine Voraussetzung ungelesen, danach bei 256 Talenten (230 Texte). Der Rest sind fast nur Kampagnen- und Geschichtstexte (Mitgliedschaft, Tod, Gesinnung, Tiergestalt), die absichtlich "nein" bleiben.
- Neue Datei `src/prerequisite-extensions.mjs` liest zusaetzlich: beliebiger Waffen- oder Rettungswurfrang ("expert in any kind of weapon", "expert in at least one saving throw"), Zauberplatz-Grad ("can cast 3rd rank spells"), Fokuspool mit Punkt ("You have a focus pool."), Zauber im Repertoire, Zaubermerkmal, Gottheiten mit Namen ("worshipper of Torag or Angradd"), beliebige Gottheit, Geschwindigkeiten (swim, fly, auch verneint), Groesse, Sprachanzahl ("You speak at least three languages."), Zahl von Haltungstalenten (stance) oder Talenten mit Merkmal, Konstrukt-Begleiter. Neuer Zustand in `build-state.mjs`: `speeds`, `size`, `featTraits`, `spellcasting.maxSlotRank`.
- Nicht lesbarer Zustand bleibt strikt "nein" (`met: null`), z. B. eine Verneinung ohne bekannte Geschwindigkeiten.
- "Medium Size" wurde bisher als Talent `medium-size` gelesen und war nie erfuellt, jetzt ist es eine Groessenpruefung.

# 0.7.30

Zusammenfuehrung von PR 100 (adaptives Tablet-Layout: Seitenleiste im Querformat, zweispaltige Entwicklungsansicht; auf echtem iPad noch nicht getestet) und PR 101 (Fehleransicht nach 60 s statt 150 s). Einzelheiten in den folgenden Abschnitten.

# Unveroeffentlicht: Startzeitgrenze 60 s

- Die Fehleransicht beim haengenden Start erscheint nach 60 s statt nach 150 s (`WATCHDOG_MS` in `src/boot.mjs`). Ein spaeter doch erfolgreicher Start nimmt die Fehleransicht wieder zurueck.

# 0.7.29

Zusammenfuehrung von PR 92 (Talentwahlen ueber Fertigkeiten hinaus: Waffengruppe, Waffentyp u. a.), PR 98 (Zeitstrahl markiert fertige, unvollstaendige und nicht regelkonforme Stufen) und PR 99 (Handy-Ansicht ohne Foundry-Oberflaeche: Karte aus, Codex-Ladeansicht, Fehleransicht mit Notausgang). Einzelheiten in den folgenden Abschnitten.

# Unveroeffentlicht: Zustand je Stufe im Zeitstrahl

- Der Zeitstrahl der Entwicklungsansicht markiert geplante Stufen (über der aktuellen): fertig (Haken, gefüllter Kreis), unvollständig (Plus, gestrichelter Kreis und Rand) und nicht regelkonform (Ausrufezeichen, Quadrat, roter Rand). Die Unterscheidung steckt in Zeichen und Form, die Farbe kommt nur dazu. Eine Legende unter dem Zeitstrahl erklärt die Zeichen, das Stufen-Dropdown und das Vorlesen (aria-label) nennen den Zustand.
- Unvollständig heißt: Talentplatz, Attributssteigerungen, Fertigkeitssteigerung, Intelligenz-Fertigkeiten, Zauberwahl oder Fertigkeitswahl eines geplanten Talents fehlt. Nicht regelkonform: gespeichertes Talent passt nicht mehr (Klassenwechsel, Platz fällt weg), Attribut- oder Fertigkeitswahl unzulässig, Talent-Voraussetzung nicht erfüllt (kommt aus der asynchronen Prüfung, erscheint kurz nach dem Öffnen). Ungültig schlägt unvollständig.
- Eine völlig unberührte Stufe oberhalb der Zielstufe bleibt unmarkiert, damit nicht der ganze Zeitstrahl bis 20 als offen leuchtet; bis zur Zielstufe zählt sie als unvollständig. Neu: `src/level-status.mjs`, nur lesend.

# Unveroeffentlicht: Handy-Ansicht ohne Foundry-Oberflaeche

- Auftrag 1 (Exklusiver Spielermodus): Neue Datei `src/boot.mjs` (zweiter Eintrag in `esmodules`, laeuft vor dem `init`-Hook). Auf Handy/Tablet zeigt sie sofort die Codex-Ladeansicht ("Dein Kodex wird geoeffnet ...") und blendet Foundrys Oberflaeche aus (`html.mp-boot`), bis die Shell steht. Zustaende: init, ready, error, logout. Fehleransicht bei Startfehler (Shell startet nicht) oder nach 60 s ohne Start: "Erneut versuchen" (kontrolliertes Neuladen), "Abmelden", und ab dem zweiten Fehlversuch "Foundry-Oberflaeche oeffnen" (`?mobile-player=0`). Technische Fehler nur in der Konsole. GM wird beim `init`-Hook erkannt, die Ladeansicht verschwindet dann wieder. Nicht umgesetzt: Zielauswahl ohne Karte, Wiederverbindungs-Zustand, Fehlerart "Charakterdaten fehlen" (zeigt weiter die Shell selbst).
- Spieler auf Handy und Tablet (keine GM, nicht `?mobile-player=0`) sehen nur noch die mobile Ansicht: Seitenleiste, Chat, Karte, Pausenanzeige und Co. von Foundry sind ausgeblendet (`body.mp-clean`), die Karte wird nicht mehr geladen (Client-Einstellung `core.noCanvas`). Das Modul schaltet sie nur ein, wenn sie aus war, merkt sich das in `localStorage` und schaltet sie zurueck (mit einmaligem Neuladen), sobald die Ansicht nicht mehr gilt. Ein von Hand gesetzter Wert bleibt unangetastet. Die erste Seite nach dem Update laedt noch mit Karte, ab dem naechsten Laden ohne.
- Fenster (Journale, geteilte Bilder, PF2e-Auswahldialoge) werden ueber die Ansicht gehoben, Wuerfeldialoge, Benachrichtigungen und das Sicherungsfenster wie bisher.
- Client-Einstellung "Handy-Ansicht: Foundry ausblenden, Karte nicht laden" (Standard an) zum Abschalten pro Geraet.
- Ohne Karte nicht verfuegbar: Ziele setzen, Schablonen/Bereiche aus Zaubern platzieren, Flankierung und Zieleffekte in Wuerfen, Tokenauswahl.

# Unveroeffentlicht: Adaptives Tablet-Layout (Entwurf)

- Neue Datei `styles/tablet.css` (zuletzt geladen). Alle Regeln liegen hinter `min-width`-Abfragen, das Handy-Layout bleibt unveraendert (Handy-Screenshots der Entwicklungsansicht vorher/nachher pixelgleich).
- Ab 768 px: Entwicklungsansicht zweispaltig (Talentplaetze links, automatische Klassenmerkmale rechts). Zeitstrahl, Kacheln und alle weiteren Bloecke bleiben ueber die volle Breite.
- Ab 1024 px im Querformat: feste linke Seitenleiste (224 px) mit Charakterkopf (Bild, Name, Stufe und Klasse) und allen elf Bereichen, unabhaengig scrollbar. Hochformat behaelt die obere Leiste.
- Kein neuer Zustand, keine neue Textstelle: Drehen laedt nichts neu (reines CSS). Klassenmerkmale tragen die Klasse `mp-class-features`.

# 0.7.28

Korrekturen am Level-up-Schreiben (PR 93, Review-Befunde B1 bis B5): Rücknahme nach dem Abschluss-Update, Markerübernahme durch ein zweites Gerät, Löschfehler bei der Rücknahme, eigenes Ledger `levelupLedger`, Sperre bei schrittweisen Boosts und manuellen Attributen. `writeLevelUp` bleibt standardmäßig aus.

# 0.7.27 (Testrelease)

Zusammenfuehrung der Entwuerfe PR 85 (Regelvarianten), 86 (Zauberplanung), 87 (Anzeige Bestandscharaktere), 88 (Planvorschlag, Intelligenz-Fertigkeiten, ersetzt PR 83), 89 (Begleiter-Abgleich) und 90 (Zielstufen, Stufenpruefung, Level-up-Schreiben hinter Einstellung `writeLevelUp`). Alle Schreibeinstellungen stehen standardmaessig aus.

# Unveroeffentlicht: Talentwahlen ueber Fertigkeiten hinaus

- Geplante Talente mit einer festen Auswahlliste (z. B. Resistenzart, Sinn, Rettungswurf) fragen jetzt im Plan nach dem Wert (66 der 258 Talente mit Wahl im PF2e-Paket 8.7.2). Die Wahl steht im Plan (`optionSpecs`, `choices`) und wird beim Stufenaufstieg wie die Fertigkeitswahl als vorbelegte Auswahl (`rulesSelections`) uebergeben.
- Der Stufenaufstieg-Check behandelt eine vollstaendige Wahl als gedeckt, eine offene bleibt blockierend.
- Waffengruppen und Waffentypen (z. B. Advanced Weapon Training) sind wählbar; die Liste kommt zur Laufzeit aus der PF2e-Konfiguration.
- Nicht gelesen (bleiben offen und blockieren wie bisher): Wahlen mit Regel-Bedingung, Talent-, Zauber- und Erbelisten.

# Unveroeffentlicht: Anzeige bei Bestandscharakteren

- Ein Entwurf fuer Abstammung, Erbe, Hintergrund oder Klasse macht Talent-Voraussetzungen nicht mehr pauschal unbekannt. Unsicher werden nur Talente, die auf der ersetzten Quelle beruhen (von ihr gewaehrt, auch ueber Klassenmerkmale, oder Klassen- bzw. Abstammungstalente der betroffenen Art). Fertigkeits- und Allgemeintalente bleiben sicher. Dass etwas fehlt, ist weiter nicht beweisbar, solange ein Entwurf die Quelle ersetzt.
- Talente ohne Stufenangabe am Bogen (gewaehrte Talente, von Hand angelegte) stehen jetzt im Block "Talente ohne Stufe" der Entwicklungsansicht, statt in keiner Stufenansicht aufzutauchen (Testwelt: 10 von 19).

# Unveroeffentlicht: Planvorschlag aus dem Bogen, Intelligenz-Fertigkeiten

- Planvorschlag aus dem Bogen (aus PR 83): Das Modul zerlegt die Fertigkeitsraenge eines bestehenden Charakters in Startfertigkeiten und Steigerungen je Stufe und schlaegt das als Plan vor. Der Spieler bestaetigt mit "Als Plan uebernehmen". Es wird nichts auf den Bogen geschrieben.
- Intelligenz nach Stufe 1: Jeder Punkt Intelligenzmodifikator, den eine Steigerung ab Stufe 2 bringt, uebt eine weitere Fertigkeit. Der Plan kennt dafuer `intSkills` je Stufe, in der Entwicklungsansicht gibt es die Kachel "Intelligenz-Fertigkeiten". Der Planvorschlag ordnet ueberzaehlige geuebte Fertigkeiten diesen Plaetzen zu und lässt nicht belegbare offen.
- Schreiben: Eine Aenderung der Intelligenz wird nur noch geschrieben, wenn der Plan jede dadurch gewonnene freie Fertigkeit benennt und alle Raenge exakt aufgehen. Sprachen werden weiter nicht geschrieben. Ist eine Int-Abweichung zwischen Plan und Bogen in diesem Lauf nicht schreibbar (Tausch, Gradual, blockiert), werden auch die davon abhaengigen Raenge nicht geschrieben. Raenge von Kenntnissen (Lore) werden nicht geschrieben und als solche gemeldet.

# Unveroeffentlicht: Ordner ohne Versionsnummer

- Die Paketordner heissen jetzt `src`, `styles` und `lang` statt `src-v07xx` usw. Dadurch kollidieren parallele Pull Requests nicht mehr an Umbenennungen. Die Version steckt nur noch in `module.json` und im Release-Build: Einstiegsdatei, Stylesheets und Sprachdateien werden dort mit `-X.Y.Z` im Dateinamen ausgeliefert, alle Importe tragen `?v=X.Y.Z`. Fuer die Spieler aendert sich nichts.

# v0.7.26 Sicherungsfenster am Handy, Rang-Regeln an echten Boegen

- Fehler in 0.7.25: Das Fenster "Charakter-Sicherung" oeffnete sich aus der mobilen Ansicht hinter dieser (nicht klickbar). Es liegt jetzt darueber (z-index) und passt sich der Bildschirmbreite an (`rpg.css`).
- Rang-Regeln (aus PR 81): Regelluecken bei Fertigkeitsraengen an echten Boegen geschlossen (`historical-state.mjs`, Tests in `v0726-exact.test.mjs`).

# v0.7.25 Plan auf den Bogen uebernehmen (hinter Einstellung), Sicherung als Fenster, auch Begleiter

- Plan auf den Bogen uebernehmen (PR 79): Fertigkeitsraenge und freie Attributsplaetze erreichter Stufen werden mit Vorschau, Sicherung vorher und Rueckgaengig geschrieben. Welteinstellung `writeBuild`, standardmaessig aus; nur der GM schaltet sie ein.
- Die Charakter-Sicherung liegt jetzt in einem eigenen Fenster (`backup-ui.mjs`): Foundry-Moduleinstellungen, Eintrag "Charakter-Sicherung" (Spieler und GM), und in der mobilen Ansicht Menue, Knopf "Charakter-Sicherung", der dasselbe Fenster oeffnet. Der Block im Menue entfaellt.
- Begleiter sind mitgesichert und zurueckspielbar: Eidolons und Tiergefaehrten (eigene character-Actors), Vertraute (familiar), besessene NPC/Fahrzeuge fuer Spieler. Die Tagessicherung laeuft fuer alle eigenen Actors, nicht nur fuer den geoeffneten. Der GM bekommt keine automatische Tagessicherung.

# v0.7.24 Charakter-Sicherung, Fertigkeiten genauer pruefen

## Fertigkeiten: weniger "nicht bestimmbar"

- Rang-Obergrenze nach Stufe: Experte ist erst ab Stufe 3 moeglich (Meister ab 7, Legendaer ab 15), davor nur ueber ein Talent mit Rangregel auf dem Bogen oder im Plan. Eine Voraussetzung "Experte in ..." vor Stufe 3 ist damit "nein" statt "nicht bestimmbar". Gegen die Rangregeln der PF2e-Pakete 8.7.2 geprueft (Klassenmerkmale, Abstammung, Erbe, Hintergrund, Talente); Ausnahme Thaumaturg (Meister ab Stufe 5).
- Vollstaendiger Plan: Sind die Start-Fertigkeiten vollstaendig gewaehlt, alle Fertigkeitssteigerungen bis zur Stufe gewaehlt, keine Intelligenz-Steigerung nach Stufe 1 geplant, kein Umlernen und kein Erstellungsentwurf, und sind alle Rangregeln auf dem Bogen eindeutig lesbar, dann gilt eine nicht gewaehlte Fertigkeit als ungeuebt ("nein"). Sonst bleibt es "nicht bestimmbar". Schreibt nichts auf den Bogen.

## Charakter-Sicherung (ADR-005 Ebene 1)

- Neue Datei `src-v0723/backup.mjs`: komprimierte Snapshots (`actor.toObject()`, gzip, base64) als Flag des schreibenden Benutzers, je Charakter sechs Plaetze (3 vor Aenderung, 2 taeglich, 1 manuell), Obergrenze 150 KB je Snapshot. Nichts liegt am Actor.
- Ausloeser: vor dem Anlegen eines Gegenstands und vor einer Mengenaenderung (hoechstens alle 30 Minuten; scheitert die Sicherung, wird trotzdem geschrieben), taeglich beim Oeffnen des Bogens (nur wenn aelter als 24 h und Inhalt geaendert, ohne TP und Ressourcen), manuell per Knopf. Schreibvorgaenge mit Risiko (`risk:'risky'`, fuer spaetere Pakete) sichern immer und brechen ab, wenn die Sicherung scheitert. TP, Ressourcen, Tragen und Verbrauchen sichern nie.
- Menue: Block "Charakter-Sicherung" mit "Jetzt sichern", Liste (auch die Snapshots anderer Benutzer, so sieht der GM die der Spieler), "Zurueckspielen" (Vorschau: Gegenstaende zurueck/weg, Mengen, Stufe) und "Herunterladen".
- Zurueckspielen: erst Sicherung des Ist-Zustands, dann Vollersatz ueber `actor.importFromJSON` (Item-Ids bleiben), Name, Bild, Token, Rechte und aktuelle TP/Ressourcen bleiben, danach Pruefung der Item-Ids. Noch nicht an einem echten Foundry-Actor erprobt (siehe Testliste).

# v0.7.23 Fertigkeitswahl-Anzeige, Start-Fertigkeit als Voraussetzung

- Slot mit Fertigkeitswahl: Die Zeile waechst jetzt mit ihren drei Textzeilen (Typ, Talent, gewaehlte Fertigkeit), die Fertigkeit ragt nicht mehr aus dem Kasten. Das Screenreader-Label nennt das Talent und die Fertigkeit statt nur der Fertigkeit.
- Pruefung: Eine gewaehlte Start-Fertigkeit (und eine geplante Fertigkeitswahl eines Talents) zaehlt fuer Voraussetzungen auf frueheren und kuenftigen Stufen als untere Grenze ("geuebt in Akrobatik" ist erfuellt), auch wenn ein Fertigkeits-Entwurf den Bogen-Stand sonst unbestimmt macht. Hoeher (Experte) wird daraus nicht abgeleitet, das bleibt unbestimmt.

# v0.7.22 Start-Fertigkeiten begrenzt, Fertigkeitswahl bei Talenten, Pruefung nach Bereichen

- Start-Fertigkeiten (Stufe 1): Grenze = Klassenfertigkeiten + Intelligenzmodifikator auf Stufe 1 (aus dem Entwurf der Stufe-1-Steigerungen, nicht vom heutigen Bogen) + eigene Fertigkeitswahlen von Klasse, Abstammung, Erbe und Hintergrund. Feste Fertigkeiten werden markiert und zaehlen nicht. Ist ein Teil der Rechnung unbekannt, gilt keine Grenze und das Panel sagt es. Ein bestehender Entwurf ueber der Grenze darf nur noch schrumpfen.
- Talente mit Fertigkeitswahl (ChoiceSet auf Fertigkeiten, z. B. Skill Training, Natural Skill, Assurance): Nach der Talentwahl oeffnet sich die Fertigkeitswahl, die Auswahl steht im Plan (`choices`). Die Rangbedingung des Talents (z. B. nur ungeuebte Fertigkeit) wird gegen den Rang auf dieser Stufe geprueft. Der gewaehlte Rang zaehlt fuer spaetere Voraussetzungen. Die Raenge werden stufenweise vor den Fertigkeitssteigerungen der Stufe angewendet (Skill Training auf Stufe 2 plus Steigerung auf Stufe 3 ergibt Experte). Talente mit weiteren Fertigkeits- oder Kompetenzregeln (z. B. Dedications) bleiben "Fertigkeiten unbekannt". Schon geplante Talente brauchen eine neue Wahl, damit die Wahl angeboten wird. Es wird nichts auf den Bogen geschrieben.
- Pruefung: Ein gespeicherter Entwurf macht nur noch die Bereiche unbestimmt, die er wirklich aendern kann. Beispiel: Ein Entwurf fuer einen frueheren Attributsplatz ohne Intelligenz laesst Fertigkeits-, Sprachen- und Kompetenz-Voraussetzungen bekannt. Keine sichtbare Aenderung der Oberflaeche, schreibt nichts auf den Bogen.

# v0.7.21 Zwischenspeicher zurueck, Desktop-Button, Pruefung fremder Plaene

- Der Picker-Zwischenspeicher (IndexedDB) und das Vorladen aus 0.7.20 sind wieder zurueckgebaut.
- Pruefung: Voraussetzungsprueung kann den Plan eines benannten Spielers lesen (GM-Client, Vorbereitung fuer die Stufenuebernahme). Boost-Entwuerfe fuer erreichte Stufen, die dem Bogen entsprechen, zaehlen nicht mehr als Aenderung. Keine sichtbare Aenderung am Handy, schreibt nichts auf Actors.
- Der Button "Mobile player" erscheint nur noch auf Handy und Tablet. Zum Testen am Desktop gibt es in den Moduleinstellungen den Eintrag "Mobile Ansicht oeffnen (Test)". `?mobile-player=1` oeffnet weiterhin.

# v0.7.20 Picker schneller geoeffnet

- Die schlanken, uebersetzten Kompendium-Zeilen werden in IndexedDB zwischengespeichert (neu nach Update von System, Foundry, Babele, Sprachmodul oder Modul). Beim Oeffnen der Huelle wird im Leerlauf vorgeladen. Nur Kompendien mit passenden Typen werden abgefragt, Suchtext und Pruefurteile werden gemerkt.
- Die lange Wartezeit in den ersten ca. 30 s nach dem Laden kommt von Foundry/Babele und bleibt.

# v0.7.19 Rettungswuerfe-Info wie Fertigkeiten

- Das Info-Fenster der Rettungswuerfe nutzt dieselbe Gestaltung wie bei Fertigkeiten (gleiche Zeilenhoehe, Schriftgroesse und Farbe der Werte). Sonderregeln fuer die Rettungswurf-Zeilen entfernt.

# v0.7.17 Rettungswuerfe aufgeraeumt

- Rettungswuerfe: die kleine Zeile unter dem Namen (Attribut, Kompetenzgrad) entfaellt. Dieselben Angaben stehen im Info-Fenster. Wahrnehmung und Fertigkeiten hatten die Zeile nie.

# v0.7.16 Entwicklung kompakt

- Entwicklung (Stufe 1): Abstammung, Herkunft, Hintergrund und Klasse als kompakte Zeilen mit Abzeichen fuer offene Quellen-Attributswahlen. Antippen oeffnet ein Sheet mit Aendern, Info, Zuruecksetzen und dem Ankreuzraster der Quellen-Attributssteigerungen.
- Kacheln fuer Attributssteigerungen, Start-Fertigkeiten und Fertigkeitssteigerungen zeigen die Zahl offener Wahlen; das Sheet enthaelt Ankreuzraster je Quelle (gesperrte Optionen gedimmt) und eine Ergebniszeile der Modifikatoren. Schreiblogik unveraendert.
- Talent-Plaetze je Stufe als eine Zeile; leer = rot gestrichelt "Nicht gewaehlt", Tippen oeffnet den Picker, belegt = Sheet mit Aendern, Info, Entfernen.
- Sheets bleiben nach jeder Aenderung offen (Inhalt wird aus den aktuellen Daten neu aufgebaut).
- Aktiver Tab: ein Rahmen, Fokusring nicht mehr abgeschnitten (roter Strich rechts).
- Item-Menue: Info-Knopf rechtsbuendig, Mengen-Haken als relief-check (Korrektur aus 0.7.15).

# v0.7.15 Menue, Grundaktionen, Zeilenausrichtung

- Menue: Uebernehmen, Abmelden und Zurueck zu Foundry sind gleich grosse Knoepfe im selben Stil (zwei Spalten, gleiche Hoehe).
- Grundaktionen: Knopf ist das Wuerfel-Relief (alle sieben Aktionen loesen im PF2e-System einen Wurf aus; geprueft gegen die Action-Macros von 8.7.2).
- Dokumentzeilen (Talente, Effekte u. a.): Info-Knopf rechtsbuendig, Name und Typ untereinander. Aktionsreihe im Item-Menue: Info rechts.
- Talentpicker: wählbare Talente zuerst, danach nicht wählbare; je Gruppe Stufe absteigend, dann Name alphabetisch (in der angezeigten Sprache). Die Sortierung greift vor dem seitenweisen Laden. Das Sortierfeld entfällt bei Talenten.

# v0.7.14 Icons and shorter texts

- Neues Asset-Paket (PF2e-Codex-Assets-Transparent): Tab-Reliefs fuer alle 11 Tabs (neu: Menue, Fertigkeiten, Begleiter, Talente, Aktionen; Begleiter nutzt jetzt auch ein Relief statt der Linien-Grafik), Trennlinie, Button-Texturen (transparent, auf unsere Helligkeit abgedunkelt). Die 12 Icons der Bedienelemente stammen aus den ui-*.svg des Pakets (currentColor). Nicht uebernommen: masters, preview, demo, ungenutzte Reliefs (boot, bow, book, more) und SVGs.
- Kleine SVG-Bedienelemente: Plus, Minus, Schliessen, Chevron links/rechts statt Textzeichen; Klapp-Dreiecke (Trefferpunkte, Optionen) als Chevron-Maske.
- Reliefs statt Linien-Icons: 44-px-Bedienknoepfe (Wuerfeln, Info, Chat, Loeschen, Zurueck, Filter, Haken, Hand, Getragen, Ausgeruestet, Verstauen, Entnehmen) nutzen die relief-*.webp des Pakets (ui-d20.svg ist eine andere, vereinfachte Zeichnung). Reliefs vor Texten: Kompendium (Buch), Bewegungsrate (Stiefel), Waffen (Schwerter/Bogen), Verbrauchen (Flasche), Heilen (Herz), Wirken (Flamme), Menue (Zahnrad). Wuerfel-Symbol auch auf Angriffsknoepfen.

- Icon buttons with full text in aria-label and title (44 px): Roll (d20), Info and Description (i), Post to chat, Remove, Reset draft, Reset filters, Set quantity, Stow, Unstow.
- Item menu: carry state as icon buttons (worn, one hand, two hands, equip) with the current state highlighted, like the PF2e sheet.
- Spell row: "Cast" instead of "Cast spell", chat and description as icons.
- About 50 texts shortened (German and English).
- All shaped graphics (buttons, divider, tab plates) are transparent outside their frame, checked by alpha value; surface textures stay opaque.
- Illustrated button textures are transparent outside the frame (they were opaque dark rectangles, visible as a black box around primary buttons).
- The proficiency rank letter is gone from the rows; the proficiency line reads "Proficiency rank Expert +6" in the short line and in the Info view.

# v0.7.13 Hit point box in Defense

- One header: armor class, current HP and temporary HP side by side (armor class sits in the header on phones). The bar shows real HP only, temporary HP is its own number.
- The edit area folds away. Amount field with "Damage" (drains temporary HP first, never below 0) and "Heal" (never above max, leaves temporary HP alone), plus direct setting of HP and temporary HP with small -/+ buttons (32 px visible, 44 px touch area).
- Overview shows temporary HP below the HP counter when it is above 0.
- Stamina variant: damage and healing buttons refuse and point to the PF2e sheet.

# v0.7.12 Uniform illustrated buttons

- Primary buttons no longer show a darker box behind the label with lighter caps. The overlay is gone; the button textures themselves are darkened (label contrast about 9:1 on the lighter texture areas).
- Transparent chamfer corners no longer show a dark background.

# v0.7.11 Touch polish after design review

- Folders renamed to `*-v0711` (CI requires the version suffix).
- Text: all 11 px captions raised to 12 px (temporary HP, save meta, strike captions, tab labels).
- Rolls: the "Roll" button of saves and skills is a filled gold button (`.mp-roll`) with 8 px gap to "Info", which stays an outline button.
- Disabled buttons: no longer faded to 45 % opacity. Muted text (5.4:1), dashed border, no fill. Strike variants that cannot attack stay readable.
- Touch: `touch-action: manipulation` on buttons, selects, inputs, summaries and labels; `color-scheme: dark` for native select lists and scrollbars.
- Screen readers: the active tab sets `aria-current="page"` (replaces `aria-pressed`, which announced a toggle). Three browser tests adjusted.
- Tokens: 14 colour literals outside `tokens.css` moved into tokens (`--codex-shadow-deep`, `--codex-dim`, `--codex-sheen`, `--codex-gold-wash-*`, `--codex-page-wash`, `--codex-panel-wash`, `--codex-ink`, `--mp-scrim`, `--mp-scrim-soft`, `--mp-badge-bg`).
- Not in this release (design first): tablet layout, navigation with fewer targets, rank legend, feat row labels, uniform primary buttons.

# v0.7.10 Adventurer's Codex material layer (draft)

- Folders renamed to `*-v0710` (CI requires the version suffix).
- Palette back to the cool Codex palette (obsidian, dark steel, aged brass), chosen by Jules on 22.12.2026; tokens stay in `tokens.css`.
- New `styles-v0710/codex.css` and `assets/codex/` (18 WebP files, 144 KB, generated art, rights confirmed by Jules): etched steel navigation with relief symbols, leather hero, steel stat plates and cards, red HP bar texture, ornate section dividers, 9-slice primary buttons under a dark veil, diamond level nodes.
- Tab buttons carry `data-codex-section` (the internal tab name); no handler or layout change. The Pets tab keeps its line symbol.
- Short landscape screens use smaller navigation symbols.

# v0.7.9 Design system "Kodex bei Kerzenlicht"

- Folders renamed to `*-v079` (CI requires the version suffix).
- New token architecture in `styles-v079/tokens.css` (warm palette, type roles, spacing, shape, motion); all Hex literals removed from `mobile.css`, `compact.css`; new layer `rpg.css`.
- Planner prototype: level rail instead of dropdown and arrows (dropdown stays for keyboard and screen readers), empty/filled feat slots, status lines with icon and word, bottom sheets for pickers on phones.
- Documentation: `DESIGN-SYSTEM.md`.

# v0.7.8 Companions and eidolons (read only, draft)

- Folders renamed to `*-v079` (CI requires the version suffix).
- Eidolons and animal companions made with PF2e Companion Compendia are ordinary character actors without a link to their master. New `companions.mjs` detects them (class slug `eidolon` / `animal-companion`, else traits `eidolon` / `minion`) and pairs them with a character of the same player whose real items allow such a companion: an eidolon needs the Summoner class or Summoner Dedication; an animal companion needs a granting feat (Animal Companion for druid and ranger, Faithful Steed, Commander's Companion, Beastmaster, Cavalier, Drake Rider, Unicorn Rider, Spirit Companion, Demon-Hunting Companion); construct and megafauna companions need their own feat. Slugs checked against PF2e 8.7.2. No fallback to "the only character": a fighter never gets an eidolon.
- Exactly one fitting character: set automatically. Several fit: the Pets tab of each of them starts with "Choose companions" (tick the ones that belong to this character; stored in the user's own flag `companionLinks`, never on an actor).
- Paired companions no longer appear as separate characters in the character list. Unpaired ones stay there.
- The Pets tab shows each paired companion: level, armor class, hit points (+/-), attributes, perception and saves (with rolls), strikes (attack and damage rolls through the native PF2e pipeline), feats and actions. Reading and rolling only, nothing is added to or changed on the companion actor except hit points.
- Not yet: planning companion development, familiar details, writing companion feats.

# v0.7.7.1 Prerequisite lines in the module language

- Folders renamed to `*-v0771` (CI requires the version suffix).
- Index rows of translated packs count as translated, so the English text is used in an English picker.
- Language mix in prerequisite lines: with the module language English the English leaf text is shown (no translated entry, no German access names). In German every leaf of a list entry ("trained in Arcana, Nature, Occultism or Religion") shows the translated entry, found by its key words, and identical lines are shown once in the reasons and the prerequisite list.

# v0.7.7 Build requirements at other levels, companions, plain feat names, reasons per cause

- Folders renamed to `*-v077` (CI requires the version suffix).
- Build requirements at other levels: proficiency ranks, lores, senses, spellcasting, divine font, deity and companions are no longer open at every level except today. What the character has today counts as met at later levels (ranks and spellcasting only grow). What the character lacks today is unmet at earlier levels. Past proficiency ranks are modelled from the class item plus unconditional rank rules of owned items by `level.taken` (build-state.mjs `modelProficiencies`); the model is only trusted exactly when it reproduces today's ranks, otherwise today's rank stays the upper bound. Real data: class features such as Bravery carry no rank rule in the actor, so for a fighter the model is not exact and past ranks stay open (measured on the test fighter: Will 2 today, model 1).
- Parser: archetype dedications with names that look like keywords ("Werecreature Dedication") and Title Case names ("Ka Stone Ritual") are feat names. "A familiar", "an animal companion" and "construct companion" are checked against the actor (`actor.familiar`, class features or feats named animal companion).
- Reasons per cause in the picker: unmet lists what is missing ("Prerequisites not met: ..."), future and earlier build states and feats missing in the catalogue each get their own text instead of the skill wording.

# v0.7.6.1 Picker names: re-translate reset index entries

- Folders renamed to `*-v0761` (CI requires the version suffix).
- Fix for 0.7.6: Foundry reloads index entries in place and resets the name while `originalName` stays. The guard "already translated" looked at `originalName` only and skipped those entries, so the picker stayed English and German search found nothing (measured in the test world, Player3 without browse-files permission). Now an entry counts as translated only when `originalName` exists and the name differs from it; reset entries are translated again.

# v0.7.6 Picker names without the browse-files permission

- Folders renamed to `*-v076` (CI requires the version suffix).
- Picker names for players without the Foundry permission "Browse files": Babele cannot find its translation files then and all pack indexes stay English (measured: 0 of 6486 feat names translated, Player3 in the test world). The module now reads the lang-de-pf2e translation file of the pack directly (plain static file) and shows "Deutsch / English" in the picker. Searching in either language finds the feat. Indexes that Babele already translated stay untouched.

# v0.7.5 Names per module language, uniform buttons, spellcasting prerequisite

- Folders renamed to `*-v075` (CI requires the version suffix).
- "Trained in all martial/simple weapons" is read like "martial/simple weapons" (the parser did not know the word "all", cause of Formation Training showing as not checkable for a fighter). "Unarmored defense" matches the unarmored proficiency.
- No language mix: items translated by Babele show their English original name and description when the module language is English, the translated ones when German (read from flags.babele.originalName / originalPayload). Only the picker stays bilingual.
- Uniform row buttons: Description and Post to chat share one grid (equal width, one line, own row below the label at 340 px and narrower) on the Feats and Actions lists.
- "Spellcasting class feature" (e.g. Adapted Cantrip) is decided from the actor: met with a prepared, spontaneous or flexible spellcasting entry, unmet with none or only innate/focus entries. Darkvision satisfies a low-light vision requirement, low-light vision does not satisfy darkvision (covered by a test).
- Removed the explanatory note "Original choices read from character." under Ability boosts.
- Subclass choices named differently in prerequisite texts ("enigma muse", "... order", "... racket", "... cause", "... hybrid study") are matched against the actor's class features and the known names. Actions and heritages are known names; the actor's own ancestry, heritage and background count as owned names.
- A retraining draft that swaps feats without skill or proficiency rules no longer makes the character's skill state unknown for requirement checks.
- Measured on a real test character at level 8 (4024 feats with prerequisites): 401 stay open (was 512 in 0.7.4), of those 238 unreadable text, rest data not modelled for future levels.

# v0.7.4 Build state from item data (draft)

- Fix "Not automatically checkable" for feat prerequisites (e.g. Acclimatization needs Horizon Walker Dedication): a single planned feat no longer makes every absent feat unprovable. Only planned feats whose GrantItem target is not literal count as unknown, literal grants count as owned, and a ChoiceSet alone grants nothing. Class features (Spellstrike, muses, orders...) are part of the known feat names. Future levels decide skill requirements when no planned feat changes skill ranks.
- Cleanup: 11 purely explanatory texts removed from the player UI (creation draft note, HP note, action-card note, roll-dialog note, planner and retraining notes, projected-rank notes, the "Validation and variants" block). Reasons for blocked feats, errors and empty states stay. "Loading…" and "Loading spells…" are now translated.
- New src-v074/build-state.mjs derives proficiencies (Perception, saves, armor, weapons, class DC), lores, deity, senses, spellcasting and divine font from the actor. At the character's current level these prerequisite types are now met or unmet instead of "not confirmed". Past and future levels stay open with a stated reason (PF2e stores no history). Innate ancestry spells are not decided.

# v0.7.3.1 Translated prerequisite lines

- Prerequisite lines of a feat checked via the English table no longer fall back to English text when the translated and English texts are structured differently: the translated entry at the same position is shown. Names, picker, descriptions and the language mechanism are unchanged from 0.7.3.
- Picker names in German worlds: pack indexes are no longer read before Babele has finished (waits for `babele.ready`, max 30 s, then continues). Foundry keeps an index read too early untranslated, which showed English-only names. Picker rows show German with the English name below; plan and module show only the selected language (unchanged logic).
- Future levels: an unmet skill requirement now reads "Skill requirement not met yet (current rank plus planned increases)" instead of the earlier-level text.
- Folders renamed to `*-v074` (CI requires the version suffix).

# v0.7.3 False locks, access, compact slot labels (draft)

- English prerequisite originals (src-v073/prerequisites-en.json, 4024 feats, PF2e 8.7.2) are used for rule checks in non-English worlds; translated texts stay for display. Cause of many false red feats on German clients: the vendored parser recognizes far fewer heritage, spellcasting and skill requirements in German texts.
- Past levels of an unedited character: skill ranks are bounded (upper bound from today's rank and the rank cap of that level, lower bound from fixed training). A requirement counts as met only if the lower bound meets it and as unmet only if the upper bound misses it. Edited or incomplete histories stay unknown.
- One shared access decision (src-v073/access.mjs) for picker, document recheck and plan review instead of the common-only rule. GM-only world settings: list of allowed feat slugs and a switch for all uncommon feats. Rare and unique feats need a list entry.
- Blocked entries name the cause: failed requirement, access by GM, earlier skill rank not determinable, or not machine-checkable. The generic text "Prerequisites not confirmed" appears only if no leaf is known.
- Stage 1: source boost slots read "1. Steigerung" / "1. Boost" (nowrap); the old "Attributssteigerungen 1" wrapped the digit onto its own line.
- No actor writes, same user flags. Known limits: lores, proficiencies, spellcasting, deity, senses and equipment requirements are not modelled yet (stay unknown); no per-actor access list yet.

# v0.7.2.1 Binary feat eligibility

- ADR 089 revised: only selectable or blocked in player-facing planner feat choices. Unknown prerequisites and unavailable checks are blocked, not draft-selectable.
- Preserve three-valued internal logic, inline readable descriptions, document recheck and existing plans. No actor writes or flag migration.
- Versioned asset directories v0721. Other picker types unchanged.

# v0.7.2 Historical build state & automatic validation

- v0.7.1.1 passed all 11 live acceptance checks. Preserve isolated startup and version-specific assets.
- Planner feat picker: eligible first, uncertain amber, ineligible red; inline sanitized descriptions, readable blocked entries, selection rechecked against full document. No manual validation action or engine branding in player UI.
- Automatically review all planned and acquired feat choices after changes; keep conflicting choices visible, propagate known missing prerequisites across levels and clear conflicts after reset.
- Replay recorded creation and advancement boosts, including partial boosts from +4 and gradual schedules; reconcile baseline against native actor values before trusting projections. Historical skill drafts remain incomplete, and unknown grants are not invented.
- Read-only actor access; same user flags. No full class rebuild, complete historical skill/grant reconstruction or apply workflow.

# v0.7.1.1 Startup isolation hotfix

- Defer embedded Leveler imports until rule checks are requested; report unavailable checks without disabling drafts.
- Register launcher before resolution filter; catch filter and initial render errors.
- Version-specific asset paths v0711. No actor migration, no external Leveler installation.
- Root cause on real server not confirmed; simulated startup and injected failure tests passed.

# v0.7.1 Historical advancement & Leveler integration I

- v0.7.0 live: 21/22 checks passed. Fixed the `selected > live` display/write gate that hid boosts at level 5 for existing characters.
- Free initial boosts and ordinary/gradual boost groups editable on past, current and future levels. Native original selections shown when recorded; reset restores source. Historical scheduled skill increases are editable drafts, not inferred past ranks.
- Level-one source item and source boost drafts for ancestry, heritage, background and class; manual initial skill draft. No full class rebuild or initial budget validation yet.
- Actual Leveler 3.13.9 parser, matchers and prerequisite checker vendored with MIT licence; preliminary per-candidate results and on-demand plan-wide review, with unavailable/unknown states. Full build-state and validator not integrated; no auto-apply.
- Release-specific v071 asset paths. No actor migration, no new mandatory module dependency. See test log and acceptance plan.

# v0.7.0 Ability boosts, skills & retraining

- Future boost and skill drafts; acquired feat retraining drafts; separate user flags. Live v0.7.0 superseded by v0.7.1 historical boost correction.

# v0.6.0 Character Planner & Compact Defense

- Basis: v0.5.5 Startfix, 6/6 live Startup-Checks und 17/19 v0.5.4-Akzeptanzchecks; zwei offene Darstellungsfälle anhand iPhone-Screenshots konkretisiert.
- Native Klassenstufenlisten, vorläufige zukünftige Talentplanung Stufen 1–20, getrennte User-Flags und kontextgebundene Auswahl. Nur strukturelle Prüfung; keine Auto-Anwendung oder vollständige Prerequisites-Engine. Free Archetype-Slots; andere Varianten teilweise angezeigt. Kein Leveler-Quellcode übernommen.
- Defense nach Pathbuilder-Informationsstruktur: RK/TP, aufklappbare Bearbeitung, Rettungswürfe, Rüstungsränge, Zustände, getrennte Rüstungs-/Schildkarten. Heldenpunkte nur About. Waffenauswahl aus Offense.
- Bereinigte, strukturierte HTML-Regeltexte mit Tabellen und unabhängigem Scrollbereich; fixierter Dialogkopf, kompakte Typografie und Abstände.
- Versionsgebundene Pfade v060, keine Migration, bisherige PF2e-Spielaktionen erhalten. Tests siehe tests/results.txt.

# v0.5.2

- Auto-open mobile non-GM clients with recovery query.
- Remove global header, add Menu and native logout, relocate character identity to About.
- Plain-text descriptions and reusable bilingual pack browser; equipment import, read-only other choices.
- 84 unit tests, 2 simulated browser workflows and 88 layout checks passed. Live Foundry verification pending.

# v0.5.1 Designsystem & UI Audit I
- v0.5.0: 26/26 live functional tests passed; reported scroll jump when casting.
- Restore scroll after asynchronous spell groups render, per actor/tab with stable spell anchors. Keep existing native PF2e resource and roll logic.
- Central CSS tokens and shared component rules, ten original SVG tab icons, gold cast action and blue spell accent, disabled and focus states, reduced motion, wider tablet foundation.
- Added long spell-list and all-tab bilingual browser tests. See test log for exact completed runs. Full Foundry validation pending.
- Full tablet layout, bilingual compendium browser, exclusive mobile mode/logout and final accessibility polish remain scheduled.

# v0.4.1
- Fix: bounded multiline inventory cards.
- Bilingual display when originalName matches a known suffix; both names searchable. No document mutation.
- Investment status and prioritized control for identified invested-trait items.
- Targeted resolution notification filter on mobile player clients after ready.
- Deferred: bilingual compendium browser and spellcasting.

# Changelog

## 0.7.18

- Roter Rahmen um den aktiven Tab (Foundry-Outline auf `.active`) und Fokusrahmen um Sheet-Ueberschriften entfernt; Tastaturfokus auf Bedienelementen bleibt sichtbar.

## 0.4.0
- Vorversion 0.3.1: 18/18 Live-Abnahmetests bestanden.
- Inventar mit Bildern, Mengen, Suche, Kategorie, Münz- und Lastanzeige.
- Native Trageart, Ausrüsten, Verstauen/Entnehmen, Investieren, Verbrauch und Chatkarten.
- Validierte Mengenbearbeitung (keine Münzen/Schätze), Ownership-Prüfung.
- Deutsche und englische UI-Texte; bestehender persistenter Mobilmodus bleibt erhalten.
- Neue Adaptertests und erweiterte simulierte Browserregression.
- Live-Test der neuen Funktionen ausstehend.

# Changelog

## 0.3.1
- v0.3.0: 19/21 Praxistests bestanden, normaler Schaden und Grundaktionsanzeige offen. Zwei UX-Mängel gemeldet.
- Feste dreispaltige Angriffsleiste mit kompakten nativen Modifikatoren; vollständige Originalbeschriftung bleibt erhalten.
- Native Würfeldialoge oberhalb der mobilen Ansicht statt automatischem Schließen. Legacy- und V2-Render-Hooks.
- Letzter sichtbarer eigener Actor-Wurf in der Statuszeile, unter Beachtung der Foundry-Chat-Sichtbarkeit.
- 40 Unit-Tests bestanden; Mock-Browserprüfung bei 320/375/390/768 CSS-Pixeln bestanden. Reale Foundry-Abnahme offen.
- Inventarverwaltung bleibt nächstes Feature-Release 0.4.0 nach Abnahme.

## 0.2.2
- Kopfzeile: RK/AC statt ausgeschriebenem Begriff; vollständige barrierefreie Beschriftung.
- Gleich hohe Ressourcenfelder, schmalere Mitte und flexible Grid-Spalten.
- Drei zusätzliche Lokalisierungstests; insgesamt 27 bestanden. Browser- und Live-Abnahme offen.
- v0.2.1: 15/16 Praxistests bestanden, ein Layoutfehler gemeldet.

## 0.2.1
- Eigene UI auf Deutsch und Englisch, automatisch anhand Foundrys Sprachwahl.
- Native PF2e-Bezeichnungen aus der zusammengeführten Lokalisierung, inklusive aktiver Übersetzungsmodule.
- Übersetzte Fertigkeitssuche, barrierefreie Beschriftungen, Fehlermeldungen des eigenen Adapters und Kompetenzgrade.
- CSS-Anpassungen für längere Labels. Keine Änderung der Regel-/Ressourcenadapterlogik.
- 10 neue Lokalisierungstests. Browser-Abnahme und Live-Test offen.

## 0.2.0
Defense & Skills: Ressourcen, Zustände, Modifikatoranzeige, Suche und native Würfeldialoge.

## 0.1.0
Mobile Foundation: grundlegende Actor-Verbindung und mobile Oberfläche.

## 0.3.0 - Offense & Actions
- Preserves accepted 0.2.2 compact header and German localization.
- Native prepared strikes, alternate usages, attack variants and damage/critical rolls; unavailable strikes disabled.
- Basic actions via PF2e action registry where exposed; character action/feat cards posted via item.toMessage (not automatic effect execution).
- Native rolls temporarily close the mobile overlay; reopen via launcher.
- Planned before 1.0: responsive tablet layout, automatic mobile detection for players, logout, exclusive mobile UI with GM recovery. UI hiding is not authorization.

## 0.4.2
- Extend presentation-only name resolver to prefix and suffix forms, additional delimiters, and accessible compendium index metadata. Ambiguous names remain unchanged; no document migration.
- Install targeted minimum-resolution notification filter at init/setup/ready; remove matching native notifications via public API and hide matching rendered notifications as fallback. Mobile player only; other warnings unchanged. Pre-module login page not covered.
- Add regression tests. Exact German PF2e converter and live Foundry warning not reproduced; acceptance pending.

## 0.4.3
- Handle compact German/English slash labels, including Holzschild/Wooden Shield, without document updates.
- Recognize the reported Foundry usable window dimension warning (1024px by 768px).
- Compact slash fallback is heuristic for active German PF2e; custom slash labels may be displayed shortened.
- 68 unit tests and three simulated browser widths passed; real Foundry validation pending.

## 0.5.0
- Spellcasting groups use native PF2e sheet data; cast via native entry with rank and slot index.
- Show focus points, slot availability, signature spells, expended state, empty prepared slots and bilingual spell search.
- Keep spellcasting within mobile view; chat cards remain native. Spell preparation, recovery, chat-card attack/damage controls and compendium imports are not yet implemented.
- Based on v0.4.3 accepted on Foundry 14.371/PF2e 8.7.2/German PF2e 8.5.1.1. New code tested with mocks only.

## 0.5.3 — Compendium & Rules Text Refinement
- Use native PF2e item.getDescription with secret content excluded; fall back to core enrichment and readable labeled rules. Descriptions remain inert plain text, and unresolved macros are preserved.
- German Gear navigation and source-index-assisted item name presentation without rewriting actor items.
- Search across visible packs, optional pack filter, type, maximum level/rank, category, rarity, trait, tradition, sorting, reset and result count. More filters collapse to preserve phone space. Results capped at 100; narrow the search to see others.
- Compendium names display separately where translations are available; unidentified metadata is not exposed.
- Documented PF2e Leveler reuse review in PLANNER-ARCHITECTURE.md. Planner runtime deferred pending patch acceptance.

## 0.5.4
- Native personal language setting in menu (reload), sticky dialog close, document rows with full-width titles.
- Normalize bilingual search delimiters and flattened Babele original name metadata.
- Context-scoped shield and armor browser entry points, validated again on import.
- No automatic rewriting of translated descriptions; planner and full cross-language translation remain pending.

## 0.5.5
- Hotfix for reported 0.5.4 startup failure. A mixed 0.5.3/0.5.4 ES-module graph fails at import because the older compendium module lacks `matchesSearch`. This is a reproduced possible cause, not a confirmed diagnosis of the user's browser.
- Version-specific directories for all JavaScript, CSS, and localization assets prevent stale cross-release dependency URLs. No change to world or actor data, language behavior, or rules logic.
- Added manifest/entry import tests and a browser startup test that preserves separate ES modules. Continue versioning all asset directories for each future release.

## 0.7.0
- Plan future attribute boost choices and skill increases with rank caps and separate storage.
- Draft retraining for acquired feats with known acquisition level, category and level restrictions.
- Versioned module paths; previous actor data and plan flags untouched.
- Full prerequisite validation, partial boosts and application remain outstanding.
