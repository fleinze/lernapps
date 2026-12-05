#!/usr/bin/env python3
"""Erzeugt für jede Silbe eine MP3-Datei mit Piper (offline).

Aufruf (nach tools/setup.sh):
  tools/.venv/bin/python tools/generate_audio.py               # nur Neue/Geänderte
  tools/.venv/bin/python tools/generate_audio.py --force       # alles neu
  tools/.venv/bin/python tools/generate_audio.py --only ma,mam # einzelne Silben

Ergebnis:  web/audio/<silbe>.mp3  und  web/audio/index.json
Bereits erzeugte Dateien werden übersprungen, solange Lautschrift, Stimme
und Sprechtempo gleich geblieben sind.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
import time
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import syllables  # noqa: E402

TOOLS = syllables.TOOLS
WEB = syllables.WEB

# Stille am Anfang/Ende entfernen, kurz auffüllen, Lautstärke angleichen, MP3 mono
FFMPEG_FILTER = (
    "silenceremove=start_periods=1:start_threshold=-45dB,"
    "areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
    "adelay=60,apad=pad_dur=0.12,"
    "dynaudnorm=f=75:g=3:p=0.9"
)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--voice", default=str(TOOLS / "voices" / "de_DE-thorsten-medium.onnx"))
    ap.add_argument("--out", default=str(WEB / "audio"))
    ap.add_argument("--length-scale", type=float, default=1.25,
                    help="Sprechtempo: >1 langsamer (Standard 1.25)")
    ap.add_argument("--force", action="store_true", help="alle Dateien neu erzeugen")
    ap.add_argument("--only", default="", help="kommagetrennte Silbenliste")
    ap.add_argument("--jobs", type=int, default=4, help="parallele ffmpeg-Prozesse")
    args = ap.parse_args()

    from piper import PiperVoice, SynthesisConfig

    # Silbenliste (inkl. Sperrliste/Overrides) aktualisieren
    syllables.main()
    items = syllables.build()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    index_path = out / "index.json"
    old = json.loads(index_path.read_text("utf-8")) if index_path.exists() else {}
    voice_name = Path(args.voice).stem
    settings_key = f"{voice_name}|{args.length_scale}"
    old_files = old.get("files", {}) if old.get("settings") == settings_key else {}

    only = {s.strip() for s in args.only.split(",") if s.strip()}
    todo = [i for i in items
            if (not only or i["s"] in only)
            and (args.force or only or old_files.get(i["s"]) != i["ipa"]
                 or not (out / f"{i['s']}.mp3").exists())]

    print(f"Stimme {voice_name}, Tempo {args.length_scale}: {len(todo)} von {len(items)} Silben zu erzeugen")

    voice = PiperVoice.load(args.voice)
    cfg = SynthesisConfig(length_scale=args.length_scale, noise_scale=0.5, noise_w_scale=0.6)
    unknown = {c for i in todo for c in i["ipa"] if c not in voice.config.phoneme_id_map}
    if unknown:
        sys.exit(f"Unbekannte Lautzeichen für diese Stimme: {sorted(unknown)}")

    tmp = Path(tempfile.mkdtemp(prefix="silben-"))
    errors: list[str] = []

    def encode(s: str, wav: Path) -> None:
        r = subprocess.run(
            ["ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-i", str(wav), "-af", FFMPEG_FILTER,
             "-ac", "1", "-ar", "22050", "-b:a", "48k", str(out / f"{s}.mp3")],
            stdin=subprocess.DEVNULL, capture_output=True, text=True)
        wav.unlink(missing_ok=True)
        if r.returncode:
            errors.append(f"{s}: {r.stderr.strip()}")

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        for n, item in enumerate(todo, 1):
            wav = tmp / f"{item['s']}.wav"
            with wave.open(str(wav), "wb") as wf:
                voice.synthesize_wav(f"[[ {item['ipa']} ]]", wf, syn_config=cfg)
            pool.submit(encode, item["s"], wav)
            if n % 100 == 0:
                print(f"  {n}/{len(todo)} ({time.time() - t0:.0f}s)")

    # Index schreiben: nur Silben, deren Datei existiert
    files = {i["s"]: i["ipa"] for i in items if (out / f"{i['s']}.mp3").exists()}
    if not only:
        valid = {f"{i['s']}.mp3" for i in items}
        for f in out.glob("*.mp3"):
            if f.name not in valid:          # z. B. neu gesperrte Silben
                f.unlink()
                files.pop(f.stem, None)
    # Inhalts-Hash je Datei: die App lädt audio/<silbe>.mp3?v=<hash>, damit geänderte
    # Silben nie aus einem alten Cache (Browser, Service Worker) kommen
    hashes = {s: hashlib.md5((out / f"{s}.mp3").read_bytes()).hexdigest()[:10] for s in files}
    index_path.write_text(json.dumps(
        {"settings": settings_key, "files": files, "hash": hashes}, ensure_ascii=False, indent=0), "utf-8")

    for e in errors:
        print("FEHLER", e)
    print(f"Fertig in {time.time() - t0:.0f}s: {len(files)} Audiodateien in {out}")


if __name__ == "__main__":
    main()
