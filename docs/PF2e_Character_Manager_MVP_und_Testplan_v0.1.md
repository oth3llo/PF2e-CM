# PF2e Character Manager: MVP-Spezifikation und Testplan

**Version:** 0.1 | **Stand:** 15. Dezember 2026 | **Status:** Entwurf; kein Code implementiert

## 1. Release-Strategie

**Wichtig:** „MVP“ bedeutet hier die erste tatsächlich nutzbare Produktstufe aus **Charaktererstellung und Level-up**. Vorgeschaltete technische PoCs sind *kein* für Spieler freizugebendes Produkt.

### Technische PoCs vor Feature-Implementierung

| ID | Experiment | Bestehensbedingung |
|---|---|---|
| POC-MOB | Eigene mobile ApplicationV2-Shell nach Foundry-Login | Smartphone + Tablet: Routing, Actor-Lesen, Bedienen, Reload, Fehlerfälle funktionieren |
| POC-CRE | Einfachen Stufe-1-Fighter mittels PF2e-Mechanismen erzeugen | Gegen Standard-Foundry-Erstellung gleiche relevante Actor-Items, Werte und Rule-Element-Links |
| POC-SIM | Kopie eines Characters um eine Stufe fortschreiben | Kein Write auf Ursprungs-Actor; Ergebnisse mit separatem Test-Actor vergleichbar |
| POC-CHO | `GrantItem`-/`ChoiceSet`-Kette mit vorgegebener Entscheidung testen | Vollständig, ohne ungewollte Dialoge und persistente Nebenwirkungen |
| POC-TXN | Level-up ein einziges Mal anwenden | Doppelaufruf, Actor-Konflikt, Absturz/Fehler und Wiederherstellung geprüft |

Fehlschlag führt zu Einschränkung des unterstützten Regelumfangs oder Anpassung der Architektur, **nicht** zu einer stillschweigenden Abschwächung des Validierungsanspruchs.

## 2. Funktionaler MVP-Umfang

### GM
- Beim ersten Start Setup für Quellen/Varianten, bestehende Foundry-Benutzer und Actor-Ownership.
- Laufende Kampagne übernehmen, ohne existierende Actors zu verändern.
- Spielerzugang und Charaktererstellung erlauben oder einschränken.
- Nächste Stufe für einzelne/mehrere Actors freigeben, pro Actor getrennt verarbeiten.
- Übernahmestatus, Konflikte und Fehler sehen.

### Spieler
- Native Foundry-Anmeldung, automatische Weiterleitung anhand eigener Actors.
- Keinen Actor: Entwurf beginnen/fortsetzen, nach Bestätigung und Berechtigungsprüfung erzeugen.
- Genau einen Actor: direkt öffnen. Mehrere: auswählen.
- Mobilen Stufe-1-Wizard für definierten offiziellen Testumfang benutzen.
- Ab tatsächlicher Stufe die **nächste** Stufe planen, nach validierter Vorgängerstufe weiterplanen.
- Gültige/nicht verfügbare/ungeklärte Optionen inklusive Begründung sehen.
- Nur freigegebene nächste Stufe nach bestätigter Validierung übernehmen; weitere Pläne bleiben separat.

### Entwurfsentscheidung: Klassenabdeckung

Der erste **technische Referenzfall** ist Fighter ohne zusätzliche Variantenregeln. Das allein ist noch kein vollständiges Produkt-MVP: Vor Release muss eine verbindliche Unterstützungs- und Ausschlussmatrix beschlossen werden. Falls Zauberklassen in Release 1 fehlen, muss das Produkt das offen anzeigen und darf keine vollständige Klassenabdeckung behaupten.

## 3. Mindest-Datenverträge

- `WorldSetup`: Setup-Status, Quellen-Policy, Variantenkonfiguration/Referenz, Spielerzugang, Revision.
- `CreationDraft`: Owner-User, optional Ziel-Actor, ABC-Auswahlen, weitere Entscheidungen, Revision, Validierung.
- `CharacterPlan`: Actor-UUID, tatsächliche Level-Referenz, Entscheidungen pro Stufe, Validierungszustand und Basisrevision.
- `ChoiceGrant`: Quelle der Auswahl, Zielstufe, Typ, Menge, Restriktionen, verknüpfte Entscheidung.
- `LevelUpTransaction`: Vorgangs-ID, Actor-UUID, from/to, GM-Freigabe, Spielerbestätigung, Revisionen, Status, Audit und Verifikation.
- `EligibilityReport`: `valid|invalid|unknown`, geprüfte Einschränkungen, unprüfbare Teile und konkrete Fehlermeldungen.

Persistenzort und atomare Schreibrechte sind **noch nicht** beschlossen. Actor-Flags für frei bearbeitbare Entwürfe dürfen nicht ungeprüft als geschützter GM-Freigabespeicher dienen.

## 4. Kritische Abnahmetests

