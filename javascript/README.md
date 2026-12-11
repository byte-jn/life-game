# life-game

A text based auto-battler for the terminal, written in JavaScript for
Node.js. You choose a difficulty, the hero wanders from location to location,
meets travelers, finds treasure and weapons and fights monsters on their own.
You watch. The journey ends when the hero defeats the Demon King, dies for
good or the turn limit is reached.

All content (weapons, enchantments, items, infos, events, locations, mobs and
difficulties) is loaded from JSON files in [`resources/data/`](resources/data/),
so new content needs no code changes (see [Data format](#data-format)).

## Requirements

- Node.js 20 or newer (no other dependencies, nothing to install)

## Run

```bash
cd javascript
npm start                                    # asks for difficulty and name
node bin/life-game.js --difficulty 3 --seed 42 --delay 0
node bin/life-game.js --help
```

A reproducible game without questions and pauses:

```bash
node bin/life-game.js --seed 1 --difficulty 3 --name Test --delay 0 --max-turns 200
```

`npm start -- --seed 1 --delay 0` passes options through npm. `npm link` (or
`npm install -g .`) installs the command `life-game`.

## Command line options

| Option | Meaning |
|---|---|
| `--seed N` | random seed, the same seed (with the same options and data) replays the same game (64 bit, negative allowed) |
| `--delay MS` | pause after each turn in milliseconds (default 300, `0` for no pause) |
| `--difficulty N` | difficulty code 1-5, skips the question |
| `--name X` | hero name, skips the question (otherwise the name of the difficulty is used or you are asked) |
| `--max-turns N` | end the game after N turns (default: no limit) |
| `--data DIR` | data folder (default: see below) |
| `--help` | show the help |

Without `--difficulty` and `--name` the game asks on the console. At the end
of the input (EOF) difficulty 3 is used, and the name of the difficulty or
"Hero". Errors (bad options, broken data, unknown difficulty) are printed as
`Error: ...` and end the program with exit code 1.

## Rules

All numbers live in [`src/rules.js`](src/rules.js).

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
- A battle ends after `MAX_BATTLE_SECONDS` (600) seconds of battle time at the
  latest; the hero flees.

**Progress.**

- Every `KILLS_PER_LEVEL` (2) kills the hero levels up: max health +10 %,
  heals 25 % of max health, +5 % damage per level.
- Mob health grows by `MOB_LEVEL_SCALING` (8 %) per hero level above 1.
- A defeated mob drops its weapon with `DROP_CHANCE` (25 %). The best weapon
  becomes the primary weapon.
- After `BOSS_AFTER_KILLS` (12) kills the next encounter is the **Demon King**.
  Defeating him wins the game. If the hero loses or the battle runs out of
  time, the boss leaves and returns after `KILLS_PER_LEVEL` more kills.

**Death.** When health drops to 0:

1. A **Totem Of Undying** in the inventory is used up and the hero rises with
   full health.
2. Otherwise the hero respawns with 50 % health (deaths + 1), as long as the
   difficulty allows respawns (`respawns` limit).
3. With `noRespawn` (permadeath) or no respawns left, the game is lost.

**Infos** learned from travelers work passively (each info is learned only once):

| Info | Effect |
|---|---|
| Hidden Path | `lose_health` damage x 0.5 |
| Bandit Rumor | `lose_health` damage x 0.75 |
| Safe Rest | regeneration x 2 in the village |

**End summary.** Result, name, difficulty, turns, level, kills, deaths, loot
(items of group `treasure`), health, weapons, enchantments, items and infos.

## Difficulties and balance

`npm run simulate` plays 200 games per difficulty (seeds 1-200, no delay, at
most 200 turns):

| Code | Difficulty | Health | Regen | Enemy damage | Respawns | Win rate |
|---|---|---|---|---|---|---|
| 1 | Can I play, Daddy? | 1200 | 15 | x 0.6 | unlimited | 100.0 % |
| 2 | Don't hurt me | 1000 | 12 | x 0.8 | 12 | 100.0 % |
| 3 | Do or die | 1000 | 10 | x 1.0 | 6 | 64.0 % |
| 4 | Call me Terror | 900 | 8 | x 1.5 | 3 | 10.5 % |
| 5 | Mein Leben | 800 | 10 | x 1.5 | none (permadeath) | 0.5 % |

## Game data

The game data lives in [`resources/data/`](resources/data/). Without `--data`
the folder is searched in this order:

1. `./resources/data` (start from `javascript/`)
2. next to the program: `<package dir>/resources/data` (the folder above
   `src/`, so the game finds its data from any working directory)
3. `./javascript/resources/data` (start from the root of the repository)

## Data format

Every file in a folder of `resources/data/` is one entity. Files are read in
alphabetical order. Unknown fields are errors (typos are reported with the
file name and line), `null` lists are empty lists, and the whole catalog is
checked when the game starts; all problems are reported at once:

- unknown weapons, enchantments, items, infos, events or effect names,
- duplicate names or difficulty codes, a missing `Hand`, a missing difficulty 3,
- not exactly one boss, no regular mob,
- `health <= 0`, `coolDown <= 0`, `damage < 0`, `durability` not `> 0` and not
  `-1`, negative effect values, an effect `group` that no item/info has,
- wrong JSON types: a string where a number is expected (`"health": "100"`) or
  a fraction for a whole number field (`"health": 1.5`).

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

`possibleEvents` are event names. The location `village` is where Safe Rest works.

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
  are found by events whose effect `group` matches their `group`.
- **New event:** add `events/<name>.json` with one of the effects above and put
  its name into `possibleEvents` of one or more locations.
- **New location:** add `locations/<name>.json` with existing event names.
- **New difficulty:** add `initialPlayer/<n>_<Name>.json` with an unused
  `difficultyCode`.

Run `npm test` afterwards: the catalog tests load and validate all files.
`npm run simulate` shows whether the balance still fits. Changed content also
changes the games of a seed, so the stored reference games and the reference
table (see [Tests](#tests)) have to be made again after a change of the data.

## Architecture

```
package.json        "life-game", ES modules, no dependencies, bin entry
bin/
  life-game.js      command line entry point
  simulate.js       win rate simulation
resources/data/     game content as JSON
src/
  rules.js          all game constants, rounding and number format
  rng.js            seeded random number generator (xoshiro128**)
  reference-random.js  the reference random generator (a 48-bit linear
                    congruential generator), to replay the reference games
  errors.js         DataError, UsageError
  model.js          Weapon, Enchantment, Item, Info, Event, EventEffect,
                    Location, Mob, Player; stacking helpers
  catalog.js        loading of the JSON files with a small schema, validation,
                    data folder search
  battle.js         time based battle
  effects.js        event effects, info and Safe Rest modifiers
  console.js        line input with readline, EOF as null
  game.js           game loop (Game, GameOptions, GameOutcome), status line,
                    summary
  output.js         output helpers (println, NULL_OUTPUT)
  cli.js            option parsing and main()
  index.js          public API
test/               unit and integration tests (node:test)
test-helpers/       shared test code and the stored reference games
```

Design notes:

- Plain ES modules with JSDoc types and `// @ts-check`; the code passes
  `tsc --checkJs --strict`, but TypeScript is not needed to run or test it.
- All randomness comes from one generator per game, created from `--seed`
  (without a seed from `crypto.randomBytes`): xoshiro128** seeded with
  SplitMix64.
- The game output goes to any object with `write(text)`, the questions to a
  `Console`; the tests use in-memory versions of both.
- The output always uses `\n` as line end.

## Tests

```bash
npm test                      # node --test: unit and integration tests
```

117 tests: random generators, model (stacking, wear, level up, totem,
respawn, permadeath), JSON loading and validation (in-memory data and broken
copies of the data folder), battle, effects, console, game loop, command line
parsing, whole games with the game data, the program itself, the balance
targets and the reference games.

The reference games guard the game logic: with the reference random generator
(`src/reference-random.js`, a 48-bit linear congruential generator) a game
must print exactly the text stored in `test-helpers/reference-games/`
(`test/reference-parity.test.js`), and the simulation must print the
reference table below.

## Simulation

```bash
npm run simulate                            # 200 games per difficulty, seeds 1-200
node bin/simulate.js 1001                   # other first seed
node bin/simulate.js --reference-random     # with the reference random generator
```

Win rates (200 games, at most 200 turns, no delay):

| Difficulty | Seeds 1-200 | Seeds 1001-1200 | Seeds 5001-5200 | Reference generator, seeds 1-200 |
|---|---|---|---|---|
| 1 Can I play, Daddy? | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| 2 Don't hurt me | 100.0 % | 99.5 % | 96.5 % | 98.0 % |
| 3 Do or die | 64.0 % | 66.5 % | 60.0 % | 62.0 % |
| 4 Call me Terror | 10.5 % | 14.5 % | 15.5 % | 13.5 % |
| 5 Mein Leben | 0.5 % | 1.0 % | 2.5 % | 2.0 % |

The numbers differ per seed range and generator, but stay within a few points.
`node bin/simulate.js --reference-random` prints exactly the reference column
(100.0 / 98.0 / 62.0 / 13.5 / 2.0 %); `test/balance.test.js` checks it.
