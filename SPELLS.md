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

## Noch nicht enthalten

Signaturzauber (Bedarf wird gezählt, Auswahl fehlt), Zauberwechsel, Fokuszauber, Archetyp-Zauberei, Zauber auf Stufe 1, Schreiben auf den Bogen (Plätze und Zauber-Items).
