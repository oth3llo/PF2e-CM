# Projektbriefing: PF2e Character Planner für Foundry VTT

**Arbeitstitel:** PF2e Character Planner\
**Projektziel:** Entwicklung eines mobilen, vollständig in Foundry VTT
integrierten Charakterplaners mit regelkonformer
PF2e-Level-Up-Verwaltung.

------------------------------------------------------------------------

# 1. Projektvision und Zielsetzung

Ziel ist die Entwicklung eines Foundry-VTT-Moduls, das Spielern
ermöglicht, ihre Pathfinder-2e-Charaktere komfortabel zu planen,
weiterzuentwickeln und aufzuleveln.

Das Modul soll sich konzeptionell an der Benutzerfreundlichkeit von
Pathbuilder orientieren, aber direkt in Foundry VTT integriert sein.

Der Schwerpunkt liegt auf:

-   Einer intuitiven, mobiloptimierten Benutzeroberfläche.
-   Regelkonformer Charakterentwicklung nach Pathfinder 2e.
-   Einer flexiblen Planung zukünftiger Charakterstufen.
-   Einer GM-gesteuerten Freigabe von Level-ups.
-   Einer zuverlässigen Übernahme der Entscheidungen in den
    tatsächlichen Foundry-Charakterbogen.
-   Einer möglichst weitgehenden Nutzung der bereits vorhandenen
    PF2e-Systemlogik.

Das Modul soll kein eigenständiges Regelwerk implementieren und keine
zweite, konkurrierende Charakterverwaltung aufbauen. Das PF2e-System
bleibt die maßgebliche Instanz für Charakterdaten, Regelberechnungen und
die tatsächliche Charakterprogression.

Der Character Planner verwaltet Planung, Entscheidungsprozesse,
Freigaben und die Kommunikation zwischen Spielern, GM und PF2e-System.

# 2. Grundlegendes Nutzungskonzept

Es gibt zwei zentrale Nutzergruppen:

## 2.1 Spieler

Spieler sollen:

-   Ihren Charakter jederzeit öffnen und dessen Entwicklung einsehen
    können.
-   Zukünftige Stufen unabhängig von einer GM-Freigabe planen können.
-   Verfügbare Charakteroptionen erkennen und auswählen können.
-   Nicht verfügbare Optionen samt Begründung einsehen können.
-   Ihre Entscheidungen jederzeit überarbeiten können.
-   Bereits geplante Level-ups nach einer GM-Freigabe überprüfen und
    bestätigen können.
-   Die tatsächlichen Auswirkungen eines Level-ups vor der Übernahme
    nachvollziehen können.
-   Den Fortschritt ihrer Charakterentwicklung über mehrere Stufen
    hinweg verfolgen können.

## 2.2 Game Master

Der GM soll:

-   Einen Level-Up-Manager öffnen können.
-   Einen oder mehrere Charaktere auswählen können.
-   Für ausgewählte Charaktere jeweils die nächste Stufe freigeben
    können.
-   Den Freigabestatus aller Charaktere einsehen können.
-   Erkennen können, welche Spieler ihre Level-ups bereits abgeschlossen
    haben.
-   Bei Bedarf Level-ups zurücknehmen, korrigieren oder manuell
    eingreifen können.
-   Eine Übersicht über die Charakterentwicklung der gesamten Gruppe
    erhalten.

Der GM soll den Level-Up-Manager sowohl über einen Foundry-Makrobutton
als auch über einen Eintrag in den Foundry-Einstellungen öffnen können.

# 3. Zentrales Level-Up-Konzept

Das System muss drei voneinander unabhängige Stufeninformationen
verwalten:

  Eigenschaft       Bedeutung
  ----------------- -------------------------------------------------
  `actualLevel`     Tatsächliche Stufe des Charakters im PF2e-Actor
  `unlockedLevel`   Höchste durch den GM freigegebene Stufe
  `plannedLevel`    Höchste vom Spieler vorbereitete Stufe

Diese Werte dürfen nicht miteinander verwechselt werden.

Ein Spieler darf beispielsweise bereits Charakteroptionen bis Stufe 10
planen, während sein tatsächlicher Charakter erst Stufe 5 erreicht hat
und der GM bislang Stufe 6 freigegeben hat.

Die Planung zukünftiger Stufen darf keinerlei Auswirkungen auf den
tatsächlichen PF2e-Actor haben.

## 3.1 Statusmodell einer Stufe

Für jeden einzelnen Level-Up-Vorgang soll ein nachvollziehbarer Status
existieren.

Vorgeschlagene Status:

-   `locked`: Noch nicht durch den GM freigegeben.
-   `available`: Durch den GM freigegeben.
-   `in-progress`: Spieler bearbeitet die Entscheidungen.
-   `ready`: Entscheidungen sind vollständig und validiert.
-   `applied`: Level-up wurde erfolgreich auf den Actor übertragen.

Die konkrete Zustandsmaschine ist im technischen Konzept zu
spezifizieren.

