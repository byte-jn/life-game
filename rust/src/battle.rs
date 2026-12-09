//! Time based battle between the player and one mob.
//!
//! Each side attacks in the rhythm of its weapon's cool down, the player
//! attacks first (also on ties). Damage = weapon damage x enchantment factor x
//! level factor x random 0.9-1.1; mob damage uses enemyDamageMultiplier
//! instead of the level factor. Every hit wears the weapon by
//! 1 / durabilityFactor; a broken weapon is replaced by the best remaining one
//! or by "Hand". The mob regenerates regenerationRate / 10 per second.

use std::io::Write;

use rand::rngs::StdRng;
use rand::Rng;

use crate::catalog::Catalog;
use crate::model::{Enchantment, Mob, Player, Weapon};
use crate::rules;

/// How a battle ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    Won,
    Lost,
    Fled,
}

/// Result of a battle.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BattleResult {
    pub outcome: Outcome,
    pub seconds: f64,
    pub player_hits: u32,
    pub mob_hits: u32,
}

/// Product of the enchantment factors selected by `factor`, each to the power
/// of its count.
fn product(enchantments: &[Enchantment], factor: impl Fn(&Enchantment) -> f64) -> f64 {
    enchantments
        .iter()
        .map(|e| factor(e).powi(i32::try_from(e.count).unwrap_or(i32::MAX)))
        .product()
}

/// Product of all enchantment damage factors.
pub fn damage_factor(enchantments: &[Enchantment]) -> f64 {
    product(enchantments, |e| e.values().damage_factor())
}

/// Product of all enchantment durability factors.
pub fn durability_factor(enchantments: &[Enchantment]) -> f64 {
    product(enchantments, |e| e.values().durability_factor())
}

/// Product of all enchantment cool down factors.
pub fn cool_down_factor(enchantments: &[Enchantment]) -> f64 {
    product(enchantments, |e| e.values().cool_down_factor())
}

/// Wear of one hit: 1 / durabilityFactor.
pub fn wear(enchantments: &[Enchantment]) -> f64 {
    1.0 / durability_factor(enchantments).max(0.01)
}

/// Seconds until the next attack with this weapon (at least 0.1).
pub fn cool_down(weapon: &Weapon, enchantments: &[Enchantment]) -> f64 {
    (weapon.cool_down * cool_down_factor(enchantments)).max(0.1)
}

/// Damage of one hit for a given spread value (0.9 - 1.1), at least 1.
pub fn damage_with_spread(
    weapon: &Weapon,
    enchantments: &[Enchantment],
    multiplier: f64,
    spread: f64,
) -> i32 {
    let value = weapon.damage * damage_factor(enchantments) * multiplier * spread;
    rules::round_half_up(value).max(1)
}

/// Damage of one hit with a random spread, at least 1.
pub fn damage(
    weapon: &Weapon,
    enchantments: &[Enchantment],
    multiplier: f64,
    rng: &mut StdRng,
) -> i32 {
    let spread = rules::DAMAGE_SPREAD_MIN
        + rng.random::<f64>() * (rules::DAMAGE_SPREAD_MAX - rules::DAMAGE_SPREAD_MIN);
    damage_with_spread(weapon, enchantments, multiplier, spread)
}

/// Makes sure the mob holds a weapon: without one it fights with "Hand".
fn arm(mob: &mut Mob, catalog: &Catalog) {
    if mob.weapons.is_empty() {
        mob.weapons.push(catalog.fallback_weapon());
    }
}

