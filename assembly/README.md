# life-game (x86-64 assembly)

The Java auto-battler ported to x86-64 assembly (NASM syntax). It is a
static Linux program without libc: input, output, sleeping, random seeds and
exit all go through raw Linux syscalls (`read`, `write`, `nanosleep`,
`getrandom`, `clock_gettime`, `exit`).

The rules, constants, texts and command line options are the ones of the
Java version in [`../java`](../java) (see [`java/README.md`](../java/README.md)
for the rules and the balance table). With the same random numbers both
programs print exactly the same game (see *Comparison with Java* below).

## Requirements

- x86-64 Linux
- `nasm` (2.14 or newer) and `ld` (binutils); `make` is optional
- Windows: use WSL (Windows Subsystem for Linux), e.g. Ubuntu in WSL 2:
  `sudo apt install nasm make`, then build and run as below inside WSL.
  The binary is a Linux ELF file; it does not run natively on Windows or macOS.
- Only for regenerating the data tables: `python3`
- Only for `tests/compare_java.sh`: a JDK 17 or newer

## Build and run

```bash
cd assembly
make                 # or: ./build.sh  (nasm + ld only)
./life-game
```

A reproducible game without questions and pauses:

```bash
./life-game --seed 1 --difficulty 3 --name Test --delay 0 --max-turns 200
```

## Command line options

| Option | Meaning |
|---|---|
| `--seed N` | Random seed (64 bit). The same seed replays the same game. Without it the seed comes from `getrandom`. |
| `--delay MS` | Pause after each turn in milliseconds. Default `300`, `0` for no pause. |
| `--difficulty N` | Difficulty code 1-5. Without it you are asked. |
| `--name X` | Hero name. Without it the difficulty's name is used or you are asked. |
| `--max-turns N` | End the game after N turns. Default: no limit. |
| `--help` | Show the options. |

Invalid options print `Error: ...` and `Use --help for the list of options.`
to stderr and end the program with exit code 1, with the same messages as
Java (`--difficulty must be at least 1`, `Unknown option --x`,
`--seed expects a number, got 'x'`, `Unknown difficulty 9`, ...).
At the end of input (EOF) the game uses difficulty 3 and the difficulty's
name, or "Hero", so `./life-game < /dev/null` works.

## Tests

```bash
make test            # or: ./tests/run.sh
```

`tests/run.sh` builds the game and checks:

- full games (seeds 1, 7, 42, 1234) for every difficulty: exit code 0, start
  line, turns, status lines, battle lines and the end summary,
- boss, victory, level up and permadeath texts,
- determinism (same seed twice gives identical output, another seed not),
- the turn limit, the delay,
- option errors (`--difficulty 0`, `--difficulty 9`, unknown option, missing
  values, bad numbers) and `--help`,
- prompts: invalid input, unknown difficulty, typed name, end of input,
- the simulation: every win rate within 10 points of the Java version, and
  the java-rng build must reproduce the Java wins exactly.

CI runs it on ubuntu-latest (`.github/workflows/assembly.yml`).

### Comparison with Java

`make java-rng` builds `life-game-javarng`, a variant whose random number
generator is the 48 bit LCG of `java.util.Random` (`-DJAVA_RNG`). It draws
the same numbers in the same order as the Java version, so for the same seed
the whole output is identical:

```bash
./tests/compare_java.sh 50     # 50 seeds x 5 difficulties, needs a JDK
```

This was checked for 1000 games (seeds 1-200, all difficulties) and the
option, prompt and EOF cases; CI compares 100 games. It is a development
tool: the game itself uses splitmix64.

## Simulation

```bash
./life-game --simulate              # seeds 1-200 (make simulate)
./life-game --simulate --seed 1001  # seeds 1001-1200
```

`--simulate` (not shown in `--help`) plays 200 games per difficulty with
`--delay 0`, at most 200 turns and no output, and prints a table. Win rates
for seeds 1-200:

