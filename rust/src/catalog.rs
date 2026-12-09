//! Loading and validation of the game data (the JSON files shared with the
//! Java version).

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;

use crate::error::{GameError, Result};
use crate::model::{
    add_or_stack, find_by_name, DifficultyData, Enchantment, Event, EventData, EventEffect, Info,
    Item, Location, Mob, MobData, Player, Stackable, Weapon, KNOWN_EFFECTS,
};
use crate::rules::{DEFAULT_DIFFICULTY, FALLBACK_WEAPON};

/// Sub folders of the data folder, in loading order.
pub const FOLDERS: [&str; 8] = [
    "mobs",
    "weapons",
    "enchantments",
    "items",
    "infos",
    "locations",
    "events",
    "initialPlayer",
];

/// The raw content of all JSON files, before references are checked.
#[derive(Debug, Clone, Default)]
pub struct CatalogData {
    pub mobs: Vec<MobData>,
    pub weapons: Vec<Weapon>,
    pub enchantments: Vec<Enchantment>,
    pub items: Vec<Item>,
    pub infos: Vec<Info>,
    pub locations: Vec<Location>,
    pub events: Vec<EventData>,
    pub players: Vec<DifficultyData>,
}

fn parse<T: DeserializeOwned>(path: &str, contents: &str) -> Result<T> {
    serde_json::from_str(contents).map_err(|source| GameError::Json {
        path: path.to_string(),
        source,
    })
}

impl CatalogData {
    /// Parses one JSON file of the given sub folder. `path` is only used in
    /// error messages.
    pub fn add_file(&mut self, folder: &str, path: &str, contents: &str) -> Result<()> {
        match folder {
            "mobs" => self.mobs.push(parse(path, contents)?),
            "weapons" => self.weapons.push(parse(path, contents)?),
            "enchantments" => self.enchantments.push(parse(path, contents)?),
            "items" => self.items.push(parse(path, contents)?),
            "infos" => self.infos.push(parse(path, contents)?),
            "locations" => self.locations.push(parse(path, contents)?),
            "events" => self.events.push(parse(path, contents)?),
            "initialPlayer" => self.players.push(parse(path, contents)?),
            _ => {
                return Err(GameError::DataFolderNotFound(format!(
                    "{folder} (unknown folder)"
                )))
            }
        }
        Ok(())
    }

    /// Reads every `*.json` file of the sub folders of `dir`, sorted by file name.
    pub fn read_dir(dir: &Path) -> Result<Self> {
        let mut data = CatalogData::default();
        for folder in FOLDERS {
            for path in json_files(&dir.join(folder))? {
                let contents = fs::read_to_string(&path).map_err(|source| GameError::Read {
                    path: path.clone(),
                    source,
                })?;
                data.add_file(folder, &path.display().to_string(), &contents)?;
            }
        }
        Ok(data)
    }
}

/// Data folders tried when no `--data` is given, in this order:
/// `./resources/data`, `../java/resources/data`, then next to the binary
/// (`<exe dir>/resources/data`, and `java/resources/data` or
/// `resources/data` in the folders above the binary).
pub fn default_data_dirs() -> Vec<PathBuf> {
    let mut dirs = vec![
        PathBuf::from("resources").join("data"),
        PathBuf::from("..")
            .join("java")
            .join("resources")
            .join("data"),
    ];
    if let Some(exe_dir) = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
    {
        for dir in exe_dir.ancestors() {
            dirs.push(dir.join("resources").join("data"));
            dirs.push(dir.join("java").join("resources").join("data"));
        }
    }
    dirs
}

/// First existing folder of [`default_data_dirs`].
pub fn find_data_dir() -> Option<PathBuf> {
    default_data_dirs().into_iter().find(|dir| dir.is_dir())
}

/// Loads the catalog from `--data`, else from the first default folder that
/// exists. With the feature `embedded` the data compiled into the binary is
/// used when no folder is found.
pub fn load_catalog(data: Option<&Path>) -> Result<Catalog> {
    if let Some(dir) = data {
        return Catalog::load(dir);
    }
    match find_data_dir() {
        Some(dir) => Catalog::load(&dir),
        None => load_fallback(),
    }
}

#[cfg(feature = "embedded")]
fn load_fallback() -> Result<Catalog> {
    embedded()
}

