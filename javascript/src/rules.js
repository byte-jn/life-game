// @ts-check
/** All game constants in one place (same values as `Service/Rules.java`). */

/** Chance that a location triggers one of its events. */
export const EVENT_CHANCE = 0.7;
/** Chance per turn to meet a mob (after the event). */
export const ENCOUNTER_CHANCE = 0.5;
/** Kills needed per level. */
export const KILLS_PER_LEVEL = 2;
/** maxHealth bonus per level up (relative). */
export const LEVEL_HP_BONUS = 0.1;
/** Healing on level up, as part of maxHealth. */
export const LEVEL_UP_HEAL = 0.25;
/** Damage bonus per level (relative, additive). */
export const LEVEL_DAMAGE_BONUS = 0.05;
/** Mob health bonus per player level above 1 (relative, additive). */
export const MOB_LEVEL_SCALING = 0.08;
/** Chance that a defeated mob drops its weapon. */
export const DROP_CHANCE = 0.25;
/** Kills after which the next encounter is the boss. */
export const BOSS_AFTER_KILLS = 12;

/** Random damage spread: damage is multiplied by a value in [MIN, MAX). */
export const DAMAGE_SPREAD_MIN = 0.9;
/** Upper bound (exclusive) of the damage spread. */
export const DAMAGE_SPREAD_MAX = 1.1;
/** Health after a respawn, as part of maxHealth. */
export const RESPAWN_HEALTH = 0.5;
/** Mobs regenerate regenerationRate / MOB_REGEN_DIVISOR per second of battle time. */
export const MOB_REGEN_DIVISOR = 10.0;
/** Safety limit for one battle, in seconds of battle time. */
export const MAX_BATTLE_SECONDS = 600.0;
/** Health loss reduction by the info "Hidden Path" (0.5 = half). */
export const HIDDEN_PATH_FACTOR = 0.5;
/** Health loss reduction by the info "Bandit Rumor". */
export const BANDIT_RUMOR_FACTOR = 0.75;
/** Regeneration multiplier in the village with the info "Safe Rest". */
export const SAFE_REST_FACTOR = 2.0;

/** Name of the fallback weapon that is used when nothing else is left. */
export const FALLBACK_WEAPON = 'Hand';
/** Item group of totems that revive the player. */
export const REVIVAL_GROUP = 'revival_tools';
/** Item group counted as loot. */
export const TREASURE_GROUP = 'treasure';
/** Info that halves health loss from events. */
export const INFO_HIDDEN_PATH = 'Hidden Path';
/** Info that reduces health loss from events by 25 %. */
export const INFO_BANDIT_RUMOR = 'Bandit Rumor';
/** Info that doubles regeneration in the village. */
export const INFO_SAFE_REST = 'Safe Rest';
/** Location in which "Safe Rest" applies. */
export const VILLAGE = 'village';
/** Difficulty used when the console input ends before a choice was made. */
export const DEFAULT_DIFFICULTY = 3;
/** Hero name used when the console input is empty. */
export const DEFAULT_NAME = 'Hero';
/** Default pause after each turn in milliseconds. */
export const DEFAULT_DELAY_MS = 300;

/**
 * Rounds like Java's `Math.round`: half values are rounded up (towards
 * positive infinity), also for negative numbers. JavaScript's `Math.round`
 * already works this way; the function only makes the intent visible.
 * @param {number} value
 * @returns {number}
 */
export function roundHalfUp(value) {
  return Math.round(value);
}

/**
 * Truncation towards zero, like Java's `(int)` cast.
 * @param {number} value
 * @returns {number}
 */
export function truncate(value) {
  return Math.trunc(value);
}

/**
 * Formats a number with a fixed number of decimals like Java's
 * `String.format("%.1f", value)`: the shortest decimal form of the number is
 * rounded half up (18.15 gives "18.2", while `toFixed` gives "18.1" because
 * the binary value is 18.149999...).
 * @param {number} value
 * @param {number} digits
 * @returns {string}
 */
export function formatFixed(value, digits) {
  const text = String(Math.abs(value));
  if (!Number.isFinite(value) || /e/i.test(text)) {
    return value.toFixed(digits);
  }
  const [whole, fraction = ''] = text.split('.');
  let kept = whole + fraction.slice(0, digits).padEnd(digits, '0');
  if (fraction.length > digits && fraction[digits] >= '5') {
    kept = (BigInt(kept) + 1n).toString().padStart(kept.length, '0');
  }
  const head = kept.slice(0, kept.length - digits) || '0';
  const sign = value < 0 || Object.is(value, -0) ? '-' : '';
  return digits > 0 ? `${sign}${head}.${kept.slice(kept.length - digits)}` : `${sign}${head}`;
}
