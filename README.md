# life-game (JavaScript)

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you watch what the hero does.

This branch holds the JavaScript (Node.js) port in [`javascript/`](javascript/)
and the Java version it was ported from in [`java/`](java/). Both use the same
rules, constants, command line options and game data in
[`java/resources/data/`](java/resources/data/).

## JavaScript version

```bash
cd javascript
npm start
node bin/life-game.js --difficulty 3 --seed 42
```

Requires Node.js 20 or newer, no dependencies. Options: `--seed N`,
`--delay MS` (default 300), `--difficulty N` (1-5), `--name X`,
`--max-turns N`, `--data DIR`, `--help`. Without `--data` the data folder is
searched in `./resources/data`, `../java/resources/data` and next to the
program. Tests: `npm test`; win rates: `npm run simulate`. Details:
[`javascript/README.md`](javascript/README.md).

## Java version

The Java version is the reference: time based battles with weapon wear and
enchantments, level ups, weapon drops, events and infos with effects, totems,
respawns or permadeath, and the Demon King as final boss.

```bash
cd java
javac -cp "lib/*" -d out $(find src -name '*.java')
java -cp "out:lib/*" Main
```

Options: `--seed N`, `--delay MS` (default 300), `--difficulty N` (1-5),
`--name X`, `--max-turns N`, `--help`. Details: [`java/README.md`](java/README.md).

The Rust port of the Java version is on the branch `release/rust`.

## License

MIT, see [`LICENSE`](LICENSE).
