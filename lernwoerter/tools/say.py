#!/usr/bin/env python3
"""Lautschrift direkt anhören – mit derselben Stimme und Nachbearbeitung wie generate_audio.py.

Aufruf (nach tools/setup.sh):
  tools/.venv/bin/python tools/say.py mˈɑː bˈɔ        # Lautschrift abspielen
  tools/.venv/bin/python tools/say.py -w Mama wo      # Lernwörter, wie generate_audio.py sie spricht
  tools/.venv/bin/python tools/say.py -t Mama Tor     # deutschen Text: zeigt die espeak-Lautschrift
  tools/.venv/bin/python tools/say.py                 # interaktiv

Interaktiv:  Lautschrift eingeben, "=Mama" für ein Lernwort, "?Mama" für deutschen Text, leer = Ende.
Die angezeigte Lautschrift lässt sich 1:1 in tools/overrides.txt übernehmen.
Abspielen über afplay (macOS) bzw. aplay/ffplay (Linux).
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import words  # noqa: E402
from generate_audio import FFMPEG_FILTER, phonemes  # noqa: E402

PLAYERS = [["afplay"], ["aplay", "-q"], ["ffplay", "-nodisp", "-autoexit", "-loglevel", "quiet"]]


def player() -> list[str]:
    for p in PLAYERS:
        if shutil.which(p[0]):
            return p
    sys.exit("Kein Audio-Player gefunden (afplay, aplay oder ffplay).")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("items", nargs="*")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("-w", "--word", action="store_true", help="Eingaben sind Lernwörter (inkl. overrides.txt)")
    mode.add_argument("-t", "--text", action="store_true", help="Eingaben sind deutscher Text")
    ap.add_argument("--voice", default=str(words.TOOLS / "voices" / "de_DE-thorsten-medium.onnx"))
    ap.add_argument("--length-scale", type=float, default=1.25, help="Sprechtempo (Standard 1.25)")
    ap.add_argument("--raw", action="store_true", help="ohne ffmpeg-Nachbearbeitung")
    args = ap.parse_args()

    from piper import PiperVoice, SynthesisConfig

    voice = PiperVoice.load(args.voice)
    cfg = SynthesisConfig(length_scale=args.length_scale, noise_scale=0.5, noise_w_scale=0.6)
    overrides = words.load_overrides()
    play_cmd = player()
    tmp = Path(tempfile.mkdtemp(prefix="say-"))

    def speak(entry: str, kind: str) -> None:
        if kind == "s":
            ipa = phonemes(voice, entry, overrides)
        elif kind == "t":
            ipa = " ".join("".join(p) for p in voice.phonemize(entry))
        else:
            ipa = entry
        unknown = sorted({c for c in ipa if c != " " and c not in voice.config.phoneme_id_map})
        if unknown:
            print(f"  unbekannte Zeichen für diese Stimme: {unknown}")
            return
        print(f"  {entry}  ->  {ipa}" if kind != "ipa" else f"  {ipa}")

        raw, out = tmp / "raw.wav", tmp / "out.wav"
        with wave.open(str(raw), "wb") as wf:
            voice.synthesize_wav(f"[[ {ipa} ]]", wf, syn_config=cfg)
        if not args.raw and shutil.which("ffmpeg"):
            subprocess.run(["ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-i", str(raw),
                            "-af", FFMPEG_FILTER, str(out)], stdin=subprocess.DEVNULL, check=True)
        else:
            out = raw
        subprocess.run([*play_cmd, str(out)], stdin=subprocess.DEVNULL)

    kind = "s" if args.word else "t" if args.text else "ipa"
    if args.items:
        for item in args.items:
            speak(item, kind)
        return

    print("Lautschrift eingeben (=Wort, ?Text, leer = Ende). Beispiel: mˈamɑː")
    while True:
        try:
            line = input("> ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if not line:
            break
        if line.startswith("="):
            speak(line[1:].strip(), "s")
        elif line.startswith("?"):
            speak(line[1:].strip(), "t")
        else:
            speak(line, "ipa")


if __name__ == "__main__":
    main()
