//! Simple stackable data: items, infos, enchantments and weapons.

use std::fmt;

use serde::Deserialize;

use super::stackable::{impl_stackable, one, Stackable};

/// An item, e.g. a treasure or a totem.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Item {
    #[serde(default)]
    pub name: String,
    #[serde(default = "one")]
    pub count: u32,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub group: Option<String>,
}

/// A piece of knowledge, e.g. "Hidden Path".
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Info {
    #[serde(default)]
    pub name: String,
    #[serde(default = "one")]
    pub count: u32,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub group: Option<String>,
}

/// Change of an enchantment in percent, e.g. `damageIncrease: 15` means +15 %.
#[derive(Debug, Clone, Copy, Default, PartialEq, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase", default)]
pub struct ItemValues {
    pub durability_increase: f64,
    pub damage_increase: f64,
    pub cool_down_increase: f64,
}

impl ItemValues {
    /// Durability factor, e.g. 0.9 for -10 %.
    pub fn durability_factor(&self) -> f64 {
        (self.durability_increase + 100.0) / 100.0
    }

    /// Damage factor, e.g. 1.15 for +15 %.
    pub fn damage_factor(&self) -> f64 {
        (self.damage_increase + 100.0) / 100.0
    }

    /// Cool down factor, e.g. 1.1 for +10 %.
    pub fn cool_down_factor(&self) -> f64 {
        (self.cool_down_increase + 100.0) / 100.0
    }
}

/// An enchantment; every copy applies its factors once more.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Enchantment {
    #[serde(default)]
    pub name: String,
    #[serde(default = "one")]
    pub count: u32,
    #[serde(default)]
    pub description: String,
    /// Missing in the JSON is reported by the catalog validation.
    #[serde(default)]
    pub change: Option<ItemValues>,
}

impl Enchantment {
    /// The change, or no change at all if missing.
    pub fn values(&self) -> ItemValues {
        self.change.unwrap_or_default()
    }
}

/// JSON form of a weapon.
#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct WeaponData {
    #[serde(default)]
    name: String,
    #[serde(default = "one")]
    count: u32,
    #[serde(default)]
    durability: f64,
    #[serde(default)]
    damage: f64,
    #[serde(default)]
    cool_down: f64,
    #[serde(default = "lootable_default")]
    lootable: bool,
}

fn lootable_default() -> bool {
    true
}

/// A weapon. A durability below zero means unbreakable. `count` is the number
/// of spare copies: when a weapon breaks and more copies are left, the next
/// copy is used.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(from = "WeaponData")]
pub struct Weapon {
    pub name: String,
    pub count: u32,
    pub durability: f64,
    pub max_durability: f64,
    pub damage: f64,
    pub cool_down: f64,
    /// false for weapons that can not be found (Hand, boss weapons).
    pub lootable: bool,
}

impl From<WeaponData> for Weapon {
    fn from(data: WeaponData) -> Self {
        Weapon {
            name: data.name,
            count: data.count,
            durability: data.durability,
            max_durability: data.durability,
            damage: data.damage,
            cool_down: data.cool_down,
            lootable: data.lootable,
        }
    }
}

impl Weapon {
    /// New weapon with one copy.
    pub fn new(name: &str, durability: f64, damage: f64, cool_down: f64) -> Self {
        Weapon {
            name: name.to_string(),
            count: 1,
            durability,
            max_durability: durability,
            damage,
            cool_down,
            lootable: true,
        }
    }

    /// True for weapons with a negative durability.
    pub fn is_unbreakable(&self) -> bool {
        self.max_durability < 0.0
    }

    /// Lowers the durability by the wear of one hit. A broken copy is
    /// replaced by the next spare copy.
    ///
    /// Returns true if the last copy broke (the weapon is gone).
    pub fn wear(&mut self, amount: f64) -> bool {
        if self.is_unbreakable() {
            return false;
        }
        self.durability -= amount;
        if self.durability > 1e-9 {
            return false;
        }
        self.decrease(1);
        if self.is_empty() {
            self.durability = 0.0;
            return true;
        }
        self.durability = self.max_durability;
        false
    }

    /// Damage per second of battle time, used to pick the best weapon.
    pub fn damage_per_second(&self) -> f64 {
        if self.cool_down > 0.0 {
            self.damage / self.cool_down
        } else {
            self.damage
        }
    }
}

impl_stackable!(Item, Info, Enchantment, Weapon);

