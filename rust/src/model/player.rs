//! The hero and the difficulty templates it is created from.

use serde::Deserialize;

use super::{add_or_stack, contains_name, position_by_name, Enchantment, Info, Item, Weapon};
use crate::rules;

/// JSON form of a difficulty (files in `initialPlayer/`). Weapons,
/// enchantments, items and infos are given by name.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct DifficultyData {
    #[serde(default)]
    pub difficulty_slogan: String,
    #[serde(default)]
    pub difficulty: String,
    #[serde(default)]
    pub difficulty_code: i32,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub health: i32,
    #[serde(default)]
    pub regeneration_rate: i32,
    #[serde(default = "default_enemy_damage_multiplier")]
    pub enemy_damage_multiplier: f64,
    #[serde(default)]
    pub no_respawn: bool,
    /// Maximum number of respawns, missing = unlimited. Ignored with noRespawn.
    #[serde(default)]
    pub respawns: Option<i32>,
    #[serde(
        default,
        deserialize_with = "crate::model::null_as_empty",
        rename = "weapon"
    )]
    pub weapon_names: Vec<String>,
    #[serde(
        default,
        deserialize_with = "crate::model::null_as_empty",
        rename = "enchantments"
    )]
    pub enchantment_names: Vec<String>,
    #[serde(
        default,
        deserialize_with = "crate::model::null_as_empty",
        rename = "items"
    )]
    pub item_names: Vec<String>,
    #[serde(
        default,
        deserialize_with = "crate::model::null_as_empty",
        rename = "infos"
    )]
    pub info_names: Vec<String>,
}

fn default_enemy_damage_multiplier() -> f64 {
    1.0
}

/// Result of [`Player::check_death`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DeathOutcome {
    /// Health is above zero.
    Alive,
    /// A totem was used up, health is full again.
    Totem,
    /// The player respawned with half health.
    Respawn,
    /// Dead for good.
    Dead,
}

/// The hero with resolved weapons, enchantments, items and infos.
#[derive(Debug, Clone, PartialEq)]
pub struct Player {
    pub difficulty_slogan: String,
    pub difficulty: String,
    pub difficulty_code: i32,
    /// Empty if the difficulty names no hero.
    pub name: String,
    pub health: i32,
    pub max_health: i32,
    pub regeneration_rate: i32,
    pub enemy_damage_multiplier: f64,
    pub no_respawn: bool,
    pub respawns: Option<i32>,
    /// Never empty: holds at least the fallback weapon.
    pub weapons: Vec<Weapon>,
    /// Index of the primary weapon in `weapons`.
    pub primary: usize,
    pub enchantments: Vec<Enchantment>,
    pub items: Vec<Item>,
    pub infos: Vec<Info>,
    pub dead: bool,
    pub deaths: u32,
    pub level: u32,
    pub kills: u32,
}

impl Player {
    /// New level 1 player. `weapons` falls back to `fallback` if empty.
    pub fn new(
        data: DifficultyData,
        weapons: Vec<Weapon>,
        enchantments: Vec<Enchantment>,
        items: Vec<Item>,
        infos: Vec<Info>,
        fallback: &Weapon,
    ) -> Self {
        let mut player = Player {
            difficulty_slogan: data.difficulty_slogan,
            difficulty: data.difficulty,
            difficulty_code: data.difficulty_code,
            name: data.name.unwrap_or_default(),
            health: data.health,
            max_health: data.health,
            regeneration_rate: data.regeneration_rate,
            enemy_damage_multiplier: data.enemy_damage_multiplier,
            no_respawn: data.no_respawn,
            respawns: data.respawns,
            weapons,
            primary: 0,
            enchantments,
            items,
            infos,
            dead: false,
            deaths: 0,
            level: 1,
            kills: 0,
        };
        if player.weapons.is_empty() {
            player.weapons.push(fallback.clone());
        }
        player.primary = player.best_weapon();
        player
    }

    /// Index of the weapon with the highest damage per second (first wins on
    /// ties, empty stacks are skipped).
    pub fn best_weapon(&self) -> usize {
        let mut best: Option<usize> = None;
        for (index, weapon) in self.weapons.iter().enumerate() {
            let better = match best {
                None => true,
                Some(b) => weapon.damage_per_second() > self.weapons[b].damage_per_second(),
            };
            if weapon.count > 0 && better {
                best = Some(index);
            }
        }
        best.unwrap_or(0)
    }

