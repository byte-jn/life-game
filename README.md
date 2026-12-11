# life-game (Java)

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you watch what the hero does.

Time based battles with weapon wear and enchantments, level ups, weapon drops,
events and infos with effects, totems, respawns or permadeath, and the Demon
King as final boss. All content is JSON in
[`java/resources/data/`](java/resources/data/).

```bash
cd java
javac -cp "lib/*" -d out $(find src -name '*.java')
java -cp "out:lib/*" Main
```

Options: `--seed N`, `--delay MS` (default 300), `--difficulty N` (1-5),
`--name X`, `--max-turns N`, `--help`.

Rules, balance table, tests and the JSON data format (how to add mobs, weapons
and events): [`java/README.md`](java/README.md).

The Rust port of this version is on the branch `release/rust`.

## License

MIT, see [`LICENSE`](LICENSE).
