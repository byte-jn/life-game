// @ts-check
/**
 * Time based battle between the player and one mob.
 *
 * Each side attacks in the rhythm of its weapon's cool down, the player
 * attacks first (also on ties). Damage = weapon damage x enchantment factor x
 * level factor x random 0.9-1.1; mob damage uses enemyDamageMultiplier
 * instead of the level factor. Every hit wears the weapon by
 * 1 / durabilityFactor; a broken weapon is replaced by the best remaining one
 * or by "Hand". The mob regenerates regenerationRate / 10 per second.
 */

import { println } from './output.js';
import * as rules from './rules.js';

/** How a battle ended. */
export const Outcome = Object.freeze({ WON: 'WON', LOST: 'LOST', FLED: 'FLED' });

/**
 * @typedef {object} BattleResult
 * @property {string} outcome one of {@link Outcome}
 * @property {number} seconds battle time
 * @property {number} playerHits
 * @property {number} mobHits
 */

/**
 * Product of the selected enchantment factors, each to the power of its count.
 * @param {readonly import('./model.js').Enchantment[]} enchantments
 * @param {(values: import('./model.js').ItemValues) => number} factor
 * @returns {number}
 */
function product(enchantments, factor) {
  let result = 1;
  for (const enchantment of enchantments) {
    result *= Math.pow(factor(enchantment.values()), enchantment.count);
  }
  return result;
}

/**
 * @param {readonly import('./model.js').Enchantment[]} enchantments
 * @returns {number} product of all enchantment damage factors
 */
export function damageFactor(enchantments) {
  return product(enchantments, (values) => values.damageFactor());
}

/**
 * @param {readonly import('./model.js').Enchantment[]} enchantments
 * @returns {number} product of all enchantment durability factors
 */
export function durabilityFactor(enchantments) {
  return product(enchantments, (values) => values.durabilityFactor());
}

/**
 * @param {readonly import('./model.js').Enchantment[]} enchantments
 * @returns {number} product of all enchantment cool down factors
 */
export function coolDownFactor(enchantments) {
  return product(enchantments, (values) => values.coolDownFactor());
}

/**
 * @param {readonly import('./model.js').Enchantment[]} enchantments
 * @returns {number} wear of one hit: 1 / durabilityFactor
 */
export function wear(enchantments) {
  return 1.0 / Math.max(0.01, durabilityFactor(enchantments));
}

/**
 * @param {import('./model.js').Weapon} weapon
 * @param {readonly import('./model.js').Enchantment[]} enchantments
 * @returns {number} seconds until the next attack with this weapon (at least 0.1)
 */
export function coolDown(weapon, enchantments) {
  return Math.max(0.1, weapon.coolDown * coolDownFactor(enchantments));
}

/**
 * Damage of one hit for a given spread value (0.9 - 1.1), at least 1.
 * @param {import('./model.js').Weapon} weapon
 * @param {readonly import('./model.js').Enchantment[]} enchantments
 * @param {number} multiplier level factor or enemyDamageMultiplier
 * @param {number} spread
 * @returns {number}
 */
export function damageWithSpread(weapon, enchantments, multiplier, spread) {
  const value = weapon.damage * damageFactor(enchantments) * multiplier * spread;
  return Math.max(1, rules.roundHalfUp(value));
}

/**
 * Damage of one hit with a random spread, at least 1.
 * @param {import('./model.js').Weapon} weapon
 * @param {readonly import('./model.js').Enchantment[]} enchantments
 * @param {number} multiplier
 * @param {import('./rng.js').RandomSource} random
 * @returns {number}
 */
export function damage(weapon, enchantments, multiplier, random) {
  const spread = rules.DAMAGE_SPREAD_MIN + random.nextDouble() * (rules.DAMAGE_SPREAD_MAX - rules.DAMAGE_SPREAD_MIN);
  return damageWithSpread(weapon, enchantments, multiplier, spread);
}

/**
 * Fights until one side has no health left or the time limit is reached.
 * @param {import('./model.js').Player} player
 * @param {import('./model.js').Mob} mob a fresh copy, it is changed
 * @param {import('./catalog.js').Catalog} catalog
 * @param {import('./rng.js').RandomSource} random
 * @param {import('./output.js').Output} out
 * @returns {BattleResult}
 */
export function fight(player, mob, catalog, random, out) {
  let mobWeapon = mob.weapons.length === 0 ? catalog.fallbackWeapon() : mob.weapons[0];
  println(
    out,
    `${player.name} (${player.health} HP, ${player.primaryWeapon.name}) fights ${mob.name} (${mob.health} HP, ${mobWeapon.name})`,
  );

  let time = 0;
  let nextPlayer = 0;
  let nextMob = 0;
  let regenBuffer = 0;
  let playerHits = 0;
  let mobHits = 0;

  while (player.health > 0 && mob.health > 0) {
    const playerTurn = nextPlayer <= nextMob;
    const now = playerTurn ? nextPlayer : nextMob;
    if (now > rules.MAX_BATTLE_SECONDS) {
      println(out, `${player.name} is exhausted and retreats from ${mob.name}.`);
      return { outcome: Outcome.FLED, seconds: time, playerHits, mobHits };
    }

    regenBuffer += ((now - time) * mob.regenerationRate) / rules.MOB_REGEN_DIVISOR;
    time = now;
    const regen = rules.truncate(regenBuffer);
    if (regen > 0) {
      regenBuffer -= regen;
      mob.health = Math.min(mob.maxHealth, mob.health + regen);
    }

    if (playerTurn) {
      const weapon = player.primaryWeapon;
      const hit = damage(weapon, player.enchantments, player.damageFactor(), random);
      mob.health = Math.max(0, mob.health - hit);
      playerHits++;
      println(out, `  ${player.name} hits with ${weapon.name} for ${hit} (${mob.name} ${mob.health} HP)`);
      if (weapon.wear(wear(player.enchantments))) {
        println(out, `  ${weapon.name} breaks!`);
        player.removeBrokenWeapon(weapon, catalog.fallbackWeapon());
        println(out, `  ${player.name} now uses ${player.primaryWeapon.name}.`);
      }
      nextPlayer = now + coolDown(player.primaryWeapon, player.enchantments);
    } else {
      const hit = damage(mobWeapon, mob.enchantments, player.enemyDamageMultiplier, random);
      player.health = Math.max(0, player.health - hit);
      mobHits++;
      println(out, `  ${mob.name} hits with ${mobWeapon.name} for ${hit} (${player.name} ${player.health} HP)`);
      if (mobWeapon.wear(wear(mob.enchantments))) {
        println(out, `  ${mob.name}'s ${mobWeapon.name} breaks!`);
        const index = mob.weapons.indexOf(mobWeapon);
        if (index >= 0) {
          mob.weapons.splice(index, 1);
        }
        mobWeapon = mob.weapons.length === 0 ? catalog.fallbackWeapon() : mob.weapons[0];
      }
      nextMob = now + coolDown(mobWeapon, mob.enchantments);
    }
  }

  const outcome = mob.health <= 0 ? Outcome.WON : Outcome.LOST;
  const winner =
    outcome === Outcome.WON ? `${player.name} defeats ${mob.name}` : `${mob.name} defeats ${player.name}`;
  println(out, `  ${winner} after ${rules.formatFixed(time, 1)} s of battle.`);
  return { outcome, seconds: time, playerHits, mobHits };
}
