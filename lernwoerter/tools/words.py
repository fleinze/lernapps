#!/usr/bin/env python3
"""Liest die Lernwörter aus web/woerter.txt.

Format (dieselben Regeln wie in web/app.js):
  - ein Wort pro Zeile, Leerzeichen und "|" am Rand werden entfernt
  - "# ..." ist ein Kommentar
  - "[Name]" beginnt eine neue Liste

Aufruf:  python3 tools/words.py      -> zeigt die erkannten Listen
"""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / "tools"
WEB = ROOT / "web"
WORDS_FILE = WEB / "woerter.txt"


def parse(text: str) -> list[dict]:
    """Liefert [{"name": "Liste 1", "words": [...]}, ...]; doppelte Wörter nur einmal."""
    groups: list[dict] = []
    seen: set[str] = set()
    current = None
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip().strip("|").strip()
        if not line:
            continue
        if line.startswith("[") and line.endswith("]"):
            current = {"name": line[1:-1].strip() or "Liste", "words": []}
            groups.append(current)
            continue
        if line in seen:
            continue
        if current is None:
            current = {"name": "Wörter", "words": []}
            groups.append(current)
        seen.add(line)
        current["words"].append(line)
    return [g for g in groups if g["words"]]


def load() -> list[dict]:
    return parse(WORDS_FILE.read_text(encoding="utf-8"))


def all_words() -> list[str]:
    return [w for g in load() for w in g["words"]]


def read_list(path: Path) -> list[str]:
    if not path.exists():
        return []
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if line:
            out.append(line)
    return out


def load_overrides() -> dict[str, str]:
    """tools/overrides.txt: Zeilen 'Wort lautschrift', z. B. 'Mama mˈama'."""
    result = {}
    for line in read_list(TOOLS / "overrides.txt"):
        parts = line.split()
        if len(parts) == 2:
            result[parts[0]] = parts[1]
    return result


if __name__ == "__main__":
    for g in load():
        print(f"[{g['name']}] {len(g['words'])} Wörter: {', '.join(g['words'])}")
