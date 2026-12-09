# life-game (Rust)

Port of the Java version in [`../java`](../java). Same rules, same constants,
same command line options, same texts of the status line and the summary. A
seed replays the same game in Rust, but gives other numbers than in Java.

## Requirements

- Rust 1.80 or newer (`rustup`, `cargo`)
- The JSON data in `../java/resources/data/` (shared with the Java version)

## Build and run

```bash
cd rust
cargo build --release
cargo run --release                       # asks for difficulty and name
cargo run --release -- --difficulty 3 --seed 42 --delay 0
./target/release/life-game --help
```

Options:

| Option | Meaning |
|---|---|
| `--seed N` | random seed, the same seed replays the same game |
| `--delay MS` | pause after each turn in milliseconds (default 300) |
| `--difficulty N` | difficulty code 1-5, skips the question |
| `--name X` | hero name, skips the question |
| `--max-turns N` | end the game after N turns (default: no limit) |
| `--data DIR` | data folder (Rust only) |
| `--help` | show the help |

Without `--difficulty` and `--name` the game asks on the console. At the end
of the input (EOF) difficulty 3 is used, and the name of the difficulty or
"Hero". Errors (bad options, broken data) are printed as `Error: ...` and end
the program with exit code 1.

## Game data

The Rust version has no own copy of the data. It reads the JSON files of the
Java version, so a change in `java/resources/data/` applies to both versions.
If the JSON structure changes, both sides have to be adapted.

Without `--data` the folder is searched in this order:

1. `./resources/data`
2. `../java/resources/data` (start from `rust/`)
3. next to the binary: `<dir>/resources/data` or `<dir>/java/resources/data`
   for the folder of the binary and every folder above it

With the cargo feature `embedded` all JSON files are compiled into the binary
(`build.rs` generates the file list), so it also runs without the data folder:

```bash
cargo build --release --features embedded
```

A data folder that is found (or given with `--data`) still wins over the
embedded data.

## Architecture

```
Cargo.toml          crate "life-game": serde, serde_json, rand, clap, thiserror
build.rs            file list for the feature "embedded"
src/
  main.rs           command line (clap), exit code 1 on errors
  lib.rs            module list and re-exports
  rules.rs          all game constants, Java-style rounding
  error.rs          GameError (thiserror)
  model/            Weapon, Enchantment, Item, Info, Event, EventEffect,
                    Location, Mob, Player; trait Stackable with the generic
                    add_or_stack
  catalog.rs        loading of the JSON files and validation (all problems in
                    one message), data folder search, embedded data
  battle.rs         time based battle
  effects.rs        event effects, info and Safe Rest modifiers
  console.rs        line input, EOF as None
  game.rs           game loop (Game, GameOptions, GameOutcome), status line,
                    summary
  bin/simulate.rs   win rate simulation
tests/full_game.rs  loads all data files and plays whole games
```

Design notes:

- The JSON files are parsed with serde and `deny_unknown_fields`, so typos are
  errors. Missing lists and `null` lists are empty lists, like in Java.
- Event effects are read in the JSON form `{name, value, group}` and turned
  into the `EventEffect` enum; unknown effect names are reported when loading.
- The catalog resolves all names (weapons, enchantments, items, infos,
  events) once; the game works on copies of the templates.
- All randomness comes from one `StdRng` per game, seeded with `--seed`. The
  random numbers are drawn in the same order as in the Java version.

## Tests and simulation

```bash
cargo test                          # unit tests + integration test
cargo test --features embedded
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo run --release --bin simulate  # 200 games per difficulty, seeds 1..200
cargo run --release --bin simulate -- 1001   # other first seed
```

Win rates (200 games, max 200 turns):

| Difficulty | Java seeds 1..200 | Rust seeds 1..200 | Rust seeds 1001.. | Rust seeds 5001.. |
|---|---|---|---|---|
| 1 Can I play, Daddy? | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 2 Don't hurt me | 98.0 % | 98.0 % | 99.0 % | 99.5 % |
| 3 Do or die | 62.0 % | 70.0 % | 68.0 % | 63.0 % |
| 4 Call me Terror | 13.5 % | 12.5 % | 11.5 % | 16.0 % |
| 5 Mein Leben | 2.0 % | 0.5 % | 2.0 % | 1.5 % |

The numbers differ per seed range because the random number generators of
Java and Rust differ; the rates stay in the same range as in Java
(Java seeds 1001..: 67.5 % / 16.5 %, 5001..: 67.5 % / 16.0 % for 3 / 4).
