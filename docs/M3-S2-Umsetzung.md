# M3 Paket S2: Abgleich vorwärts (Umsetzungsvorgabe)

Stand 16.12.2026. Grundlage: ADR-003, Projektdatei `plans/M3-Sync-plan.md`. Baut auf S1 (PR 29: `syncTarget`, `syncPreview`, `TargetApp`, `scripts/ui/choice-text.js`) auf. Diese Datei ist für die Umsetzungssitzung geschrieben; sie entscheidet nichts neu.

## Umfang

Drin: Abgleich bis zur Zielstufe für Stufen über der Bogenstufe, Nachtragen offener Wahlen erreichter Stufen, die das Modul selbst gesetzt hat (Ledger), Login-Popup, Makro, Protokoll-Journal, Wegfall von Freigaben und „Stufe übernehmen“.
Nicht drin (S3/S4): Ändern oder Entfernen von etwas, das schon im Bogen steht; erreichte Stufen am Handy bearbeiten.

## 1. Commit-Schritt wiederverwendbar machen (`scripts/foundry/commit.js`)

Heute liest `applyFull` den Plan des eigenen Benutzers (`readPlan(actor)`) und die Freigabe aus `approvals`. Umbau:

- `applyLevelStep(actor, { level, decisions, plannedLevels, operationId, setLevel })`: führt die bestehenden Schritte A, B1, B2 und den Rückweg für genau eine Stufe aus. `decisions` und `plannedLevels` kommen vom Aufrufer. `setLevel: false` für das Nachtragen auf erreichten Stufen (dann kein Schreiben von `system.details.level.value`).
- `beginOperation` bekommt statt `approval` `{ toLevel, operationId }`.
- Feats mit fehlender oder nur am Desktop möglicher Innenwahl (`choiceBlocker`) blockieren im Abgleich nicht: Sie werden **ausgelassen** und als offen gemeldet (ADR-003 Punkt 4). Der Spieler-Commit hat sie blockiert; das bleibt nur für Tests von L5 erhalten, bis der Spieler-Commit entfernt ist.
- `rollBack` unverändert.

## 2. Ledger (`scripts/core/sync-ledger.js`, rein; Welteinstellung `syncLedger`)

```
{ [actorUuid]: { levels: { [level]: { at, by, feats: { [choiceId]: { itemId, uuid, name } },
  skillIncreases: [{ skill, toRank, source }], boosts: [attr], intBonusSkills: [], intBonusLanguages: [] } } } }
```

- `recordStep(ledger, actorUuid, level, applied)` gibt einen neuen Ledger zurück.
- `missingOnReached(ledgerLevel, plannedDecisions, choices)` liefert die Wahlen einer erreichten Stufe, die im Plan stehen, aber nicht im Ledger. Nur diese trägt S2 nach. Stufen ohne Ledger-Eintrag (vor dem Modul entstanden) werden in S2 nicht nachgetragen.
- Tests: `tests/sync-ledger.test.js`, Namen mit `M3-S2`.

## 3. Abgleich (`scripts/foundry/sync.js`, nur GM)

`syncActor(actor, targetLevel)`:
1. Plan des Besitzers lesen (`readOwnersPlan`), `planContext` für das Urteil.
2. Erreichte Stufen mit Ledger-Eintrag: fehlende Wahlen nachtragen (`applyLevelStep`, `setLevel: false`).
3. Für jede Stufe von Bogenstufe + 1 bis Zielstufe: `applyLevelStep` mit den geplanten Entscheidungen (auch unvollständige). Danach Ledger fortschreiben.
4. Bei Fehler in Stufe k: deren Rückweg läuft (wie L5), Abbruch für diesen Charakter, frühere Stufen bleiben. Ergebnis `{ ok, reached, failedAt, reasons, open }`.

`syncAll(selection)`: nacheinander, nicht parallel (PF2e-Hooks, Prompt-Wächter).

## 4. Login-Popup und Vorschau (`scripts/ui/sync-app.js`)

- Hook `ready`: nur `game.user === game.users.activeGM`. Gibt es Charaktere mit Zielstufe über der Bogenstufe oder mit nachzutragenden Wahlen, öffnet ein DialogV2 „Charaktere aktualisieren / Überspringen“. Überspringen: nichts speichern, beim nächsten Login wieder.
- „Aktualisieren“ öffnet die Vorschau: wie `TargetApp`, zusätzlich je Charakter ein Haken (Standard an) und „Übernehmen“. Ungültige oder „neu prüfen“-Stufen sind markiert; ob der Haken dann standardmäßig aus ist, ist offener Punkt 1.
- Fortschritt je Charakter, danach Zusammenfassung „wer, welche Stufe, was“ (gleiche Daten wie das Protokoll).

