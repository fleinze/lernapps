# Lernwörter

Web-App zum Üben der Lernwörter für Erstklässler, gebaut nach dem Vorbild der Silbentraining-App.
Sie ist für Handys optimiert, braucht kein Backend und läuft nach dem ersten Aufruf auch offline (PWA).

- **Hören & Finden:** Ein Lernwort wird vorgelesen, das Kind tippt es unter 4 Wörtern an.
  Als falsche Wörter kommen bevorzugt ähnliche vor, also solche mit wenigen anderen Buchstaben,
  demselben Anfang oder ähnlicher Länge (Oma ↔ Omi, wo ↔ was ↔ wer).
  Es zählen nur Treffer beim ersten Versuch. Ein falsch gefundenes Wort kommt in der Runde nochmal.
- **Vorlesen:** Das Wort wird groß angezeigt, das Kind liest laut. 🔊 spielt es zur Kontrolle ab,
  ✔ heißt „gelesen“, ↻ bedeutet „nochmal“.
- **Einstellungen:** einzelne Wörter oder ganze Listen an- und abschalten, Rundendauer
  nach Zeit (1/2/3/5 Min.) oder nach Wörtern (10/20/30/alle).
  Die Einstellungen werden im Browser des Geräts gespeichert. Neue Wörter vom Server sind automatisch an.
- **Runde nach Wörtern:** Die Wörter kommen gemischt, jedes einmal, bevor sich eines wiederholt.
  Fehler und „Nochmal“ werden zusätzlich wiederholt und zählen nicht als neue Wörter.
  Die Runde endet, wenn alle Wörter und Wiederholungen erledigt sind.
  Der Balken oben zeigt den Fortschritt, am Ende steht die Zeit.
- Am Rundenende gibt es Sterne und einen Rekord pro Modus und Rundendauer.
  Bei Runden nach Wörtern zählt erst die Zahl der richtigen Wörter, bei Gleichstand die kürzere Zeit.

## Wörter ändern

Die Wörter stehen in **`web/woerter.txt`** auf dem Server, ein Wort pro Zeile:

```
# Kommentar
[Liste 1]
Mama
habe
…
[Liste 2]
Hund
```

- `[Name]` beginnt eine neue Liste, z. B. eine pro Woche.
- Groß- und Kleinschreibung werden so angezeigt, wie sie in der Datei stehen.
- Danach Audio erzeugen: `tools/.venv/bin/python tools/generate_audio.py`.
  Bis dahin spricht die Sprachausgabe des Geräts neue Wörter (klingt je nach Gerät schlechter).
- Die Geräte holen die Liste bei jedem Öffnen frisch vom Server. Offline nehmen sie die zuletzt geladene.

## Aufbau

```
web/              Alles, was nginx ausliefert (statisch)
  woerter.txt     DIE Wörterliste
  index.html, style.css, app.js
  sw.js, manifest.webmanifest, icons/, fonts/   (PWA, Schrift Andika)
  audio/          eine MP3 pro Wort + index.json (erzeugt)
  check.html      Prüfseite: alle Wörter durchhören, schlechte markieren
tools/
  words.py            liest woerter.txt (dieselben Regeln wie app.js)
  generate_audio.py   Audio mit Piper erzeugen
  say.py              Lautschrift/Wörter direkt anhören
  setup.sh            Einrichtung (venv, Piper, Stimme, Schrift)
  overrides.txt       eigene Lautschrift für einzelne Wörter
  LAUTSCHRIFT.md      Symboltabelle
nginx.conf.example
```

## Einrichtung auf dem Server (Linux x86_64)

```bash
sudo apt install python3-venv ffmpeg curl nginx
git clone … /var/www/lernwoerter          # oder per rsync/scp kopieren
cd /var/www/lernwoerter
./tools/setup.sh                          # ca. 100 MB: Piper + Stimme thorsten-medium
tools/.venv/bin/python tools/generate_audio.py
```

Danach `nginx.conf.example` anpassen, nach `/etc/nginx/sites-available/` kopieren und aktivieren.
Für die Offline-Funktion ist HTTPS nötig.

### Aussprache korrigieren

Piper liest die Wörter mit der Lautschrift, die espeak-ng für das Wort erzeugt.
Bei kurzen Wörtern fehlt manchmal die Betonung, oder ein Vokal ist zu lang bzw. zu kurz.

1. `https://…/check.html` öffnen und die Wörter durchhören. Unter jedem Wort steht seine Lautschrift.
   Ein langer Druck markiert ein Wort als schlecht.
2. In `tools/overrides.txt` eine eigene Lautschrift hinterlegen, z. B. `Mama mˈamɑː`.
   Der Betonungsstrich `ˈ` vor dem betonten Vokal klingt meist natürlicher.
   Die Symbole stehen in `tools/LAUTSCHRIFT.md`.
3. `tools/.venv/bin/python tools/generate_audio.py` erneut ausführen.
   Neu erzeugt werden nur Wörter, deren Lautschrift sich geändert hat.

```bash
tools/.venv/bin/python tools/say.py -t Mama         # Lautschrift von espeak anzeigen + abspielen
tools/.venv/bin/python tools/say.py -w Mama wo      # Lernwörter so, wie die App sie abspielt
tools/.venv/bin/python tools/say.py mˈamɑː          # eigene Lautschrift ausprobieren
```

### Weitere Optionen

```bash
# langsamer sprechen (Standard 1.25)
tools/.venv/bin/python tools/generate_audio.py --length-scale 1.4
# andere Stimme
VOICE=de_DE-thorsten-high ./tools/setup.sh
tools/.venv/bin/python tools/generate_audio.py --voice tools/voices/de_DE-thorsten-high.onnx
```

Wenn sich Stimme oder Tempo ändern, werden automatisch alle Dateien neu erzeugt.
Wörter, die aus `woerter.txt` gelöscht wurden, verlieren auch ihre Audiodatei.

## Updates

Nach Änderungen an `index.html`, `app.js` oder `style.css` in `web/sw.js` die `VERSION` erhöhen.
Installierte Apps laden die neue Version dann beim übernächsten Öffnen.

Für `woerter.txt` und neue Audiodateien ist kein Versions-Update nötig: `woerter.txt` und
`audio/index.json` kommen immer zuerst vom Server, und die App lädt `audio/<wort>.mp3?v=<hash>`.
Ändert sich ein Wort, ändert sich auch seine URL.

## Lokal testen

```bash
cd web && python3 -m http.server 8000
```
