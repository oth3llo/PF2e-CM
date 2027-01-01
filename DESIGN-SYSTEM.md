# Design system "Adventurer's Codex"

Stand 22.12.2026. Palette seit 0.7.10 wieder die kühle Codex-Palette (Jules, 22.12.2026), darüber eine Materialschicht `codex.css`. Gilt für alle Oberflächen des Moduls. Verbindlich für neue Tabs (Pets, Zauber, Begleiter), damit sie nicht nachträglich umgebaut werden müssen.

## Material (Codex-Schicht)

- Material nur an Hüllenteilen (Kopf, Navigation, Kennwerte, Karten für Wählbares, Hauptbuttons), nie hinter Fließtext und nie hinter ganzen Listen.
- Rasterbuttons nur als `border-image` mit Kappen (`--codex-cap`) ohne Schleier; die Texturen in `assets/codex/button-*.webp` sind selbst abgedunkelt (Faktor 0,52, Slot-Button 0,8), sonst sinkt der Textkontrast auf 2,4:1. Ein Schleier dunkelt nur die Mitte ab und lässt hellere Kappen stehen. Nicht dehnen, ohne den Kontrast zu prüfen.
- Tab-Symbole kommen über `data-codex-section` an den Tab-Buttons (Schlüssel = interne Tab-Namen). Der Begleiter-Tab behält sein Linien-Symbol. Neue Tabs ohne Relief behalten das Linien-Symbol.
- Bilder von Dokumenten (`actor.img`, `item.img`) werden nicht gefiltert; nur die Fassung ist gestaltet.

## Themes (seit dem Theme-Paket, Entwurf)

Zwei Themes auf demselben Designsystem: `eisen` (Eisen & Glut, Standard) und `pergament` (Pergament & Leder). Das Thema steht als `data-mp-theme` am `<html>`, gewählt im Menü ("Darstellung"), gespeichert als Client-Einstellung `theme` (`src/theme.mjs`). Alle Werte stehen in `styles/art-themes.css` und `styles/art-frame-fix.css` (zuletzt geladen, nach `tablet.css` und `fonts.css`; die zweite Datei legt Rahmen und Füllung von Boxen, Heldenkopf und Knöpfen als getrennte Ebenen mit Masken), je Thema als Tokens (`--mp-*`, `--art-*`) in einem Block und danach gemeinsame Regeln für beide. Neue Komponenten verwenden weiter nur Tokens; Materialflächen und Rahmen kommen über `--art-*`. Schriften: `styles/fonts.css` (lokal, OFL). Bildmaterial: `assets/themes/`. Beide Themes müssen bei jeder UI-Änderung geprüft werden.

## Prinzipien

1. Ein Charakterbuch, kein Dashboard. Abschnitte sind linierte Seiten (Haarlinie oben, Titel), keine Kästen. Karten gibt es nur für Dinge, die man wählen kann (Talent, Zauber, Gegenstand) und für Slots.
2. Gold bedeutet Auswahl, Hauptaktion oder Rang. Nie Dekoration. Karmin bedeutet Gefahr oder Merkmal. Blau bedeutet nur Magie.
3. Zustand nie nur durch Farbe: erfüllt, nicht erfüllt, Warnung tragen immer Symbol und Wort (`.mp-plan-blocked`, `.mp-plan-review`, Picker-Zeilen). Voraussetzungen sind strikt ja/nein.
4. Höhe entsteht durch Flächenton (`--mp-surface-1..3`), nicht durch Schatten. Ein Schatten existiert, nur für Sheets.
5. Touch zuerst: Ziele mindestens 44px, Hauptaktionen 48px, nichts hängt an Hover, Auswahl in Bottom Sheets statt auf neuen Seiten, Safe Areas beachtet.
6. Bewegung nur funktional (Sheet erscheint, Hover-freie Rückmeldung), unter 200 ms, `prefers-reduced-motion` schaltet sie ab.
7. Deutsche Texte sind etwa 30 % länger als englische: Container wachsen mit dem Inhalt, nichts ist auf eine Breite zugeschnitten.

## Dateien