macro_rules! display_label {
    ($($type:ty),+) => {
        $(
            impl fmt::Display for $type {
                fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                    f.write_str(&self.label())
                }
            }
        )+
    };
}

display_label!(Item, Info, Enchantment);

impl fmt::Display for Weapon {
    /// `Sword (87)`, `Sword x2 (87)` or `Hand` for unbreakable weapons.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.is_unbreakable() {
            f.write_str(&self.label())
        } else {
            let durability = crate::rules::round_half_up(self.durability.max(0.0));
            write!(f, "{} ({})", self.label(), durability)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{add_or_stack, find_by_name};

    fn item(name: &str) -> Item {
        Item {
            name: name.to_string(),
            count: 1,
            description: String::new(),
            group: None,
        }
    }

    #[test]
    fn add_or_stack_increases_existing_entry() {
        let mut items = Vec::new();
        assert_eq!(add_or_stack(&mut items, item("Gold Coin")), 0);
        assert_eq!(add_or_stack(&mut items, item("Gemstone")), 1);
        assert_eq!(add_or_stack(&mut items, item("Gold Coin")), 0);
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].count, 2);
        assert_eq!(items[0].to_string(), "Gold Coin x2");
        assert_eq!(items[1].to_string(), "Gemstone");
    }

    #[test]
    fn stacking_works_for_weapons_and_enchantments() {
        let mut weapons = vec![Weapon::new("Sword", 100.0, 10.0, 1.2)];
        add_or_stack(&mut weapons, Weapon::new("Sword", 100.0, 10.0, 1.2));
        assert_eq!(weapons.len(), 1);
        assert_eq!(weapons[0].count, 2);

        let fire = Enchantment {
            name: "Fire".into(),
            count: 1,
            description: String::new(),
            change: Some(ItemValues::default()),
        };
        let mut enchantments = Vec::new();
        add_or_stack(&mut enchantments, fire.clone());
        add_or_stack(&mut enchantments, fire);
        assert_eq!(
            find_by_name(&enchantments, "Fire").map(|e| e.count),
            Some(2)
        );
    }

    #[test]
    fn decrease_never_goes_below_zero() {
        let mut coin = item("Gold Coin");
        coin.decrease(5);
        assert_eq!(coin.count, 0);
        assert!(coin.is_empty());
    }

    #[test]
    fn weapon_wear_uses_spare_copies() {
        let mut sword = Weapon::new("Sword", 2.0, 10.0, 1.0);
        sword.count = 2;
        assert!(!sword.wear(1.0));
        assert!(!sword.wear(1.0), "first copy breaks, spare copy is used");
        assert_eq!(sword.count, 1);
        assert_eq!(sword.durability, 2.0);
        assert!(!sword.wear(1.0));
        assert!(sword.wear(1.0), "last copy breaks");
        assert!(sword.is_empty());
    }

    #[test]
    fn unbreakable_weapon_never_breaks() {
        let mut hand = Weapon::new("Hand", -1.0, 2.0, 0.8);
        for _ in 0..1000 {
            assert!(!hand.wear(1.0));
        }
        assert_eq!(hand.to_string(), "Hand");
    }

    #[test]
    fn weapon_display_shows_durability() {
        let mut sword = Weapon::new("Sword", 100.0, 10.0, 1.2);
        sword.wear(12.5);
        assert_eq!(sword.to_string(), "Sword (88)");
    }

    #[test]
    fn item_values_are_percent() {
        let values = ItemValues {
            durability_increase: -10.0,
            damage_increase: 15.0,
            cool_down_increase: 10.0,
        };
        assert!((values.durability_factor() - 0.9).abs() < 1e-12);
        assert!((values.damage_factor() - 1.15).abs() < 1e-12);
        assert!((values.cool_down_factor() - 1.1).abs() < 1e-12);
    }

    #[test]
    fn weapon_json_sets_max_durability_and_defaults() {
        let weapon: Weapon = serde_json::from_str(
            r#"{"name": "Bow", "durability": 60, "damage": 8, "coolDown": 1.0}"#,
        )
        .expect("valid weapon");
        assert_eq!(weapon.max_durability, 60.0);
        assert_eq!(weapon.count, 1);
        assert!(weapon.lootable);
    }

    #[test]
    fn unknown_json_fields_are_errors() {
        let result: Result<Weapon, _> = serde_json::from_str(r#"{"name": "Bow", "damge": 8}"#);
        assert!(result.is_err());
        let result: Result<Item, _> = serde_json::from_str(r#"{"name": "Coin", "price": 1}"#);
        assert!(result.is_err());
    }
}
