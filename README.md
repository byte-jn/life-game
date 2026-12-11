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

## How this was made

The original Java version was written by Jannis Lauer. Most of the current
Java code was added with AI (Claude by Anthropic): the bug fixes, the rules
class, the time based battle, level ups, the Demon King, events and effects,
the command line options, the end summary, the JUnit tests, the simulation, the
CI workflow and the documentation.

## License

MIT, see [`LICENSE`](LICENSE).