## 3.2 Ablauf eines Level-ups

1.  Der Spieler plant seine Charakterentwicklung unabhängig von
    GM-Freigaben.
2.  Der GM öffnet den Level-Up-Manager.
3.  Der GM wählt einen oder mehrere Charaktere aus.
4.  Der GM gibt für jeden ausgewählten Charakter die nächste Stufe frei.
5.  Das Modul erstellt einen entsprechenden Level-Up-Vorgang.
6.  Der betroffene Spieler wird über die Freigabe informiert.
7.  Der Spieler öffnet seinen Charakterplaner.
8.  Existiert bereits eine Planung für diese Stufe, kann er diese
    überprüfen und bestätigen.
9.  Andernfalls kann er die erforderlichen Entscheidungen treffen.
10. Das Modul überprüft die Vollständigkeit und Regelkonformität.
11. Der Spieler bestätigt die Übernahme.
12. Das Modul überträgt die Progression in den PF2e-Actor.
13. Das Modul kontrolliert das Ergebnis und dokumentiert den Vorgang.

Die Gruppenfreigabe muss jeden Charakter unabhängig behandeln. Ein
Fehler bei einem Charakter darf die Freigabe für andere Charaktere nicht
verhindern.

# 4. Charakterplanung und Regelkonformität

Eine der wichtigsten Funktionen ist die dynamische Ermittlung aller
Charakteroptionen, die für einen bestimmten Charakter und eine bestimmte
Stufe tatsächlich verfügbar sind.

Der Planer darf nicht einfach eine allgemeine Liste aller PF2e-Talente
anzeigen.

Die Auswahlmöglichkeiten müssen aus dem aktuellen Charakterzustand, der
Klassenprogression, den aktivierten Regeln und den individuellen
Voraussetzungen abgeleitet werden.

## 4.1 Klassenabhängige Auswahlmöglichkeiten

Der Planer muss berücksichtigen:

-   Charakterklasse und gegebenenfalls Klassenmerkmale.
-   Abstammung und Abstammungstalente.
-   Hintergrund.
-   Klassen- und Fertigkeitstalente.
-   Allgemeine Talente.
-   Archetypen und Archetyp-Talente.
-   Fertigkeitsverbesserungen.
-   Attributsverbesserungen.
-   Zauber und zauberbezogene Entscheidungen.
-   Weitere klassen- oder regelabhängige Entscheidungen.

Die verfügbaren Auswahlmöglichkeiten müssen sich dynamisch an die
jeweilige Charakterentwicklung anpassen.

## 4.2 Voraussetzungen und Einschränkungen

Die Regelprüfung muss mindestens folgende Faktoren berücksichtigen:

-   Mindeststufe.
-   Klassenanforderungen.
-   Abstammungsanforderungen.
-   Attributswerte.
-   Fertigkeitsränge.
-   Vorhandene Talente.
-   Klassenmerkmale.
-   Archetyp-Voraussetzungen.
-   Sonstige Prerequisites.
-   Gegenseitige Ausschlüsse.
-   Einschränkungen bei der Mehrfachauswahl.
-   Verfügbare Talentslots und Auswahlkontingente.

Dabei muss das System unterscheiden, ob eine Option grundsätzlich nicht
verfügbar ist oder lediglich zu einem späteren Zeitpunkt verfügbar
werden kann.

## 4.3 Darstellung der Verfügbarkeit

Die Benutzeroberfläche soll Optionen in verständliche Kategorien
einteilen:

-   Verfügbar: Kann aktuell gewählt werden.
-   Nicht verfügbar: Voraussetzungen sind nicht erfüllt.
-   Noch nicht verfügbar: Kann auf einer späteren Stufe verfügbar
    werden.
-   Bereits gewählt: Wurde bereits erworben.
-   Überprüfung erforderlich: Eine frühere Änderung hat Auswirkungen auf
    diese Entscheidung.

Nicht verfügbare Optionen sollten nicht grundsätzlich ausgeblendet
werden.

Spieler sollen optional alle Optionen sehen und nachvollziehen können,
warum sie eine bestimmte Fähigkeit noch nicht wählen dürfen.

Beispiel:

**Kampfmediziner** - Verfügbar. - Fertigkeitstalent. - Voraussetzung:
Geübt in Medizin. - Ein passender Talentslot ist vorhanden.

**Legendäre Medizin** - Nicht verfügbar. - Voraussetzung: Legendärer
Fertigkeitsrang in Medizin. - Der Charakter erfüllt diese Voraussetzung
noch nicht.

Die Darstellung soll möglichst konkrete und verständliche Erklärungen
liefern, nicht nur einen technischen Fehlercode oder den Hinweis
„Prerequisite not met".

# 5. Automatische Charakterprogression

Nicht alle Charakterveränderungen sind bewusste Spielerentscheidungen.