| Difficulty | Java | Rust | Assembly | Assembly 1001.. | Assembly 5001.. | Assembly java-rng |
|---|---|---|---|---|---|---|
| 1 Can I play, Daddy? | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 2 Don't hurt me | 98.0 % | 98.0 % | 99.0 % | 99.5 % | 98.0 % | 98.0 % |
| 3 Do or die | 62.0 % | 70.0 % | 70.0 % | 67.5 % | 62.0 % | 62.0 % |
| 4 Call me Terror | 13.5 % | 12.5 % | 14.5 % | 13.0 % | 18.5 % | 13.5 % |
| 5 Mein Leben | 2.0 % | 0.5 % | 1.5 % | 0.5 % | 1.0 % | 2.0 % |

The splitmix64 numbers differ from Java because the random numbers differ;
they stay in the range of the Java results for other seed ranges
(Java 1001..: 67.5 % / 16.5 %, 5001..: 67.5 % / 16.0 % for difficulty 3 / 4).
The java-rng build gives exactly the Java table.

## Structure

```
Makefile, build.sh     build with nasm + ld (objects in build/)
src/
  common.inc           rule constants, table layouts, output macros, externs
  main.asm             _start, command line options, --simulate
  io.asm               buffered stdout, stderr, line input, number parsing, sleep, exit
  rng.asm              splitmix64 (or java.util.Random with -DJAVA_RNG), Math.round
  game.asm             hero, inventory lists, turn loop, death/totem/respawn, summary
  battle.asm           mob spawn, time based battle, weapon wear and breaking
  effects.asm          event effects, info effects (Hidden Path, Bandit Rumor, Safe Rest)
  data.asm, data.inc   GENERATED game data tables
tools/gen_data.py      generator for data.asm / data.inc
tests/run.sh           tests
tests/compare_java.sh  line by line comparison with the Java version
```

Every routine has a comment with its arguments and result. Register use
follows the System V AMD64 convention: arguments in `rdi, rsi, rdx, rcx`,
doubles in `xmm0`, result in `rax` / `xmm0`; `rbx, rbp, r12-r15` are
preserved. The game is single threaded and never recursive, so the hero, the
mob and the battle state are global variables. All calculations use the same
double precision operations in the same order as Java (`Math.round` is
`floor(x + 0.5)`), which is why the java-rng build matches Java exactly.

## Game data

The game data is compiled into the binary. `src/data.asm` and `src/data.inc`
are generated from the JSON files of the Java version (`../java/resources/data`)
and committed, so building needs only nasm and ld. **After changing the JSON
data, regenerate the tables and rebuild:**

```bash
make data            # = python3 tools/gen_data.py
make
```

The generator reads the files in alphabetical order (like Java) and runs the
same checks as the Java catalog (unknown names, duplicates, exactly one boss,
`Hand` and difficulty 3 present, valid numbers and effects); broken data
stops it with a list of all problems. CI checks that the committed tables
match the JSON files.

## Differences to the Java version

- Random numbers: splitmix64 instead of `java.util.Random`, so a seed gives a
  different (but equally deterministic) game than in Java. The java-rng build
  gives the Java games.
- The data is embedded at build time; there is no JSON parsing at runtime and
  data errors are reported by the generator, not at program start.
- `--help` shows `Usage: life-game [options]`; `--simulate` is an extra hidden
  option (Java has `test/Simulation.java`).
- Console input: lines end with `\n` (`\r\n` works too, the `\r` is trimmed);
  lines longer than 255 bytes are cut. Trimming and the blank check of
  `--name` treat all bytes up to space as white space (Java: `trim` /
  `isBlank`); non-ASCII text is passed through as UTF-8 bytes.
- An enchantment factor to the power of its count is computed by repeated
  multiplication (Java: `Math.pow`). Both can differ in the last bit of a
  double for high counts; in all compared games the results were identical.
- Runs only on x86-64 Linux (and WSL); there is no Windows or macOS binary.
