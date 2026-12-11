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

## Other Python versions / Weitere Python-Versionen

| Branch / Tag | Content / Inhalt |
|---|---|
| `release/python` | this branch: English and German / dieser Branch: Englisch und Deutsch |
| `feature/henry` | German variant with its own enemies, locations and weapons / deutsche Variante mit eigenen Gegnern, Orten und Waffen |
| `release/python-windowmode` | German variant in a window (pygame) / deutsche Variante im Fenster (pygame) |
| tag `0.9.0` | first single-file version (June 2024) / erste Version in einer Datei (Juni 2024) |

## How this was made / Entstehung

The game was written by Jannis Lauer. AI (Claude by Anthropic) made only small changes:
the language prompt at the start (`choose_language` in `python/LifeGame.py`), the fix
for the input mode in `python/fight.py`, this README and the repository structure.

Das Spiel hat Jannis Lauer geschrieben. Mit KI (Claude von Anthropic) entstanden nur
kleine Änderungen: die Sprachabfrage beim Start (`choose_language` in
`python/LifeGame.py`), die Korrektur des Eingabemodus in `python/fight.py`, diese
README und die Ordnerstruktur.

## License

MIT, see [`LICENSE`](LICENSE).
