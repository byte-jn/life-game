# life-game (Go)

A text based auto-battler for the terminal. You choose a difficulty, the hero
wanders from location to location, meets travelers, finds treasure and weapons
and fights monsters on their own. You watch. The journey ends when the hero
defeats the Demon King, dies for good or the turn limit is reached.

All content (weapons, enchantments, items, infos, events, locations, mobs and
difficulties) is loaded from JSON files in [`resources/data/`](resources/data/),
so new content needs no code changes.

Only the standard library is used, there are no third party modules.

## Requirements

- Go 1.22 or newer
- The JSON data in `resources/data/` (or a binary built with the embedded
  data, see below)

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
| `--data DIR` | Data folder. Default: see [Game data](#game-data). |
| `--help` | Show the options. |

Without `--difficulty` and `--name` the game asks on the console. At the end
of the input (EOF) difficulty 3 is used, and the name of the difficulty or
"Hero". Invalid options and broken data files are printed as `Error: ...`
and end the program with exit code 1 (e.g. `--delay must be at least 0`,
`Unknown option --fast`).

## Rules

All numbers live in [`internal/rules/rules.go`](internal/rules/rules.go).

Each turn:

1. The hero arrives at a random location.
2. With `EventChance` (70 %) one of the location's events happens (damage,
   healing, treasure, a weapon, an enchantment, an info, a totem).
3. With `EncounterChance` (50 %) a mob attacks and a battle starts.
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

**Progress.**

- Every `KillsPerLevel` (2) kills the hero levels up: max health +10 %, heals
  25 % of max health, +5 % damage per level.
- Mob health grows by `MobLevelScaling` (8 %) per hero level above 1.
- A defeated mob drops its weapon with `DropChance` (25 %). The best weapon
  becomes the primary weapon.
- After `BossAfterKills` (12) kills the next encounter is the **Demon King**.
  Defeating him wins the game. If the hero loses or the battle runs out of
  time, the boss leaves and returns after `KillsPerLevel` more kills.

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

`go run ./cmd/simulate` plays 200 games per difficulty (seeds 1-200,
`--delay 0`, at most 200 turns):

| Code | Difficulty | Health | Regen | Enemy damage | Respawns | Win rate |
|---|---|---|---|---|---|---|
| 1 | Can I play, Daddy? | 1200 | 15 | x 0.6 | unlimited | 100.0 % |
| 2 | Don't hurt me | 1000 | 12 | x 0.8 | 12 | 99.0 % |
| 3 | Do or die | 1000 | 10 | x 1.0 | 6 | 67.0 % |
| 4 | Call me Terror | 900 | 8 | x 1.5 | 3 | 12.5 % |
| 5 | Mein Leben | 800 | 10 | x 1.5 | none (permadeath) | 1.0 % |

Other seed ranges stay within a few points:

| Difficulty | Seeds 1-200 | Seeds 1001-1200 | Seeds 5001-5200 |
|---|---|---|---|
| 1 Can I play, Daddy? | 100.0 % | 100.0 % | 100.0 % |
| 2 Don't hurt me | 99.0 % | 99.0 % | 98.5 % |
| 3 Do or die | 67.0 % | 69.0 % | 65.5 % |
| 4 Call me Terror | 12.5 % | 14.5 % | 14.5 % |
| 5 Mein Leben | 1.0 % | 1.5 % | 1.5 % |

On difficulty 3 (seeds 1-200) a game takes 58 turns and 3.5 deaths on
average. The test `TestBalanceTargets` checks the targets (difficulty 1 at
least 95 %, 2 at least 90 %, 3 from 55 % to below 90 %, 4 from 5 % to 35 %,
5 at most 5 %).

## Game data

Without `--data` the data folder is searched in this order:

1. `./resources/data` (start from `go/`)
2. `resources/data` next to the binary
3. `./go/resources/data` (start from the repository root)
4. `resources/data` in every folder above the binary (e.g. `go/bin/life-game`
   finds `go/resources/data`)

