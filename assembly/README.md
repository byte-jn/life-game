# life-game (x86-64 assembly)

A text based auto-battler for the terminal, written in x86-64 assembly (NASM
syntax). You choose a difficulty, the hero wanders from location to location,
meets travelers, finds treasure and weapons and fights monsters on their own.
You watch. The journey ends when the hero defeats the Demon King, dies for
good or the turn limit is reached.

It is a static Linux program without libc: input, output, sleeping, random
seeds and exit all go through raw Linux syscalls (`read`, `write`,
`nanosleep`, `getrandom`, `clock_gettime`, `exit`). All game content is
compiled into the binary from the tables in `src/data.asm` and `src/data.inc`
(see *Game data* below).

## Requirements

- x86-64 Linux
- `nasm` (2.14 or newer) and `ld` (binutils); `make` is optional
- Windows: use WSL (Windows Subsystem for Linux), e.g. Ubuntu in WSL 2:
  `sudo apt install nasm make`, then build and run as below inside WSL.
  The binary is a Linux ELF file; it does not run natively on Windows or macOS.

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

`make clean` removes the build output (`build/`, `life-game`,
`life-game-refrng`).

## Command line options

| Option | Meaning |
|---|---|
| `--seed N` | Random seed (64 bit). The same seed (with the same options and data) replays the same game. Without it the seed comes from `getrandom`. |
| `--delay MS` | Pause after each turn in milliseconds. Default `300`, `0` for no pause. |
| `--difficulty N` | Difficulty code 1-5. Without it you are asked. |
| `--name X` | Hero name. Without it the difficulty's name is used or you are asked. |
| `--max-turns N` | End the game after N turns. Default: no limit. |
| `--help` | Show the options. |

Invalid options print `Error: ...` and `Use --help for the list of options.`
to stderr and end the program with exit code 1 (`--difficulty must be at
least 1`, `Unknown option --x`, `--seed expects a number, got 'x'`,
`Unknown difficulty 9`, ...). At the end of input (EOF) the game uses
difficulty 3 and the difficulty's name, or "Hero", so
`./life-game < /dev/null` works.

## Rules

All numbers are constants at the top of [`src/common.inc`](src/common.inc)
(`EVENT_CHANCE`, `ENCOUNTER_CHANCE`, `KILLS_PER_LEVEL`, ...).

Each turn:

1. The hero arrives at a random location.
2. With `EVENT_CHANCE` (70 %) one of the location's events happens (damage,
   healing, treasure, a weapon, an enchantment, an info, a totem).
3. With `ENCOUNTER_CHANCE` (50 %) a mob attacks and a battle starts.
4. The hero regenerates `regenerationRate` health.
5. One status line is printed:
   `[Turn 12] Lv 4 | HP 1187/1331 | Iron Sword (231) | Kills 7 | Deaths 0 | Loot 3`

**Battle.** Time based: each side attacks in the rhythm of its weapon's
`coolDown`, the hero strikes first.

- Hero damage = weapon damage x enchantment factor x level factor x random
  0.9-1.1.
- Mob damage = weapon damage x enchantment factor x enemy damage multiplier of
  the difficulty x random 0.9-1.1 (mobs have no level factor; they get more
  health instead).
- The enchantment factor is the product of all enchantments, each to the power
  of its count (two times Sharpness x 1.1 = x 1.21). The same applies to cool
  down and durability.
- Every hit costs durability: 1 / durability factor. A weapon with durability
  `-1.0` never breaks. When a weapon breaks, a spare copy (count > 1) is used,
  otherwise the best remaining weapon (damage per second) or, if nothing is
  left, `Hand`.
- Mobs regenerate `regenerationRate / 10` health per second of battle time.
- A battle that lasts longer than `MAX_BATTLE_SECONDS` (600 s) ends with the
  hero's retreat.

**Progress.**

- Every `KILLS_PER_LEVEL` (2) kills the hero levels up: max health +10 %,
  heals 25 % of max health, +5 % damage per level.
- Mob health grows by `MOB_LEVEL_SCALING` (8 %) per hero level above 1.
- A defeated mob drops its weapon with `DROP_CHANCE` (25 %). The best weapon
  becomes the primary weapon.
- After `BOSS_AFTER_KILLS` (12) kills the next encounter is the **Demon
  King**. Defeating him wins the game. If the hero loses or the battle runs
  out of time, the boss leaves and returns after `KILLS_PER_LEVEL` more kills.

**Death.** When health drops to 0:

1. A **Totem Of Undying** (an item of the revival group) in the inventory is
   used up and the hero rises with full health.
2. Otherwise the hero respawns with 50 % health (deaths + 1), as long as the
   difficulty allows respawns (`respawns` limit).
3. With `noRespawn` (permadeath) or no respawns left, the game is lost.

**Infos** learned from travelers work passively (each info is learned only
once):

| Info | Effect |
|---|---|
| Hidden Path | `lose_health` damage x 0.5 |
| Bandit Rumor | `lose_health` damage x 0.75 |
| Safe Rest | regeneration x 2 in the village |

**End summary.** Result, name, difficulty, turns, level, kills, deaths, loot
(items of the treasure group), health, weapons, enchantments, items and infos.

## Difficulties and balance

| Code | Difficulty | Health | Regen | Enemy damage | Respawns | Win rate |
|---|---|---|---|---|---|---|
| 1 | Can I play, Daddy? | 1200 | 15 | x 0.6 | unlimited | 100.0 % |
| 2 | Don't hurt me | 1000 | 12 | x 0.8 | 12 | 99.0 % |
| 3 | Do or die | 1000 | 10 | x 1.0 | 6 | 70.0 % |
| 4 | Call me Terror | 900 | 8 | x 1.5 | 3 | 14.5 % |
| 5 | Mein Leben | 800 | 10 | x 1.5 | none (permadeath) | 1.5 % |

All difficulties start with a Sword. The win rates come from the simulation
below (seeds 1-200).

## Simulation

```bash
./life-game --simulate              # seeds 1-200 (make simulate)
./life-game --simulate --seed 1001  # seeds 1001-1200
```

`--simulate` (not shown in `--help`) plays 200 games per difficulty with
`--delay 0`, at most 200 turns and no output, and prints a table with wins,
defeats, turn limits, win rate, average turns and average deaths. Win rates:

| Difficulty | Seeds 1.. | Seeds 1001.. | Seeds 5001.. | Reference generator, seeds 1.. |
|---|---|---|---|---|
| 1 Can I play, Daddy? | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 2 Don't hurt me | 99.0 % | 99.5 % | 98.0 % | 98.0 % |
| 3 Do or die | 70.0 % | 67.5 % | 62.0 % | 62.0 % |
| 4 Call me Terror | 14.5 % | 13.0 % | 18.5 % | 13.5 % |
| 5 Mein Leben | 1.5 % | 0.5 % | 1.0 % | 2.0 % |

After changing the data or the rules, run the simulation to see whether the
balance still fits.

### Reference generator build

The game uses splitmix64 as random number generator. `make reference-rng`
builds `life-game-refrng` (`-DREFERENCE_RNG`, or `./build.sh -DREFERENCE_RNG`),
a variant that uses a 48 bit linear congruential reference generator instead
(multiplier `0x5DEECE66D`, increment 11, modulus 2^48). Its simulation for
seeds 1-200 gives exactly 200 / 196 / 124 / 27 / 4 wins (last column above);
`tests/run.sh` checks these numbers, so any unintended change of the rules,
the calculations or the data shows up as a failed check. After an intended
change, update the expected wins and reference win rates in `tests/run.sh`
and the tables in this file. The variant is a development tool only.

## Tests

```bash
make test            # or: ./tests/run.sh
```

`tests/run.sh` builds the game and the reference variant and checks:

- full games (seeds 1, 7, 42, 1234) for every difficulty: exit code 0, start
  line, turns, status lines, battle lines and the end summary,
- boss, victory, level up and permadeath texts,
- determinism (same seed twice gives identical output, another seed not),
- the turn limit, the delay,
- option errors (`--difficulty 0`, `--difficulty 9`, unknown option, missing
  values, bad numbers) and `--help`,
- prompts: invalid input, unknown difficulty, typed name, end of input,
- the simulation: every win rate within 10 points of the reference win rates,
  and the reference-rng build must reproduce its stored wins exactly.

CI runs the build, a smoke game and the tests on ubuntu-latest
(`.github/workflows/assembly.yml`).

## Structure

```
Makefile, build.sh     build with nasm + ld (objects in build/)
src/
  common.inc           rule constants, table layouts, output macros, externs
  main.asm             _start, command line options, --simulate
  io.asm               buffered stdout, stderr, line input, number parsing, sleep, exit
  rng.asm              splitmix64 (or the 48 bit LCG with -DREFERENCE_RNG), rounding
  game.asm             hero, inventory lists, turn loop, death/totem/respawn, summary
  battle.asm           mob spawn, time based battle, weapon wear and breaking
  effects.asm          event effects, info effects (Hidden Path, Bandit Rumor, Safe Rest)
  data.asm             game data tables (edited by hand)
  data.inc             counts and index names of the game data (edited by hand)
tests/run.sh           tests
```