| ID | Voraussetzung / Aktion | Erwartung |
|---|---|---|
| SET-01 | Erstinstallation, GM öffnet Welt | Setup einmalig, erneut über Einstellungen erreichbar |
| SET-02 | Bestehende Kampagne mit Actors | Keine Actor-Neuanlage oder Neuvergabe ohne explizite Handlung |
| SET-03 | Quelle neu installiert | Erkannt, nicht automatisch freigeschaltet |
| SET-04 | GM sperrt Quelle mit geplantem Talent | Spätere Planung `stale/needs-review`, tatsächlich erworbene Items unverändert |
| EN-01 | Benutzer besitzt keinen Character-Actor | Erstellung anbieten oder Draft fortsetzen, kein stiller Commit |
| EN-02 | Benutzer besitzt einen Actor | Direkt anzeigen |
| EN-03 | Benutzer besitzt zwei Actors | Auswahl, aktiven Character bevorzugen |
| EN-04 | Nur Observer-Berechtigung | Nicht als Eigentümer behandeln |
| CRE-01 | Stufe-1-Fighter: vollständiger Datensatz | Nach Commit mit PF2e-Referenz vergleichbar |
| CRE-02 | Abstammung/Klasse im Entwurf wechseln | Abhängige Entscheidungen neu prüfen, andere Entwurfsdaten bewahren |
| CRE-03 | Creation-Commit doppelt auslösen | Höchstens ein resultierender Actor bzw. definierter Recovery-Fall |
| PLAN-01 | Actual Level 5, Level 6 leer, Level 7 öffnen | Geändert 16.12.2026: Level 7 planbar (bisher gesperrt) |
| PLAN-02 | Level 6 vollständig und gültig, Level 7 öffnen | Level 7 planbar ohne GM-Freigabe |
| PLAN-06 | Level 3 Steigerung Athletik entfernen, Level 4 Talent braucht Experte Athletik, Level 7 Athletik Meister | Popup listet Level 4 und 7; nach Bestätigung beide leer, Stufen unvollständig |
| PLAN-03 | Level 7 nachträglich ungültig, Level 8 geplant | Level 8 bleibt gespeichert, Validation veraltet; Weiterplanung seit 16.12.2026 erlaubt (PLAN-001 geändert) |
| RULE-01 | Talent mit nicht auswertbarer Bedingung | `unknown`, nicht `valid` |
| RULE-02 | Boost und dadurch ermöglichtes Talent derselben Stufe | Gemeinsam korrekt prüfbar |
| LVL-01 | GM gibt Level 6 frei, Character auf 5, Spieler bestätigt | Nur Level 6 wird übertragen |
| LVL-02 | Zwischenzeitlicher Fortschritts-Actor-Change | Commit blockiert, Revalidierung verlangt |
| LVL-03 | Zwei Übernahmen gleicher `operationId` | Keine doppelte Wirkung |
| LVL-04 | Simulierter Fehler nach teilweiser Operation | Kein stiller Erfolg, verifizierbarer Recovery-Pfad |
| LVL-05 | Spieler ändert Stufe über den PF2e-Bogen ohne Freigabe | GM-Übersicht zeigt "Stufe ohne Freigabe geändert" |
| LVL-06 | Spieler versucht `game.settings.set` auf `pf2e-cm.approvals` | Foundry verweigert den Schreibzugriff |
| MOB-01 | 360 CSS px Bildschirm, Touch | Keine unzugänglichen Pflichtaktionen |
| MOB-02 | Tablet Querformat | Listen und Detailansicht nutzbar; kein Desktop-Dialogzwang |
| MOB-03 | Reload mitten im Wizard | Entwurf wiederhergestellt |

## 5. Definition of Done je Produktprozess

**Creation:** alle erforderlichen Wahlen geklärt; erlaubte Inhalte; Vorher-/Nachher-Prüfung; genau ein Actor korrekt angelegt oder bestehender leerer Actor korrekt befüllt; Vorgang protokolliert.

**Level-up:** GM hat genau nächste Stufe freigegeben; Spieler hat bestätigt; Plan ist auf aktuellem Actor/Regelstand vollständig gültig; PF2e-Operation wurde einmalig und autorisiert ausgeführt; Ergebnis stimmt mit erwarteter Progression überein; keine spätere Planung wurde übertragen; Audit und Wiederherstellbarkeit vorhanden.

## 6. Freigabeblocker

1. Freigaben durch Nicht-GM schreibbar, oder Stufenänderungen ohne Freigabe werden nicht erkannt (ersetzt die frühere Forderung nach einer sicheren Ausführungsinstanz, siehe ADR-001).
2. Doppelte Erstellung/Übernahme möglich.
3. `GrantItem`/`ChoiceSet` oder andere notwendige Mechanismen können nicht ausreichend simuliert/validiert werden.
4. Fehler nach Teilerfolg ohne erprobte Recovery.
5. Mobile Foundry-Laufzeit auf Zielbrowsern nicht stabil.
6. Unklare Liste offiziell unterstützter Klassen, Compendien oder Regelvarianten.

## 7. Noch offen vor Implementierung

- Tatsächlich eingesetzte Foundry-/PF2e-Version, Hosting, relevante Module, Mobilbrowser.
- Ob Spieler eigene Actors erstellen dürfen oder stets eine GM-bestätigte Actor-Anlage erfolgt.
- Welche Klassen und Optionen im ersten öffentlichen Release vollständig unterstützt werden.
- Datenbank-/Flag-Strategie für autoritative GM-Freigaben und konsistente Transaktionen.
- Umfang bei Zauberwirkern, Archetypen und Varianten.
- Ergebnis des Quellcodeaudits von Feat Filter und PF2e Leveler.

## 8. Nächste Artefakte

Nach den PoCs: versionsspezifische Schnittstellenmatrix mit Dateipfaden/Zeilen, endgültiges Speichermodell, ausführbares Testfixture mit Beispiel-Actors, UI-Wireframes für Creator und GM-Setup, dann Implementierungsbacklog.

**Quellen:** ursprüngliches `PF2e_Character_Planner_Projektbriefing.md`, Entscheidungen im Folgegespräch und als künftig zu verifizierende Referenzen https://github.com/foundryvtt/pf2e , https://github.com/Cuingamehtar/fvtt-pf2e-feat-filter , https://github.com/roileaf/pf2e-leveler .