The files are parsed strictly: unknown fields are errors (also fields with
the wrong upper/lower case), with the file name and, for syntax errors, line
and column. `null` lists are empty lists, a file that only holds `null` is an
error, and JSON numbers must fit the field (a fraction like `"health": 1.5`
is an error). Then the whole catalog is checked and all problems are
reported at once.

### Embedded data (optional)

With the build tag `embedded` the JSON files are compiled into the binary, so
it also runs without the data folder. `go:embed` can only read files below
the package, so the data is copied first:

```bash
go generate ./internal/catalog            # copies resources/data to internal/catalog/embedded_data/
go build -tags embedded ./cmd/life-game
```

The copy is ignored by git; run `go generate` again after changing the data.
A data folder that is found (or given with `--data`) still wins over the
embedded data.

## Data format

Every file in a folder of `resources/data/` is one entity. Files are read in
alphabetical order. The catalog check reports:

- unknown weapons, enchantments, items, infos, events or effect names,
- duplicate names or difficulty codes, a missing `Hand`, a missing difficulty 3,
- not exactly one boss, no regular mob,
- `health <= 0`, `coolDown <= 0`, `damage < 0`, `durability` not `> 0` and not
  `-1`, negative effect values, an effect `group` that no item/info has.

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
items of group `revival_tools` are totems. Infos with the names
`Hidden Path`, `Bandit Rumor` and `Safe Rest` have effects (see Rules).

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
`BossAfterKills` kills.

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
- **New weapon:** add `weapons/<name>.json`. It can be found via
  `gain_weapon` and used by mobs.
- **New event:** add `events/<name>.json` with one of the effects above and
  put its name into `possibleEvents` of one or more locations.

Run `go test ./...` afterwards: the catalog tests load and validate all
files, and `go run ./cmd/simulate` shows whether the balance still fits.

## Structure

```
go.mod                  module life-game, standard library only
cmd/
  life-game/            command line options, exit codes
  simulate/             win rate simulation
internal/
  rules/                all game constants, rounding
  model/                Weapon, Enchantment, Item, Info, Event, Location,
                        Mob, Player; generic stacking (AddOrStack, FindByName)
  catalog/              loading of the JSON files, strict parsing,
                        validation, data folder search, embedded data
  battle/               time based battle
  effects/              event effects, info and Safe Rest modifiers
  console/              line input, EOF safe
  game/                 game loop (Game, Options, Outcome), status line,
                        summary
  testutil/             finds the data folder for the tests
  tools/copydata/       copy step for the embedded data (go generate)
resources/data/         game content as JSON
```

Design notes:

- All randomness comes from one `math/rand/v2` PCG generator per game,
  seeded with `--seed` and passed to the battle and the effects.
- The catalog resolves all names (weapons, enchantments, items, infos,
  events) once; the game works on copies of the templates.
- The game writes to an `io.Writer`; the program uses a buffered stdout
  that is flushed after each turn and before each question.
- The battle time in "... after 12.5 s of battle" always uses a dot, and line
  endings are always `\n`.

## Tests and simulation

```bash
go vet ./...
gofmt -l .
go test ./...                             # unit tests + integration tests
go test -short ./...                      # without the balance simulation
go generate ./internal/catalog && go test -tags embedded ./...
go run ./cmd/simulate                     # 200 games per difficulty, seeds 1-200
go run ./cmd/simulate 1001                # other first seed
go run ./cmd/simulate --data DIR          # other data folder
```

The tests cover loading and validating all JSON files (also broken copies
and invalid snippets), battle, weapon wear and breaking,
totem/respawn/permadeath, level up, info effects, console input and EOF,
command line parsing, reproducibility with a fixed seed, whole games with the
real data and the balance targets. CI runs them on Linux and Windows
(`.github/workflows/go.yml`).
