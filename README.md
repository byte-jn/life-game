# life-game

A text-based hero story in the terminal with battles, weapons, enemies and locations. It is an auto-battler: you watch what the hero does.

There are three versions:

| Folder | Status | Language | Release branch |
|---|---|---|---|
| [`python/`](python/) | original version (2024), finished | Python 3 | `release/python/en` |
| [`java/`](java/) | rewrite (2026), finished | Java 17+ | `release/java` |
| [`rust/`](rust/) | port of the Java version (2026) | Rust 1.80+ | `release/rust` |

`main` holds all three versions. `release/python/en` contains only the Python
version, `release/python/de/main` its German original. Older German variants:
`release/python/windowmode`, `release/python/henry` and `release/python/beta`
(the first single-file version from June 2024). `release/java` and
`release/rust` are the branches the Java version and the Rust port were
developed on (Rust reads the same game data in
[`java/resources/data/`](java/resources/data/)).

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

## Rust version

A port of the Java version with the same rules, constants and command line
options. It reads the same JSON files from `java/resources/data/`.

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

## License

MIT, see [`LICENSE`](LICENSE).
