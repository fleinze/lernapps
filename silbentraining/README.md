# Silbentraining

Web-App zum Lesenlernen mit Silben für Erstklässler. Sie ist für Handys optimiert,
braucht kein Backend und läuft nach dem ersten Aufruf auch offline (PWA).

- **Vorlesen:** Die Silbe wird groß angezeigt, das Kind liest laut. 🔊 spielt die Silbe zur Kontrolle ab,
  ✔ heißt „gelesen“, ↻ bedeutet „nochmal“. Mit ↻ markierte Silben kommen später in der Runde wieder.
- **Hören & Finden:** Die Silbe wird abgespielt, das Kind tippt die richtige von 3 Karten an.
  Es zählen nur Treffer beim ersten Versuch.
- **Einstellungen:** gelernte Konsonanten (inkl. sch, ch), Silbenlänge (ma bzw. ma + mam),
  Rundendauer (1/2/3/5 Min.) und großer Anfangsbuchstabe.
  Die Einstellungen werden im Browser des Geräts gespeichert.
- Am Rundenende gibt es Sterne und einen Rekord pro Modus und Rundendauer.

## Aufbau

```
web/              Alles, was nginx ausliefert (statisch)
  index.html, style.css, app.js
  sw.js, manifest.webmanifest, icons/, fonts/   (PWA, Schrift Andika)
  syllables.json  Silbenliste (erzeugt)
  audio/          eine MP3 pro Silbe + index.json (erzeugt)
  check.html      Prüfseite: alle Silben durchhören, schlechte markieren
tools/
  syllables.py        Silbenregeln + Lautschrift
  generate_audio.py   Audio mit Piper erzeugen
  setup.sh            Einrichtung (venv, Piper, Stimme, Schrift)
  blocklist.txt       Silben, die nicht vorkommen sollen
  overrides.txt       eigene Lautschrift für einzelne Silben
nginx.conf.example
```

## Silbenregeln

| Form | Beispiel | Aussprache |
|------|----------|------------|
| Konsonant + Vokal | ma, schu | langer Vokal [mˈɑː] |
| Konsonant + Vokal + Konsonant | mam, lob, mich | kurzer Vokal [mˈam], [lˈɔp], [mˈɪç] |

- „s“ am Anfang wird stimmhaft gesprochen (sa = [z]), „w“ wie [v] und „z“ wie [ts].
- b, d und g am Ende werden hart gesprochen (lob = [lɔp]).
- „ch“ am Ende richtet sich nach dem Vokal davor: nach a, o, u wie in „ach“, nach e, i wie in „ich“.
  Am Anfang wird „ch“ immer wie in „ich“ gesprochen.
- h, j und w kommen am Silbenende nicht vor.
- Bei „ma + mam“ wählt die App beide Formen etwa gleich oft.

## Einrichtung auf dem Server (Linux x86_64)

```bash
sudo apt install python3-venv ffmpeg curl nginx
git clone … /var/www/silbentraining      # oder per rsync/scp kopieren
cd /var/www/silbentraining
./tools/setup.sh                          # ca. 100 MB: Piper + Stimme thorsten-medium
tools/.venv/bin/python tools/generate_audio.py
```

Die Erzeugung aller ca. 1.400 Silben dauert etwa 1–3 Minuten.
Danach `nginx.conf.example` anpassen, nach `/etc/nginx/sites-available/` kopieren und aktivieren.
Für die Offline-Funktion ist HTTPS nötig.

### Aussprache korrigieren

1. `https://…/check.html` öffnen und die Silben durchhören.
   Ein langer Druck auf eine Silbe markiert sie als schlecht.
2. Jetzt gibt es zwei Möglichkeiten:
   - Die Silbe in `tools/blocklist.txt` eintragen. Dann kommt sie nicht mehr vor.
   - Oder in `tools/overrides.txt` eine eigene Lautschrift hinterlegen, z. B. `cha xˈɑː`.
     Die Symbole müssen denen von espeak-ng entsprechen.
3. `tools/.venv/bin/python tools/generate_audio.py` erneut ausführen.
   Neu erzeugt werden nur Silben, deren Lautschrift sich geändert hat.

### Weitere Optionen

```bash
# langsamer sprechen (Standard 1.25)
tools/.venv/bin/python tools/generate_audio.py --length-scale 1.4
# andere Stimme
VOICE=de_DE-thorsten-high ./tools/setup.sh
tools/.venv/bin/python tools/generate_audio.py --voice tools/voices/de_DE-thorsten-high.onnx
```

Wenn sich Stimme oder Tempo ändern, werden automatisch alle Dateien neu erzeugt.

## Updates

Nach Änderungen an `index.html`, `app.js` oder `style.css` in `web/sw.js` die `VERSION` erhöhen.
Installierte Apps laden die neue Version dann beim übernächsten Öffnen.
Audiodateien werden beim Abspielen im Hintergrund automatisch aktualisiert.

## Lokal testen

```bash
cd web && python3 -m http.server 8000
```