Der Planer muss zwischen drei Arten von Fortschritt unterscheiden:

  -----------------------------------------------------------------------
  Typ                     Beispiel                Verhalten
  ----------------------- ----------------------- -----------------------
  Spielerentscheidung     Auswahl eines           Spieler entscheidet
                          Klassentalents          

  Regelbasierte Automatik Klassenmerkmal durch    Wird automatisch
                          Stufenaufstieg          ergänzt

  Abgeleitete Werte       Trefferpunkte,          PF2e berechnet
                          Rettungswürfe,          
                          Fertigkeitswerte        
  -----------------------------------------------------------------------

Zu berücksichtigen sind insbesondere:

-   Automatisch gewährte Klassenmerkmale.
-   Klassenabhängige Progression.
-   Neue oder veränderte Talentslots.
-   Automatische Fertigkeitsverbesserungen.
-   Attributsverbesserungen.
-   Trefferpunkte und andere abgeleitete Werte.
-   Neue Zauberplätze und Zaubergrade.
-   Automatisch erworbene Fähigkeiten.
-   Durch Klassenmerkmale oder Talente freigeschaltete zusätzliche
    Optionen.
-   Weitere Auswirkungen auf den Charakterbogen.

Der Planer muss erkennen, welche Progression automatisch erfolgt und an
welchen Stellen eine Spielerentscheidung erforderlich ist.

**Technische Leitplanke:** Vorhandene PF2e-Mechanismen sollen
wiederverwendet werden. Es darf keine parallele Implementierung der
gesamten Charakterprogression entstehen.

# 6. Abhängigkeiten zwischen Charakterentscheidungen

Charakterentscheidungen können weitere Auswahlmöglichkeiten eröffnen
oder blockieren.

Beispiele:

-   Ein Klassenmerkmal gewährt einen zusätzlichen Talentslot.
-   Eine Abstammungsfähigkeit eröffnet weitere Abstammungstalente.
-   Ein Archetyp schaltet spätere Archetyp-Talente frei.
-   Ein gewähltes Talent erfüllt die Voraussetzung für eine weitere
    Fähigkeit.
-   Eine Änderung auf einer niedrigeren Stufe beeinflusst die
    Verfügbarkeit auf späteren Stufen.

Der Planer benötigt deshalb eine Abhängigkeitslogik.

Wenn eine frühere Entscheidung geändert wird, müssen alle betroffenen
späteren Entscheidungen erneut überprüft werden.

Wichtig:

Spätere Entscheidungen dürfen nicht automatisch gelöscht werden.

Stattdessen sollen sie den Status `needs-review` erhalten. Der Spieler
kann die betroffenen Entscheidungen anschließend gezielt korrigieren.

Die Abhängigkeitsprüfung muss sowohl direkte als auch indirekte
Auswirkungen berücksichtigen.

# 7. Zauber und zauberbezogene Progression

Zauber sollen als eigener Bereich berücksichtigt werden, da
unterschiedliche Klassen unterschiedliche Fortschritts- und
Auswahlmodelle verwenden.

Der Planer muss insbesondere unterscheiden:

-   Vorbereitete und spontane Zauber.
-   Bekannte Zauber.
-   Zauber, die automatisch erworben werden.
-   Neue Zauber durch Stufenaufstieg.
-   Neue Zaubergrade und Zauberplätze.
-   Zaubertraditionen.
-   Klassenabhängige Zauberauswahl.
-   Zauber durch Talente oder Klassenmerkmale.
-   Möglichkeiten zum Austausch von Zaubern.

Die Implementierung muss die unterschiedlichen Zauberklassen korrekt
abbilden.

Eine einfache gemeinsame Zauberauswahlliste reicht dafür nicht aus.

# 8. Variantenregeln, Hausregeln und Homebrew

Das Modul muss die für die jeweilige Foundry-Kampagne geltenden
PF2e-Einstellungen berücksichtigen.

Dazu gehören beispielsweise:

-   Free Archetype.
-   Ancestry Paragon.
-   Dual-Class.
-   Gradual Ability Boosts.
-   Weitere optionale Regeln und Hausregeln.

Die konkrete Liste und technische Umsetzung sind anhand der tatsächlich
unterstützten PF2e-Version zu ermitteln.

Außerdem soll das Modul möglichst mit Homebrew-Inhalten aus
Foundry-Compendien funktionieren.

Selbst erstellte Klassen, Talente und Archetypen sollen nach Möglichkeit
genauso behandelt werden wie offizielle Inhalte, sofern deren Daten und
Voraussetzungen ausreichend strukturiert vorliegen.

Nicht unterstützte oder unvollständig definierte Inhalte müssen
nachvollziehbar gekennzeichnet werden. Sie dürfen nicht stillschweigend
als regelkonform behandelt werden.

# 9. Vorschau auf Level-ups

Vor der Übernahme eines Level-ups soll der Spieler eine verständliche
Übersicht der Veränderungen erhalten.

Die Vorschau soll mindestens enthalten:

-   Neue Klassenmerkmale.
-   Neue Talente.
-   Fertigkeitsverbesserungen.
-   Attributsverbesserungen.
-   Neue Zauber und Zauberplätze.
-   Automatische Progression.
-   Veränderungen abgeleiteter Werte.
-   Weitere Auswirkungen auf den Charakterbogen.

