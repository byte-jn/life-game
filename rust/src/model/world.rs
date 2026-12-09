//! Events, their effects and locations.

use serde::Deserialize;

/// Effect names the game understands, in the order of the Java version.
pub const KNOWN_EFFECTS: [&str; 6] = [
    "lose_health",
    "gain_item",
    "gain_info",
    "gain_weapon",
    "gain_enchantment",
    "heal",
];

/// Effect of an event as written in the event JSON: `{name, value, group}`.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EventEffectData {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub value: i32,
    #[serde(default)]
    pub group: Option<String>,
}

/// Effect of an event. Built from [`EventEffectData`]; unknown effect names
/// are rejected when the data is loaded.
#[derive(Debug, Clone, PartialEq)]
pub enum EventEffect {
    /// Lose health, reduced by known infos (negative amounts count as 0).
    LoseHealth { amount: i32 },
    /// Heal, never above maxHealth (negative amounts count as 0).
    Heal { amount: i32 },
    /// Random item(s), optionally only from one group.
    GainItem { times: u32, group: Option<String> },
    /// Random info(s), optionally only from one group.
    GainInfo { times: u32, group: Option<String> },
    /// Random lootable weapon(s).
    GainWeapon { times: u32 },
    /// Random enchantment(s).
    GainEnchantment { times: u32 },
}

impl TryFrom<EventEffectData> for EventEffect {
    /// The unknown effect name.
    type Error = String;

    fn try_from(data: EventEffectData) -> Result<Self, Self::Error> {
        // value <= 0 still applies a "gain" effect once, like the Java version.
        let times = data.value.max(1).unsigned_abs();
        Ok(match data.name.as_str() {
            "lose_health" => EventEffect::LoseHealth { amount: data.value },
            "heal" => EventEffect::Heal { amount: data.value },
            "gain_item" => EventEffect::GainItem {
                times,
                group: data.group,
            },
            "gain_info" => EventEffect::GainInfo {
                times,
                group: data.group,
            },
            "gain_weapon" => EventEffect::GainWeapon { times },
            "gain_enchantment" => EventEffect::GainEnchantment { times },
            _ => return Err(data.name),
        })
    }
}

/// JSON form of an event; the effect is checked by the catalog.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EventData {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub effect: Option<EventEffectData>,
}

/// Something that can happen at a location.
#[derive(Debug, Clone, PartialEq)]
pub struct Event {
    pub name: String,
    pub description: String,
    pub effect: EventEffect,
}

/// A place the hero can visit.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Location {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default, deserialize_with = "crate::model::null_as_empty")]
    pub possible_events: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn data(name: &str, value: i32) -> EventEffectData {
        EventEffectData {
            name: name.to_string(),
            value,
            group: Some("treasure".to_string()),
        }
    }

    #[test]
    fn known_effects_convert() {
        for name in KNOWN_EFFECTS {
            assert!(EventEffect::try_from(data(name, 1)).is_ok(), "{name}");
        }
        assert_eq!(
            EventEffect::try_from(data("gain_item", 0)),
            Ok(EventEffect::GainItem {
                times: 1,
                group: Some("treasure".to_string())
            })
        );
        assert_eq!(
            EventEffect::try_from(data("lose_health", 30)),
            Ok(EventEffect::LoseHealth { amount: 30 })
        );
    }

    #[test]
    fn unknown_effect_is_rejected() {
        assert_eq!(
            EventEffect::try_from(data("teleport", 1)),
            Err("teleport".to_string())
        );
    }
}
