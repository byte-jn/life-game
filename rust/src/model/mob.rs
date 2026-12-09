//! Enemies.

use serde::Deserialize;

use super::{Enchantment, Weapon};
use crate::rules;

/// JSON form of a mob. maxHealth is not stored, it is the initial health.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct MobData {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub health: i32,
    #[serde(default)]
    pub regeneration_rate: i32,
    /// The boss ends the game when defeated.
    #[serde(default)]
    pub boss: bool,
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
}

/// An enemy with resolved weapons and enchantments. The catalog holds one
/// template per mob, the game fights fresh copies from [`Mob::spawn`].
#[derive(Debug, Clone, PartialEq)]
pub struct Mob {
    pub name: String,
    pub health: i32,
    pub max_health: i32,
    pub regeneration_rate: i32,
    pub boss: bool,
    /// Weapon names as written in the JSON (used for drops).
    pub weapon_names: Vec<String>,
    pub weapons: Vec<Weapon>,
    pub enchantments: Vec<Enchantment>,
}

impl Mob {
    /// Template from the JSON data and the resolved weapons and enchantments.
    pub fn new(data: MobData, weapons: Vec<Weapon>, enchantments: Vec<Enchantment>) -> Self {
        Mob {
            name: data.name,
            health: data.health,
            max_health: data.health,
            regeneration_rate: data.regeneration_rate,
            boss: data.boss,
            weapon_names: data.weapon_names,
            weapons,
            enchantments,
        }
    }

    /// Fresh copy for a fight. Health grows by `MOB_LEVEL_SCALING` per player
    /// level above 1.
    pub fn spawn(&self, player_level: u32) -> Mob {
        let scale = 1.0 + rules::MOB_LEVEL_SCALING * (f64::from(player_level) - 1.0);
        let health = rules::round_half_up(f64::from(self.max_health) * scale);
        Mob {
            health,
            max_health: health,
            ..self.clone()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn zombie() -> Mob {
        let data: MobData = serde_json::from_str(
            r#"{"name": "zombie", "health": 150, "regenerationRate": 10, "weapon": ["Stone Axe"]}"#,
        )
        .expect("valid mob");
        Mob::new(
            data,
            vec![Weapon::new("Stone Axe", 120.0, 9.0, 1.5)],
            Vec::new(),
        )
    }

    #[test]
    fn max_health_is_derived_from_health() {
        let mob = zombie();
        assert_eq!(mob.max_health, 150);
        assert!(!mob.boss);
    }

    #[test]
    fn spawn_scales_health_with_player_level() {
        let mob = zombie();
        assert_eq!(mob.spawn(1).health, 150);
        // 150 * (1 + 0.08 * 2) = 174
        let spawned = mob.spawn(3);
        assert_eq!(spawned.health, 174);
        assert_eq!(spawned.max_health, 174);
        assert_eq!(mob.health, 150, "template is unchanged");
    }
}