#[cfg(not(feature = "embedded"))]
fn load_fallback() -> Result<Catalog> {
    Err(GameError::DataFolderNotFound(
        "tried ./resources/data, ../java/resources/data and the folders of the binary \
         (use --data <dir>)"
            .to_string(),
    ))
}

/// The JSON files compiled into the binary: (folder, file name, contents).
#[cfg(feature = "embedded")]
mod embedded_files {
    include!(concat!(env!("OUT_DIR"), "/embedded_data.rs"));
}

/// Catalog from the JSON files compiled into the binary.
#[cfg(feature = "embedded")]
pub fn embedded() -> Result<Catalog> {
    let mut data = CatalogData::default();
    for (folder, file, contents) in embedded_files::FILES {
        data.add_file(folder, &format!("<embedded>/{folder}/{file}"), contents)?;
    }
    Catalog::new(data)
}

/// `*.json` files of a folder, sorted by file name.
fn json_files(folder: &Path) -> Result<Vec<PathBuf>> {
    if !folder.is_dir() {
        return Err(GameError::DataFolderNotFound(folder.display().to_string()));
    }
    let entries = fs::read_dir(folder).map_err(|source| GameError::Read {
        path: folder.to_path_buf(),
        source,
    })?;
    let mut files = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|source| GameError::Read {
            path: folder.to_path_buf(),
            source,
        })?;
        let path = entry.path();
        if path.extension().is_some_and(|ext| ext == "json") && path.is_file() {
            files.push(path);
        }
    }
    files.sort_by(|a, b| a.file_name().cmp(&b.file_name()));
    Ok(files)
}

/// All entities, checked and resolved. Lookups return copies, so the game
/// never changes the templates.
#[derive(Debug, Clone)]
pub struct Catalog {
    weapons: Vec<Weapon>,
    enchantments: Vec<Enchantment>,
    items: Vec<Item>,
    infos: Vec<Info>,
    locations: Vec<Location>,
    events: Vec<Event>,
    mobs: Vec<Mob>,
    players: Vec<Player>,
    boss: usize,
    fallback: Weapon,
}

impl Catalog {
    /// Loads and validates the data folder.
    pub fn load(dir: &Path) -> Result<Self> {
        Catalog::new(CatalogData::read_dir(dir)?)
    }

