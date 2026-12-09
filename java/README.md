# life-game (Java)

A text based auto-battler for the terminal. You choose a difficulty, the hero
wanders from location to location, meets travelers, finds treasure and weapons
and fights monsters on their own. You watch. The journey ends when the hero
defeats the Demon King, dies for good or the turn limit is reached.

All content (weapons, enchantments, items, infos, events, locations, mobs and
difficulties) is loaded from JSON files in `resources/data/`, so new content
needs no code changes.

## Requirements

- JDK 17 or higher
- Jackson 2.17.0 in `lib/` (`jackson-core`, `jackson-databind`, `jackson-annotations`), included
- For the tests: `lib-test/junit-platform-console-standalone-1.10.2.jar`, included

## Build and run

Run from this folder (`java/`); the data is read from the relative path `resources/data/`.

Linux / macOS:

```bash
javac -cp "lib/*" -d out $(find src -name '*.java')
```

```bash
java -cp "out:lib/*" Main
```

Windows (PowerShell):

```powershell
javac -cp "lib/*" -d out (Get-ChildItem src -Recurse -Filter *.java).FullName
java -cp "out;lib/*" Main
```

A reproducible game without questions and pauses:

```bash
java -cp "out:lib/*" Main --seed 1 --difficulty 3 --name Test --delay 0 --max-turns 200
```

## Command line options

| Option | Meaning |
|---|---|
| `--seed N` | Random seed. The same seed (with the same options and data) replays the same game. |
| `--delay MS` | Pause after each turn in milliseconds. Default `300`, `0` for no pause. |
| `--difficulty N` | Difficulty code 1-5. Without it you are asked. |
| `--name X` | Hero name. Without it the difficulty's name is used or you are asked. |
| `--max-turns N` | End the game after N turns. Default: no limit. |
| `--help` | Show the options. |

Invalid options or broken data files end the program with exit code 1 and a message.
At the end of input (EOF) the game uses difficulty 3 and the difficulty's name, or "Hero".

## Rules

All numbers live in [`src/Service/Rules.java`](src/Service/Rules.java).

Each turn:

1. The hero arrives at a random location.
2. With `EVENT_CHANCE` (70 %) one of the location's events happens (damage, healing, treasure, a weapon, an enchantment, an info, a totem).
3. With `ENCOUNTER_CHANCE` (50 %) a mob attacks and a battle starts.
4. The hero regenerates `regenerationRate` health.
5. One status line is printed:
   `[Turn 12] Lv 4 | HP 1187/1331 | Iron Sword (231) | Kills 7 | Deaths 0 | Loot 3`

**Battle.** Time based: each side attacks in the rhythm of its weapon's `coolDown`, the hero strikes first.

- Hero damage = weapon damage x enchantment factor x level factor x random 0.9-1.1.
- Mob damage = weapon damage x enchantment factor x `enemyDamageMultiplier` of the difficulty
  x random 0.9-1.1 (mobs have no level factor; they get more health instead).
- The enchantment factor is the product of all enchantments, each to the power of its count
  (two times Sharpness +10 % = x 1.21). The same applies to cool down and durability.
- Every hit costs durability: 1 / durability factor. A weapon with `durability: -1` never breaks.
  When a weapon breaks, a spare copy (count > 1) is used, otherwise the best remaining weapon
  (damage per second) or, if nothing is left, `Hand`.
- Mobs regenerate `regenerationRate / 10` health per second of battle time.

**Progress.**

- Every `KILLS_PER_LEVEL` (2) kills the hero levels up: max health +10 %, heals 25 % of max health,
  +5 % damage per level.
- Mob health grows by `MOB_LEVEL_SCALING` (8 %) per hero level above 1.
- A defeated mob drops its weapon with `DROP_CHANCE` (25 %). The best weapon becomes the primary weapon.
- After `BOSS_AFTER_KILLS` (12) kills the next encounter is the **Demon King**. Defeating him wins the game.
  If the hero loses or the battle runs out of time, the boss leaves and returns after
  `KILLS_PER_LEVEL` more kills.

**Death.** When health drops to 0:

1. A **Totem Of Undying** in the inventory is used up and the hero rises with full health.
2. Otherwise the hero respawns with 50 % health (deaths + 1), as long as the difficulty allows
   respawns (`respawns` limit).
3. With `noRespawn` (permadeath) or no respawns left, the game is lost.

**Infos** learned from travelers work passively (each info is learned only once):

| Info | Effect |
|---|---|
| Hidden Path | `lose_health` damage x 0.5 |
| Bandit Rumor | `lose_health` damage x 0.75 |
| Safe Rest | regeneration x 2 in the village |

**End summary.** Result, name, difficulty, turns, level, kills, deaths, loot (items of group
`treasure`), health, weapons, enchantments, items and infos.

## Difficulties and balance