Every routine has a comment with its arguments and result. Register use
follows the System V AMD64 convention: arguments in `rdi, rsi, rdx, rcx`,
doubles in `xmm0`, result in `rax` / `xmm0`; `rbx, rbp, r12-r15` are
preserved. The game is single threaded and never recursive, so the hero, the
mob and the battle state are global variables. Rounding to an integer is
`floor(x + 0.5)` (`round_half_up` in `rng.asm`).

## Game data

`src/data.asm` (the tables) and `src/data.inc` (counts and index names) are
the source of all game content. Edit them by hand and rebuild with `make`;
then run `./tests/run.sh` and `./life-game --simulate`.

### How the tables work

- Every table is a sequence of records; every record is a row of 8 byte
  values (`dq`). The field offsets are defined in `src/common.inc`
  (`W_*`, `E_*`, `I_*`, `EV_*`, `L_*`, `M_*`, `D_*`); the order of the values
  in a row must match them exactly.
- Texts are labels of zero terminated strings in the strings section at the
  end of `data.asm`, e.g. `` s_axe: db `Axe`, 0 ``. Strings are UTF-8; inside
  the backquotes a backquote or backslash needs a backslash in front.
  Fields marked "(0 = none)" take `0` instead of a label.
- Doubles are written as floating point literals with a decimal point
  (`80.0`, `1.15`, `-1.0`). Writing `80` instead of `80.0` would store the
  integer 80, which is a wrong double: always write the point.
- Integers are plain numbers (`100`, `-1`).
- **References are indexes**: a record is referenced by its position in its
  table, counted from 0. Every index has a name in `data.inc`
  (`WEAPON_SWORD`, `EVENT_AMBUSH`, `MOB_ZOMBIE`, ...); always use the names.
  If you insert, remove or reorder records, renumber the names in
  `data.inc` so that each still matches the position of its record (the
  comment at the end of each row shows the name).
- **Counts**: each table has a count in `data.inc` (`WEAPON_COUNT`,
  `ENCHANTMENT_COUNT`, `ITEM_COUNT`, `INFO_COUNT`, `EVENT_COUNT`,
  `LOCATION_COUNT`, `MOB_COUNT`, `DIFFICULTY_COUNT`, plus `LOOTABLE_COUNT` and
  `REGULAR_MOB_COUNT`). They size the inventories and the random choices and
  must equal the number of records.
- **Lists** of indexes (possible events, mob weapons, starting equipment, ...)
  are written with the `LIST` macro:
  `LIST label, LIMIT, INDEX, INDEX, ...`. It defines `label` and
  `label_count`, which the record uses for the length of the list. `LIMIT` is
  the count of the referenced table (`EVENT_COUNT` for events, ...). An empty
  list is just `LIST label, LIMIT`. A list may name the same index twice
  (the copies stack, e.g. two Swords).
- The order of the records matters for random choices, so changing the order
  changes which game a seed produces (and the reference wins in
  `tests/run.sh`), but not the rules.

### Checks done by the build

`data.asm` stops the build with an error when

- a table does not have exactly the number of records of its count in
  `data.inc` (`CHECK_TABLE`; NASM reports `TIMES value ... is negative` at the
  `CHECK_TABLE` line of that table),
- an index in a `LIST` is negative or not below its limit,
- `lootable_weapons` or `regular_mobs` does not have `LOOTABLE_COUNT` or
  `REGULAR_MOB_COUNT` entries,
- an index name or string label is misspelled or missing (undefined symbol).

### Checks you have to do yourself

The build cannot check these; broken data here gives wrong behaviour or a
crash at runtime:

- Names must be unique within a table (equal names would be shown as
  different things).
- Weapons: the weapon `Hand` must exist and `HAND_INDEX` must point to it;
  `damage >= 0.0`, `coolDown > 0.0`, durability `> 0.0` or exactly `-1.0`
  (unbreakable), never `0.0`.
- `lootable_weapons` lists exactly the weapons with lootable `1`, in table
  order. It must not be empty while any event uses `EFFECT_GAIN_WEAPON`.
