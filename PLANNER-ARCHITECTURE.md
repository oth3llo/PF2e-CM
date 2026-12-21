# Character Planner: v0.7.1 update

The current integration and limitations are documented in LEVELER-INTEGRATION.md and ADVANCEMENT.md. The following v0.6.0 architecture section is historical, not the current release status.

# Character Planner v0.6.0: implementierte Architektur und Integrationsgrenzen

## Datenfluss

`main.mjs` rendert Stufenauswahl, aktuelle/erworbene Daten und künftige Slots. `planner.mjs` liest die native Klassenprogression (`classFeatLevels`, `skillFeatLevels`, `generalFeatLevels`, `ancestryFeatLevels`, `skillIncreaseLevels`) und bekannte native Varianteneinstellungen. `compendium.mjs` liefert sichtbare Item-Packs und Babele-Namen; ein Kontextprädikat schränkt Typ, Kategorie, Klasse und Zielstufe ein. Bei der Auswahl wird das Item erneut geladen und der Slot nochmals validiert. `saveChoice` schreibt ausschließlich einen Eintrag in eine User-Flag `pf2e-mobile-player.plan-<actorId>`; `removeChoice` löscht daraus. Kein Actor-Update, kein Item-Import, kein Auto-Apply-Hook. Ein Plan ist bewusst kein simulierter Actor.

## Validierungszustände

- `blocked`: Slot nicht vorhanden/kein Zukunftslevel/kein Besitz, nicht passender Typ/Kategorie/Stufe, explizit ausgeschöpftes positives `maxTakable`. Ausgeblendet oder auf Wunsch deaktiviert sichtbar (Kategorien, die nicht passen, bleiben verborgen).
- `review`: Struktur passt, aber regeltechnische Voraussetzungen sind nicht vollständig geprüft. Keine Aussage über Regelkonformität. Gespeichert als vorläufige Entscheidung. Bei Klassenwechsel oder entfallenem Slot wird ein Hinweis angezeigt.
- Kein `fully-valid` in diesem Release. Unbekannte Voraussetzungen dürfen nicht als erfüllt angenommen werden. Ein zukünftiges Apply muss eigene Bestätigung, erneute native Prüfung und Fehlerbehandlung erhalten.

## Wiederverwendung des PF2e Leveler

Geprüfte öffentliche Quellen (Master / Entwicklungsstand, nicht der installierte PF2e-8.7.2-Tag):

- https://github.com/roi007leaf/pf2e-leveler (README; deklarierte MIT-Lizenz)
- https://github.com/roileaf/pf2e-leveler/blob/master/ARCHITECTURE.md
- https://github.com/roileaf/pf2e-leveler/blob/master/module.json (gelesenes Manifest: 3.13.9, Foundry 14, PF2e als 8.5.0 verifiziert)
- https://github.com/roileaf/pf2e-leveler/blob/master/scripts/prerequisites/prerequisite-checker.js
- https://github.com/roileaf/pf2e-leveler/blob/master/scripts/settings.js
- https://github.com/foundryvtt/pf2e/wiki/Making-a-PC (native Feat-Slots, keine vollständige Voraussetzungsvalidierung)
- https://github.com/foundryvtt/pf2e/blob/v14-dev/packs/pf2e/classes/ranger.json (native Klassenstufenlisten)
- https://github.com/foundryvtt/pf2e/blob/v14-dev/src/module/system/settings/variant-rules.ts (bekannte Variantenschlüssel)

Der Checker exportiert `checkPrerequisites(feat, buildState, ...)`, verwendet jedoch mehrere Parser und Matcher, Klassen- und Subklassendaten, sowie den berechneten Build-State. Eine einzelne Datei wäre keine eigenständige Regel-Engine. Der direkte Checkout/ZIP-Download des Repositories war aus der Entwicklungsumgebung nicht erreichbar (curl HTTP 000), der öffentliche Quellcode war nur teilweise über Webansicht lesbar. Keine vollständige Abhängigkeits-/Lizenz-/Kompatibilitätsprüfung und kein Leveler-Code übernommen. Die API ist keine verifizierte öffentliche, stabile Runtime-Schnittstelle für unsere Anwendung. Keine automatische Anwendung des Leveler oder Abhängigkeit zu dessen Flags.

Für v0.7+ ist ein lokal verfügbares, auf Commit gepinntes Repository erforderlich. Testumfang: deutsche/englische Voraussetzungen, unbekannte Ausdrücke, Ancestral Paragon, Free Archetype-Ketten, Mythic, ABP, Gradual Boosts, Sonderklassen, GM-Content-Guidance und keine unbeabsichtigten Actor-Writes. Bevor irgendeine echte Übernahme möglich wird, isolierter Test der Apply-Pipeline und ausdrückliche Bestätigung.
