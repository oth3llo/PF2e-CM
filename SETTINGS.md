# Moduleinstellungen (Stand nach 0.12.0)

Foundry zeigt die Einstellungen in Registrierungsreihenfolge und kennt keine Überschriften. Gruppiert wird deshalb über ein Namenspräfix ("Schreiben · ...", "Regeln · ...", "Variante · ...", "Gerät · ..."). Die Schlüssel sind gespeichert und dürfen nie umbenannt werden; `tests/settings-layout.test.mjs` hält sie fest.

Welteinstellungen sieht und ändert in Foundry nur der GM. Darum steht in den Hinweisen kein "Nur der GM kann das ändern" mehr.

## Sichtbar in den Foundry-Moduleinstellungen

| Schlüssel | Gruppe | Scope | Standard | Wirkung |
|---|---|---|---|---|
| `writeLevelUp` | Schreiben | Welt | an | Stufenaufstieg auf den Bogen schreiben |
| `writeBuild` | Schreiben | Welt | an | geplante Fertigkeitsränge und freie Steigerungen übernehmen |
| `writeXp` | Schreiben | Welt | an | Spieler tragen EP ein, GM gibt Stufe frei |
| `writeCharacterBuild` | Schreiben | Welt | an | Klassen-/Abstammungswechsel (Neuanlage ist davon unabhängig) |
| `playerCreateCharacters` | Schreiben | Welt | an | setzt das Foundry-Recht "Actors erstellen" für die Spielerrollen (gilt in ganz Foundry); beim Ausschalten wird nur zurückgenommen, was das Modul gesetzt hat. Ohne das Recht läuft die Neuanlage über eine Anfrage an den GM |
| `createPermissionGrant` | (versteckt) | Welt | leer | Rollen, die das Modul selbst ergänzt hat |
| `writeCompanion` | Schreiben | Welt | an | Eidolon-Stufe, Vertrauter |
| `enforcePrerequisites` | Regeln | Welt | an | Talent-Voraussetzungen sperren Talente |
| `dedicationRule` | Regeln | Welt | an | Zwei-Talente-Regel für Weihe-Talente |
| `ancestryFilter` | Regeln | Welt | an | Abstammungstalente nach Abstammung filtern |
| `ancestryParagon` | Variante | Welt | aus | Abstammungs-Paragon |
| `dualClass` | Variante | Welt | aus | Dual Class |
| `accessUncommon` | (ausgeblendet) | Welt | aus | ohne Wirkung; Seltenheit sperrt weder Talente noch Zauber, sie wird nur markiert |
| `accessSlugs` | (ausgeblendet) | Welt | leer | ohne Wirkung, nur registriert, damit Werte erhalten bleiben |
| `mobileCleanup` | Gerät | Client | an | Handy-Ansicht ohne Foundry-Oberfläche und Karte |

Menüs (Reihenfolge): Änderungen seit dem letzten Login (GM), Zielstufen (GM), Charakter-Sicherung, Mobile Ansicht öffnen (Test).

## Unsichtbar (`config:false`)

- `setupDone`: Einrichtung abgeschlossen (Welt, Standard aus). Solange aus, ruhen alle Schreibwege des Moduls auf Bögen (`src/setup-gate.mjs`), Menü "Einrichtungsassistent" (erstes Menü).
- `sourceFilter`: Materialauswahl (Welt, Objekt `{active, allowed[], unknown}`, Standard inaktiv = Spieler sehen alles). Gesetzt im Einrichtungsassistenten, Schritt "Quellenbücher". Filter: `src/source-filter.mjs`, angewandt in `searchIndex`, `getChoice` (geplante Einträge ausgenommen), Zauberliste im Kampf-Tab, Begleiter-/Vertrautenlisten. GM sieht immer alles.
- `theme`: Darstellung `eisen` oder `pergament` (Client, Standard `eisen`), gewählt im Modulmenü unter "Menü". Spiegel im localStorage-Schlüssel `pf2emp-theme`, damit das Thema vor dem Foundry-Start gilt.
- `levelTarget`: Zielstufen (Welt). Hat zusätzlich ein gleichnamiges Menü, das ist in Foundry getrennt registriert und unproblematisch.
- `gmSeen`: zuletzt vom GM gesehener Stand (Welt).

## Auffälligkeiten ohne Wertverlust

- `src/leveler-utils-pf2e-api.mjs`: `isDualClassEnabled` (liest die nie registrierte Einstellung `enableDualClassSupport`) und `isAncestralParagonEnabled` (liest eine Einstellung des nicht installierten pf2e-leveler) werden nirgends aufgerufen. Tote Reste des Leveler-Ports, nicht entfernt.
- Die Sprachauswahl ändert die Foundry-Kerneinstellung `core.language`, keine Moduleinstellung.
- Spieler sehen keine Welteinstellungen. Ihr Gegenstück sind die Schreibschalter, die ihnen Funktionen im Modul freischalten oder sperren.