- Enchantment factors must be greater than 0.
- Mobs: exactly one mob has boss `1` and `BOSS_INDEX` points to it;
  `regular_mobs` lists exactly the mobs with boss `0`, in table order, and is
  not empty; health `> 0`, regenerationRate `>= 0`.
- Events: the effect is one of the `EFFECT_*` constants; value `>= 0`. A
  `gain_item` or `gain_info` event with a group needs at least one item or
  info of that group (`GROUP_NONE` picks from all items or infos).
  `EFFECT_GAIN_ENCHANTMENT` needs at least one enchantment.
- Locations: at least one. Village flag `1` marks where Safe Rest works
  (the village).
- Difficulties: codes are unique and positive, code 3 must exist (it is used
  at the end of input); health `> 0`, regenerationRate `>= 0`, enemy damage
  multiplier `>= 0.0`, respawns `-1` (unlimited) or `>= 0`. If the codes are
  no longer 1-5, update the `--help` text in `src/main.asm`.
- `INFO_HIDDEN_PATH`, `INFO_BANDIT_RUMOR` and `INFO_SAFE_REST` must be the
  indexes of these infos, or `-1` if the info does not exist (its effect is
  then off). `GROUP_TREASURE` (counts as loot) and `GROUP_REVIVAL` (totems)
  are the groups the game looks for.

### Weapons (`weapon_table`)

| Field | Type | Meaning |
|---|---|---|
| `W_NAME` | string | name |
| `W_DUR` | double | durability: number of hits, `-1.0` = unbreakable |
| `W_DMG` | double | damage per hit |
| `W_CD` | double | cool down: seconds between hits |
| `W_LOOT` | 0/1 | 1 = can be found by `gain_weapon` and is in `lootable_weapons`; 0 for `Hand` and the boss weapon |

```nasm
    dq s_axe, 80.0, 12.0, 1.5, 1     ; WEAPON_AXE
```

### Enchantments (`enchantment_table`)

| Field | Type | Meaning |
|---|---|---|
| `E_NAME`, `E_DESC` | string | name, description |
| `E_DMGF` | double | damage factor (`1.15` = +15 %) |
| `E_DURF` | double | durability factor (`0.9` = the weapon wears faster) |
| `E_CDF` | double | cool down factor (`1.1` = 10 % slower attacks) |

Each factor is applied once per copy of the enchantment the owner has.

### Items and infos (`item_table`, `info_table`)

| Field | Type | Meaning |
|---|---|---|
| `I_NAME`, `I_DESC` | string | name, description |
| `I_GROUP` | integer | group (`GROUP_*` in `data.inc`) |

Groups connect `gain_item` / `gain_info` events with what they hand out. Items
of `GROUP_TREASURE` count as loot, items of `GROUP_REVIVAL` are totems that
save the hero from death. For a new group add a `GROUP_*` name with a new
number in `data.inc`. Items stack (`Gemstone x7`), infos are learned once.

### Events (`event_table`)

| Field | Type | Meaning |
|---|---|---|
| `EV_NAME`, `EV_DESC` | string | name, text printed when it happens |
| `EV_KIND` | integer | effect, `EFFECT_*` in `common.inc` |
| `EV_VALUE` | integer | see below |
| `EV_GROUP` | integer | group, `GROUP_NONE` (-1) for none |

| Effect | value | group |
|---|---|---|
| `EFFECT_LOSE_HEALTH` | damage (reduced by infos) | free (only a label) |
| `EFFECT_HEAL` | health | - |
| `EFFECT_GAIN_ITEM` | number of items | item group to pick from |
| `EFFECT_GAIN_INFO` | number of infos | info group to pick from (only unknown infos) |
| `EFFECT_GAIN_WEAPON` | number of weapons (random lootable weapon) | - |
| `EFFECT_GAIN_ENCHANTMENT` | number of enchantments (random) | - |

An event only happens if a location lists it.

### Locations (`location_table`)

| Field | Type | Meaning |
|---|---|---|
| `L_NAME`, `L_DESC` | string | name, description |
| `L_NEV` | integer | number of possible events: `loc_events_<name>_count` |
| `L_EVS` | pointer | list of possible events: `loc_events_<name>` |
| `L_VILLAGE` | 0/1 | 1 = the village, where Safe Rest doubles the regeneration |

```nasm
    dq s_lake, s_lake_desc, loc_events_lake_count, loc_events_lake, 0   ; LOC_LAKE
...
LIST loc_events_lake, EVENT_COUNT, EVENT_MEET_TRAVELER, EVENT_HEALING_SPRING, \
    EVENT_FIND_TREASURE
```