| Datei | Aufgabe |
|---|---|
| `styles/tokens.css` | Einzige Quelle für Farben, Schrift, Abstände, Form, Bewegung. Alte Namen (`--mp-panel`, `--mp-raised`, `--mp-border`) bleiben als Aliase. |
| `mobile.css`, `design-system.css`, `compact.css` | Bestandskomponenten. Enthalten keine Hex-Werte mehr, nur Tokens. |
| `codex.css` | Zuletzt geladen. Materialschicht: Leder (Kopf), geätzter Stahl (Navigation, Kennwerte, Karten), Reliefsymbole, 9-Slice-Hauptbuttons, Trennlinien unter Abschnittstiteln. Texturen und Verläufe sind Tokens (`--codex-*` in `tokens.css`), Grafiken in `assets/codex/` (18 Dateien, 144 KB). |
| `polish.css` | 0.13.8: Klarheitskorrekturen aus dem Design-Audit (Reiterverlauf, Planerfarben, Kompendiumzeile, Tragezustände, TP-Gruppen, Zauberkarte). Lädt nach `codex.css`, damit es dessen Reliefstile überstimmt, und vor `tablet.css`. |
| `theme-light.css` | Helles Design (Platzhalter bis zu den Mockups). Nur Token-Überschreibungen unter `html[data-mp-theme="light"]`, lädt direkt nach `tokens.css`. Dunkel ist der Standard in `tokens.css`. Umschalten: `src/theme.mjs`, Menü "Darstellung", Client-Einstellung `theme`. Offen: Bildmaterial (`assets/codex/`) hat nur dunkle Fassungen. |
| `tablet.css` | Wird ganz zuletzt geladen. Nur Layout fuer Tablets: ab 768 px zweispaltige Entwicklungsansicht, ab 1024 px im Querformat Seitenleiste statt oberer Leiste. Alles hinter `min-width`, Handy bleibt unberuehrt. |
| `rpg.css` | Wird zuletzt geladen. Typografie-Rollen, linierte Abschnitte, Buttons, Stufenleiste, Slots, Statuszeilen, Bottom Sheets. Neue Gestaltung gehört hierher, nicht in die älteren Dateien. |

Regel: kein Hex-Wert und keine Schriftfamilie außerhalb von `tokens.css`. Ausnahme `::backdrop` (Custom Properties greifen dort nicht).

## Tokens (Auszug, vollständig in `tokens.css`)

| Gruppe | Tokens |
|---|---|
| Fläche | `--mp-bg` #141719, `--mp-surface-1` #1b2021, `-2` #252c2e, `-3` #303739, `--mp-inset` #101415 |
| Text | `--mp-text` #e1d6bf, `--mp-text-2` #c9c0ad, `--mp-muted` #b0aa9c, `--mp-disabled` #6f6c63 |
| Akzent | `--mp-gold` #b79a64, `--mp-gold-bright` #e2c88b, `--mp-on-gold` #17130c (7,4:1 auf Gold), `--mp-crimson`, `--mp-magic` |
| Status | `--mp-ok`, `--mp-warn`, `--mp-err` (alle über 6:1 auf Flächen) |
| Linien | `--mp-line` (Trenner), `--mp-edge` (Rahmen mit Funktion) |
| Abstand | `--mp-space-1..6` = 4, 8, 12, 16, 24, 32 px |
| Form | `--mp-radius` 2px, `--mp-radius-sheet` 14px (nur Sheet oben), `--mp-hairline` 1px, `--mp-rule` 2px |
| Touch | `--mp-touch` 44px, `--mp-touch-main` 48px, `--mp-icon` 20px |
| Schrift | `--mp-font-display` (Eczar), `--mp-font-label` (Roboto Condensed), `--mp-font-text` (Gelasio), je mit lokalem Fallback |
| Skala | `--mp-fs-label` 12, `-meta` 14, `-text` 16, `-entry` 18, `-section` 22, `-name` 28 |
| Bewegung | `--mp-dur` 140ms, `--mp-ease` |

Breakpoints: 430 (große Handys), 768 (Tablet, Sheets werden zentrierte Dialoge), 1024. Als Konstante in `@media`, nicht als Variable.

Schrift: Eczar, Gelasio und Roboto Condensed liefert PF2e mit. Sind sie im Browser nicht registriert, greifen Palatino/Georgia und Arial Narrow/system-ui. Es wird nichts nachgeladen.

## Typografie-Rollen

| Rolle | Schrift | Größe |
|---|---|---|
| Charaktername, Abschnittstitel (`h2`), Eintragsname | Display | 28 / 22 / 18 |
| Werte, Labels, Navigation | Label (Condensed), Zahlen tabellarisch | 12 bis 16 |
| Beschreibungen, Lore | Text (Serif) | 16, Zeilenhöhe 1,5 |
| Meta (`small`, `.mp-muted`) | Label | 14 |

## Komponenten

