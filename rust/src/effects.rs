//! Applies event effects to the player.

use std::io::Write;

use rand::rngs::StdRng;
use rand::Rng;

use crate::catalog::Catalog;
use crate::model::{add_or_stack, EventEffect, Player};
use crate::rules;

/// Health loss, reduced by known infos: "Hidden Path" halves it, "Bandit
/// Rumor" reduces it by 25 % (both together: x 0.375).
pub fn reduced_damage(player: &Player, damage: i32) -> i32 {
    let mut factor = 1.0;
    if player.knows(rules::INFO_HIDDEN_PATH) {
        factor *= rules::HIDDEN_PATH_FACTOR;
    }
    if player.knows(rules::INFO_BANDIT_RUMOR) {
        factor *= rules::BANDIT_RUMOR_FACTOR;
    }
    rules::round_half_up(f64::from(damage) * factor)
}

/// Regeneration per turn; "Safe Rest" doubles it in the village.
pub fn regeneration(player: &Player, location: &str) -> i32 {
    let amount = player.regeneration_rate;
    if location == rules::VILLAGE && player.knows(rules::INFO_SAFE_REST) {
        rules::round_half_up(f64::from(amount) * rules::SAFE_REST_FACTOR)
    } else {
        amount
    }
}

/// Random entry of a list, `None` if it is empty.
fn pick<'a, T>(candidates: &[&'a T], rng: &mut StdRng) -> Option<&'a T> {
    if candidates.is_empty() {
        None
    } else {
        Some(candidates[rng.random_range(0..candidates.len())])
    }
}

fn in_group(group: &Option<String>, filter: &Option<String>) -> bool {
    filter.is_none() || filter == group
}

