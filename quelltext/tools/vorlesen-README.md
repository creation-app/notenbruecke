# Vorlesen: Aufnahmen erzeugen

Das Spiel liest Geschichte und Aufgaben mit fertigen Aufnahmen vor (keine Browserstimme mehr).
Jede Aufnahme liegt als `static/vorlesen/<schlüssel>.mp3`; der Schlüssel ist eine Prüfsumme des Bildschirmtextes (`clipKey` in `src/speak.js`).

1. `node tools/vorlesetexte.mjs` schreibt `tools/vorlesetexte.json` (alle vorlesbaren Texte, Feld `speak` = was gesprochen wird) und zeigt, welche Aufnahmen fehlen oder übrig sind.
2. Fehlende Aufnahmen erzeugen (Michis Mac, `~/notenbruecke-hoerproben`):
   - Stimme „Maskottchen“: Kartoffel-Orpheus 3B german **synthetic**, Sprecherin **Emma**, Gefühl **fröhlich**, Temperatur 0,6.
   - Nachbearbeitung: +2 Halbtöne mit Formant-Erhalt (rubberband), dezent mehr Präsenz und Höhen, leichte Kompression.
   - Ausgabe: MP3, mono, 24 kHz, 40 kbit/s, Lautheit einheitlich (ca. −18 LUFS), Stille am Anfang/Ende kürzen.
   - Jede Aufnahme per Spracherkennung gegen `speak` prüfen; Fehlversuche neu erzeugen.
3. Übrige Aufnahmen (Text gibt es nicht mehr) löschen, `node build.mjs`, `node test/e2e-vorlesen.mjs`.

Texte ohne Aufnahme bekommen einfach keinen Vorlese-Knopf.
Lizenz: Llama 3.2 Community License (Hinweis „Built with Llama“ steht unter Info und Datenschutz), SNAC MIT.