Dabei soll erkennbar sein, welche Änderungen auf Spielerentscheidungen
und welche auf automatische Regelprogression zurückgehen.

Die Vorschau soll möglichst die tatsächlichen Änderungen am PF2e-Actor
zeigen und nicht nur eine Zusammenfassung der getroffenen Entscheidungen
darstellen.

# 10. Retraining und nachträgliche Änderungen

Reguläre Level-ups müssen von nachträglichen Änderungen unterschieden
werden.

PF2e bietet Möglichkeiten zur Umschulung (Retraining). Diese sollen
langfristig ebenfalls berücksichtigt werden.

Vorgesehene Vorgangstypen:

-   Regulärer Stufenaufstieg.
-   Umschulung.
-   Änderung durch den GM.
-   Korrektur eines fehlerhaften oder unvollständigen Level-ups.

Diese Funktionen müssen getrennt vom regulären Level-Up-Prozess
behandelt werden.

# 11. GM-Verwaltung und Gruppenübersicht

Der GM soll eine zentrale Übersicht über alle verwalteten Charaktere
erhalten.

Vorgesehene Funktionen:

-   Charaktere auswählen.
-   Mehrere Charaktere gleichzeitig freigeben.
-   Individuelle aktuelle Stufen berücksichtigen.
-   Freigabestatus anzeigen.
-   Tatsächliche und geplante Stufen anzeigen.
-   Offene Entscheidungen erkennen.
-   Abgeschlossene Level-ups erkennen.
-   Spieler an offene Entscheidungen erinnern.
-   Level-ups korrigieren oder zurücknehmen.
-   Bei Bedarf manuell eingreifen.

Die Oberfläche soll beispielsweise folgende Informationen anzeigen:

  ---------------------------------------------------------------------------
  Charakter      Tatsächliche Freigegeben bis     Geplant bis Status
                        Stufe                                 
  ----------- --------------- --------------- --------------- ---------------
  Charakter A               5               6               8 Level-up offen

  Charakter B               6               7               7 Bereit

  Charakter C               5               6               6 Abgeschlossen
  ---------------------------------------------------------------------------

Die tatsächlichen Charakterdaten sind immer aus den entsprechenden
Foundry-Actors abzuleiten.

# 12. Mobile-first Benutzeroberfläche

Die mobile Nutzbarkeit ist eine zentrale Projektanforderung und kein
nachträglicher Optimierungsschritt.

Die Benutzeroberfläche soll insbesondere auf Smartphones komfortabel
bedienbar sein.

Anforderungen:

-   Responsive Layout.
-   Große, gut erreichbare Interaktionsflächen.
-   Keine Abhängigkeit von Hover-Effekten.
-   Klare Navigation.
-   Schrittweise Führung durch den Level-Up-Prozess.
-   Gut lesbare Talent- und Fähigkeitskarten.
-   Filter nach Kategorie, Stufe und Verfügbarkeit.
-   Detailansicht für Voraussetzungen und Regelerklärungen.
-   Permanente Anzeige noch offener Entscheidungen.
-   Übersicht über tatsächliche und geplante Charakterentwicklung.

Der Planer sollte nicht einfach ein bestehendes Desktop-Dialogfenster
verkleinern.

Bevorzugt wird eine vollwertige, responsive Foundry-Anwendung.

Als technische Grundlage soll geprüft werden, ob Foundry ApplicationV2
für die Anwendung geeignet ist.

## 12.1 Vorgeschlagene Ansichten

**Spieler:**

1.  Charakterübersicht.
2.  Fortschrittsübersicht.
3.  Stufenplanung.
4.  Auswahl von Talenten und Fähigkeiten.
5.  Zauberauswahl.
6.  Vorschau und Bestätigung.
7.  Änderungsverlauf.

**GM:**

1.  Gruppenübersicht.
2.  Charakterauswahl.
3.  Level-Up-Freigabe.
4.  Fortschrittskontrolle.
5.  Änderungs- und Korrekturverwaltung.

# 13. Datenmodell und Speicherung

Die eigentliche Charakterplanung muss unabhängig vom tatsächlichen
PF2e-Actor gespeichert werden.

Denkbare Lösung ist eine modulbezogene Speicherung am Actor,
beispielsweise über Foundry-Flags.

Das konkrete Datenmodell muss im technischen Konzept definiert werden.

Es soll mindestens folgende Informationen abbilden:

-   Charakterreferenz.
-   Tatsächliche Stufe.
-   Freigegebene Stufe.
-   Geplante Stufe.
-   Entscheidungen je Stufe.
-   Automatische Progression.
-   Status jeder Stufe.
-   Abhängigkeiten zwischen Entscheidungen.
-   Validierungsergebnisse.
-   Änderungsverlauf.
-   Freigabezeitpunkt.
-   Übernahmezeitpunkt.
-   Regelwerks- und Modulversion.

