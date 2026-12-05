#!/usr/bin/env bash
# Einmalige Einrichtung für die Audio-Erzeugung (Linux x86_64 oder macOS).
# Voraussetzungen: python3 (>= 3.9) mit venv, ffmpeg, curl
#   Debian/Ubuntu: sudo apt install python3-venv ffmpeg curl
set -euo pipefail

cd "$(dirname "$0")"
VOICE="${VOICE:-de_DE-thorsten-medium}"

command -v ffmpeg >/dev/null || { echo "ffmpeg fehlt (sudo apt install ffmpeg)"; exit 1; }

if [ ! -d .venv ]; then
  python3 -m venv .venv
fi
source .venv/bin/activate
.venv/bin/pip install --upgrade pip >/dev/null
.venv/bin/pip install "piper-tts>=1.3,<2"

mkdir -p voices
if [ ! -f "voices/$VOICE.onnx" ]; then
  .venv/bin/python -m piper.download_voices --data-dir voices "$VOICE"
fi

# Schulschrift Andika (SIL Open Font License) lokal ablegen -> kein Google-Fonts-Abruf
FONTS=../web/fonts
mkdir -p "$FONTS"
for w in 400 700; do
  f="$FONTS/andika-$w.woff2"
  [ -f "$f" ] || curl -fsSL -o "$f" \
    "https://cdn.jsdelivr.net/fontsource/fonts/andika@5.2.5/latin-$w-normal.woff2"
done

echo "Fertig. Audio erzeugen mit:"
echo "  tools/.venv/bin/python tools/generate_audio.py"
