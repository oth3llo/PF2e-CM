# Schriften (lokal, ohne CDN)

| Schrift | Verwendung | Datei | Lizenz |
|---|---|---|---|
| Cinzel (Variable, wght 400 bis 900) | Überschriften Eisen & Glut | `cinzel-latin*.woff2` | SIL OFL 1.1, `OFL-Cinzel.txt` |
| Alegreya (Variable, wght 400 bis 900) | Überschriften Pergament & Leder | `alegreya-latin*.woff2` | SIL OFL 1.1, `OFL-Alegreya.txt` |
| Source Sans 3 (Variable, wght 200 bis 900) | Text, Navigation, Werte (beide Themes) | `source-sans-3-latin*.woff2` | SIL OFL 1.1, `OFL-Source-Sans-3.txt` |

Quelle: npm-Pakete `@fontsource-variable/cinzel` 6.0.1, `@fontsource-variable/alegreya` 6.0.2, `@fontsource-variable/source-sans-3` 6.0.2 (Fontsource, unveränderte WOFF2 der Google-Fonts-Ausgaben). Enthalten sind nur die Teilmengen Latin und Latin erweitert (deutsche Umlaute, ß, typografische Zeichen). Die Lizenztexte stammen unverändert aus den Paketen.

Eingebunden in `styles/fonts.css` mit `font-display:swap` und `unicode-range`. Fehlt eine Datei, greifen die Rückfallschriften (Eczar, Gelasio, Georgia, Roboto Condensed, Arial).
