//! All game constants in one place (same values as `Service/Rules.java`).

/// Chance that a location triggers one of its events.
pub const EVENT_CHANCE: f64 = 0.7;
/// Chance per turn to meet a mob (after the event).
pub const ENCOUNTER_CHANCE: f64 = 0.5;
/// Kills needed per level.
pub const KILLS_PER_LEVEL: u32 = 2;
/// maxHealth bonus per level up (relative).
pub const LEVEL_HP_BONUS: f64 = 0.10;
/// Healing on level up, as part of maxHealth.
pub const LEVEL_UP_HEAL: f64 = 0.25;
/// Damage bonus per level (relative, additive).
pub const LEVEL_DAMAGE_BONUS: f64 = 0.05;
/// Mob health bonus per player level above 1 (relative, additive).
pub const MOB_LEVEL_SCALING: f64 = 0.08;
/// Chance that a defeated mob drops its weapon.
pub const DROP_CHANCE: f64 = 0.25;
/// Kills after which the next encounter is the boss.
pub const BOSS_AFTER_KILLS: u32 = 12;

/// Random damage spread: damage is multiplied by a value in `[MIN, MAX)`.
pub const DAMAGE_SPREAD_MIN: f64 = 0.9;
/// Upper bound (exclusive) of the damage spread.
pub const DAMAGE_SPREAD_MAX: f64 = 1.1;
/// Health after a respawn, as part of maxHealth.
pub const RESPAWN_HEALTH: f64 = 0.5;
/// Mobs regenerate `regenerationRate / MOB_REGEN_DIVISOR` per second of battle time.
pub const MOB_REGEN_DIVISOR: f64 = 10.0;
/// Safety limit for one battle, in seconds of battle time.
pub const MAX_BATTLE_SECONDS: f64 = 600.0;
/// Health loss reduction by the info "Hidden Path" (0.5 = half).
pub const HIDDEN_PATH_FACTOR: f64 = 0.5;
/// Health loss reduction by the info "Bandit Rumor".
pub const BANDIT_RUMOR_FACTOR: f64 = 0.75;
/// Regeneration multiplier in the village with the info "Safe Rest".
pub const SAFE_REST_FACTOR: f64 = 2.0;

/// Name of the fallback weapon that is used when nothing else is left.
pub const FALLBACK_WEAPON: &str = "Hand";
/// Item group of totems that revive the player.
pub const REVIVAL_GROUP: &str = "revival_tools";
/// Item group counted as loot.
pub const TREASURE_GROUP: &str = "treasure";
/// Info that halves health loss from events.
pub const INFO_HIDDEN_PATH: &str = "Hidden Path";
/// Info that reduces health loss from events by 25 %.
pub const INFO_BANDIT_RUMOR: &str = "Bandit Rumor";
/// Info that doubles regeneration in the village.
pub const INFO_SAFE_REST: &str = "Safe Rest";
/// Location in which "Safe Rest" applies.
pub const VILLAGE: &str = "village";
/// Difficulty used when the console input ends before a choice was made.
pub const DEFAULT_DIFFICULTY: i32 = 3;
/// Hero name used when the console input is empty.
pub const DEFAULT_NAME: &str = "Hero";
/// Default pause after each turn in milliseconds.
pub const DEFAULT_DELAY_MS: u64 = 300;

/// Rounds like Java's `Math.round`: half values are rounded up (towards
/// positive infinity), also for negative numbers.
pub fn round_half_up(value: f64) -> i32 {
    (value + 0.5).floor() as i32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_half_up_matches_java() {
        assert_eq!(round_half_up(2.5), 3);
        assert_eq!(round_half_up(2.49), 2);
        assert_eq!(round_half_up(-2.5), -2);
        assert_eq!(round_half_up(1100.0), 1100);
    }
}
