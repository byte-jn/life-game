# life-game (Java)

Rewrite of the original Python game. Entities, events, items, enchantments, mobs, locations and difficulty levels are loaded from JSON files in `resources/data/`.

## Requirements

- JDK 17 or higher
- Libraries in `lib/` (Jackson 2.17.0: `jackson-core`, `jackson-databind`, `jackson-annotations`)

## Build and run

Run from this folder (`java/`), because the data files are read from the relative path `resources/data/`.

Linux / macOS:

```bash
javac -cp "lib/*" -d out $(find src -name '*.java')
java -cp "out:lib/*" Main
```

Windows (PowerShell):

```powershell
javac -cp "lib/*" -d out (Get-ChildItem src -Recurse -Filter *.java).FullName
java -cp "out;lib/*" Main
```

In IntelliJ IDEA: open the `java/` folder, mark `src` as sources root, add the jars in `lib/` as libraries, run `Main`.

## Structure

```
src/
  Main.java            entry point
  Entities/            data classes (Player, Weapon, MobEntity, Event, ...)
  Service/             game loop (Instance), JSON loading (EntityRepository), helpers
resources/data/        game content as JSON (mobs, weapons, items, events, locations, ...)
```

Add content by adding a JSON file in the matching folder under `resources/data/`.