The test class [`test/Simulation.java`](test/Simulation.java) plays 200 games per difficulty
(seeds 1-200, `--delay 0`, at most 200 turns):

| Code | Difficulty | Health | Regen | Enemy damage | Respawns | Win rate |
|---|---|---|---|---|---|---|
| 1 | Can I play, Daddy? | 1200 | 15 | x 0.6 | unlimited | 100.0 % |
| 2 | Don't hurt me | 1000 | 12 | x 0.8 | 12 | 98.0 % |
| 3 | Do or die | 1000 | 10 | x 1.0 | 6 | 62.0 % |
| 4 | Call me Terror | 900 | 8 | x 1.5 | 3 | 13.5 % |
| 5 | Mein Leben | 800 | 10 | x 1.5 | none (permadeath) | 2.0 % |

With other seed ranges (1001-1200, 5001-5200) the rates stay within a few points
(difficulty 3: 62-68 %, difficulty 4: 13-17 %, difficulty 5: 0.5-2 %).

Print the table yourself (after building the tests, see below):

```bash
java -cp "out:out-test:lib/*:lib-test/*" Simulation
```

## Tests

```bash
./test.sh
```

compiles `src/` and `test/` and runs all JUnit tests: loading and validating all JSON files
(also broken copies), battle, weapon breaking, totem/respawn/permadeath, level up, info effects,
command line parsing, reproducibility with a fixed seed and the balance simulation.
CI runs the same on JDK 17 and 21 (`.github/workflows/build.yml`).

## Structure

```
src/
  Main.java              command line options, entry point
  Entities/              data classes and their rules
    Stackable            base for Item, Info, Enchantment, Weapon (name, count, addOrStack)
    Catalog              all loaded entities, lookup by name (returns copies), validation
    Player, MobEntity    hero and enemies; names from JSON are resolved via the Catalog
  Service/
    Instance             the game: turn loop, encounters, boss, status line, summary
    Battle               time based battle
    Effects              event effects and info effects
    Rules                all constants
    EntityRepository     generic JSON loading (loadAll(folder, class))
    Console              console input with one shared Scanner, EOF safe
test/                    JUnit tests and the balance simulation
resources/data/          game content as JSON
```

## Data format

Every file in a folder of `resources/data/` is one entity. Files are read in alphabetical
order. Unknown fields are an error (typos are reported with the file name and line), and the
whole catalog is checked when the game starts; all problems are reported at once:

- unknown weapons, enchantments, items, infos, events or effect names,
- duplicate names or difficulty codes, a missing `Hand`, a missing difficulty 3,
- not exactly one boss, no regular mob,
- `health <= 0`, `coolDown <= 0`, `damage < 0`, `durability` not `> 0` and not `-1`,
  negative effect values, an effect `group` that no item/info has.

### Weapons (`weapons/*.json`)

```json
{
  "name": "DiamondSword",
  "durability": 300,
  "damage": 20,
  "coolDown": 1.0
}
```

`durability` is the number of hits (`-1` = unbreakable, required), `coolDown` the seconds between hits.
Optional: `"lootable": false` for weapons that can not be found by `gain_weapon`
(`Hand`, the boss weapon). The weapon `Hand` must exist; it is the fallback.

### Enchantments (`enchantments/*.json`)

```json
{
  "name": "Fire",
  "description": "hotter",
  "change": { "durabilityIncrease": -10, "damageIncrease": 15, "coolDownIncrease": 10 }
}
```

Values are percent: `damageIncrease: 15` means +15 % damage, `coolDownIncrease: 10` means
10 % slower attacks, `durabilityIncrease: -10` means faster wear.

### Items and infos (`items/*.json`, `infos/*.json`)

```json
{ "name": "Gold Coin", "description": "A shiny gold coin.", "group": "treasure" }
```

The `group` connects them to events. Items of group `treasure` count as loot, items of group
`revival_tools` are totems. Infos with the names `Hidden Path`, `Bandit Rumor` and `Safe Rest`
have effects (see Rules).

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

`health` is also the maximum health. Optional: `"enchantments": ["Fire"]`. Exactly one mob
has `"boss": true` (the Demon King); it only appears after `BOSS_AFTER_KILLS` kills.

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

Optional: `name` (fixed hero name), `enchantments`, `items`, `infos` (start equipment by name),
`noRespawn: true` (permadeath), `respawns` (limit, missing = unlimited).

### Adding content

- **New mob:** add `mobs/<name>.json` with an existing weapon. It appears in encounters right away.
- **New weapon:** add `weapons/<name>.json`. It can be found via `gain_weapon` and used by mobs.
- **New event:** add `events/<name>.json` with one of the effects above and put its name into
  `possibleEvents` of one or more locations.

Run `./test.sh` afterwards: the catalog test loads and validates all files, and the
simulation shows whether the balance still fits.