    /// Checks references between the files and resolves names. All problems
    /// are collected and reported in one error.
    pub fn new(data: CatalogData) -> Result<Self> {
        let mut errors = Vec::new();
        let fallback = find_by_name(&data.weapons, FALLBACK_WEAPON).cloned();
        if fallback.is_none() {
            errors.push(format!("weapon '{FALLBACK_WEAPON}' (fallback) is missing"));
        }
        if data.players.is_empty() {
            errors.push("no difficulty in initialPlayer/".to_string());
        }
        check_unique(
            &mut errors,
            "weapon",
            data.weapons.iter().map(|w| w.name.as_str()),
        );
        check_unique(
            &mut errors,
            "enchantment",
            data.enchantments.iter().map(|e| e.name.as_str()),
        );
        check_unique(
            &mut errors,
            "item",
            data.items.iter().map(|i| i.name.as_str()),
        );
        check_unique(
            &mut errors,
            "info",
            data.infos.iter().map(|i| i.name.as_str()),
        );
        check_unique(
            &mut errors,
            "mob",
            data.mobs.iter().map(|m| m.name.as_str()),
        );
        check_unique(
            &mut errors,
            "location",
            data.locations.iter().map(|l| l.name.as_str()),
        );
        check_unique(
            &mut errors,
            "event",
            data.events.iter().map(|e| e.name.as_str()),
        );
        check_difficulties(&mut errors, &data.players);
        for weapon in &data.weapons {
            if weapon.damage < 0.0 || weapon.cool_down <= 0.0 {
                errors.push(format!(
                    "weapon '{}' needs damage >= 0 and coolDown > 0",
                    weapon.name
                ));
            }
            if !weapon.is_unbreakable() && weapon.durability <= 0.0 {
                errors.push(format!(
                    "weapon '{}' needs durability > 0 or -1 (unbreakable)",
                    weapon.name
                ));
            }
        }
        for enchantment in &data.enchantments {
            if enchantment.change.is_none() {
                errors.push(format!("enchantment '{}' has no change", enchantment.name));
            }
        }
        for mob in &data.mobs {
            if mob.health <= 0 || mob.regeneration_rate < 0 {
                errors.push(format!(
                    "mob '{}' needs health > 0 and regenerationRate >= 0",
                    mob.name
                ));
            }
        }
        let bosses = data.mobs.iter().filter(|mob| mob.boss).count();
        if bosses != 1 {
            errors.push(format!(
                "expected exactly one mob with \"boss\": true, found {bosses}"
            ));
        }
        if data.mobs.len() == bosses {
            errors.push("no regular mob in mobs/".to_string());
        }
        if data.locations.is_empty() {
            errors.push("no location in locations/".to_string());
        }

        let mut events = Vec::new();
        for event in &data.events {
            let Some(effect) = event.effect.clone() else {
                errors.push(format!("event '{}' has no effect", event.name));
                continue;
            };
            let value = effect.value;
            match EventEffect::try_from(effect) {
                Ok(effect) => {
                    if value < 0 {
                        errors.push(format!(
                            "event '{}' has a negative effect value",
                            event.name
                        ));
                    }
                    check_group(&mut errors, &event.name, &effect, &data);
                    events.push(Event {
                        name: event.name.clone(),
                        description: event.description.clone(),
                        effect,
                    });
                }
                Err(unknown) => errors.push(format!(
                    "event '{}' has unknown effect '{unknown}', known: [{}]",
                    event.name,
                    KNOWN_EFFECTS.join(", ")
                )),
            }
        }
        for location in &data.locations {
            for event in &location.possible_events {
                if !data.events.iter().any(|known| &known.name == event) {
                    errors.push(format!(
                        "location '{}' uses unknown event '{event}'",
                        location.name
                    ));
                }
            }
        }

        let mut mobs = Vec::new();
        for mob in data.mobs {
            let owner = format!("mob '{}'", mob.name);
            let weapons = resolve(
                &mut errors,
                &owner,
                "weapon",
                &mob.weapon_names,
                &data.weapons,
            );
            let enchantments = resolve(
                &mut errors,
                &owner,
                "enchantment",
                &mob.enchantment_names,
                &data.enchantments,
            );
            mobs.push(Mob::new(mob, weapons, enchantments));
        }

        let mut players = Vec::new();
        for player in data.players {
            let owner = format!("difficulty {}", player.difficulty_code);
            let weapons = resolve(
                &mut errors,
                &owner,
                "weapon",
                &player.weapon_names,
                &data.weapons,
            );
            let enchantments = resolve(
                &mut errors,
                &owner,
                "enchantment",
                &player.enchantment_names,
                &data.enchantments,
            );
            let items = resolve(&mut errors, &owner, "item", &player.item_names, &data.items);
            let infos = resolve(&mut errors, &owner, "info", &player.info_names, &data.infos);
            if let Some(fallback) = &fallback {
                players.push(Player::new(
                    player,
                    weapons,
                    enchantments,
                    items,
                    infos,
                    fallback,
                ));
            }
        }

        let boss = mobs.iter().position(|mob| mob.boss);
        match (fallback, boss) {
            (Some(fallback), Some(boss)) if errors.is_empty() => Ok(Catalog {
                weapons: data.weapons,
                enchantments: data.enchantments,
                items: data.items,
                infos: data.infos,
                locations: data.locations,
                events,
                mobs,
                players,
                boss,
                fallback,
            }),
            _ => Err(GameError::InvalidData(errors)),
        }
    }

    /// Copy of the fallback weapon ("Hand").
    pub fn fallback_weapon(&self) -> Weapon {
        self.fallback.clone()
    }

    /// Copy of the weapon with the given name.
    pub fn weapon(&self, name: &str) -> Option<Weapon> {
        find_by_name(&self.weapons, name).cloned()
    }

    /// Event by name.
    pub fn event(&self, name: &str) -> Option<&Event> {
        self.events.iter().find(|event| event.name == name)
    }

    /// New level 1 player for the difficulty code, `None` if unknown.
    pub fn new_player(&self, difficulty_code: i32) -> Option<Player> {
        self.players
            .iter()
            .find(|player| player.difficulty_code == difficulty_code)
            .cloned()
    }

