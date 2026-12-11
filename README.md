# life-game

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you watch what the hero does. Time based
battles with weapon wear and enchantments, level ups, weapon drops, events and
infos with effects, totems, respawns or permadeath, and the Demon King as
final boss.

The game lives in [`rust/`](rust/); all content is loaded from the JSON files
in [`rust/resources/data/`](rust/resources/data/).

## Build and run

Requires Rust 1.80 or newer.

```bash
cd rust
cargo build --release
cargo run --release -- --difficulty 3 --seed 42
```

The binary is `rust/target/release/life-game` (`life-game.exe` on Windows).

Options: `--seed N`, `--delay MS` (default 300), `--difficulty N` (1-5),
`--name X`, `--max-turns N`, `--data DIR`, `--help`. Without `--data` the
data folder is searched in `./resources/data`, next to the binary (and in the
folders above it), then in `./rust/resources/data`, so the binary runs from
`rust/` and from the repository root. `cargo build --release --features
embedded` compiles the data into the binary.

## Tests and simulation

```bash
cd rust
cargo test
cargo test --features embedded
cargo run --release --bin simulate        # win rates, 200 games per difficulty
```

Rules, balance, the JSON data format and how to add mobs, weapons, events and
more: [`rust/README.md`](rust/README.md).

## How this was made

The Rust version was ported from the Java version of the game by Jannis
Lauer. Its code was written entirely with AI (Claude by Anthropic) and checked
with automated tests and the win rate simulation, not reviewed line by line by
a person.

## License

MIT, see [`LICENSE`](LICENSE).
