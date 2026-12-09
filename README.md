# life-game

A text-based hero story in the terminal with battles, weapons, enemies and locations. It is an auto-battler: you watch what the hero does.

There are two versions:

| Folder | Status | Language |
|---|---|---|
| [`python/`](python/) | original version (2024), finished | Python 3 |
| [`java/`](java/) | rewrite (2026), finished | Java 17+ |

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

The Java version is the reference: time based battles with weapon wear and
enchantments, level ups, weapon drops, events and infos with effects, totems,
respawns or permadeath, and the Demon King as final boss. All content is JSON
in [`java/resources/data/`](java/resources/data/).

```bash
cd java
javac -cp "lib/*" -d out $(find src -name '*.java')
java -cp "out:lib/*" Main
```

Options: `--seed N`, `--delay MS` (default 300), `--difficulty N` (1-5),
`--name X`, `--max-turns N`, `--help`.

Rules, balance table, tests and the JSON data format (how to add mobs, weapons
and events): [`java/README.md`](java/README.md).

## License

MIT, see [`LICENSE`](LICENSE).