Ein möglicher konzeptioneller Aufbau:

``` ts
interface CharacterPlan {
  version: number;
  actorUuid: string;
  actualLevel: number;
  unlockedLevel: number;
  plannedLevel: number;
  levels: Record<number, LevelPlan>;
}

interface LevelPlan {
  level: number;
  status:
    | "locked"
    | "available"
    | "in-progress"
    | "ready"
    | "applied";
  decisions: PlannedDecision[];
  automaticProgression: AutomaticChange[];
  validation: ValidationResult[];
  unlockedAt?: number;
  appliedAt?: number;
}
```

Dies ist lediglich ein erster Entwurf. Das endgültige Modell muss anhand
der PF2e-Datenstrukturen und der Anforderungen entwickelt werden.

# 14. Berechtigungen und Datensicherheit

Das Modul muss die Foundry-Berechtigungsstruktur respektieren.

Anforderungen:

-   Spieler dürfen nur ihre eigenen Charaktere verwalten.
-   Spieler dürfen keine Level-ups selbst freigeben.
-   GM-Freigaben müssen serverseitig beziehungsweise durch eine
    vertrauenswürdige Autorität abgesichert werden.
-   Änderungen an Actor-Daten müssen berechtigungsgeprüft erfolgen.
-   Gruppenfreigaben müssen unabhängig pro Actor verarbeitet werden.
-   Level-ups dürfen nicht doppelt angewendet werden.
-   Fehlerhafte Übernahmen dürfen keine inkonsistenten Charakterzustände
    hinterlassen.

Zusätzliche Anforderungen:

**Idempotenz:** Derselbe Level-Up-Vorgang darf nicht versehentlich
mehrfach ausgeführt werden.

**Konflikterkennung:** Änderungen am tatsächlichen Charakter während
einer laufenden Planung müssen erkannt werden.

**Validierung:** Unmittelbar vor der Übernahme müssen die
Voraussetzungen erneut geprüft werden.

**Fehlerbehandlung:** Die Übernahme soll möglichst atomar erfolgen.
Falls PF2e oder Foundry keine echte Transaktion ermöglicht, muss ein
sicherer Wiederherstellungsmechanismus vorgesehen werden.

# 15. Änderungsverlauf und Nachvollziehbarkeit

Das Modul soll einen nachvollziehbaren Verlauf führen.

Zu dokumentieren sind:

-   Wer hat einen Level-up freigegeben?
-   Wann wurde die Freigabe erteilt?
-   Welche Entscheidungen wurden getroffen?
-   Welche Entscheidungen wurden verändert?
-   Wer hat die Übernahme bestätigt?
-   Wann wurde die Übernahme durchgeführt?
-   Welche automatischen Veränderungen wurden vorgenommen?
-   Welche GM-Eingriffe gab es?

Spielerentscheidungen und GM-Änderungen sollen unterscheidbar bleiben.

# 16. Regelwerks- und Versionsmanagement

PF2e wird weiterentwickelt. Das Modul muss deshalb mit Änderungen am
System umgehen können.

Anforderungen:

-   Ermittlung der unterstützten PF2e-Version.
-   Dokumentation verwendeter PF2e-Schnittstellen.
-   Erkennung geänderter Voraussetzungen und Talente.
-   Erneute Validierung betroffener Pläne nach Systemupdates.
-   Kennzeichnung veralteter oder nicht mehr gültiger Entscheidungen.
-   Keine stillschweigende Veränderung bereits gespeicherter Planungen.

Die Kompatibilität mit konkreten Foundry- und PF2e-Versionen muss
ausdrücklich festgelegt werden.

# 17. Technische Architektur

Die Architektur soll klar getrennte Verantwortlichkeiten besitzen.

Vorgeschlagene Komponenten:

  -----------------------------------------------------------------------
  Komponente                          Aufgabe
  ----------------------------------- -----------------------------------
  Mobile UI                           Spieler- und GM-Oberfläche

  Character Plan Manager              Verwaltung der Planungsdaten

  PF2e Integration Adapter            Anbindung an vorhandene
                                      PF2e-Mechanismen

  Rules & Eligibility Engine          Ermittlung und Validierung
                                      verfügbarer Optionen

  Synchronization Engine              Übernahme der Entscheidungen in den
                                      Actor

  Permission Manager                  Prüfung von Berechtigungen

  History Manager                     Änderungs- und Ereignisprotokoll

  Notification Manager                Benachrichtigungen bei Freigaben
                                      und offenen Level-ups
  -----------------------------------------------------------------------

Diese Aufteilung ist ein Architekturvorschlag und muss anhand der
tatsächlichen Foundry- und PF2e-Implementierung überprüft werden.

## 17.1 Zentrale technische Leitplanke

Das PF2e-System bleibt die maßgebliche Instanz für:

-   Charakterdaten.
-   Regelberechnungen.
-   Klassenprogression.
-   Item- und Talentdaten.
-   Abgeleitete Werte.
-   Tatsächliche Charakterentwicklung.

