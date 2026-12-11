# life-game (Rust)

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you watch what the hero does.

This branch holds the Rust port in [`rust/`](rust/) and the Java version it was
ported from in [`java/`](java/). Both use the same rules, constants, command
line options and game data in [`java/resources/data/`](java/resources/data/).

## Rust version

```bash
cd rust
cargo build --release
cargo run --release -- --difficulty 3 --seed 42
```

The binary is `rust/target/release/life-game` (`life-game.exe` on Windows).
Options: `--seed N`, `--delay MS` (default 300), `--difficulty N` (1-5),
`--name X`, `--max-turns N`, `--data DIR`, `--help`. Without `--data` the
data folder is searched in `./resources/data`, `../java/resources/data` and
next to the binary; `cargo build --release --features embedded` compiles the
data into the binary. Tests: `cargo test`; win rates: `cargo run --release
--bin simulate`. Details: [`rust/README.md`](rust/README.md).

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

## How this was made

The Rust version in [`rust/`](rust/) was written entirely with AI
(Claude by Anthropic): code, tests, simulation, CI workflow and documentation.
It was checked with automated tests and the win rate simulation, not reviewed
line by line by a person.

The original Java version was written by Jannis Lauer. Most of the current
Java code was added with AI (Claude by Anthropic): the bug fixes, the rules
class, the time based battle, level ups, the Demon King, events and effects,
the command line options, the end summary, the JUnit tests, the simulation, the
CI workflow and the documentation.

## License

MIT, see [`LICENSE`](LICENSE).
