#!/usr/bin/env python3
"""Erzeugt für jedes Lernwort aus web/woerter.txt eine MP3-Datei mit Piper (offline).

Aufruf (nach tools/setup.sh):
  tools/.venv/bin/python tools/generate_audio.py                 # nur Neue/Geänderte
  tools/.venv/bin/python tools/generate_audio.py --force         # alles neu
  tools/.venv/bin/python tools/generate_audio.py --only Mama,wo  # einzelne Wörter

Ergebnis:  web/audio/<wort>.mp3  und  web/audio/index.json
Bereits erzeugte Dateien werden übersprungen, solange Lautschrift, Stimme
und Sprechtempo gleich geblieben sind. Die Lautschrift kommt von espeak-ng
(über Piper) oder aus tools/overrides.txt.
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
import words  # noqa: E402

TOOLS = words.TOOLS
WEB = words.WEB

# Stille am Anfang/Ende entfernen, kurz auffüllen, Lautstärke angleichen, MP3 mono
FFMPEG_FILTER = (
    "silenceremove=start_periods=1:start_threshold=-45dB,"
    "areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
    "adelay=60,apad=pad_dur=0.12,"
    "dynaudnorm=f=75:g=3:p=0.9"
)


def phonemes(voice, word: str, overrides: dict[str, str]) -> str:
    if word in overrides:
        return overrides[word]
    return " ".join("".join(p) for p in voice.phonemize(word))


def check_names(items: list[str]) -> None:
    """Dateinamen müssen gültig und auch ohne Groß-/Kleinschreibung eindeutig sein (macOS)."""
    seen: dict[str, str] = {}
    for w in items:
        if "/" in w or "\\" in w or w.startswith("."):
            sys.exit(f"Ungültiges Wort für einen Dateinamen: {w!r}")
        k = w.casefold()
        if k in seen:
            sys.exit(f"'{seen[k]}' und '{w}' unterscheiden sich nur in der Groß-/Kleinschreibung.")
        seen[k] = w


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--voice", default=str(TOOLS / "voices" / "de_DE-thorsten-medium.onnx"))
    ap.add_argument("--out", default=str(WEB / "audio"))
    ap.add_argument("--length-scale", type=float, default=1.25,
                    help="Sprechtempo: >1 langsamer (Standard 1.25)")
    ap.add_argument("--force", action="store_true", help="alle Dateien neu erzeugen")
    ap.add_argument("--only", default="", help="kommagetrennte Wortliste")
    ap.add_argument("--jobs", type=int, default=4, help="parallele ffmpeg-Prozesse")
    args = ap.parse_args()

    from piper import PiperVoice, SynthesisConfig

    all_words = words.all_words()
    check_names(all_words)
    overrides = words.load_overrides()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    index_path = out / "index.json"
    old = json.loads(index_path.read_text("utf-8")) if index_path.exists() else {}
    voice_name = Path(args.voice).stem
    settings_key = f"{voice_name}|{args.length_scale}"
    old_files = old.get("files", {}) if old.get("settings") == settings_key else {}

    voice = PiperVoice.load(args.voice)
    cfg = SynthesisConfig(length_scale=args.length_scale, noise_scale=0.5, noise_w_scale=0.6)
    ipa = {w: phonemes(voice, w, overrides) for w in all_words}

    only = {s.strip() for s in args.only.split(",") if s.strip()}
    todo = [w for w in all_words
            if (not only or w in only)
            and (args.force or only or old_files.get(w) != ipa[w]
                 or not (out / f"{w}.mp3").exists())]

    print(f"Stimme {voice_name}, Tempo {args.length_scale}: {len(todo)} von {len(all_words)} Wörtern zu erzeugen")

    unknown = {c for w in todo for c in ipa[w] if c != " " and c not in voice.config.phoneme_id_map}
    if unknown:
        sys.exit(f"Unbekannte Lautzeichen für diese Stimme: {sorted(unknown)}")

    tmp = Path(tempfile.mkdtemp(prefix="woerter-"))
    errors: list[str] = []

    def encode(w: str, wav: Path) -> None:
        r = subprocess.run(
            ["ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-i", str(wav), "-af", FFMPEG_FILTER,
             "-ac", "1", "-ar", "22050", "-b:a", "48k", str(out / f"{w}.mp3")],
            stdin=subprocess.DEVNULL, capture_output=True, text=True)
        wav.unlink(missing_ok=True)
        if r.returncode:
            errors.append(f"{w}: {r.stderr.strip()}")

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        for n, w in enumerate(todo, 1):
            print(f"  {w:<14} [{ipa[w]}]")
            wav = tmp / f"{n}.wav"
            with wave.open(str(wav), "wb") as wf:
                voice.synthesize_wav(f"[[ {ipa[w]} ]]", wf, syn_config=cfg)
            pool.submit(encode, w, wav)

    # Index schreiben: nur Wörter, deren Datei existiert; gelöschte Wörter entfernen
    files = {w: ipa[w] for w in all_words if (out / f"{w}.mp3").exists()}
    valid = {f"{w}.mp3" for w in all_words}
    for f in out.glob("*.mp3"):
        if f.name not in valid:
            f.unlink()
    # Inhalts-Hash je Datei: die App lädt audio/<wort>.mp3?v=<hash>, damit geänderte
    # Wörter nie aus einem alten Cache (Browser, Service Worker) kommen
    hashes = {w: hashlib.md5((out / f"{w}.mp3").read_bytes()).hexdigest()[:10] for w in files}
    index_path.write_text(json.dumps(
        {"settings": settings_key, "files": files, "hash": hashes}, ensure_ascii=False, indent=0), "utf-8")

    for e in errors:
        print("FEHLER", e)
    print(f"Fertig in {time.time() - t0:.0f}s: {len(files)} Audiodateien in {out}")


if __name__ == "__main__":
    main()
