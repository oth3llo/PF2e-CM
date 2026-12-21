# PF2e Mobile Player v0.7.1

Experimenteller Foundry-Release für Foundry 14.371, PF2e 8.7.2 und German PF2e 8.5.1.1. Basis v0.7.0 (21/22 live bestanden); korrigiert die ausgeblendeten historischen Attributssteigerungen und integriert erstmals originale PF2e-Leveler-Regelkomponenten. Native Foundry-Abnahme steht aus.

## Installation

1. Foundry beenden; Welt und bisherigen Modulordner außerhalb von Data/modules sichern.
2. Den Ordner pf2e-mobile-player vollständig durch den gleichnamigen Ordner aus der Installations-ZIP ersetzen. Nicht über die alten Dateien kopieren.
3. Foundry starten, Version 0.7.1 und Modulaktivierung prüfen, Client neu laden. Automatischer Mobilstart für Spieler; Notfallzugang /game?mobile-player=0.

Keine zusätzliche Leveler-Installation, keine neue Backend-Abhängigkeit, kein Build-Schritt. Alle Runtime-Dateien sind versionsgebunden (src-v071, styles-v071, lang-v071). Keine Actor-Migration. Originaler Leveler-MIT-Lizenzhinweis in LICENSE-LEVELER.txt.

## Umfang

- Build: freie Attributssteigerungen auf Stufe 1, regulär 5/10/15/20 oder Gradual Ability Boosts auf 2–5, 7–10, 12–15, 17–20. Auch aktuelle und frühere Stufen sind bearbeitbar. Gespeicherte originale native Boost-Wahlen werden soweit verfügbar vorausgefüllt. Bei unbekanntem Ursprung kein rekonstruierter Wert behauptet. GAB-Sammelgruppen können in gespeicherter Reihenfolge aufgeteilt werden; das ist eine ausdrücklich zu prüfende Zuordnung.
- Stufe 1 für vorhandene klassifizierte Charaktere: Auswahlentwürfe für Abstammung, Herkunft, Hintergrund, Klasse; Attributsentscheidungen aus verfügbaren Quellslots; freie Startboosts; manuelle Startfertigkeitswahl. Klasse/Abstammung können als Entwurf ersetzt werden; die eigentliche Progression bleibt die aktive Klasse. Bekannte Herkunftsbeschränkung wird berücksichtigt. Automatische Startfertigkeiten, Auswahlbudget, Klassen-/Abstammungsvarianten, optionale Flaws, Klassenunteroptionen und vollständiger Rebuild fehlen. Kein vollständiger Creator.
- Frühere Fertigkeitssteigerungen können an vorhandenen Klassensteigerungsstufen entworfen werden. Heutige Ränge werden nicht als historische Ränge ausgegeben. Frühere Änderungen machen die zukünftige Rangvorschau vorläufig; keine vollständige historische Rekonstruktion.
- Historische erworbene Talente mit bekanntem level.taken können als Ersatzentwurf bearbeitet werden. Kategorie, ursprüngliche Stufe und bekannte Klassenmerkmale begrenzen die Auswahl. Fehlende Erwerbsstufen bleiben im Leveler-Bericht explizit unklar. Keine automatische Anwendung.
- Leveler: sieben Originaldateien aus dem hochgeladenen v3.13.9-Paket, nur Importpfade und Dateiendung angepasst. Original checkPrerequisites und Parser laufen in der Talentauswahl und im separaten, erneut aufrufbaren Planprüfungsdialog. Der Mobile-Adapter liefert einen begrenzten, lesenden Zustand. Einzelne Befunde sind vorläufig; unbekannte Daten werden nicht als vollständiger Erfolg gewertet. Keine vollständige Integration von computeBuildState oder validatePlan; keine Auto-Apply-Funktion. Siehe LEVELER-INTEGRATION.md.
- Bestehende kompakte Defense-, Inventar-, Zauber-, Beschreibungs-, Sprach- und Kompendiumfunktionen bleiben erhalten.

## Speicherung und Grenzen

Die Benutzerflags plan-<actorId> und advancement-<actorId> im Modulnamespace bleiben kompatibel; neue Daten liegen unter creation. Der Plan ist eine separate Benutzerplanung. Keine Datenänderung an Actor oder eingebetteten Items durch Planung, keine automatische Übernahme beim Levelaufstieg. Fehlende Flag-Schreibrechte verhindern Speicherung. Gleichzeitig geöffnete Bearbeitungen sind nicht koordiniert; zuletzt gespeicherter Stand gewinnt. Berechtigungen bleiben Foundry-nativ; keine Garantie für Geheimhaltung gegenüber anderen Foundry-Clients oder dem GM. Die mobile Oberfläche ist keine Sicherheitsgrenze.

## Tests

`node --test tests/*.test.mjs`; `python tests/startup_browser_test.py`; `python tests/v070_browser_test.py`; `python tests/v071_browser_test.py`; `python tests/v060_browser_test.py`. Die dokumentierten Browserprüfungen laufen mit echten Moduldateien und simulierten Foundry-Dokumenten in Chromium. Sie ersetzen weder native PF2e-8.7.2-Abnahme noch iOS-WebKit-Tests. Siehe tests/results.txt für exakt ausgeführte Prüfungen. Ältere Inline-Browsertests sind historische Testskripte und wurden in diesem Release nicht alle erneut ausgeführt.
