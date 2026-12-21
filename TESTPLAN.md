# v0.7.2 acceptance

1. Replace the module folder with Foundry stopped. Verify version, launcher, mobile auto-open, reload and desktop fallback.
2. Open a planned feat slot. Confirm valid entries first, blocked red, including unknown prerequisites. Expand a red entry and read its rules; no selection is possible. Save an eligible entry, reload and confirm persistence.
3. Remove or replace an earlier feat that is a known prerequisite of later feats. Confirm later choices become red automatically without being deleted. Reset and check conflicts clear.
4. Change an earlier recorded boost; verify projected values and partial boosts if applicable. Unknown history must not be presented as a verified past value.
5. Confirm no manual rule-check button or engine branding in player UI. Check unknown cases are red and cannot be selected.
6. Confirm active actor items, level, attributes and skills are unchanged. Check inventory, spells, rolls, language and layout.

# v0.7.1.1 acceptance

1. Replace entire module directory after stopping Foundry.
2. Check manifest version, desktop launcher, mobile auto-open and reload.
3. Open Development, talent selection and Leveler review; unavailable checks must remain marked unvalidated.
4. Verify existing plans, rolls and inventory; capture first browser console error if startup fails.

# Abnahme v0.7.1

Foundry 14.371 / PF2e 8.7.2 / German PF2e 8.5.1.1 / iPhone Chrome. Test mit bestehendem Charakter auf Stufe 5 oder höher, idealerweise zusätzlich Stufe 20. Vorab Actor-Daten sichern.

1. Modulversion 0.7.1, automatischer Start, Reload, Notfallzugang und Logout.
2. Bei aktiver normaler Variante: Stufe 1 und 5/10/15/20 zeigen freie/regelmäßige Boosts auch dann, wenn die Stufe erreicht oder überschritten ist. Bestehende gespeicherte Boosts sind vorausgewählt, unbekannte Ursprünge gekennzeichnet. Auf Stufe 5 alte Wahl entfernen, andere wählen, Entwurf zurücksetzen. Vier unterschiedliche Boosts; keine fünfte Wahl. Bei GAB: einzelne Stufen 2–5 etc., keine Wiederholung innerhalb der Gruppe.
3. Auf Stufe 1 bestehende Abstammung, Herkunft, Hintergrund, Klasse und vorhandene Quell-Boost-Slots bearbeiten. Herkunftsfilter mit bekannter ancestry.slug prüfen. Initiale Fertigkeitswahl ändern und zurücksetzen. Keine falsche Behauptung vollständiger Initialvalidierung; Klassenprogression bleibt die aktive Klasse.
4. Auf früherer Stufe mit Fertigkeitssteigerung Entwurf ändern, obwohl heutiger Rang bereits legendär ist. Aktueller Rang nicht als historischer Rang gekennzeichnet; Slotzahl beachten. Reset und Reload prüfen.
5. Talentbrowser: Leveler-Vorprüfung sichtbar, deutsche/englische Voraussetzungen lesbar. Fehlende/unklare Voraussetzungen nicht als erfüllt markieren. Test mit einer bekannten Fertigkeitsvoraussetzung und einem Talent, das ein früheres Talent voraussetzt.
6. Erworbenes Talent mit bekannter Erwerbsstufe umlernen. Plan mit Leveler prüfen: später abhängige Talente erneut bewerten; nicht rekonstruierbare historische Daten als unklar behandeln. Fehlende Erwerbsstufen sichtbar. Keine automatische Anwendung.
7. Nach Reload alle Entwürfe erhalten; aktive Klasse, Attribute, Fertigkeiten, Talente und Gegenstände unverändert. GM-Ansicht und Würfelproben unverändert. Defense/Regelbeschreibungen, Inventar, Zauber, Sprache, kontextabhängige Kompendien prüfen.

Die vollständige Leveler-Build-State-/Plan-Validator-Integration, historische Rangrekonstruktion, komplette initiale Regelvalidierung und tatsächliche Übernahme sind nicht Teil dieser Abnahme.

## Historische Testpläne

# Abnahme v0.6.0

Ziel: Foundry 14.371 / PF2e 8.7.2 / German PF2e 8.5.1.1; iPhone Chrome, ca. 393 x 671 CSS-Pixel. Testwelt verwenden. Welt und bisherigen Modulordner sichern; kompletten Modulordner ersetzen.