    /// The weapon the player fights with.
    pub fn primary_weapon(&self) -> &Weapon {
        &self.weapons[self.primary]
    }

    /// Adds a weapon (stacking by name), drops the fallback weapon once a
    /// real weapon is owned and makes the best weapon primary.
    pub fn add_weapon(&mut self, weapon: Weapon) {
        add_or_stack(&mut self.weapons, weapon);
        if self.weapons.len() > 1 {
            if let Some(hand) = position_by_name(&self.weapons, rules::FALLBACK_WEAPON) {
                self.weapons.remove(hand);
            }
        }
        self.primary = self.best_weapon();
    }

    /// Removes a broken weapon; the best remaining one or the fallback
    /// weapon becomes primary.
    pub fn remove_broken_weapon(&mut self, index: usize, fallback: &Weapon) {
        if index < self.weapons.len() {
            self.weapons.remove(index);
        }
        if self.weapons.is_empty() {
            self.weapons.push(fallback.clone());
        }
        self.primary = self.best_weapon();
    }

    /// Damage factor from the level: 1 + LEVEL_DAMAGE_BONUS per level above 1.
    pub fn damage_factor(&self) -> f64 {
        1.0 + rules::LEVEL_DAMAGE_BONUS * (f64::from(self.level) - 1.0)
    }

    /// Sets the hero name.
    pub fn set_name(&mut self, name: &str) {
        self.name = name.to_string();
    }

    /// Heals by the amount, never above maxHealth. Does nothing when dead.
    pub fn heal(&mut self, amount: i32) {
        if amount <= 0 || self.dead {
            return;
        }
        self.health = self.max_health.min(self.health.saturating_add(amount));
    }

    /// Handles health <= 0: a totem is used up and heals to full health;
    /// without totem the player respawns with half health (deaths + 1),
    /// unless respawning is not possible, then the player is dead for good.
    pub fn check_death(&mut self) -> DeathOutcome {
        if self.dead {
            return DeathOutcome::Dead;
        }
        if self.health > 0 {
            return DeathOutcome::Alive;
        }
        let totem = self
            .items
            .iter()
            .position(|item| item.group.as_deref() == Some(rules::REVIVAL_GROUP) && item.count > 0);
        if let Some(index) = totem {
            let item = &mut self.items[index];
            item.count -= 1;
            if item.count == 0 {
                self.items.remove(index);
            }
            self.health = self.max_health;
            return DeathOutcome::Totem;
        }
        if self.can_respawn() {
            self.deaths += 1;
            self.health =
                rules::round_half_up(f64::from(self.max_health) * rules::RESPAWN_HEALTH).max(1);
            return DeathOutcome::Respawn;
        }
        self.health = 0;
        self.dead = true;
        DeathOutcome::Dead
    }

    /// True if the player may respawn once more.
    pub fn can_respawn(&self) -> bool {
        !self.no_respawn
            && self
                .respawns
                .map_or(true, |max| i64::from(self.deaths) < i64::from(max))
    }

    /// Respawns left, `None` for unlimited.
    pub fn respawns_left(&self) -> Option<u32> {
        if self.no_respawn {
            return Some(0);
        }
        self.respawns
            .map(|max| u32::try_from(max).unwrap_or(0).saturating_sub(self.deaths))
    }

    /// True until the player is dead for good.
    pub fn is_alive(&self) -> bool {
        !self.dead
    }

    /// Counts a kill. Every `KILLS_PER_LEVEL` kills the player levels up.
    /// Returns true on level up.
    pub fn add_kill(&mut self) -> bool {
        self.kills += 1;
        if self.kills % rules::KILLS_PER_LEVEL == 0 {
            self.level_up();
            return true;
        }
        false
    }

    /// maxHealth +LEVEL_HP_BONUS, heals LEVEL_UP_HEAL of maxHealth; the
    /// damage bonus comes from the level.
    pub fn level_up(&mut self) {
        self.level += 1;
        self.max_health =
            rules::round_half_up(f64::from(self.max_health) * (1.0 + rules::LEVEL_HP_BONUS));
        self.heal(rules::round_half_up(
            f64::from(self.max_health) * rules::LEVEL_UP_HEAL,
        ));
    }

    /// True if the player knows the info.
    pub fn knows(&self, info: &str) -> bool {
        contains_name(&self.infos, info)
    }