    /// The difficulty templates, sorted by file name.
    pub fn players(&self) -> &[Player] {
        &self.players
    }

    /// All mobs including the boss.
    pub fn mobs(&self) -> &[Mob] {
        &self.mobs
    }

    /// Mobs for normal encounters (no boss).
    pub fn regular_mobs(&self) -> Vec<&Mob> {
        self.mobs.iter().filter(|mob| !mob.boss).collect()
    }

    /// The boss (validated to exist exactly once).
    pub fn boss(&self) -> &Mob {
        &self.mobs[self.boss]
    }

    pub fn weapons(&self) -> &[Weapon] {
        &self.weapons
    }

    pub fn enchantments(&self) -> &[Enchantment] {
        &self.enchantments
    }

    pub fn items(&self) -> &[Item] {
        &self.items
    }

    pub fn infos(&self) -> &[Info] {
        &self.infos
    }

    pub fn locations(&self) -> &[Location] {
        &self.locations
    }

    pub fn events(&self) -> &[Event] {
        &self.events
    }
}

/// Reports names that are blank or used twice.
fn check_unique<'a>(errors: &mut Vec<String>, kind: &str, names: impl Iterator<Item = &'a str>) {
    let mut seen = HashSet::new();
    for name in names {
        if name.trim().is_empty() {
            errors.push(format!("{kind} without name"));
        } else if !seen.insert(name) {
            errors.push(format!("{kind} '{name}' exists twice"));
        }
    }
}

/// Checks codes and numbers of the difficulties.
fn check_difficulties(errors: &mut Vec<String>, players: &[DifficultyData]) {
    let mut codes = HashSet::new();
    for player in players {
        let code = player.difficulty_code;
        if !codes.insert(code) {
            errors.push(format!("difficulty code {code} is used twice"));
        }
        if player.health <= 0 {
            errors.push(format!("difficulty {code} needs health > 0"));
        }
        if player.regeneration_rate < 0 || player.enemy_damage_multiplier < 0.0 {
            errors.push(format!(
                "difficulty {code} has a negative regenerationRate or enemyDamageMultiplier"
            ));
        }
        if player.respawns.is_some_and(|respawns| respawns < 0) {
            errors.push(format!("difficulty {code} has negative respawns"));
        }
    }
    if !players.is_empty() && !codes.contains(&DEFAULT_DIFFICULTY) {
        errors.push(format!(
            "default difficulty {DEFAULT_DIFFICULTY} is missing"
        ));
    }
}

/// A group filter of gain_item / gain_info must match at least one entry.
fn check_group(errors: &mut Vec<String>, event: &str, effect: &EventEffect, data: &CatalogData) {
    let (group, found) = match effect {
        EventEffect::GainItem {
            group: Some(group), ..
        } => (
            group,
            data.items.iter().any(|i| i.group.as_ref() == Some(group)),
        ),
        EventEffect::GainInfo {
            group: Some(group), ..
        } => (
            group,
            data.infos.iter().any(|i| i.group.as_ref() == Some(group)),
        ),
        _ => return,
    };
    if !found {
        errors.push(format!(
            "event '{event}' uses group '{group}', but nothing has this group"
        ));
    }
}