Das Modul verwaltet:

-   Charakterplanungen.
-   Spielerentscheidungen.
-   GM-Freigaben.
-   Level-Up-Status.
-   Abhängigkeiten.
-   Benutzeroberfläche.
-   Änderungsverlauf.

Es sollen möglichst bestehende PF2e-APIs und stabile Schnittstellen
genutzt werden.

Insbesondere darf der Level-Up-Prozess nicht durch unkontrolliertes
direktes Ändern einzelner Actor-Felder oder durch manuelles Hinzufügen
von Items nachgebildet werden, wenn PF2e dafür eigene
Progressionsmechanismen bereitstellt.

# 18. Vorgeschlagene Entwicklungsphasen

## Phase 1: Fundament und MVP

Ziel: Ein funktionierender Level-Up-Prozess für einen begrenzten
Funktionsumfang.

Enthalten:

-   Foundry-Modul-Grundstruktur.
-   Responsive mobile Anwendung.
-   GM-Level-Up-Manager.
-   Charakterauswahl und Gruppenfreigabe.
-   Persistente Charakterpläne.
-   Trennung von tatsächlicher Stufe, Freigabe und Planung.
-   Spielerbenachrichtigung.
-   Bestätigung und Übernahme eines Level-ups.
-   Berechtigungen.
-   Validierung und Fehlerbehandlung.
-   Änderungsverlauf.

Für den MVP soll eine begrenzte Klasse oder ein klar abgegrenzter Satz
von Progressionsmechanismen verwendet werden.

## Phase 2: Regelwerk und Charakteroptionen

Enthalten:

-   Klassenabhängige Auswahlmöglichkeiten.
-   Talentslots.
-   Voraussetzungen.
-   Fertigkeitsverbesserungen.
-   Abstammung und Abstammungstalente.
-   Allgemeine und Klassen-Talente.
-   Automatische Klassenprogression.
-   Abhängigkeiten zwischen Entscheidungen.
-   Verständliche Begründungen für nicht verfügbare Optionen.

## Phase 3: Vollständige Charakterentwicklung

Enthalten:

-   Zauber und Zauberprogression.
-   Archetypen.
-   Variantenregeln.
-   Homebrew-Unterstützung.
-   Retraining.
-   Erweiterte Abhängigkeitsprüfung.
-   Regelwerks- und Versionsmanagement.

## Phase 4: Komfort und Erweiterungen

Enthalten:

-   Umfangreiche GM-Gruppenübersicht.
-   Erinnerungen.
-   Detaillierte Änderungsverläufe.
-   Erweiterte Vorschau.
-   Import und Export von Planungen.
-   Weitere Komfortfunktionen.

# 19. Anforderungen an die Konzeptions- und Entwicklungsarbeit

Die Entwicklung soll nicht mit einer sofortigen Implementierung
beginnen.

Zunächst soll ein belastbares Produkt- und Technikkonzept erstellt
werden.

Folgende Arbeitsschritte sind erforderlich:

## Schritt 1: Anforderungen konsolidieren

-   Alle Anforderungen strukturieren.
-   Funktionale und nichtfunktionale Anforderungen trennen.
-   Unklare Punkte und offene Entscheidungen identifizieren.
-   MVP klar abgrenzen.
-   Abhängigkeiten und Risiken herausarbeiten.

## Schritt 2: PF2e-System analysieren

Das offizielle PF2e-Systemrepository ist eine zentrale technische
Referenz:

https://github.com/foundryvtt/pf2e

Zu untersuchen sind insbesondere:

-   Actor-Datenstruktur.
-   Level-Up- und Progressionsmechanismen.
-   Klassenprogressionen.
-   Talente und Items.
-   Voraussetzungen und Eligibility Checks.
-   Rule Elements.
-   Zauberprogression.
-   Automatische Charakterveränderungen.
-   Verfügbare APIs und stabile Schnittstellen.
-   Foundry-Application-Architektur.

Es darf nicht angenommen werden, dass Rule Elements allein die gesamte
Auswahl- und Progressionslogik abbilden.

Die tatsächlichen Möglichkeiten müssen im Quellcode der konkret
unterstützten PF2e-Version nachgewiesen werden.

## Schritt 3: Technische Architektur entwickeln

-   Datenmodell definieren.
-   Schnittstellen zu PF2e festlegen.
-   Speicherstrategie definieren.
-   Berechtigungsmodell entwickeln.
-   Level-Up-Zustandsmaschine definieren.
-   Validierungs- und Synchronisationsprozess spezifizieren.
-   Fehler- und Wiederherstellungsstrategie festlegen.

## Schritt 4: UX-Konzept erstellen

-   Mobile-first Wireframes.
-   Spieler-Workflow.
-   GM-Workflow.
-   Talent- und Fähigkeitsauswahl.
-   Verfügbarkeits- und Fehlerdarstellung.
-   Vorschau und Bestätigung.

## Schritt 5: MVP planen

