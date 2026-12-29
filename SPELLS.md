# Zauberplanung (Paket Zauber)

Stand 23.12.2026, Entwurf. Plan: `plans/Zauber-plan.md` im Projektordner.

## Dateien

- `src/spell-tables.mjs`: Klassentabellen (Plätze je Rang und Stufe, Art, Tradition) und Unterklassen mit gewährten Zaubern. Erzeugt von `tools/gen_spell_tables.mjs` aus dem Leveler-Port in `archive/` (MIT, `LICENSE-LEVELER.txt`). Nicht von Hand ändern.
- `src/spell-needs.mjs`: offene Zauberwahlen einer Stufe als Daten (`spellNeeds`) und Fortschritt (`spellProgress`). Kein Foundry-Aufruf.
- `src/spell-plan.mjs`: Speicherformat im Benutzer-Flag `spells-<actorId>`, Auswahlregeln (`spellVerdict`), Zuordnung zu Plätzen. Schreibt nie auf Actors.
- Oberfläche: Kachel "Zauber" und `spellPanel` in `src/main.mjs`, Auswahl über den bestehenden Picker (`browse`, Typ `spell`).

## Regeln

- Spontanzauberer (Repertoire): je Rang die Zunahme der Tabelle gegenüber der Vorstufe, minus ein von der Unterklasse gewährter Zauber. Ein Zauber niedrigeren Ranges darf einen höheren Platz füllen.
- Zauberbuch (Magier, Hexe, Magus, Nekromant, Technomant): zwei Zauber je Stufe (jeder Rang bis zum höchsten), plus zwei Zaubertricks je Cantrip Expansion im Plan der Stufe.
- Vorbereitende Klassen ohne Zauberbuch (Kleriker, Druide, Animist) wählen beim Aufstieg nichts.
- Auswahl: Tradition aus dem Zaubereintrag des Bogens, Rang höchstens so hoch wie der Platz, kein Fokuszauber und kein Ritual, nicht schon bekannt oder geplant, Seltenheit nach GM-Freigabe wie bei Talenten.

## Schreiben (Z-C, Datenschritt)

- `src/spell-slots.mjs`: Plätze beim Aufstieg (Differenzregel aus dem alten Z5a): je Rang anheben, nie absenken, Hand-Werte melden. Nur Klassen mit geprüfter Tabelle (`SLOT_TRUSTED_CLASSES`): Magier, Kleriker, Druide, Hexe, Barde, Zauberer, Nekromant, Technomant, Mystiker, Witchwarper, Psychiker sowie Orakel, Magus und Beschwörer in der Remaster-Fassung. Die Tabellen sind Zeile für Zeile gegen PF2e 8.7.2 getestet (`tests/spell-slots-tables.test.mjs`, Fixture aus den Journalen). Nicht geprüft und nur gemeldet (`slots-class-untrusted`): Animist, Magus und Beschwörer vor dem Remaster, Orakel vor dem Remaster.
- `src/spell-write.mjs`: `prepareSpellStep(actor, level)` liefert `{status, preview, creates, itemUpdates, actorUpdate, expected, journal, notes}`, `verifySpellWrites` prüft danach, `revertSpellWrites` liefert die Rücknahme. Schreibt selbst nichts: der Kern der Stufenübernahme legt die Items an (vorab gesetzte `_id`), setzt das Abschluss-Update und führt den Marker.
- Sperrgründe (`status: 'blocked'`, dann ohne jede Schreibdaten): offene oder überzählige Wahl, Platz ohne Wahl, fehlender oder mehrdeutiger Zaubereintrag, schon bekannter oder nicht ladbarer Zauber. Rücknahme `revertSpellWrites(actor, journal)` löscht nur noch vorhandene Zauber und stellt Plätze nur zurück, wenn `max` noch dem geschriebenen Wert entspricht. Offen (Opus-Prüfung 23.12.): von der Unterklasse gewährte Zauber werden nur gemeldet, nicht angelegt; Zaubertrick-Plätze (slot0) bleiben unberührt; Rang 10 bei Barde und Orakel ungeprüft; Aufrufer muss `createEmbeddedDocuments` mit `keepId: true` nutzen.

## Signaturzauber (Z-D)

Spontanzauberer wählen ab der Signaturzauber-Stufe je neuem Rang einen Zauber aus dem Repertoire (`signatureCandidates`: Zauber im Hauptzaubereintrag und geplante Zauber bis zur Stufe, Zauberrang höchstens Platzrang, jeder Zauber nur einmal). Gespeichert als Eintrag `{group:'sig'}` im selben Flag. Im Datenschritt setzt `prepareSpellStep` `system.location.signature` (am neuen Item oder per Item-Update am vorhandenen); offene Signaturzauber blockieren den Schritt. Rücknahme setzt das Kennzeichen zurück.

## Grenzen (belegt gegen PF2e 8.7.2)