| Komponente | Klassen | Verwendung |
|---|---|---|
| Abschnitt | `.mp-panel` + `h2` | Eine Themeneinheit. Nicht verschachteln. |
| Stufenleiste | `.mp-level-rail`, `.mp-level-node[data-state=reached\|current\|selected\|ahead][data-planned]` | Fortschritt über Stufen 1 bis 20. Auswahl = Gold gefüllt, aktuelle Stufe = Goldring, Plan = Punkt unter dem Knoten. Das alte Dropdown mit Pfeilen bleibt für Tastatur und Screenreader im DOM und wird bei Fokus sichtbar. |
| Slot | `.mp-plan-slot[data-state=empty\|filled]`, `.mp-slot-kind` | Leer = gestrichelte Aussparung mit Rahmen-Button, belegt = Bronzelinie links, Name in Display. |
| Button | Standard / `.mp-primary` / `.mp-danger` | Standard = Umriss. Primär = Gold gefüllt, höchstens eine Hauptaktion pro Ansicht. Leere Slots nutzen die Umriss-Variante von Primär. Destruktiv = Karmin, räumlich abgesetzt. |
| Statuszeile | `.mp-plan-blocked` (Kreuz), `.mp-plan-review` (Warnzeichen) | Symbol per CSS-Maske, Text immer vorhanden. |
| Auswahlzeile | `.mp-feat-option[data-eligibility=met\|blocked]` | Häkchen oder Kreuz vor dem Namen, Detailbereich mit Linie links (Gold bei erfüllt). |
| Bottom Sheet | `dialog.mp-picker` | Unter 768px am unteren Rand, bis 92dvh, oben 14px Radius, Safe Area unten. Ab 768px zentrierter Dialog. Kein Griff, weil es keine Wischgeste gibt. |
| Aufklappbereich | `details`/`summary` | Wie bisher, Fokus sichtbar. |

## Interaktionsregeln

- Auswahl öffnet ein Sheet, Bestätigung schließt es, die Scrollposition der Liste bleibt.
- Unerfüllte Voraussetzungen: Eintrag sichtbar, Grund im Detail, Auswahlbutton fehlt.
- Neue Zustände: erst Token wählen, dann Symbol und Wort, dann Farbe.
- Jede neue Komponente: Fokusrahmen (`:focus-visible` ist global), 44px Ziel, Sprachschlüssel in `lang/de.json` und `en.json`.

## Richtiges und falsches Beispiel

Richtig: Slot-Zeile `<article class="mp-plan-slot" data-state="empty">` mit `.mp-slot-kind` und einem Button `.mp-primary`.
Falsch: ein neues `div` mit eigenem Hintergrund und Hex-Wert, eigener Rahmenfarbe und eigener Schaltflächenform.

## Bekannte Abweichungen und offene Punkte

- Die Slot- und Tabellenüberschriften sind bewusst Versalien mit Sperrung (Kodex-Look). Tabs sind es nicht, wegen der Breite deutscher Wörter.
- Viele Tabs nutzen noch `.mp-primary` für "Waffe/Rüstung auswählen" und "Kompendium durchsuchen". Das sind Hinzufüge-Aktionen und sollten Umriss-Buttons werden (Folgepaket).
- Meta-Texte mit Mittelpunkt-Trennern ("Fertigkeitstalent · Stufe 4") kommen aus dem Code, nicht aus CSS.
- Untere Navigation mit "Mehr"-Sheet ist nicht umgesetzt (berührt `main.mjs` im Konflikt mit dem Pets-Tab).
- Echte Schriften, OLED-Kontrast und Safe Areas sind nur auf einem Gerät prüfbar.

## Würfeln-Button (0.7.11)

`.mp-roll` ist die einzige gefüllte Gold-Schaltfläche in Zeilenhöhe (44 px). Gold gefüllt = Hauptaktion der Zeile. Daneben stehende Nebenaktionen (Info) bleiben Outline, Abstand 8 px. Deaktivierte Buttons: gedämpfte Schrift (`--mp-muted`), gestrichelter Rand, keine Füllung, Deckkraft .8.

## Popups (0.11.3)

- Rückfragen laufen über `askConfirm()` in `src/confirm.mjs` (Promise<boolean>), nie über `window.confirm`. Pflicht: `title`, `confirmLabel`; `danger:true` färbt die Titellinie karmin. Fokus liegt auf Abbrechen. Handy = Blatt unten, ab 768 px zentriert. Test POP-1 verbietet `confirm/alert/prompt` im Code.
- Native PF2e-Wurfdialoge (`.mp-native-roll`) werden in `codex.css` nur unter `body.mp-open` umgestaltet; die Tokens gelten dafür auch auf `.mp-native-roll` und `.mp-native-window`.