/// Applies one effect.
pub fn apply(
    effect: &EventEffect,
    player: &mut Player,
    catalog: &Catalog,
    rng: &mut StdRng,
    out: &mut impl Write,
) -> std::io::Result<()> {
    match effect {
        EventEffect::LoseHealth { amount } => {
            let reduced = reduced_damage(player, *amount).max(0);
            player.health = (player.health - reduced).max(0);
            if reduced < *amount {
                writeln!(
                    out,
                    "{} knows the area and loses only {reduced} health instead of {amount}.",
                    player.name
                )?;
            } else {
                writeln!(out, "{} loses {reduced} health.", player.name)?;
            }
        }
        EventEffect::Heal { amount } => {
            let before = player.health;
            player.heal((*amount).max(0));
            writeln!(
                out,
                "{} recovers {} health.",
                player.name,
                player.health - before
            )?;
        }
        EventEffect::GainItem { times, group } => {
            for _ in 0..*times {
                let candidates: Vec<_> = catalog
                    .items()
                    .iter()
                    .filter(|item| in_group(&item.group, group))
                    .collect();
                if let Some(item) = pick(&candidates, rng) {
                    add_or_stack(&mut player.items, item.clone());
                    writeln!(out, "{} finds: {}", player.name, item.name)?;
                }
            }
        }
        EventEffect::GainInfo { times, group } => {
            // only infos the player does not know yet; infos do not stack
            for _ in 0..*times {
                let candidates: Vec<_> = catalog
                    .infos()
                    .iter()
                    .filter(|info| in_group(&info.group, group) && !player.knows(&info.name))
                    .collect();
                match pick(&candidates, rng) {
                    Some(info) => {
                        player.infos.push(info.clone());
                        writeln!(
                            out,
                            "{} learns: {} - {}",
                            player.name, info.name, info.description
                        )?;
                    }
                    None => writeln!(out, "{} has heard it all before.", player.name)?,
                }
            }
        }
        EventEffect::GainWeapon { times } => {
            for _ in 0..*times {
                let candidates: Vec<_> = catalog.weapons().iter().filter(|w| w.lootable).collect();
                if let Some(weapon) = pick(&candidates, rng) {
                    player.add_weapon(weapon.clone());
                    writeln!(
                        out,
                        "{} finds a weapon: {}. Primary weapon: {}",
                        player.name,
                        weapon.name,
                        player.primary_weapon().name
                    )?;
                }
            }
        }
        EventEffect::GainEnchantment { times } => {
            for _ in 0..*times {
                let candidates: Vec<_> = catalog.enchantments().iter().collect();
                if let Some(enchantment) = pick(&candidates, rng) {
                    let index = add_or_stack(&mut player.enchantments, enchantment.clone());
                    writeln!(
                        out,
                        "{} gains an enchantment: {}",
                        player.name, player.enchantments[index]
                    )?;
                }
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::CatalogData;
    use crate::model::Info;
    use rand::SeedableRng;

    fn info(name: &str) -> Info {
        Info {
            name: name.to_string(),
            count: 1,
            description: String::new(),
            group: Some("traveler".into()),
        }
    }

    fn catalog() -> Catalog {
        let mut data = CatalogData::default();
        let files = [
            (
                "weapons",
                r#"{"name": "Hand", "durability": -1, "damage": 2, "coolDown": 0.8, "lootable": false}"#,
            ),
            (
                "weapons",
                r#"{"name": "Hellfire Scythe", "durability": -1, "damage": 40, "coolDown": 1.6, "lootable": false}"#,
            ),
            (
                "weapons",
                r#"{"name": "DiamondSword", "durability": 300, "damage": 20, "coolDown": 1.0}"#,
            ),
            (
                "enchantments",
                r#"{"name": "Fire", "change": {"damageIncrease": 15}}"#,
            ),
            ("items", r#"{"name": "Gold Coin", "group": "treasure"}"#),
            (
                "items",
                r#"{"name": "Totem Of Undying", "group": "revival_tools"}"#,
            ),
            (
                "infos",
                r#"{"name": "Hidden Path", "description": "path", "group": "traveler"}"#,
            ),
            ("mobs", r#"{"name": "chicken", "health": 100}"#),
            (
                "mobs",
                r#"{"name": "Demon King", "health": 100, "boss": true}"#,
            ),
            ("locations", r#"{"name": "forest"}"#),
            (
                "initialPlayer",
                r#"{"difficultyCode": 3, "health": 1000, "regenerationRate": 15}"#,
            ),
        ];
        for (folder, json) in files {
            data.add_file(folder, folder, json).expect("valid json");
        }
        Catalog::new(data).expect("valid catalog")
    }

    #[test]
    fn infos_reduce_health_loss() {
        let catalog = catalog();
        let mut player = catalog.new_player(3).expect("player");
        assert_eq!(reduced_damage(&player, 30), 30);
        player.infos.push(info(rules::INFO_HIDDEN_PATH));
        assert_eq!(reduced_damage(&player, 30), 15);
        player.infos.push(info(rules::INFO_BANDIT_RUMOR));
        // 30 x 0.375 = 11.25
        assert_eq!(reduced_damage(&player, 30), 11);
    }

    #[test]
    fn safe_rest_doubles_regeneration_in_village() {
        let catalog = catalog();
        let mut player = catalog.new_player(3).expect("player");
        assert_eq!(regeneration(&player, "village"), 15);
        player.infos.push(info(rules::INFO_SAFE_REST));
        assert_eq!(regeneration(&player, "village"), 30);
        assert_eq!(regeneration(&player, "forest"), 15);
    }

    #[test]
    fn effects_change_the_player() {
        let catalog = catalog();
        let mut player = catalog.new_player(3).expect("player");
        player.name = "Hero".into();
        let mut rng = StdRng::seed_from_u64(5);
        let mut out = Vec::new();
        let mut run = |effect: EventEffect, player: &mut Player| {
            apply(&effect, player, &catalog, &mut rng, &mut out).expect("write");
        };

        run(EventEffect::LoseHealth { amount: 300 }, &mut player);
        assert_eq!(player.health, 700);
        run(EventEffect::Heal { amount: 150 }, &mut player);
        assert_eq!(player.health, 850);
        run(
            EventEffect::GainItem {
                times: 3,
                group: Some("treasure".into()),
            },
            &mut player,
        );
        assert_eq!(player.loot_count(), 3);
        assert_eq!(player.items.len(), 1);
        run(
            EventEffect::GainInfo {
                times: 1,
                group: Some("traveler".into()),
            },
            &mut player,
        );
        assert!(player.knows("Hidden Path"));
        run(
            EventEffect::GainInfo {
                times: 1,
                group: Some("traveler".into()),
            },
            &mut player,
        );
        assert_eq!(player.infos.len(), 1, "infos do not stack");
        assert_eq!(player.infos[0].count, 1);
        run(EventEffect::LoseHealth { amount: -5 }, &mut player);
        run(EventEffect::Heal { amount: -5 }, &mut player);
        assert_eq!(player.health, 850);
        run(EventEffect::GainWeapon { times: 1 }, &mut player);
        // only the DiamondSword is lootable, and it replaces the Hand
        assert_eq!(player.weapons.len(), 1);
        assert_eq!(player.primary_weapon().name, "DiamondSword");
        run(EventEffect::GainEnchantment { times: 2 }, &mut player);
        assert_eq!(player.enchantments[0].count, 2);

        let text = String::from_utf8(out).expect("utf8");
        assert!(text.contains("Hero loses 300 health."), "{text}");
        assert!(text.contains("Hero recovers 150 health."), "{text}");
        assert!(text.contains("Hero finds: Gold Coin"), "{text}");
        assert!(text.contains("Hero learns: Hidden Path - path"), "{text}");
        assert!(text.contains("Hero has heard it all before."), "{text}");
        assert!(text.contains("Hero loses 0 health."), "{text}");
        assert!(text.contains("Hero recovers 0 health."), "{text}");
        assert!(
            text.contains("Hero finds a weapon: DiamondSword. Primary weapon: DiamondSword"),
            "{text}"
        );
        assert!(
            text.contains("Hero gains an enchantment: Fire x2"),
            "{text}"
        );
    }

    #[test]
    fn reduced_loss_is_reported() {
        let catalog = catalog();
        let mut player = catalog.new_player(3).expect("player");
        player.name = "Hero".into();
        player.infos.push(info(rules::INFO_HIDDEN_PATH));
        let mut rng = StdRng::seed_from_u64(5);
        let mut out = Vec::new();
        apply(
            &EventEffect::LoseHealth { amount: 10 },
            &mut player,
            &catalog,
            &mut rng,
            &mut out,
        )
        .expect("write");
        assert_eq!(
            String::from_utf8(out).expect("utf8"),
            "Hero knows the area and loses only 5 health instead of 10.\n"
        );
    }
}
