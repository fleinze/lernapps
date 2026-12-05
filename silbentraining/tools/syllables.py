#!/usr/bin/env python3
"""Erzeugt alle Silben samt Lautschrift (espeak-ng-IPA, wie Piper sie erwartet).

Die Symbole folgen exakt der Ausgabe von espeak-ng (z. B. langes a = ɑː),
weil das Piper-Modell mit genau diesen Symbolen trainiert wurde.

Silbenformen:
  KV  = Konsonant + Vokal (langer Vokal):          ma  [mˈɑː]
  KVK = Konsonant + Vokal + Konsonant (kurz):       mam [mˈam]
"sch" und "ch" zählen als ein Laut.

Aufruf:  python3 tools/syllables.py          -> schreibt web/syllables.json
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / "tools"
WEB = ROOT / "web"

VOWELS = ["a", "e", "i", "o", "u"]
LONG = {"a": "ɑː", "e": "eː", "i": "iː", "o": "oː", "u": "uː"}
SHORT = {"a": "a", "e": "ɛ", "i": "ɪ", "o": "ɔ", "u": "ʊ"}

# espeak-ng schreibt ç zerlegt (c + Cedille); das Piper-Modell ist darauf trainiert
CEDILLA_C = "c\u0327"
STRESS = "ˈ"   # espeak setzt den Betonungsstrich vor den Vokal

# Reihenfolge = Anzeige in den Einstellungen
CONSONANTS = ["b", "ch", "d", "f", "g", "h", "j", "k", "l", "m",
              "n", "p", "r", "s", "sch", "t", "w", "z"]

# Silbenanfang
ONSET = {
    "b": "b", "ch": CEDILLA_C, "d": "d", "f": "f", "g": "ɡ", "h": "h", "j": "j",
    "k": "k", "l": "l", "m": "m", "n": "n", "p": "p", "r": "r",
    "s": "z",          # s am Anfang stimmhaft: sa [zaː]
    "sch": "ʃ", "t": "t", "w": "v", "z": "ts",
}

# Silbenende (h, j, w kommen am Ende nicht vor)
CODA = {
    "b": "p", "d": "t", "g": "k",   # Auslautverhärtung: lob [lɔp]
    "f": "f", "k": "k", "l": "l", "m": "m", "n": "n", "p": "p",
    "r": "ɾ",                         # wie espeak: Tor [toːɾ]
    "s": "s", "sch": "ʃ", "t": "t", "z": "ts",
    "ch": None,                       # abhängig vom Vokal, siehe unten
}


def coda_ipa(cons: str, vowel: str) -> str:
    if cons == "ch":
        return CEDILLA_C if vowel in ("e", "i") else "x"   # mich / mach
    return CODA[cons]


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
    """tools/overrides.txt: Zeilen 'silbe lautschrift', z. B. 'cha xaː'."""
    result = {}
    for line in read_list(TOOLS / "overrides.txt"):
        parts = line.split()
        if len(parts) == 2:
            result[parts[0]] = parts[1]
    return result


def build() -> list[dict]:
    blocked = set(read_list(TOOLS / "blocklist.txt"))
    overrides = load_overrides()
    items = []
    for on in CONSONANTS:
        for v in VOWELS:
            candidates = [("", ONSET[on] + STRESS + LONG[v])]
            for co in CONSONANTS:
                if co in CODA:
                    candidates.append((co, ONSET[on] + STRESS + SHORT[v] + coda_ipa(co, v)))
            for co, ipa in candidates:
                s = on + v + co
                if s in blocked:
                    continue
                items.append({
                    "s": s, "on": on, "v": v, "co": co,
                    "ipa": overrides.get(s, ipa),
                })
    return items


def main() -> None:
    items = build()
    data = {
        "vowels": VOWELS,
        "consonants": CONSONANTS,
        "codas": [c for c in CONSONANTS if c in CODA],
        "syllables": items,
    }
    WEB.mkdir(exist_ok=True)
    out = WEB / "syllables.json"
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    kv = sum(1 for i in items if not i["co"])
    print(f"{out}: {len(items)} Silben ({kv} KV, {len(items) - kv} KVK)")


if __name__ == "__main__":
    main()