/// Resolves names to stacked copies; unknown names are reported in `errors`.
fn resolve<T: Stackable + Clone>(
    errors: &mut Vec<String>,
    owner: &str,
    kind: &str,
    names: &[String],
    known: &[T],
) -> Vec<T> {
    let mut result = Vec::new();
    for name in names {
        match find_by_name(known, name) {
            Some(entry) => {
                add_or_stack(&mut result, entry.clone());
            }
            None => errors.push(format!("{owner} uses unknown {kind} '{name}'")),
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A small, valid data set.
    fn valid() -> Vec<(&'static str, &'static str)> {
        vec![
            (
                "weapons",
                r#"{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}"#,
            ),
            (
                "weapons",
                r#"{"name": "Sword", "durability": 100, "damage": 10, "coolDown": 1.2}"#,
            ),
            (
                "enchantments",
                r#"{"name": "Fire", "description": "hot", "change": {"damageIncrease": 15}}"#,
            ),
            ("items", r#"{"name": "Gold Coin", "group": "treasure"}"#),
            ("infos", r#"{"name": "Hidden Path", "group": "traveler"}"#),
            (
                "events",
                r#"{"name": "ambush", "description": "Bandits!", "effect": {"name": "lose_health", "value": 10}}"#,
            ),
            (
                "locations",
                r#"{"name": "forest", "description": "trees", "possibleEvents": ["ambush"]}"#,
            ),
            (
                "mobs",
                r#"{"name": "zombie", "health": 150, "regenerationRate": 10, "weapon": ["Sword"]}"#,
            ),
            (
                "mobs",
                r#"{"name": "Demon King", "health": 1400, "weapon": ["Sword"], "boss": true}"#,
            ),
            (
                "initialPlayer",
                r#"{"difficultySlogan": "Do or die", "difficulty": "normal", "difficultyCode": 3, "health": 1000, "weapon": ["Sword"], "enchantments": ["Fire"], "items": ["Gold Coin"], "infos": ["Hidden Path"]}"#,
            ),
        ]
    }

    fn build(files: &[(&str, &str)]) -> Result<Catalog> {
        let mut data = CatalogData::default();
        for (index, (folder, json)) in files.iter().enumerate() {
            data.add_file(folder, &format!("{folder}/{index}.json"), json)?;
        }
        Catalog::new(data)
    }

    fn errors(files: &[(&str, &str)]) -> Vec<String> {
        match build(files) {
            Err(GameError::InvalidData(errors)) => errors,
            other => panic!("expected invalid data, got {other:?}"),
        }
    }

    fn replace(folder: &str, json: &'static str) -> Vec<(&'static str, &'static str)> {
        let mut files = valid();
        let index = files
            .iter()
            .position(|(f, _)| *f == folder)
            .expect("folder exists");
        files[index].1 = json;
        files
    }

    #[test]
    fn valid_data_loads_and_resolves() {
        let catalog = build(&valid()).expect("valid data");
        assert_eq!(catalog.regular_mobs().len(), 1);
        assert_eq!(catalog.boss().name, "Demon King");
        let player = catalog.new_player(3).expect("difficulty 3");
        assert_eq!(player.primary_weapon().name, "Sword");
        assert_eq!(player.enchantments.len(), 1);
        assert_eq!(player.loot_count(), 1);
        assert!(player.knows("Hidden Path"));
        assert!(catalog.new_player(9).is_none());
    }

    #[test]
    fn unknown_json_field_is_an_error() {
        let files = replace("items", r#"{"name": "Gold Coin", "groop": "treasure"}"#);
        let error = build(&files).expect_err("unknown field");
        assert!(matches!(error, GameError::Json { .. }), "{error}");
        assert!(error.to_string().contains("groop"), "{error}");
    }

    #[test]
    fn malformed_json_is_an_error() {
        let files = replace("locations", r#"{"name": "forest","#);
        assert!(matches!(build(&files), Err(GameError::Json { .. })));
    }

    #[test]
    fn unknown_effect_is_reported() {
        let files = replace(
            "events",
            r#"{"name": "ambush", "effect": {"name": "teleport", "value": 1}}"#,
        );
        let errors = errors(&files);
        assert_eq!(errors.len(), 1);
        assert!(
            errors[0].contains("unknown effect 'teleport'"),
            "{errors:?}"
        );
    }

    #[test]
    fn event_without_effect_is_reported() {
        let files = replace("events", r#"{"name": "ambush"}"#);
        assert_eq!(errors(&files), vec!["event 'ambush' has no effect"]);
    }

    #[test]
    fn unknown_references_are_collected() {
        let mut files = valid();
        files.push((
            "locations",
            r#"{"name": "lake", "possibleEvents": ["flood"]}"#,
        ));
        files.push((
            "mobs",
            r#"{"name": "ghost", "health": 5, "weapon": ["Laser"], "enchantments": ["Ice"]}"#,
        ));
        files.push((
            "initialPlayer",
            r#"{"difficultyCode": 9, "health": 5, "weapon": ["Gun"], "enchantments": ["Ice"], "items": ["Ring"], "infos": ["Map"]}"#,
        ));
        let errors = errors(&files);
        assert_eq!(
            errors,
            vec![
                "location 'lake' uses unknown event 'flood'",
                "mob 'ghost' uses unknown weapon 'Laser'",
                "mob 'ghost' uses unknown enchantment 'Ice'",
                "difficulty 9 uses unknown weapon 'Gun'",
                "difficulty 9 uses unknown enchantment 'Ice'",
                "difficulty 9 uses unknown item 'Ring'",
                "difficulty 9 uses unknown info 'Map'",
            ]
        );
    }

    #[test]
    fn missing_hand_boss_and_content_are_reported() {
        let files: Vec<_> = valid()
            .into_iter()
            .filter(|(folder, json)| {
                !matches!(*folder, "locations" | "initialPlayer") && !json.contains("Hand")
            })
            .map(|(folder, json)| {
                if json.contains("Demon King") {
                    (
                        "mobs",
                        r#"{"name": "Demon King", "health": 9, "boss": false}"#,
                    )
                } else {
                    (folder, json)
                }
            })
            .collect();
        let errors = errors(&files);
        assert_eq!(
            errors,
            vec![
                "weapon 'Hand' (fallback) is missing",
                "no difficulty in initialPlayer/",
                "expected exactly one mob with \"boss\": true, found 0",
                "no location in locations/",
            ]
        );
        let message = GameError::InvalidData(errors).to_string();
        assert!(message.starts_with("Invalid game data:\n  - weapon 'Hand'"));
    }

    #[test]
    fn two_bosses_and_no_regular_mob_are_reported() {
        let mut files: Vec<_> = valid()
            .into_iter()
            .filter(|(_, json)| !json.contains("zombie"))
            .collect();
        files.push(("mobs", r#"{"name": "Lich", "health": 9, "boss": true}"#));
        assert_eq!(
            errors(&files),
            vec![
                "expected exactly one mob with \"boss\": true, found 2",
                "no regular mob in mobs/",
            ]
        );
    }

    #[test]
    fn duplicates_and_bad_numbers_are_reported() {
        let mut files = valid();
        files.push((
            "weapons",
            r#"{"name": "Sword", "durability": 0, "damage": -1, "coolDown": 0}"#,
        ));
        files.push(("enchantments", r#"{"name": "Ice"}"#));
        files.push(("items", r#"{"name": " "}"#));
        files.push((
            "mobs",
            r#"{"name": "zombie", "health": 0, "regenerationRate": -1}"#,
        ));
        files.push((
            "events",
            r#"{"name": "ambush", "effect": {"name": "heal", "value": -3}}"#,
        ));
        files.push((
            "events",
            r#"{"name": "rumor", "effect": {"name": "gain_info", "value": 1, "group": "gossip"}}"#,
        ));
        files.push((
            "initialPlayer",
            r#"{"difficultyCode": 3, "health": 0, "regenerationRate": -1, "respawns": -2}"#,
        ));
        assert_eq!(
            errors(&files),
            vec![
                "weapon 'Sword' exists twice",
                "item without name",
                "mob 'zombie' exists twice",
                "event 'ambush' exists twice",
                "difficulty code 3 is used twice",
                "difficulty 3 needs health > 0",
                "difficulty 3 has a negative regenerationRate or enemyDamageMultiplier",
                "difficulty 3 has negative respawns",
                "weapon 'Sword' needs damage >= 0 and coolDown > 0",
                "weapon 'Sword' needs durability > 0 or -1 (unbreakable)",
                "enchantment 'Ice' has no change",
                "mob 'zombie' needs health > 0 and regenerationRate >= 0",
                "event 'ambush' has a negative effect value",
                "event 'rumor' uses group 'gossip', but nothing has this group",
            ]
        );
    }

    #[test]
    fn default_difficulty_must_exist() {
        let files = replace(
            "initialPlayer",
            r#"{"difficultyCode": 2, "health": 100, "weapon": ["Sword"]}"#,
        );
        assert_eq!(errors(&files), vec!["default difficulty 3 is missing"]);
    }

    #[test]
    fn null_lists_are_empty_and_null_files_are_errors() {
        let files = replace("locations", r#"{"name": "forest", "possibleEvents": null}"#);
        let catalog = build(&files).expect("null list is an empty list");
        assert!(catalog.locations()[0].possible_events.is_empty());

        let mut data = CatalogData::default();
        let error = data
            .add_file("mobs", "mobs/zombie.json", "null")
            .expect_err("null file");
        assert!(error.to_string().contains("mobs/zombie.json"), "{error}");
    }
}
