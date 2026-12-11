# life-game (JavaScript)

Port of the Java version in [`../java`](../java) to Node.js. Same rules, same
constants, same command line options, same texts. A seed replays the same game
in JavaScript, but gives other numbers than in Java, because the random number
generator is a different one (see [Differences to Java](#differences-to-java)).

## Requirements

- Node.js 20 or newer (no other dependencies, nothing to install)
- The JSON data in `../java/resources/data/` (shared with the Java version)

## Run

```bash
cd javascript
npm start                                    # asks for difficulty and name
node bin/life-game.js --difficulty 3 --seed 42 --delay 0
node bin/life-game.js --help
```

`npm start -- --seed 1 --delay 0` passes options through npm. `npm link` (or
`npm install -g .`) installs the command `life-game`.

Options:

| Option | Meaning |
|---|---|
| `--seed N` | random seed, the same seed replays the same game (64 bit, negative allowed) |
| `--delay MS` | pause after each turn in milliseconds (default 300) |
| `--difficulty N` | difficulty code 1-5, skips the question |
| `--name X` | hero name, skips the question |
| `--max-turns N` | end the game after N turns (default: no limit) |
| `--data DIR` | data folder (not in the Java version) |
| `--help` | show the help |

Without `--difficulty` and `--name` the game asks on the console. At the end
of the input (EOF) difficulty 3 is used, and the name of the difficulty or
"Hero". Errors (bad options, broken data, unknown difficulty) are printed as
`Error: ...` and end the program with exit code 1; the messages are the ones
of the Java version.

## Game data

The JavaScript version has no own copy of the data. It reads the JSON files of
the Java version, so a change in `java/resources/data/` applies to all
versions. The format is described in [`../java/README.md`](../java/README.md#data-format).

Without `--data` the folder is searched in this order:

1. `./resources/data`
2. `../java/resources/data` (start from `javascript/`)
3. next to the program: `<dir>/resources/data` or `<dir>/java/resources/data`
   for the folder of `src/` and every folder above it (so the game finds the
   data of the repository from any working directory)

The files are checked like in Java: unknown fields are errors (with file name
and line), `null` lists are empty lists, and all references, names and numbers
are checked when the game starts; all problems are reported at once.

## Architecture

```
package.json        "life-game", ES modules, no dependencies, bin entry
bin/
  life-game.js      command line entry point
  simulate.js       win rate simulation
src/
  rules.js          all game constants, Java-style rounding and number format
  rng.js            seeded random number generator (xoshiro128**)
  java-random.js    java.util.Random, to replay games of the Java version
  errors.js         DataError, UsageError
  model.js          Weapon, Enchantment, Item, Info, Event, EventEffect,
                    Location, Mob, Player; stacking helpers
  catalog.js        loading of the JSON files with a small schema, validation,
                    data folder search
  battle.js         time based battle
  effects.js        event effects, info and Safe Rest modifiers
  console.js        line input with readline, EOF as null
  game.js           game loop (Game, GameOptions, GameOutcome), status line,
                    summary
  output.js         output helpers (println, NULL_OUTPUT)
  cli.js            option parsing and main()
  index.js          public API
test/               unit and integration tests (node:test)
test-helpers/       shared test code and outputs of the Java version
```

Design notes:

- Plain ES modules with JSDoc types and `// @ts-check`; the code passes
  `tsc --checkJs --strict`, but TypeScript is not needed to run or test it.
- All randomness comes from one generator per game, created from `--seed`
  (without a seed from `crypto.randomBytes`). The random numbers are drawn in
  the same order as in the Java version.
- The game logic matches the Java version exactly: with `JavaRandom` (the
  generator of `java.util.Random`) a game prints the same text as the Java
  program with the same seed. 210 games (5 difficulties x 42 seeds) were
  compared byte by byte; `test/java-parity.test.js` keeps four of them.
- The game output goes to any object with `write(text)`, the questions to a
  `Console`; the tests use in-memory versions of both.

## Tests

```bash
npm test                      # node --test: unit and integration tests
```

117 tests: random generator, model (stacking, wear, level up, totem, respawn,
permadeath), JSON loading and validation (in-memory data and broken copies of
the shared data folder), battle, effects, console, game loop, command line
parsing, whole games with the shared data, the program itself, the balance
targets of the Java version and the comparison with games of the Java version.

## Simulation

```bash
npm run simulate                       # 200 games per difficulty, seeds 1-200
node bin/simulate.js 1001              # other first seed
node bin/simulate.js --java-random     # with java.util.Random: the Java table
```

Win rates (200 games, at most 200 turns, no delay):

| Difficulty | Java seeds 1-200 | Rust seeds 1-200 | JS seeds 1-200 | JS seeds 1001-1200 | JS seeds 5001-5200 |
|---|---|---|---|---|---|
| 1 Can I play, Daddy? | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 2 Don't hurt me | 98.0 % | 98.0 % | 100.0 % | 99.5 % | 96.5 % |
| 3 Do or die | 62.0 % | 70.0 % | 64.0 % | 66.5 % | 60.0 % |
| 4 Call me Terror | 13.5 % | 12.5 % | 10.5 % | 14.5 % | 15.5 % |
| 5 Mein Leben | 2.0 % | 0.5 % | 0.5 % | 1.0 % | 2.5 % |

The numbers differ per seed range because the random number generators
differ; they stay in the range of the Java version (Java seeds 1001-1200:
67.5 % / 16.5 % for difficulty 3 / 4). `node bin/simulate.js --java-random`
prints exactly the Java table (100.0 / 98.0 / 62.0 / 13.5 / 2.0 %).

## Differences to Java

- **Random numbers:** xoshiro128** seeded with SplitMix64 instead of
  `java.util.Random`, so the same seed gives another game than in Java (and
  in Rust). `JavaRandom` exists for the tests and `simulate.js --java-random`.
- **`--data DIR`** selects the data folder, and the folder is searched (see
  above); Java always reads `resources/data` relative to the working directory.
- **Stricter JSON types:** a string where a number is expected (`"health":
  "100"`) or a fraction for an integer field (`"health": 1.5`) is an error;
  Jackson in the Java version converts such values. The wording of JSON syntax
  errors comes from the JavaScript parser.
- **Line ends:** the output always uses `\n`; Java uses the line separator of
  the system for the summary.
- The help text shows `life-game` / `node bin/life-game.js` as the command.