/// Fights until one side has no health left or the time limit is reached.
pub fn fight(
    player: &mut Player,
    mob: &mut Mob,
    catalog: &Catalog,
    rng: &mut StdRng,
    out: &mut impl Write,
) -> std::io::Result<BattleResult> {
    arm(mob, catalog);
    writeln!(
        out,
        "{} ({} HP, {}) fights {} ({} HP, {})",
        player.name,
        player.health,
        player.primary_weapon().name,
        mob.name,
        mob.health,
        mob.weapons[0].name
    )?;

    let mut time = 0.0;
    let mut next_player = 0.0;
    let mut next_mob = 0.0;
    let mut regen_buffer = 0.0;
    let mut player_hits = 0;
    let mut mob_hits = 0;

    while player.health > 0 && mob.health > 0 {
        let player_turn = next_player <= next_mob;
        let now = if player_turn { next_player } else { next_mob };
        if now > rules::MAX_BATTLE_SECONDS {
            writeln!(
                out,
                "{} is exhausted and retreats from {}.",
                player.name, mob.name
            )?;
            return Ok(BattleResult {
                outcome: Outcome::Fled,
                seconds: time,
                player_hits,
                mob_hits,
            });
        }

        regen_buffer += (now - time) * f64::from(mob.regeneration_rate) / rules::MOB_REGEN_DIVISOR;
        time = now;
        // truncation towards zero, like Java's (int) cast
        let regen = regen_buffer as i32;
        if regen > 0 {
            regen_buffer -= f64::from(regen);
            mob.health = mob.max_health.min(mob.health + regen);
        }

        if player_turn {
            let index = player.primary;
            let hit = damage(
                &player.weapons[index],
                &player.enchantments,
                player.damage_factor(),
                rng,
            );
            mob.health = (mob.health - hit).max(0);
            player_hits += 1;
            let weapon_name = player.weapons[index].name.clone();
            writeln!(
                out,
                "  {} hits with {} for {} ({} {} HP)",
                player.name, weapon_name, hit, mob.name, mob.health
            )?;
            let wear = wear(&player.enchantments);
            if player.weapons[index].wear(wear) {
                writeln!(out, "  {weapon_name} breaks!")?;
                player.remove_broken_weapon(index, &catalog.fallback_weapon());
                writeln!(
                    out,
                    "  {} now uses {}.",
                    player.name,
                    player.primary_weapon().name
                )?;
            }
            next_player = now + cool_down(player.primary_weapon(), &player.enchantments);
        } else {
            let hit = damage(
                &mob.weapons[0],
                &mob.enchantments,
                player.enemy_damage_multiplier,
                rng,
            );
            player.health = (player.health - hit).max(0);
            mob_hits += 1;
            writeln!(
                out,
                "  {} hits with {} for {} ({} {} HP)",
                mob.name, mob.weapons[0].name, hit, player.name, player.health
            )?;
            let wear = wear(&mob.enchantments);
            if mob.weapons[0].wear(wear) {
                writeln!(out, "  {}'s {} breaks!", mob.name, mob.weapons[0].name)?;
                mob.weapons.remove(0);
                arm(mob, catalog);
            }
            next_mob = now + cool_down(&mob.weapons[0], &mob.enchantments);
        }
    }

    let outcome = if mob.health <= 0 {
        Outcome::Won
    } else {
        Outcome::Lost
    };
    let winner = match outcome {
        Outcome::Won => format!("{} defeats {}", player.name, mob.name),
        _ => format!("{} defeats {}", mob.name, player.name),
    };
    writeln!(out, "  {winner} after {time:.1} s of battle.")?;
    Ok(BattleResult {
        outcome,
        seconds: time,
        player_hits,
        mob_hits,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::CatalogData;
    use crate::model::{ItemValues, MobData};
    use rand::SeedableRng;

    fn enchantment(name: &str, count: u32, change: ItemValues) -> Enchantment {
        Enchantment {
            name: name.to_string(),
            count,
            description: String::new(),
            change: Some(change),
        }
    }

    fn fire(count: u32) -> Enchantment {
        enchantment(
            "Fire",
            count,
            ItemValues {
                durability_increase: -10.0,
                damage_increase: 15.0,
                cool_down_increase: 10.0,
            },
        )
    }

    fn catalog() -> Catalog {
        let mut data = CatalogData::default();
        let files = [
            (
                "weapons",
                r#"{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}"#,
            ),
            ("mobs", r#"{"name": "chicken", "health": 100}"#),
            (
                "mobs",
                r#"{"name": "Demon King", "health": 100, "boss": true}"#,
            ),
            ("locations", r#"{"name": "forest"}"#),
            ("initialPlayer", r#"{"difficultyCode": 3, "health": 100}"#),
        ];
        for (folder, json) in files {
            data.add_file(folder, folder, json).expect("valid json");
        }
        Catalog::new(data).expect("valid catalog")
    }

    #[test]
    fn enchantment_factors_multiply_per_count() {
        let enchantments = vec![fire(2)];
        assert!((damage_factor(&enchantments) - 1.15 * 1.15).abs() < 1e-12);
        assert!((durability_factor(&enchantments) - 0.81).abs() < 1e-12);
        assert!((cool_down_factor(&enchantments) - 1.21).abs() < 1e-12);
        assert!((wear(&enchantments) - 1.0 / 0.81).abs() < 1e-12);
        assert_eq!(damage_factor(&[]), 1.0);
    }

    #[test]
    fn damage_formula() {
        let sword = Weapon::new("Sword", 100.0, 10.0, 1.2);
        // 10 x 1.15 x 1.05 (level 2) x 1.0 = 12.075 -> 12
        assert_eq!(damage_with_spread(&sword, &[fire(1)], 1.05, 1.0), 12);
        // 10 x 1.5 x 1.1 = 16.5 -> 17 (half up)
        assert_eq!(damage_with_spread(&sword, &[], 1.5, 1.1), 17);
        // 10 x 0.9 = 9
        assert_eq!(damage_with_spread(&sword, &[], 1.0, 0.9), 9);
        // never below 1
        assert_eq!(damage_with_spread(&sword, &[], 0.0, 1.0), 1);
    }

    #[test]
    fn random_damage_stays_in_spread() {
        let sword = Weapon::new("Sword", 100.0, 100.0, 1.2);
        let mut rng = StdRng::seed_from_u64(7);
        for _ in 0..1000 {
            let hit = damage(&sword, &[], 1.0, &mut rng);
            assert!((90..=110).contains(&hit), "{hit}");
        }
    }

    #[test]
    fn cool_down_is_scaled_and_limited() {
        let bow = Weapon::new("Bow", 60.0, 8.0, 1.0);
        assert!((cool_down(&bow, &[fire(1)]) - 1.1).abs() < 1e-12);
        let fast = Weapon::new("Fast", 60.0, 8.0, 0.01);
        assert_eq!(cool_down(&fast, &[]), 0.1);
    }

    fn mob(json: &str) -> Mob {
        let data: MobData = serde_json::from_str(json).expect("valid mob");
        Mob::new(data, Vec::new(), Vec::new())
    }

    #[test]
    fn player_wins_and_weapon_breaks_to_hand() {
        let catalog = catalog();
        let mut player = catalog.new_player(3).expect("player");
        player.name = "Hero".into();
        player.weapons = vec![Weapon::new("Stick", 2.0, 10.0, 1.0)];
        player.primary = 0;
        let mut chicken = mob(r#"{"name": "chicken", "health": 25}"#);
        let mut rng = StdRng::seed_from_u64(1);
        let mut out = Vec::new();
        let result = fight(&mut player, &mut chicken, &catalog, &mut rng, &mut out).expect("write");
        assert_eq!(result.outcome, Outcome::Won);
        assert_eq!(player.primary_weapon().name, "Hand");
        let text = String::from_utf8(out).expect("utf8");
        assert!(text.contains("Stick breaks!"), "{text}");
        assert!(text.contains("Hero now uses Hand."), "{text}");
        assert!(text.contains("Hero defeats chicken after"), "{text}");
        // the player strikes first: the mob (with Hand, 0.8 s) hit at most
        // once per 0.8 s of battle time
        assert!(f64::from(result.mob_hits) <= result.seconds / 0.8 + 1.0);
    }

    #[test]
    fn player_attacks_first_on_ties() {
        let catalog = catalog();
        let mut player = catalog.new_player(3).expect("player");
        player.health = 1;
        player.weapons = vec![Weapon::new("Club", -1.0, 1000.0, 0.8)];
        player.primary = 0;
        let mut chicken = mob(r#"{"name": "chicken", "health": 50}"#);
        let mut rng = StdRng::seed_from_u64(1);
        let result = fight(
            &mut player,
            &mut chicken,
            &catalog,
            &mut rng,
            &mut std::io::sink(),
        )
        .expect("write");
        assert_eq!(result.outcome, Outcome::Won);
        assert_eq!(result.mob_hits, 0);
    }

    #[test]
    fn mob_regenerates_and_player_flees() {
        let catalog = catalog();
        let mut player = catalog.new_player(3).expect("player");
        player.health = 1_000_000;
        player.weapons = vec![Weapon::new("Feather", -1.0, 1.0, 1.0)];
        player.primary = 0;
        player.enemy_damage_multiplier = 0.0;
        // regenerates 100 / 10 = 10 HP per second
        let mut troll = mob(r#"{"name": "troll", "health": 1000, "regenerationRate": 100}"#);
        let mut rng = StdRng::seed_from_u64(3);
        let result = fight(
            &mut player,
            &mut troll,
            &catalog,
            &mut rng,
            &mut std::io::sink(),
        )
        .expect("write");
        assert_eq!(result.outcome, Outcome::Fled);
        assert!(
            troll.health >= 999,
            "regeneration outpaces 1 damage per second"
        );
    }

    #[test]
    fn player_loses() {
        let catalog = catalog();
        let mut player = catalog.new_player(3).expect("player");
        player.health = 5;
        player.weapons = vec![Weapon::new("Feather", -1.0, 1.0, 1.0)];
        player.primary = 0;
        player.enemy_damage_multiplier = 10.0;
        let mut king = mob(r#"{"name": "Demon King", "health": 1000, "boss": true}"#);
        let mut rng = StdRng::seed_from_u64(3);
        let result = fight(
            &mut player,
            &mut king,
            &catalog,
            &mut rng,
            &mut std::io::sink(),
        )
        .expect("write");
        assert_eq!(result.outcome, Outcome::Lost);
        assert_eq!(player.health, 0);
    }
}
