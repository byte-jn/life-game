# life-game (Assembly)

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you watch what the hero does.

This branch holds the x86-64 assembly port in [`assembly/`](assembly/) and the
Java version it was ported from in [`java/`](java/). Both use the same rules,
constants, command line options and game data from
[`java/resources/data/`](java/resources/data/).

## Assembly version

NASM syntax for x86-64 Linux, no libc, only raw syscalls. Runs on Linux PCs
and on Windows through WSL.

```bash
cd assembly
make                 # or ./build.sh (needs only nasm and ld)
./life-game --difficulty 3 --seed 42
```

Options: `--seed N`, `--delay MS` (default 300), `--difficulty N` (1-5),
`--name X`, `--max-turns N`, `--help`. The game data is compiled into the
binary; after changing the JSON files run `make data` (`python3
tools/gen_data.py`) and rebuild. Tests: `./tests/run.sh`; win rates:
`./life-game --simulate`. Details: [`assembly/README.md`](assembly/README.md).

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

The assembly version in [`assembly/`](assembly/) was written entirely with AI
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
