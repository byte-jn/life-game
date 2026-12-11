# life-game

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you watch what the hero does. Time based
battles with weapon wear and enchantments, level ups, weapon drops, events and
infos with effects, totems, respawns or permadeath, and the Demon King as
final boss.

The game is written in JavaScript for Node.js and lives in
[`javascript/`](javascript/).

## Run

Requires Node.js 20 or newer, no dependencies.

```bash
cd javascript
npm start
node bin/life-game.js --difficulty 3 --seed 42
```

## Options

| Option | Meaning |
|---|---|
| `--seed N` | random seed, the same seed replays the same game |
| `--delay MS` | pause after each turn in milliseconds (default 300) |
| `--difficulty N` | difficulty code 1-5, skips the question |
| `--name X` | hero name, skips the question |
| `--max-turns N` | end the game after N turns (default: no limit) |
| `--data DIR` | data folder |
| `--help` | show the help |

## Game data

All content (weapons, enchantments, items, infos, events, locations, mobs and
difficulties) is loaded from JSON files in
[`javascript/resources/data/`](javascript/resources/data/). Without `--data`
the folder is searched in `./resources/data`, next to the program and in
`./javascript/resources/data`. The format and how to add content are
described in [`javascript/README.md`](javascript/README.md#data-format).

## Tests and simulation

```bash
cd javascript
npm test               # unit and integration tests
npm run simulate       # win rates of 200 games per difficulty
```

CI runs the tests, a smoke run and the simulation on Linux and Windows with
Node.js 20 and 22 (`.github/workflows/javascript.yml`). Rules, balance,
architecture and details: [`javascript/README.md`](javascript/README.md).

## How this was made

The JavaScript version was ported from the Java version of the game by Jannis
Lauer. The JavaScript code was written entirely with AI (Claude by Anthropic):
code, tests, simulation, CI workflow and documentation. It was checked with
automated tests and the win rate simulation, not reviewed line by line by a
person.

## License

MIT, see [`LICENSE`](LICENSE).
