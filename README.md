# life-game (Assembly)

A text-based hero story in the terminal with battles, weapons, enemies and
locations. It is an auto-battler: you choose a difficulty and watch what the
hero does. Time based battles with weapon wear and enchantments, level ups,
weapon drops, events and infos with effects, totems, respawns or permadeath,
and the Demon King as final boss.

The game is written in x86-64 assembly (NASM syntax) for Linux, without
libc: only raw syscalls. The code lives in [`assembly/`](assembly/).

## Requirements

- x86-64 Linux, or Windows with WSL (Windows Subsystem for Linux, e.g. Ubuntu
  in WSL 2; build and run inside WSL)
- `nasm` (2.14 or newer) and `ld` (binutils); `make` is optional
- Ubuntu / Debian / WSL: `sudo apt install nasm make`

## Build and run

```bash
cd assembly
make                 # or ./build.sh (needs only nasm and ld)
./life-game
./life-game --difficulty 3 --seed 42
```

## Options

| Option | Meaning |
|---|---|
| `--seed N` | Random seed; the same seed replays the same game. |
| `--delay MS` | Pause after each turn in milliseconds (default 300, 0 = none). |
| `--difficulty N` | Difficulty code 1-5; without it you are asked. |
| `--name X` | Hero name; without it the difficulty's name is used or you are asked. |
| `--max-turns N` | End the game after N turns (default: no limit). |
| `--help` | Show the options. |

## Game data

All content (weapons, enchantments, items, infos, events, locations, mobs
and difficulties) is compiled into the binary from the tables in
[`assembly/src/data.asm`](assembly/src/data.asm) and
[`assembly/src/data.inc`](assembly/src/data.inc). They are edited by hand;
change them and rebuild. How the tables work and how to add content is
described in [`assembly/README.md`](assembly/README.md#game-data).

## Tests and simulation

```bash
cd assembly
./tests/run.sh               # or: make test
./life-game --simulate       # win rate per difficulty, seeds 1-200
```

The tests play full games for every difficulty and check options, prompts,
determinism, the turn limit, the delay and the win rates of the simulation.
CI runs build, a smoke game and the tests on ubuntu-latest
([`.github/workflows/assembly.yml`](.github/workflows/assembly.yml)).
Rules, balance and details: [`assembly/README.md`](assembly/README.md).

## How this was made

The assembly version was ported from the Java version of the game by Jannis
Lauer. The assembly code was written entirely with AI (Claude by Anthropic): code,
tests, simulation, CI workflow and documentation. It was checked with
automated tests and the win rate simulation, not reviewed line by line by a
person.

## License

MIT, see [`LICENSE`](LICENSE).