-   Funktionsumfang festlegen.
-   Technische Risiken bewerten.
-   Entwicklungsreihenfolge bestimmen.
-   Testfälle definieren.
-   Abnahmekriterien festlegen.

## Schritt 6: Implementierung

Erst nach Freigabe des Konzepts soll die eigentliche Entwicklung
beginnen.

# 20. Erwartete Ergebnisse der Konzeptionsphase

Die Konzeptionsphase soll folgende Artefakte liefern:

1.  **Product Requirements Document (PRD)** mit allen funktionalen und
    nichtfunktionalen Anforderungen.
2.  **Technische Machbarkeitsanalyse** der PF2e-Schnittstellen.
3.  **Architekturdokument** mit Komponenten, Datenflüssen und
    Zuständigkeiten.
4.  **Datenmodell** für Charakterpläne, Entscheidungen, Freigaben und
    Historie.
5.  **Regelmodell** für Voraussetzungen, Auswahlmöglichkeiten und
    automatische Progression.
6.  **UX-Konzept** mit mobilen Wireframes für Spieler und GM.
7.  **MVP-Spezifikation** mit klarer Abgrenzung.
8.  **Testkonzept** mit konkreten PF2e-Beispielcharakteren und
    Level-Up-Szenarien.
9.  **Risikoanalyse** mit technischen und fachlichen Risiken.
10. **Entwicklungsroadmap** mit sinnvollen Meilensteinen.

Alle technischen Aussagen über PF2e sollen nach Möglichkeit mit
konkreten Quellcode-Dateien, Funktionen oder Schnittstellen belegt
werden.

Annahmen und noch nicht verifizierte technische Möglichkeiten müssen
ausdrücklich gekennzeichnet werden.

# 21. Offene Entscheidungen

Die folgenden Punkte sollen während der Konzeptionsphase geklärt werden:

-   Welche Foundry-VTT-Versionen sollen unterstützt werden?
-   Welche PF2e-Versionen sollen unterstützt werden?
-   Soll das Modul ausschließlich für die aktuelle PF2e-Version
    entwickelt werden?
-   Soll der Planer zunächst alle offiziellen Klassen unterstützen oder
    mit einer Klasse starten?
-   Wie sollen Zauber und Archetypen priorisiert werden?
-   Wie weit soll Homebrew-Unterstützung gehen?
-   Wie sollen manuelle Änderungen am Actor während einer laufenden
    Planung behandelt werden?
-   Welche Entscheidungen darf der GM nachträglich überschreiben?
-   Wie sollen Level-ups rückgängig gemacht werden?
-   Sollen Charakterpläne exportierbar sein?
-   Soll das Modul langfristig auch außerhalb von Foundry als
    eigenständiger Charakterplaner nutzbar werden?

# 22. Definition of Done

Ein Level-Up gilt erst dann als erfolgreich abgeschlossen, wenn:

1.  Der GM die betreffende Stufe freigegeben hat.
2.  Der Spieler alle erforderlichen Entscheidungen getroffen oder
    bestätigt hat.
3.  Alle Entscheidungen gegen die geltenden PF2e-Regeln validiert
    wurden.
4.  Automatische Progression korrekt berücksichtigt wurde.
5.  Die Übernahme in den PF2e-Actor erfolgreich abgeschlossen wurde.
6.  Der resultierende Charakterzustand überprüft wurde.
7.  Der Vorgang als abgeschlossen dokumentiert wurde.
8.  Keine zukünftigen Planungen unbeabsichtigt auf den tatsächlichen
    Actor übertragen wurden.

------------------------------------------------------------------------

# Arbeitsauftrag an ChatGPT Enterprise

Übernimm die Rolle eines erfahrenen Softwarearchitekten,
Foundry-VTT-Modulentwicklers und PF2e-Systemexperten.

Nutze dieses Briefing als Ausgangspunkt für die Konzeption eines
produktionsfähigen Foundry-VTT-Moduls.

**Wichtig: Beginne nicht unmittelbar mit der Implementierung.**

Arbeite zunächst die folgenden Aufgaben ab:

1.  Analysiere die Anforderungen und identifiziere fehlende oder
    widersprüchliche Spezifikationen.
2.  Untersuche das aktuelle Foundry-PF2e-System und seine tatsächlichen
    Progressionsmechanismen.
3.  Prüfe, welche Funktionen und Schnittstellen bereits vorhanden sind
    und wiederverwendet werden können.
4.  Identifiziere technische Grenzen, Risiken und besonders komplexe
    Regelbereiche.
5.  Entwickle ein belastbares Daten- und Architekturmodell.
6.  Erstelle einen konkreten mobilen UX-Entwurf.
7.  Definiere ein realistisches MVP mit überprüfbaren Abnahmekriterien.
8.  Erstelle eine priorisierte Roadmap.

Arbeite quellcodebasiert und unterscheide konsequent zwischen:

-   Verifizierten technischen Möglichkeiten.
-   Plausiblen, aber noch nicht verifizierten Annahmen.
-   Eigenentwicklungen, die tatsächlich erforderlich sind.

