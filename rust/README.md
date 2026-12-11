# life-game

A text based auto-battler for the terminal. You choose a difficulty, the hero
wanders from location to location, meets travelers, finds treasure and weapons
and fights monsters on their own. You watch. The journey ends when the hero
defeats the Demon King, dies for good or the turn limit is reached.

All content (weapons, enchantments, items, infos, events, locations, mobs and
difficulties) is loaded from JSON files in [`resources/data/`](resources/data/),
so new content needs no code changes.

## Requirements

- Rust 1.80 or newer (`rustup`, `cargo`)
- The JSON data in `resources/data/` (or a build with the feature `embedded`)

## Build and run

```bash
cd rust
cargo build --release
cargo run --release                       # asks for difficulty and name
cargo run --release -- --difficulty 3 --seed 42 --delay 0
./target/release/life-game --help
```

The binary is `target/release/life-game` (`life-game.exe` on Windows).

A reproducible game without questions and pauses:

```bash
cargo run --release -- --seed 1 --difficulty 3 --name Test --delay 0 --max-turns 200
```

## Command line options

| Option | Meaning |
|---|---|
| `--seed N` | Random seed. The same seed (with the same options and data) replays the same game. |
| `--delay MS` | Pause after each turn in milliseconds. Default `300`, `0` for no pause. |
| `--difficulty N` | Difficulty code 1-5. Without it you are asked. |
| `--name X` | Hero name. Without it the difficulty's name is used or you are asked. |
| `--max-turns N` | End the game after N turns. Default: no limit. |
| `--data DIR` | Data folder. Default: see [Data folder](#data-folder). |
| `--help` | Show the options. |

At the end of the input (EOF) difficulty 3 is used, and the name of the
difficulty or "Hero". Errors (bad options, broken data) are printed as
`Error: ...` and end the program with exit code 1.

## Data folder

Without `--data` the folder is searched in this order:

1. `./resources/data` (start from `rust/`)
2. next to the binary: `<dir>/resources/data` for the folder of the binary and
   every folder above it (so `target/release/life-game` finds
   `rust/resources/data` from any working directory)
3. `./rust/resources/data` (start from the repository root)

With the cargo feature `embedded` all JSON files are compiled into the binary
(`build.rs` generates the file list), so it also runs without the data folder:

```bash
cargo build --release --features embedded
```

A data folder that is found (or given with `--data`) still wins over the
embedded data.

## Rules

All numbers live in [`src/rules.rs`](src/rules.rs).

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

- Hero damage = weapon damage x enchantment factor x level factor x random 0.9-1.1.
- Mob damage = weapon damage x enchantment factor x `enemyDamageMultiplier` of
  the difficulty x random 0.9-1.1 (mobs have no level factor; they get more
  health instead).
- The enchantment factor is the product of all enchantments, each to the power
  of its count (two times Sharpness +10 % = x 1.21). The same applies to cool
  down and durability.
- Every hit costs durability: 1 / durability factor. A weapon with
  `durability: -1` never breaks. When a weapon breaks, a spare copy
  (count > 1) is used, otherwise the best remaining weapon (damage per second)
  or, if nothing is left, `Hand`.
- Mobs regenerate `regenerationRate / 10` health per second of battle time.
- A battle ends after at most 600 seconds of battle time.

**Progress.**

- Every `KILLS_PER_LEVEL` (2) kills the hero levels up: max health +10 %,
  heals 25 % of max health, +5 % damage per level.
- Mob health grows by `MOB_LEVEL_SCALING` (8 %) per hero level above 1.
- A defeated mob drops its weapon with `DROP_CHANCE` (25 %). The best weapon
  becomes the primary weapon.
- After `BOSS_AFTER_KILLS` (12) kills the next encounter is the
  **Demon King**. Defeating him wins the game. If the hero loses or the battle
  runs out of time, the boss leaves and returns after `KILLS_PER_LEVEL` more
  kills.

**Death.** When health drops to 0:

1. A **Totem Of Undying** in the inventory is used up and the hero rises with
   full health.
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
(items of group `treasure`), health, weapons, enchantments, items and infos.

## Difficulties and balance

The simulation (`src/bin/simulate.rs`) plays 200 games per difficulty
(`--delay 0`, at most 200 turns) and prints the win rates:

```bash
cargo run --release --bin simulate           # seeds 1..200
cargo run --release --bin simulate -- 1001   # other first seed
```

| Code | Difficulty | Health | Regen | Enemy damage | Respawns | Seeds 1.. | Seeds 1001.. | Seeds 5001.. |
|---|---|---|---|---|---|---|---|---|
| 1 | Can I play, Daddy? | 1200 | 15 | x 0.6 | unlimited | 100.0 % | 100.0 % | 100.0 % |
| 2 | Don't hurt me | 1000 | 12 | x 0.8 | 12 | 98.0 % | 99.0 % | 99.5 % |
| 3 | Do or die | 1000 | 10 | x 1.0 | 6 | 70.0 % | 68.0 % | 63.0 % |
| 4 | Call me Terror | 900 | 8 | x 1.5 | 3 | 12.5 % | 11.5 % | 16.0 % |
| 5 | Mein Leben | 800 | 10 | x 1.5 | none (permadeath) | 0.5 % | 2.0 % | 1.5 % |

The numbers differ per seed range; the rates stay within a few points
(difficulty 3: 63-70 %, difficulty 4: 11-16 %, difficulty 5: 0.5-2 %). Run the
simulation after changing data or rules to see whether the balance still fits.

## Tests

```bash
cargo test                          # unit tests + integration test
cargo test --features embedded
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
```

The unit tests cover loading and validating the JSON data (also broken
data), battle, weapon breaking, totem/respawn/permadeath, level up, info
effects and the console input. `tests/full_game.rs` loads all files in
`resources/data/` and plays whole games with fixed seeds. CI runs all of this
on Linux and Windows (`.github/workflows/rust.yml`).

## Architecture

```
Cargo.toml          crate "life-game": serde, serde_json, rand, clap, thiserror
build.rs            file list for the feature "embedded"
resources/data/     game content as JSON
src/
  main.rs           command line (clap), exit code 1 on errors
  lib.rs            module list and re-exports
  rules.rs          all game constants, rounding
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
  errors. Missing lists and `null` lists are empty lists.
- Event effects are read in the JSON form `{name, value, group}` and turned
  into the `EventEffect` enum; unknown effect names are reported when loading.
- The catalog resolves all names (weapons, enchantments, items, infos,
  events) once; the game works on copies of the templates.
- All randomness comes from one `StdRng` per game, seeded with `--seed`.

## Data format

Every file in a sub folder of `resources/data/` is one entity. Files are read
in alphabetical order. Unknown fields are an error (reported with the file
name), and the whole catalog is checked when the game starts; all problems
are reported at once:

- unknown weapons, enchantments, items, infos, events or effect names,
- duplicate names or difficulty codes, a missing `Hand`, a missing
  difficulty 3,
- not exactly one boss, no regular mob, no location,
- `health <= 0`, `coolDown <= 0`, `damage < 0`, `durability` not `> 0` and
  not `-1`, negative effect values, an effect `group` that no item/info has.

### Weapons (`weapons/*.json`)

```json
{
  "name": "DiamondSword",
  "durability": 300,
  "damage": 20,
  "coolDown": 1.0
}
```

`durability` is the number of hits (`-1` = unbreakable, required), `coolDown`
the seconds between hits. Optional: `"lootable": false` for weapons that can
not be found by `gain_weapon` (`Hand`, the boss weapon). The weapon `Hand`
must exist; it is the fallback.

### Enchantments (`enchantments/*.json`)

```json
{
  "name": "Fire",
  "description": "hotter",
  "change": { "durabilityIncrease": -10, "damageIncrease": 15, "coolDownIncrease": 10 }
}
```

Values are percent: `damageIncrease: 15` means +15 % damage,
`coolDownIncrease: 10` means 10 % slower attacks, `durabilityIncrease: -10`
means faster wear.

### Items and infos (`items/*.json`, `infos/*.json`)

```json
{ "name": "Gold Coin", "description": "A shiny gold coin.", "group": "treasure" }
```

The `group` connects them to events. Items of group `treasure` count as loot,
items of group `revival_tools` are totems. Infos with the names `Hidden Path`,
`Bandit Rumor` and `Safe Rest` have effects (see [Rules](#rules)).

### Events (`events/*.json`)

```json
{
  "name": "rockfall",
  "description": "Rocks tumble down the slope and hit you.",
  "effect": { "name": "lose_health", "value": 30, "group": "danger" }
}
```

| Effect | `value` | `group` |
|---|---|---|
| `lose_health` | damage (reduced by infos) | free text |
| `heal` | health | - |
| `gain_item` | number of items | item group to pick from |
| `gain_info` | number of infos | info group to pick from |
| `gain_weapon` | number of weapons (random lootable weapon) | - |
| `gain_enchantment` | number of enchantments (random) | - |

### Locations (`locations/*.json`)

```json
{
  "name": "lake",
  "description": "A calm lake surrounded by reeds and fish.",
  "possibleEvents": ["meet_traveler", "healing_spring", "find_treasure"]
}
```

`possibleEvents` are event names. The location `village` is where Safe Rest
works.

### Mobs (`mobs/*.json`)

```json
{
  "name": "zombie",
  "health": 150,
  "regenerationRate": 10,
  "weapon": ["Stone Axe"]
}
```

`health` is also the maximum health. Optional: `"enchantments": ["Fire"]`.
Exactly one mob has `"boss": true` (the Demon King); it only appears after
`BOSS_AFTER_KILLS` kills.

### Difficulties (`initialPlayer/*.json`)

See [`playerSchema.json`](resources/data/playerSchema.json) for all fields.

```json
{
  "difficultySlogan": "Do or die",
  "difficulty": "normal",
  "difficultyCode": 3,
  "health": 1000,
  "regenerationRate": 10,
  "enemyDamageMultiplier": 1.0,
  "weapon": ["Sword"],
  "respawns": 6
}
```

Optional: `name` (fixed hero name), `enchantments`, `items`, `infos` (start
equipment by name), `noRespawn: true` (permadeath), `respawns` (limit,
missing = unlimited).

### Adding content

- **New mob:** add `mobs/<name>.json` with an existing weapon. It appears in
  encounters right away.
- **New weapon:** add `weapons/<name>.json`. It can be found via `gain_weapon`
  and used by mobs.
- **New enchantment, item or info:** add a file to the folder; items and infos
  are found by events whose `group` matches.
- **New event:** add `events/<name>.json` with one of the effects above and
  put its name into `possibleEvents` of one or more locations.
- **New location:** add `locations/<name>.json` with existing event names.

Run `cargo test` afterwards (the integration test loads and validates all
files) and the simulation to see whether the balance still fits. With the
feature `embedded`, rebuild so the new files are compiled in.