## 5. Makro „Stufenaufstieg“

- Beim ersten GM-Start (Flag in einer Welteinstellung `macroCreated`) ein Script-Makro im Makroverzeichnis anlegen, Inhalt: `game.modules.get("pf2e-cm").api.levelUp()`.
- `api.levelUp()`: DialogV2 „Möchtest du [Charakter] oder der Gruppe einen Stufenaufstieg geben?“ mit Auswahl Gruppe oder ein Charakter. Ja: im Modus Gruppe `groupLevel = max(Bogenstufen der Gruppe) + 1`, falls leer; sonst +1. Im Modus Charakter dessen Wert +1 (leer: Bogenstufe + 1). Danach die Vorschau aus Punkt 4.

## 6. Protokoll-Journal

- `scripts/foundry/sync-log.js`: Journal „PF2e-CM Protokoll“ suchen (Flag `pf2e-cm.log = true`) oder anlegen, `ownership.default = NONE`. Je Charakter eine Text-Seite (Flag mit `actorUuid`), beim ersten Schreiben angelegt. Eintrag anhängen, HTML über `html` aus `scripts/core/html.js`.

## 7. Spieler-Seite

- Block „Stufenaufstieg“ im Tab Entwicklung ersetzen: „Zielstufe: N“ (aus `syncTarget`) und, wenn die Stufe N geplante Lücken hat, Hinweis „Plane Stufe N, die Spielleitung spielt sie beim nächsten Abgleich ein“. Kein Knopf.
- Approvals-Code (`approve`, `revoke`, `bookApplied`, `applyApprovedLevel` für Spieler) entfernen; Tests anpassen (LVL-Tests als ersetzt durch ADR-003 kennzeichnen, nicht löschen ohne Ersatz).

## 8. Tests und Foundry-Prüfung

- Kern: Ledger, Auswahl der nachzutragenden Wahlen, Zielstufen-Erhöhung im Makro (`raiseTarget` in `target-level.js`).
- Foundry-Adapter mit nachgebauten Objekten wie `tests/commit-foundry.test.js`: Abgleich über zwei Stufen, Fehler in Stufe 2 rollt nur Stufe 2 zurück, ausgelassene Feats erscheinen als offen.
- SMOKETEST: neuer Abschnitt mit dem duplizierten Kämpfer (Stufe 5 → 7 per Gruppenstufe; Kämpfer: Stufe 6 Klassen- und Fertigkeitstalent, Stufe 7 Allgemeines Talent und Fertigkeitssteigerung), ein Charakter abgewählt, Makro, Protokoll-Seite.

## Offene Punkte vor dem Bau (an Jules)

1. ~~Stufen, die im Plan „ungültig“ sind: trotzdem einspielen oder abwählen?~~ Entschieden (Jules, 16.12.2026): Ungültige neue Stufen werden nicht übernommen, der Abgleich endet darunter. Alte (erreichte) Stufen, die ungültig geworden sind, bekommen einen Hinweis zur Überarbeitung; das braucht die Prüfung erreichter Stufen und folgt mit S3.

## Abweichungen in der Umsetzung (0.4.0)

- Ledger speichert Talente als Liste `feats: [{ key, uuid, name, itemId }]` und ausgelassene als `skipped`, statt nach `choiceId`; so passt `missingOnReached` direkt auf das Planformat.
- Nachtragen auf erreichten Stufen (Punkt 3.2) ist nicht verdrahtet: Spieler können erreichte Stufen erst mit S3 planen, vorher gäbe es nichts nachzutragen. `missingOnReached` ist rein umgesetzt und getestet.
- Abwahl je Charakter (Haken), nicht je einzelner Änderung.

- Nachtrag 18.12.2026 (Jules): Nur vollständige, gültige Stufen werden geschrieben, Stopp unter der ersten nicht bereiten Stufe (ADR-003 Punkt 4). Ausgelassene Talente und „offen gelassen“ entfallen; `applyLevelStep` verweigert die Stufe vor Schritt A, wenn ein geplantes Talent nicht wie geplant angelegt werden kann.
