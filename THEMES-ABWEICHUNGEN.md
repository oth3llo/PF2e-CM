# Themes: Abweichungen und offene Punkte (Stand 31.12.2026, Entwurf)

Vergleichsbasis: `Art-Direction-1.png` (Eisen & Glut) und `Art-Direction-2.png` (Pergament & Leder) aus dem Prototyp-Paket, gegen die Emulation im Chromium auf dem Testserver (iPhone 390 und 320 Breite, iPad quer und hoch).

## Übernommen wie im Prototyp

Materialflächen, Rahmen, Reliefsymbole, rote/grüne/blaue Aktionsflächen, Navigation als Relief, Schriften Cinzel, Alegreya, Source Sans 3 (lokal).

## Abweichungen zu den Referenzbildern

- Die Referenzbilder sind KI-Bilder mit freier Komposition. Die Oberfläche nähert sich Materialien, Rahmen und Typografie an, ist aber nicht pixelgleich (so auch die Übergabe des Prototyps).
- Schaltflächen und Reiter setzen im Prototyp `Gelasio, Georgia, serif`, TYPOGRAFIE.md nennt für Navigation Source Sans 3. Der Prototyp wurde unverändert übernommen, weil das Bild damit näher an der Referenz liegt. Zu entscheiden.
- Cinzel zeigt Kleinbuchstaben als Kapitälchen (Eigenschaft der Schrift), Referenz zeigt Versalien.
- Alle Hauptschaltflächen im Menü (`mp-primary`) sind rot, im Charakteraufbau neutral. Die Klasse unterscheidet keine Rollen (Gefahr, Bestätigung, Info), das müsste im Markup geschehen (Layoutänderung, nicht Teil dieses Auftrags).
- Zweizeilige Beschriftungen in den roten Schaltflächen wirken eng.
- Stufenleiste in der Entwicklung nutzt Rauten, das frühere V2-Mockup zeigte Kreise.
- Schmaler dunkler Streifen am rechten Rand des Heldenrahmens (Eisen).
- "Kompendium durchsuchen" ist nicht volle Breite (vermutlich schon vorher so).
- Menü zeigt die Version aus der module.json des Servers (Emulationsartefakt).

## Nicht prüfbar im Thread

Echtes Safari auf iPhone/iPad (Schriftdarstellung, `border-image` auf Retina, Rand-Ausblendung der Navigation), echtes Touch, Blitz im falschen Thema beim kalten Start, Foundry-eigene Fenster (Würfeldialog, Sicherung) bleiben im bisherigen Stil, GM-Ansicht.

## Rechte

Keine unabhängige Rechteprüfung des Bildmaterials (siehe `assets/themes/README.md`). Klärung vor öffentlicher Weitergabe durch Jules.

## Stand Art.4 (01.01.2027)

Von Jules freigegebener Prototyp, ersetzt alle früheren Stände. Rahmen, Füllmasken, Knopfrahmen und Portraitfassungen unverändert übernommen (`assets/themes/art/`, `styles/art-themes.css`, `styles/art-frame-fix.css`). Angepasst nur: Attributname `data-mp-theme` statt `data-pf2emp-art-theme`, Schriftfamilie `"Source Sans 3"` in Anführungszeichen (ungültig ohne), lokale Schriften (`styles/fonts.css`). Die früher selbst gebauten Korrekturen (SVG-Rahmen, Hintergrundclip, bereinigte Pergament-Knopfgrafiken) entfallen, weil Art.4 die Rahmen neu liefert. Die Anfrage an GPT nach neuen Rahmen erübrigt sich.
