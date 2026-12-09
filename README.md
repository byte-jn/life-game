# life-game

A text-based hero story in the terminal with battles, weapons, enemies and locations. It is an auto-battler: you watch what the hero does.

There are two versions:

| Folder | Status | Language |
|---|---|---|
| [`python/`](python/) | original version (2024), finished | Python 3 |
| [`java/`](java/) | rewrite (2026), in progress | Java 17+ |

## Python version

```bash
cd python
python LifeGame.py
```

New locations and enemies are added in `enemy.json` and `locations.json`.

Umlauts are typed as replacement codes (Python version only):

```
(Ae) = Ä    (ae) = ä
(Oe) = Ö    (oe) = ö
(Ue) = Ü    (ue) = ü
(sz) = ß    (Sz) = ẞ
```

## Java version

See [`java/README.md`](java/README.md) for build and run instructions.

## License

MIT, see [`LICENSE`](LICENSE).