Erfinde keine PF2e-APIs und unterstelle keine Fähigkeiten, die das
System nicht besitzt.

Wenn Informationen fehlen, stelle gezielte Rückfragen. Triff keine
weitreichenden Architekturentscheidungen auf Basis unbelegter Annahmen.

Das Ergebnis soll eine Grundlage sein, auf deren Basis die
Implementierung anschließend systematisch und wartbar erfolgen kann.

------------------------------------------------------------------------

# Ergänzende Vorbereitung: Was für die Konzeptionsphase bereitgestellt werden sollte

## 1. Versions- und Systeminformationen

  -----------------------------------------------------------------------
  Information                         Bereitzustellen
  ----------------------------------- -----------------------------------
  Foundry VTT                         Exakte Versionsnummer

  PF2e-System                         Exakte Versionsnummer

  Browser                             Relevant für mobile Nutzung

  Hosting                             Eigener Server, Forge, Molten oder
                                      anderer Anbieter

  Weitere Module                      Liste der installierten Module,
                                      insbesondere solche mit Charakter-
                                      oder Progressionsfunktionen
  -----------------------------------------------------------------------

Am besten Screenshots der Foundry-Systemverwaltung oder ein Export der
installierten Module.

## 2. Beispielcharaktere

Mindestens zwei bis drei Testcharaktere sind sinnvoll:

-   Einen Charakter mit relativ einfacher Progression.
-   Einen Charakter mit vielen Abhängigkeiten zwischen Talenten und
    Klassenmerkmalen.
-   Einen Zauberwirker mit komplexerer Zauberprogression.

Ideal wäre ein Charakter, der bereits Stufe 5--10 erreicht hat und bei
dem nachvollziehbar ist, welche Entscheidungen auf welchen Stufen
getroffen wurden.

Besonders hilfreich wäre ein Charakter, dessen Entwicklung bereits mit
Pathbuilder geplant wurde. So können die Ergebnisse verglichen werden.

## 3. Pathbuilder als Referenz

Screenshots oder Bildschirmaufnahmen der wichtigsten Funktionen sammeln:

-   Stufenübersicht.
-   Talent- und Fähigkeitsauswahl.
-   Darstellung von Voraussetzungen.
-   Klassenprogression.
-   Zauberauswahl.
-   Charakterübersicht.
-   Darstellung nicht verfügbarer Optionen.

Es geht nicht darum, Pathbuilder technisch zu kopieren, sondern seine
Nutzerführung und Verständlichkeit als Referenz zu verwenden.

## 4. Foundry- und PF2e-Quellcode

Das PF2e-Repository ist öffentlich verfügbar:

https://github.com/foundryvtt/pf2e

Für die technische Analyse sollte das Repository in der tatsächlich
verwendeten Version untersucht werden. Nicht ausschließlich den neuesten
Entwicklungsstand verwenden.

## 5. UX-Referenzen

Zusätzlich zu Pathbuilder sollten Screenshots des bestehenden
Foundry-PF2e-Charakterbogens bereitgestellt werden.

Die Oberfläche muss nicht wie ein klassischer Foundry-Charakterbogen
aussehen. Sie darf sich deutlich stärker an modernen mobilen Anwendungen
orientieren.

## 6. Vorbereitungscheckliste

-   [ ] Exakte Foundry- und PF2e-Version notieren.
-   [ ] Liste der installierten Module exportieren.
-   [ ] Einen einfachen PF2e-Testcharakter bereitstellen.
-   [ ] Einen komplexeren Charakter mit Archetyp oder Zaubern
    bereitstellen.
-   [ ] Pathbuilder-Screenshots der wichtigsten Funktionen sammeln.
-   [ ] PF2e-Repository und passende Version zugänglich machen.
-   [ ] Dieses Briefing als Markdown-Datei in das Enterprise-Projekt
    hochladen.

## Abschließende Empfehlung

Die Enterprise-Version sollte zunächst für eine gründliche technische
Bestandsaufnahme und Spezifikation eingesetzt werden, nicht für die
sofortige Erstellung des Moduls.

Der größte Risikofaktor ist nicht die Oberfläche, sondern die korrekte
Abbildung der PF2e-Progression. Wenn sauber herausgearbeitet wird,
welche Mechanismen PF2e bereits bereitstellt und wo eigene Logik
erforderlich ist, lässt sich später viel Entwicklungsaufwand sparen.

Ein sinnvoller erster Proof of Concept wäre:

1.  Ein Charakter wird vom GM für die nächste Stufe freigegeben.
2.  Der Spieler wählt eine Fähigkeit.
3.  Die Auswahl wird gegen die PF2e-Regeln validiert.
4.  Die Fähigkeit wird über den vorgesehenen PF2e-Mechanismus korrekt in
    den Actor übernommen.
5.  Der resultierende Charakterzustand wird überprüft.

Erst wenn dieser Ablauf zuverlässig funktioniert, sollte die
vollständige Regelabdeckung ausgebaut werden.
