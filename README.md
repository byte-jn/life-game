# life-game

A text-based hero story in the terminal with battles, weapons, enemies and locations. It is an auto-battler: you watch what the hero does.

Eine Heldengeschichte im Terminal mit Kämpfen, Waffen, Gegnern und Orten. Das Spiel ist ein Auto-Battler: Du schaust zu, was der Held tut.

## Run / Starten

Python 3.10 or newer (the code uses `match`).

```bash
cd python
python LifeGame.py
```

At the start the game asks for the language: `e` for English, `d` for Deutsch.

Zu Beginn fragt das Spiel nach der Sprache: `e` für Englisch, `d` für Deutsch.

The English game is in `python/`, the German one in `python/de/`.

## Content / Inhalte

New locations and enemies go into `enemy.json` and `locations.json` (English: `python/`, Deutsch: `python/de/`).

Umlauts are typed as replacement codes / Umlaute als Ersatzcodes:

```
(Ae) = Ä    (ae) = ä
(Oe) = Ö    (oe) = ö
(Ue) = Ü    (ue) = ü
(sz) = ß    (Sz) = ẞ
```

## Other versions / Weitere Versionen

| Branch | Content |
|---|---|
| `release/python` | this branch: Python, English and German |
| `release/java` | rewrite in Java 17 (time based battles, level ups, Demon King, JSON data, tests) |
| `release/rust` | port of the Java version to Rust |
| `release/python-windowmode` | older German variant in a window (pygame) |
| `feature/henry` | German variant with its own enemies, locations and weapons |
| tag `0.9.0` | first single-file version (June 2024), see the release "Life Game 0.9.0" |

## License

MIT, see [`LICENSE`](LICENSE).
