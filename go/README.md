# life-game (Go)

Port of the Java version in [`../java`](../java). Same rules, same constants,
same command line options, same texts of the status line and the summary. A
seed replays the same game in Go, but gives other numbers than in Java (see
[Differences to Java](#differences-to-java)).

Only the standard library is used, there are no third party modules.

## Requirements

- Go 1.22 or newer
- The JSON data in `../java/resources/data/` (shared with the Java version)

## Build and run

```bash
cd go
go build ./cmd/life-game                  # creates ./life-game (life-game.exe on Windows)
./life-game                               # asks for difficulty and name
./life-game --difficulty 3 --seed 42 --delay 0
go run ./cmd/life-game --help
```

A reproducible game without questions and pauses:

```bash
go run ./cmd/life-game --seed 1 --difficulty 3 --name Test --delay 0 --max-turns 200
```

## Command line options

| Option | Meaning |
|---|---|
| `--seed N` | Random seed. The same seed (with the same options and data) replays the same game. |
| `--delay MS` | Pause after each turn in milliseconds. Default `300`, `0` for no pause. |
| `--difficulty N` | Difficulty code 1-5. Without it you are asked. |
| `--name X` | Hero name. Without it the difficulty's name is used or you are asked. |
| `--max-turns N` | End the game after N turns. Default: no limit. |
| `--data DIR` | Data folder (Go and Rust only). |
| `--help` | Show the options. |

Without `--difficulty` and `--name` the game asks on the console. At the end
of the input (EOF) difficulty 3 is used, and the name of the difficulty or
"Hero". Invalid options and broken data files are printed as `Error: ...`
and end the program with exit code 1; the messages are the ones of the Java
version (e.g. `--delay must be at least 0`, `Unknown option --fast`).

## Game data

The Go version has no own copy of the data. It reads the JSON files of the
Java version, so a change in `java/resources/data/` applies to all versions.
The rules, the balance table and the data format (how to add mobs, weapons
and events) are described in [`../java/README.md`](../java/README.md).

Without `--data` the folder is searched in this order (like the Rust port):

1. `./resources/data`
2. `../java/resources/data` (start from `go/`)
3. next to the binary: `<dir>/resources/data` or `<dir>/java/resources/data`
   for the folder of the binary and every folder above it

The files are parsed as strictly as in Java: unknown fields are errors (also
fields with the wrong upper/lower case), with the file name and, for syntax
errors, line and column. `null` lists are empty lists, a file that only holds
`null` is an error. Then the whole catalog is checked and all problems
(unknown references, duplicates, bad numbers, missing `Hand`, boss or
difficulty 3, ...) are reported at once.

### Embedded data (optional)

With the build tag `embedded` the JSON files are compiled into the binary, so
it also runs without the data folder. `go:embed` can only read files below
the package, so the data is copied first:

```bash
go generate ./internal/catalog            # copies ../java/resources/data to internal/catalog/embedded_data/
go build -tags embedded ./cmd/life-game
```

The copy is ignored by git; run `go generate` again after changing the data.
A data folder that is found (or given with `--data`) still wins over the
embedded data.

## Structure

```
go.mod                  module life-game, standard library only
cmd/
  life-game/            command line options, exit codes
  simulate/             win rate simulation
internal/
  rules/                all game constants, Java style rounding
  model/                Weapon, Enchantment, Item, Info, Event, Location,
                        Mob, Player; generic stacking (AddOrStack, FindByName)
  catalog/              loading of the JSON files, strict parsing,
                        validation, data folder search, embedded data
  battle/               time based battle
  effects/              event effects, info and Safe Rest modifiers
  console/              line input, EOF safe
  game/                 game loop (Game, Options, Outcome), status line,
                        summary
  testutil/             finds the shared data folder for the tests
  tools/copydata/       copy step for the embedded data (go generate)
```

Design notes:

- All randomness comes from one `math/rand/v2` PCG generator per game,
  seeded with `--seed` and passed to the battle and the effects. The random
  numbers are drawn in the same order as in the Java version.
- The catalog resolves all names (weapons, enchantments, items, infos,
  events) once; the game works on copies of the templates.
- The game writes to an `io.Writer`; the program uses a buffered stdout
  that is flushed after each turn and before each question.

## Tests and simulation

```bash
go vet ./...
gofmt -l .
go test ./...                             # unit tests + integration tests
go test -short ./...                      # without the balance simulation
go generate ./internal/catalog && go test -tags embedded ./...
go run ./cmd/simulate                     # 200 games per difficulty, seeds 1-200
go run ./cmd/simulate 1001                # other first seed
```

The tests cover the same areas as the Java and Rust tests: loading and
validating all JSON files (also broken copies and invalid snippets), battle,
weapon wear and breaking, totem/respawn/permadeath, level up, info effects,
console input and EOF, command line parsing, reproducibility with a fixed
seed, whole games with the shared data and the balance targets of
`java/test/Simulation.java`. CI runs them on Linux and Windows
(`.github/workflows/go.yml`).

Win rates (200 games per difficulty, at most 200 turns, `--delay 0`):

| Difficulty | Java seeds 1-200 | Rust seeds 1-200 | Go seeds 1-200 | Go seeds 1001- | Go seeds 5001- |
|---|---|---|---|---|---|
| 1 Can I play, Daddy? | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 2 Don't hurt me | 98.0 % | 98.0 % | 99.0 % | 99.0 % | 98.5 % |
| 3 Do or die | 62.0 % | 70.0 % | 67.0 % | 69.0 % | 65.5 % |
| 4 Call me Terror | 13.5 % | 12.5 % | 12.5 % | 14.5 % | 14.5 % |
| 5 Mein Leben | 2.0 % | 0.5 % | 1.0 % | 1.5 % | 1.5 % |

Average turns and deaths per game are also close to Java (seeds 1-200,
difficulty 3: Java 58 turns / 3.8 deaths, Go 58 turns / 3.5 deaths).

## Differences to Java

- **Random numbers:** Go uses PCG from `math/rand/v2`, Java uses
  `java.util.Random`. The same seed therefore plays a different (but again
  reproducible) game than in Java or Rust; the win rates stay in the same
  range (table above).
- `--data DIR` chooses the data folder, and the data is also found when the
  program is not started from the data's parent folder.
- The battle time in "... after 12.5 s of battle" always uses a dot; Java
  uses the decimal separator of the system locale.
- Line endings are always `\n` (Java uses the system line separator).
- JSON numbers must fit the field: a fraction like `"health": 1.5` is an
  error in Go, Jackson cuts it to `1`.
