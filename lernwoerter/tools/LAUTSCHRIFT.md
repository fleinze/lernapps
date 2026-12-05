# Lautschrift für Piper (Deutsch)

Das sind die Symbole, die die Stimme `de_DE-thorsten-medium` versteht, so wie espeak-ng
sie ausgibt. Alle Beispiele sind mit `say.py -t` geprüft. Die Symbole aus der Spalte
**Symbol** lassen sich direkt kopieren.

Anhören: `tools/.venv/bin/python tools/say.py mˈɑː`
Eintragen: `tools/overrides.txt` → `Wort lautschrift`, z. B. `Mama mˈamɑː`
Was Piper aus einem Wort macht: `tools/.venv/bin/python tools/say.py -t Mama`

## Steuerzeichen

| Symbol | Laut | Beispiel |
|:------:|------|----------|
| `ˈ` | Betonung, steht direkt **vor dem Vokal** der betonten Silbe | `mˈɑː`, `ˈam` |
| `ː` | Länge, steht **nach** dem Vokal | `ɑː`, `oː` |

## Vokale

| Symbol | Laut | Beispiel |
|:------:|------|----------|
| `ɑː` | langes a | Mal `mˈɑːl`, ma `mˈɑː` |
| `a` | kurzes a | Mann `mˈan`, mam `mˈam` |
| `eː` | langes e | See `zˈeː` |
| `ɛ` | kurzes e / ä | Bett `bˈɛt` |
| `ɛː` | langes ä | Bär `bˈɛːɾ` |
| `ə` | schwaches e (Endung) | Hase `hˈɑːzə` |
| `ɜ` | -er am Wortende | Mutter `mˈʊtɜ` |
| `iː` | langes i | Igel `ˈiːɡəl` |
| `ɪ` | kurzes i | Kind `kˈɪnt` |
| `oː` | langes o | Ofen `ˈoːfən`, Tor `tˈoːɾ` |
| `ɔ` | kurzes o | Sonne `zˈɔnə` |
| `uː` | langes u | Kuh `kˈuː` |
| `ʊ` | kurzes u | Hund `hˈʊnt` |
| `øː` | langes ö | Öl `ˈøːl` |
| `œ` | kurzes ö | Löffel `lˈœfəl` |
| `yː` | langes ü | Übel `ˈyːbəl` |
| `ʏ` | kurzes ü | Hütte `hˈʏtə` |
| `aʊ` | au | Haus `hˈaʊs` |
| `aɪ` | ei / ai | Ei `ˈaɪ` |
| `ɔø` | eu / äu | Eule `ˈɔølə` |

## Konsonanten

| Symbol | Laut | Beispiel |
|:------:|------|----------|
| `b` | b | Ball `bˈal` |
| `d` | d | Ding `dˈɪŋ` |
| `f` | f, v | Fisch `fˈɪʃ`, Vogel `fˈoːɡəl` |
| `ɡ` | g (Achtung: eigenes Zeichen, nicht g) | Gabel `ɡˈɑːbəl` |
| `h` | h | Hand `hˈant` |
| `j` | j | Jo `jˈoː` |
| `k` | k, auslautendes g | Kuh `kˈuː`, Tag `tˈɑːk` |
| `l` | l | Lob `lˈoːp` |
| `m` | m | Mal `mˈɑːl` |
| `n` | n | Nase `nˈɑːzə` |
| `ŋ` | ng | Ding `dˈɪŋ` |
| `p` | p, auslautendes b | Pass `pˈas`, Lob `lˈoːp` |
| `pf` | pf | Topf `tˈɔpf` |
| `r` | r am Silbenanfang | Rose `rˈoːzə` |
| `ɾ` | r am Silbenende | Tor `tˈoːɾ`, Kirche `kˈɪɾçə` |
| `s` | stimmloses s, ß | Pass `pˈas` |
| `z` | stimmhaftes s (Anlaut) | Sonne `zˈɔnə` |
| `ʃ` | sch, s vor t/p | Fisch `fˈɪʃ`, Stein `ʃtˈaɪn` |
| `ʒ` | g in Lehnwörtern | Garage `ɡarˈɑʒə` |
| `t` | t, auslautendes d | Rad `rˈɑːt` |
| `ts` | z | Zahn `tsˈɑːn` |
| `tʃ` | tsch | Tschüss `tʃˈʏs` |
| `dʒ` | dsch | Dschungel `dʒˈʊŋəl` |
| `v` | w | Wal `vˈɑːl` |
| `ç` | ich-Laut (nach e, i, ä, ö, ü, l, n, r) | ich `ɪç`, Milch `mˈɪlç` |
| `x` | ach-Laut (nach a, o, u, au) | Dach `dˈax`, hoch `hˈoːx` |
| `kv` | qu | Quelle `kvˈɛlə` |
| `ks` | x, chs | Xaver `ksˈɑːvɜ` |

## Stolperfallen

- **`ɡ` statt `g`**: Das Lautschrift-g (U+0261) sieht fast gleich aus wie das normale g.
  Am besten von hier kopieren.
- **`ç` (ich-Laut)** besteht aus zwei Zeichen, nämlich `c` und einer Cedille (U+0327).
  Ein fertiges `ç` von der Tastatur kennt die Stimme zwar, ist aber nicht darauf trainiert
  und klingt daher schlechter.
- **Langes a ist `ɑː`**, nicht `aː`. Kurzes a ist `a`.
- **Kurze Vokale** (`ɪ ɛ ɔ ʊ œ ʏ`) haben eigene Zeichen und kein `ː`.
- **r** am Silbenanfang ist `r`, am Silbenende `ɾ`. Für ein weiches, vokalisiertes r wie
  in „Mutter“ eignen sich `ɐ` oder `ɜ`.
- **b, d, g am Wortende** werden hart gesprochen, also `p t k` (Lob `lˈoːp`).
- **Ohne `ˈ`** klingt ein Wort oft flach oder abgehackt. espeak lässt den Strich bei
  kurzen Wörtern (habe, kann, ich) manchmal weg – dann in `overrides.txt` ergänzen.
- Unbekannte Zeichen meldet `say.py`, statt etwas Falsches abzuspielen.
