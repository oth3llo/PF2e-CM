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

## Rahmenränder (Befund Jules, 31.12.2026)

Ursache: (1) Der Hintergrund der Knöpfe lag unter der ganzen Kante und schien in den abgeschrägten Knopfecken als farbiges Quadrat durch. (2) Boxen hatten kaum Rand im Layout, die Rahmengrafik lag über dem Innenabstand, Felder und Inhalt überdeckten sie. (3) Der Schlagschatten der Knöpfe endete an der Knopfkante und ließ einen hellen Rahmen stehen (Pergament). (4) Die Pergament-Knopfgrafiken hatten einen hellen Außenrand (oben 3 px, links 2 px, rechts 1 px), der jetzt transparent ist.
Behoben in `styles/art-themes.css` (Rand 9 bzw. 11 px an Boxen, Hintergrund nur unter dem Innenbereich, 3-px-Kante an Knöpfen, `drop-shadow` statt `box-shadow`) und in den vier `pergament/*-button.png`. Auch die ChatGPT-Vorlagebilder zeigen die Quadrate hinter den Knopfecken, der Fehler stammt aus der Vorlage. Neue Grafiken sind nicht nötig. Rest: die Boxrahmen (`panel-frame.png`, `hero-frame.png`) haben eingebackene eckige Ecken, das fällt auf den glatten Flächen nicht auf.

### Rahmen als SVG (31.12.2026, nach Ablehnung der Rasterrahmen)

Die Raster-Rahmen (`panel-frame.png` 86 px, `hero-frame.png` 96 px) waren bei DPR 3 etwa 2-fach hochgerechnet, weich und an den Ecken eckig zusammengesetzt (Ober- und Seitenleiste stießen nicht an). Ersetzt durch `assets/themes/art/{eisen,pergament}/panel-frame.svg` und `hero-frame.svg`: konzentrische Linien als Rahmenband mit Eckknöpfen, scharf bei jeder Dichte, die Ecken sind nahtlos. Die Rahmen sind schlichter als die KI-Referenz (Abweichung, bewusst). Wer feinere Ornamente will, liefert Rahmen als SVG oder PNG mit mindestens 3-facher Pixeldichte (Rand 27 px bei 9 px CSS-Breite, Ecke 27 x 27 px) mit transparenter Mitte und Ecken. Die Knopfrahmen (44 px, werden verkleinert) sind weiter Raster und scharf.