    /// Number of treasure items (group "treasure").
    pub fn loot_count(&self) -> u32 {
        self.items
            .iter()
            .filter(|item| item.group.as_deref() == Some(rules::TREASURE_GROUP))
            .map(|item| item.count)
            .sum()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hand() -> Weapon {
        let mut hand = Weapon::new("Hand", -1.0, 2.0, 0.8);
        hand.lootable = false;
        hand
    }

    fn data(json: &str) -> DifficultyData {
        serde_json::from_str(json).expect("valid difficulty")
    }

    fn player(json: &str) -> Player {
        Player::new(
            data(json),
            vec![Weapon::new("Sword", 100.0, 10.0, 1.2)],
            Vec::new(),
            Vec::new(),
            Vec::new(),
            &hand(),
        )
    }

    fn totem() -> Item {
        Item {
            name: "Totem Of Undying".into(),
            count: 1,
            description: String::new(),
            group: Some(rules::REVIVAL_GROUP.into()),
        }
    }

    #[test]
    fn level_up_every_two_kills() {
        let mut p = player(r#"{"health": 1000}"#);
        p.health = 500;
        assert!(!p.add_kill());
        assert!(p.add_kill());
        assert_eq!(p.level, 2);
        assert_eq!(p.max_health, 1100);
        // heals round(1100 * 0.25) = 275
        assert_eq!(p.health, 775);
        assert!((p.damage_factor() - 1.05).abs() < 1e-12);
    }

    #[test]
    fn level_up_heal_is_capped() {
        let mut p = player(r#"{"health": 1000}"#);
        p.level_up();
        assert_eq!(p.health, 1100);
    }

    #[test]
    fn totem_is_used_before_respawn() {
        let mut p = player(r#"{"health": 1000, "respawns": 1}"#);
        add_or_stack(&mut p.items, totem());
        p.health = 0;
        assert_eq!(p.check_death(), DeathOutcome::Totem);
        assert_eq!(p.health, 1000);
        assert!(p.items.is_empty());
        assert_eq!(p.deaths, 0);
    }

    #[test]
    fn respawn_with_half_health_until_limit() {
        let mut p = player(r#"{"health": 1000, "respawns": 1}"#);
        p.health = 0;
        assert_eq!(p.check_death(), DeathOutcome::Respawn);
        assert_eq!(p.health, 500);
        assert_eq!(p.deaths, 1);
        assert_eq!(p.respawns_left(), Some(0));
        p.health = 0;
        assert_eq!(p.check_death(), DeathOutcome::Dead);
        assert!(!p.is_alive());
        p.heal(100);
        assert_eq!(p.health, 0, "dead players do not heal");
    }

    #[test]
    fn unlimited_respawns_without_limit() {
        let mut p = player(r#"{"health": 1000}"#);
        for _ in 0..50 {
            p.health = 0;
            assert_eq!(p.check_death(), DeathOutcome::Respawn);
        }
        assert_eq!(p.respawns_left(), None);
    }

    #[test]
    fn permadeath_with_no_respawn() {
        let mut p = player(r#"{"health": 800, "noRespawn": true, "respawns": 5}"#);
        p.health = 0;
        assert_eq!(p.check_death(), DeathOutcome::Dead);
        assert_eq!(p.deaths, 0);
        assert_eq!(p.respawns_left(), Some(0));
    }

    #[test]
    fn hand_is_replaced_by_real_weapon_and_comes_back() {
        let mut p = Player::new(
            data(r#"{"health": 100}"#),
            Vec::new(),
            Vec::new(),
            Vec::new(),
            Vec::new(),
            &hand(),
        );
        assert_eq!(p.primary_weapon().name, "Hand");
        p.add_weapon(Weapon::new("Bow", 60.0, 8.0, 1.0));
        assert_eq!(p.weapons.len(), 1);
        assert_eq!(p.primary_weapon().name, "Bow");
        p.remove_broken_weapon(p.primary, &hand());
        assert_eq!(p.primary_weapon().name, "Hand");
    }

    #[test]
    fn best_weapon_becomes_primary() {
        let mut p = player(r#"{"health": 100}"#);
        p.add_weapon(Weapon::new("DiamondSword", 300.0, 20.0, 1.0));
        assert_eq!(p.primary_weapon().name, "DiamondSword");
        p.add_weapon(Weapon::new("Bow", 60.0, 8.0, 1.0));
        assert_eq!(p.primary_weapon().name, "DiamondSword");
        let primary = p.primary;
        p.remove_broken_weapon(primary, &hand());
        assert_eq!(p.primary_weapon().name, "Sword");
    }
}