## Start und Regression
1. Version 0.6.0 im Modulmanager und Menü; automatischer Start nach Login und Reload.
2. Desktop/GM bleibt Foundry; Recovery `/game?mobile-player=0` funktioniert; Logout führt zur Loginseite.
3. Sprachwechsel und zweisprachige Suche bleiben intakt; Auflösungswarnung bleibt unterdrückt.
4. Inventar, Investieren, native Angriffe/Schaden, Fertigkeiten, Zaubern und GM-Synchronisation funktionieren; Scrollposition beim Zaubern bleibt erhalten.

## Defense und Regelbeschreibungen
5. RK, TP, drei Rettungswürfe, Rüstungskompetenzen und Zustandsauswahl sind bei 393 x 671 ohne Scrollen erreichbar; keine Heldenpunkte in Defense.
6. TP-Bearbeitung öffnet per Antippen; Plus/Minus und direktes Setzen synchronisieren, temporäre TP stimmen; keine Schadensberechnung durch direktes Setzen.
7. Rettungswürfe und Modifikator-Info entsprechen Foundry, native Dialoge liegen über der App.
8. Rüstungskompetenzen und Rüstungs-/Schildwerte stimmen; Rüstung/Schild können gehalten/abgelegt werden, sofern native Aktion vorhanden.
9. Rüstungs-, Schild- und Waffenbrowser zeigen ausschließlich den jeweiligen Typ, auch nach Filterreset.
10. Handwerksspezialist (Schmiedearbeit): Spezialisierungen als kompakte Tabelle ohne Leerraum; Beschreibung bleibt vollständig. Langer Name bleibt lesbar.
11. X bleibt sichtbar, Dialogkopf überlagert den Text nicht; Regeltexte in allen anderen Bereichen bleiben lesbar und bekannte GM-only-/unidentifizierte Inhalte verborgen.

## Character Planner
12. Entwicklung öffnet die nächste Stufe eines vorhandenen Charakters. Stufen 1 bis 20 auswählbar; aktuelle und vergangene Stufen nur lesend.
13. Talentplätze entsprechen der tatsächlichen Klasse (auch unterschiedliche Progression, z. B. Kämpfer und Schurke); nicht verfügbare Klassendaten werden gemeldet statt geraten.
14. Klassentalent-Platz zeigt nur Klassenoptionen der Klasse und mögliche Archetypoptionen bis zur Zielstufe. Fertigkeits-, allgemeine und Abstammungstalente sind getrennt. General-Skill-Feats dürfen in allgemeine Plätze. Abstammungszugang noch manuell prüfen.
15. Kontextfilter bleiben beim Zurücksetzen erhalten. Zweisprachige Suche und Beschreibungen funktionieren.
16. Talent auswählen, ändern, entfernen. Alle ausgewählten Kandidaten zeigen die noch erforderliche Voraussetzungsprüfung. Ein explizit ausgeschöpftes Talentlimit blockiert weitere Auswahl, kann zur Erklärung eingeblendet werden.
17. Plan bleibt bei Tabwechsel, Reload und erneutem Login erhalten. Kein Fehler bei nativer User-Flag-Speicherung. Separater Plan bei Wechsel zu anderem zugewiesenem Charakter.
18. Vorher/nachher im GM-Charakterbogen: kein neues Talent, keine Änderung von Level, TP, Attributen, Fertigkeiten oder Zauberressourcen durch Planung.
19. Aktivierte native Free-Archetype-Regel: zusätzlicher Archetyp-Platz auf geraden künftigen Stufen; bei deaktivierter Variante kein Platz. Andere Varianten werden nicht vollständig simuliert.
20. Ein geplantes Talent wird nach späterer Stufen-/Klassenänderung nicht automatisch übernommen. Veraltete Einträge können entfernt werden.

Bitte bei Fehlern konkrete Klasse, Stufe, Talent, aktiven Sprachmodus und Wortlaut oder Screenshot angeben. Bei Startfehler erste Browser-Konsole-Meldung und Launcherstatus sichern. Kein Löschen der Welt oder des Actors erforderlich.

## v0.7.0 acceptance
- Select four distinct boosts at level 5; remove and replace a choice; reject duplicate choices in gradual group.
- Select native class skill increases; verify Expert/Master/Legendary caps at levels 3/7/15 where slots exist; earlier changes flag invalid later skill choices.
- Reload; verify choices survive and character data stays unchanged.
- Select an acquired feat on an earlier level (including level 1 on a level 20 character, when acquisition metadata exists); draft replacement of same category and no higher than original acquisition level; remove draft.
- Confirm historical prerequisites and dependencies marked for review and no changes to active actor.
- Repeat existing launch, spell, inventory, language and defense regression checks on real Foundry.