- Fokuszauber: kommen über Regelelemente (`GrantItem`) der Klassenmerkmale und Talente. [Wahrscheinlich] schreibt PF2e sie selbst; das Modul legt keine an.
- Archetyp-Zauberei: Die Talente (z. B. Basic Wizard Spellcasting) haben keine Regelelemente, PF2e legt also keinen Zaubereintrag an. Das Modul legt Zaubereinträge nie an (Vorgabe des Übernahme-Strangs); Zauber für solche Einträge bleiben Handarbeit.

## Stufe 1: Schule, Patron, Apparitionen, Link-Zauber

`src/l1-extras.mjs` (rein) liest die Zauberlisten aus den Beschreibungen der gewaehlten Klassenmerkmale; `writeLevelOne` legt Fokus- und Apparitionseintraege an (`more`). Siehe CHANGELOG, Abschnitt "Zusaetzliche Zauber der Stufe 1". Fokuszauber brauchen einen Eintrag mit `prepared.value: 'focus'`; der Pool waechst mit Fokuszaubern ohne Zaubertrick-Merkmal (PF2e `SpellPF2e.prepareActorData`).

## Fokuszauber und gewährte Zauber (Stand 28.12.2026)

`src/focus-spells.mjs` (rein): `parseFocus`, `parseGranted`, `parseTradition`, `parseApparitionLores`, `focusWanted` (welche Fokuszauber aus Merkmal und Talenten folgen), `domainOf` (die Domänenwahl steht in `system.rules[ChoiceSet].selection`, `flags.pf2e.rulesSelections` gibt es nur am vorbereiteten Item). `prepareSpellStep` nimmt `plannedFeats` (Quellen der Talente der Stufe, vom Kern übergeben), vergleicht `focusWanted` mit und ohne diese Talente und legt nur die Differenz an. Es legt nie einen Zaubereintrag an: fehlt der Fokuseintrag, kommt der Hinweis `focus-entry-missing`. Bedarf und Gewährung des Zauberers kommen aus derselben Quelle (Beschreibung der Blutlinie, `subclass.ranks`).

## Noch nicht enthalten

Zauberwechsel, Fokuszauber von Orakel, Druide, Hexe und Champion, Gewährte Zauber anderer Klassen als Zauberer (nur gemeldet), Tabelle des Animisten.


## Lehrplanzauber ab Stufe 2 (Stand 28.12.2026)

Magier mit Lehrplan wählen beim ersten Platz eines neuen Rangs einen Zauber aus der Lehrplanliste dieses Rangs (`parseCurriculumRanks`, Gruppe `curriculum` in `spellNeeds`). Zählung getrennt von den Zauberbuchzaubern (`group` im Eintrag). Die Prüfung `spellVerdict` verlangt Mitgliedschaft in `slot.options` (Id oder Name). Schreiben läuft über den vorhandenen Zauberschritt. Nicht live auf dem Testserver geprüft (nur Unit-Tests).

Übersetzte Bogen-Elemente: Die Beschreibungen am Bogen stehen in Jules' Welt teils auf Deutsch (Schule des Magiers: Lehrplan, Zaubertricks, `2.:`, Schulenzauber Grundlegend/Vertieft). Diese Labels liest der Parser jetzt zusätzlich (Fixture `tests/fixtures/focus/wizard-school-de.json`, vom Testserver). Blutlinien: Verliehene Zauber, Blutlinienzauber (Anfangszauber, Verbesserter Zauber, Mächtiger Zauber), Tradition Arkan/Göttlich/Okkult/Natur; Texte aus lang-de-pf2e 8.5.1 (auf dem Testserver, Fixture `sorcerer-bloodline-de.json`). Apparitionen sind in lang-de-pf2e 8.5.1 nicht übersetzt (englischer Text), Domänen laufen über den Domänen-Schlüssel und brauchen keine Labels.


## Fokuszauber weiterer Klassen (Stand 29.12.2026)

Quellen: Orakel `oracle-mystery` (Zeile "Revelation Spells initial/advanced/greater"), Druide `druid-order` ("Order Spell"), Magus `magus-hybrid-study` ("Conflux Spell"), Barde fest (Counter Performance, Courageous Anthem). Fixture `tests/fixtures/focus/class-focus-sources.json` stammt vom Testserver (PF2e 8.7.2). Wahltalente (`FOCUS_CHOICE_FEATS`) werden nur gemeldet. Offen: Champion, Mönch/Waldläufer/Hexe über die Zauberwahl ihrer Talente.


## Wahl-Fokuszauber (Stand 29.12.2026)

`src/focus-choices.mjs` (aus PF2e 8.7.2 erzeugt): `FOCUS_CHOICES` je Talent-Slug mit Liste, Tradition und Attribut, `LESSON_HEXES` je Hexenlektion. `spellNeeds` legt für Talente der Stufe die Gruppe `focus:<slug>` an, `spellVerdict` prüft nur die Liste, `prepareSpellStep` schreibt in den Fokuseintrag der Tradition und legt ihn bei fester Tradition an (`journal.createdEntries`, Rücknahme löscht ihn). Champion: `devotionOptions` in `l1-extras.mjs`, Wahlschritt `devotion` im Stufe-1-Assistenten (`target: 'focus'`).