### Mobs (`mob_table`)

| Field | Type | Meaning |
|---|---|---|
| `M_NAME` | string | name |
| `M_HEALTH` | integer | health, also the maximum (before level scaling) |
| `M_REGEN` | integer | regenerationRate (per 10 s of battle) |
| `M_BOSS` | 0/1 | 1 = the final boss (exactly one mob) |
| `M_NW`, `M_WS` | count, list | weapons: `mob_weapons_<name>_count`, `mob_weapons_<name>`; the first one is used, a defeated mob may drop one; empty = `Hand` |
| `M_NE`, `M_ES` | count, list | enchantments: `mob_enchs_<name>_count`, `mob_enchs_<name>` |

A new regular mob must also be added to `regular_mobs`; it then appears in
encounters. The boss only appears after `BOSS_AFTER_KILLS` kills.

### Difficulties / starting players (`difficulty_table`)

Each record has two rows (17 values); the table order is the order of the
menu.

| Field | Type | Meaning |
|---|---|---|
| `D_SLOGAN` | string | shown name, e.g. "Do or die" |
| `D_DIFF` | string | short text, e.g. "normal" |
| `D_CODE` | integer | code typed in the menu or given with `--difficulty` (unique) |
| `D_NAME` | string or 0 | fixed hero name; 0 = ask (or `--name`) |
| `D_HEALTH` | integer | start and maximum health |
| `D_REGEN` | integer | regenerationRate per turn |
| `D_EDM` | double | enemy damage multiplier |
| `D_NORESP` | 0/1 | 1 = permadeath |
| `D_RESPAWNS` | integer | respawn limit, `-1` = unlimited |
| `D_NW`, `D_WS` | count, list | starting weapons (`diff_weapons_N`); empty = `Hand` |
| `D_NE`, `D_ES` | count, list | starting enchantments (`diff_enchs_N`) |
| `D_NI`, `D_IS` | count, list | starting items (`diff_items_N`) |
| `D_NF`, `D_FS` | count, list | starting infos (`diff_infos_N`) |

### Adding content, step by step

- **New weapon:** add a string, a row in `weapon_table` (at the end is
  simplest), a `WEAPON_<NAME>` index name in `data.inc`, increase
  `WEAPON_COUNT`; if lootable, add it to `lootable_weapons` and increase
  `LOOTABLE_COUNT`. Mobs and difficulties can now use it in their lists.
- **New enchantment:** string(s), row in `enchantment_table`, `ENCH_<NAME>`,
  `ENCHANTMENT_COUNT`. The shrine event picks it at random.
- **New item or info:** strings, row with its group, `ITEM_<NAME>` /
  `INFO_<NAME>`, `ITEM_COUNT` / `INFO_COUNT`.
- **New event:** strings, row in `event_table`, `EVENT_<NAME>`,
  `EVENT_COUNT`, then add it to the `LIST` of one or more locations.
- **New location:** strings, row in `location_table` with
  `loc_events_<name>_count, loc_events_<name>`, a
  `LIST loc_events_<name>, EVENT_COUNT, ...`, `LOC_<NAME>`, `LOCATION_COUNT`.
- **New mob:** string, row in `mob_table`, `LIST mob_weapons_<name>` and
  `LIST mob_enchs_<name>`, `MOB_<NAME>`, `MOB_COUNT`; add it to
  `regular_mobs` and increase `REGULAR_MOB_COUNT`.
- **New difficulty:** strings, two rows in `difficulty_table` with a new code,
  four `LIST diff_..._N` lines, `DIFFICULTY_COUNT`; update the `--help` text
  if the codes are no longer 1-5.

Inserting a record in the middle instead of at the end works too, but then
all following index names in `data.inc` must be renumbered.

Afterwards run `make && ./tests/run.sh`. Changed data changes the games, so
the exact reference wins in `tests/run.sh` (and possibly the win rate
checks) will fail until you update them after checking the new
`./life-game --simulate` and `./life-game-refrng --simulate` tables.

## Notes and limits

- Console input: lines end with `\n` (`\r\n` works too, the `\r` is
  trimmed); lines longer than 255 bytes are cut. Trimming and the blank check
  of `--name` treat all bytes up to space as white space; non-ASCII text is
  passed through as UTF-8 bytes.
- An enchantment factor to the power of its count is computed by repeated
  multiplication.
- Runs only on x86-64 Linux (and WSL); there is no Windows or macOS binary.
