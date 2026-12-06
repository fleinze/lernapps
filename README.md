# Lernapps

Kleine Web-Apps zum Lernen, für Handys optimiert und ohne Backend: Es reichen statische Dateien, z. B. über nginx.

| App | Ordner | Worum es geht |
|-----|--------|---------------|
| **Silbentraining** | [`silbentraining/`](silbentraining/) | Lesenlernen mit Silben für Erstklässler. Silben vorlesen oder anhören und die richtige finden. Die Konsonanten und die Silbenlänge lassen sich einstellen. Die Audiodateien werden mit Piper erzeugt. Läuft als PWA auch offline. Nicht verwendet weil Screening der Silben aufwendig und Lernwörter sich als sinnvoller erwiesen hat. |
| **Lernwörter** | [`lernwoerter/`](lernwoerter/) | Lernwörter für Erstklässler üben: Ein Wort wird vorgelesen und das Kind findet es unter ähnlichen Wörtern, oder das Kind liest es selbst vor. Die Wortlisten stehen in `web/woerter.txt`. Gebaut nach dem Vorbild von Silbentraining, ebenfalls als PWA. |
| **Verliebte Zahlen** | [`verliebt/`](verliebt/) | Rechenspiel zu den „verliebten Zahlen“ (Zahlenpaare, die zusammen 10 ergeben), mit Zehnerfeld: `3 + ? = 10`. Eine einzelne HTML-Datei. |
| **Größer oder kleiner** | [`vergleichen/`](vergleichen/) | Zahlen vergleichen: Zwischen zwei Zahlen wird `<`, `=` oder `>` eingesetzt. Zahlenraum bis 10, bis 20 oder bis 100 einstellbar, bis 20 mit Punktebild. Gebaut nach dem Vorbild von Verliebte Zahlen, eine einzelne HTML-Datei. |
| **Wienquiz** | [`wienquiz/`](wienquiz/) | Quiz zu den 23 Wiener Gemeindebezirken: Ein Bezirk wird auf der Karte markiert und man nennt seinen Namen, entweder aus einer Auswahl oder durch Eintippen. Eine einzelne HTML-Datei. |

Die Startseite mit Links zu den Apps liegt in [`uebersicht/`](uebersicht/). Für eine neue App kopierst du in `uebersicht/index.html` einen `<a class="app">`-Block und passt ihn an.

Wie Silbentraining und Lernwörter eingerichtet werden (Audio, Schrift, nginx), steht jeweils in ihrer eigenen `README.md`.
