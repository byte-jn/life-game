//! Game entities: weapons, enchantments, items, infos, events, locations,
//! mobs and the player.

mod mob;
mod player;
mod stackable;
mod things;
mod world;

pub use mob::{Mob, MobData};
pub use player::{DeathOutcome, DifficultyData, Player};
pub use stackable::{
    add_or_stack, contains_name, find_by_name, list_or_none, position_by_name, Stackable,
};
pub use things::{Enchantment, Info, Item, ItemValues, Weapon};
pub use world::{Event, EventData, EventEffect, EventEffectData, Location, KNOWN_EFFECTS};

/// Reads `null` like a missing list (an empty list), as the Java version does.
pub(crate) fn null_as_empty<'de, D, T>(deserializer: D) -> Result<Vec<T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::Deserialize<'de>,
{
    use serde::Deserialize;
    Ok(Option::<Vec<T>>::deserialize(deserializer)?.unwrap_or_default())
}
