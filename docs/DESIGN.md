# Gestaltung und App-Charakter

**Stand:** 15. Dezember 2026, Entwurf
**Anforderung (Projektleitung):** Auf Handy und Tablet soll sich PF2e-CM wie eine eigenständige App anfühlen und so aussehen. Modern, passend zu PF2e, ohne generische KI-Optik.

## 1. Technische Bedingungen für den App-Eindruck

PF2e-CM läuft innerhalb der Foundry-Seite. Der App-Eindruck entsteht nur, wenn die Shell Foundry auf Mobilgeräten vollständig überdeckt.

| ID | Maßnahme | Sicherheit |
|---|---|---|
| APP-01 | Shell ohne Fensterrahmen (`window.frame: false`), füllt den Viewport (`100dvh`), Foundry-Oberfläche (Seitenleiste, Hotbar, Szenennavigation) per Body-Klasse ausgeblendet, solange die Shell offen ist | API vorhanden, Verhalten in v14 zu prüfen |
| APP-02 | Spielfeld (WebGL-Canvas) auf Mobilgeräten nicht rendern. Foundry bietet dafür eine Client-Einstellung zum Deaktivieren des Canvas; PF2e-CM empfiehlt sie beim ersten mobilen Start | Einstellung existiert, genauer Schlüssel in v14 zu prüfen |
| APP-03 | Sichere Bereiche (`env(safe-area-inset-*)`) für Notch und Gestenleiste | Standard-CSS |
| APP-04 | Zurück-Geste und Zurück-Taste schließen Detailansichten statt Foundry zu verlassen (History-API) | zu prüfen |
| APP-05 | Keine Hover-Abhängigkeit, Touch-Ziele mindestens 44 px, keine Doppeltipp-Zoom-Verzögerung (`touch-action: manipulation`) | Standard |
| APP-06 | Als Symbol auf dem Startbildschirm ohne Browserleiste starten | **offen.** Das braucht ein Web-App-Manifest, das Foundry beim Laden ausliefert. Ein Modul kann es nur nachträglich einfügen; ob Browser das akzeptieren, muss ein Test auf iOS und Android zeigen. Fallback: Lesezeichen auf dem Startbildschirm mit Browserleiste. |

## 2. Gestaltungsrichtung: Stat Block statt Dashboard

Vorbild ist die Seite eines PF2e-Regelbuchs, nicht ein SaaS-Dashboard. Dichte, gut lesbare Werte in klarer Hierarchie, Merkmale als dunkelrote Tags, feine Linien statt Karten mit Schatten.

### Material aus dem PF2e-System übernehmen

Das System lädt Schriften und Farben ohnehin (geprüft an PF2e 8.7.2, `static/fonts`, `src/styles/colors.css`). PF2e-CM nutzt sie über die vorhandenen CSS-Variablen, damit Updates des Systems übernommen werden.

| Element | Quelle im System | Verwendung |
|---|---|---|
| Eczar | `static/fonts/eczar-*` | Namen, Überschriften |
| Gelasio | `static/fonts/gelasio-*` | Beschreibungstexte von Talenten, Zaubern, Gegenständen |
| Roboto Condensed | `static/fonts/roboto-condensed-*` | Werte, Labels, Navigation |
| Aktionssymbole | `static/fonts/pathfinder-2e-actions.woff2` | ein, zwei, drei Aktionen, Reaktion, frei |
| Primärrot `#5e0000` | `--color-pf-primary` | Merkmal-Tags, aktive Navigation |
| Pergament `#f8f4f1` | `--bg` | Hintergrund hell |
| Gold `#e9d7a1` | `--color-pf-tertiary` | sparsame Akzente (Hervorhebung des Charakternamens, Stufe) |
| Blau `#171f69` | `--color-pf-secondary` | Links, Verweise |

Ein dunkles Farbschema wird aus denselben Tönen abgeleitet, nicht aus generischem Grau.

### Bewusst vermeiden

- Verläufe, Glas-Effekte, Neon, Violett als Akzentfarbe
- Karten mit weichen Schatten in Kachelrastern, große Zahlen-Kacheln ohne Kontext
- Emojis und beliebige Icon-Sets; Symbole nur aus Foundry (Font Awesome, bereits geladen) und den PF2e-Aktionssymbolen
- Einheitsschrift Inter oder System-UI für alles
- Animationen ohne Funktion; Bewegung nur für Übergänge zwischen Ansichten und Aufklappen, unter 200 ms, abschaltbar über `prefers-reduced-motion`
- Leere Füllsätze in der Oberfläche ("Willkommen bei deinem Abenteuer!")

### Aufbau

- Untere Navigationsleiste mit drei bis fünf Zielen (Daumenbereich), oben nur Charaktername und Kontext
- Tablet quer: Liste links, Detail rechts (zweispaltig), keine vergrößerte Handy-Ansicht
- Zustände (Frightened, Clumsy usw.) immer sichtbar im Kopf, mit Wert

## 3. Vorgehen

1. Klickbarer Prototyp des Charakterbogens als HTML mit Beispieldaten, auf dem eigenen Handy prüfbar, bevor Foundry-Code entsteht.
2. Nach Freigabe des Prototyps: Design-Variablen und Grundkomponenten in `styles/`, Shell auf APP-01 bis APP-05 umstellen.
3. APP-06 als eigener Test auf iOS Safari und Android Chrome.
