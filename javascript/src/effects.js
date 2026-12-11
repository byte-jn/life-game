// @ts-check
/** Applies event effects to the player, and the passive effects of infos. */

import { DataError } from './errors.js';
import { addOrStack } from './model.js';
import { println } from './output.js';
import * as rules from './rules.js';

/**
 * Health loss, reduced by known infos: "Hidden Path" halves it, "Bandit
 * Rumor" reduces it by 25 % (both together: x 0.375).
 * @param {import('./model.js').Player} player
 * @param {number} damage
 * @returns {number}
 */
export function reducedDamage(player, damage) {
  let factor = 1;
  if (player.knows(rules.INFO_HIDDEN_PATH)) {
    factor *= rules.HIDDEN_PATH_FACTOR;
  }
  if (player.knows(rules.INFO_BANDIT_RUMOR)) {
    factor *= rules.BANDIT_RUMOR_FACTOR;
  }
  return rules.roundHalfUp(damage * factor);
}

/**
 * Regeneration per turn; "Safe Rest" doubles it in the village.
 * @param {import('./model.js').Player} player
 * @param {string} location name of the location
 * @returns {number}
 */
export function regeneration(player, location) {
  const amount = player.regenerationRate;
  if (location === rules.VILLAGE && player.knows(rules.INFO_SAFE_REST)) {
    return rules.roundHalfUp(amount * rules.SAFE_REST_FACTOR);
  }
  return amount;
}

/**
 * @param {string | null} group
 * @param {string | null} filter
 * @returns {boolean}
 */
function inGroup(group, filter) {
  return filter === null || filter === group;
}

/**
 * Applies one effect.
 * @param {import('./model.js').EventEffect} effect
 * @param {import('./model.js').Player} player
 * @param {import('./catalog.js').Catalog} catalog
 * @param {import('./rng.js').RandomSource} random
 * @param {import('./output.js').Output} out
 */
export function apply(effect, player, catalog, random, out) {
  const times = effect.times();
  switch (effect.name) {
    case 'lose_health': {
      const amount = effect.value;
      const reduced = Math.max(0, reducedDamage(player, amount));
      player.health = Math.max(0, player.health - reduced);
      println(
        out,
        reduced < amount
          ? `${player.name} knows the area and loses only ${reduced} health instead of ${amount}.`
          : `${player.name} loses ${reduced} health.`,
      );
      break;
    }
    case 'heal': {
      const before = player.health;
      player.heal(Math.max(0, effect.value));
      println(out, `${player.name} recovers ${player.health - before} health.`);
      break;
    }
    case 'gain_item':
      for (let i = 0; i < times; i++) {
        const candidates = catalog.items.filter((item) => inGroup(item.group, effect.group));
        if (candidates.length > 0) {
          const item = random.pick(candidates).copy();
          addOrStack(player.items, item);
          println(out, `${player.name} finds: ${item.name}`);
        }
      }
      break;
    case 'gain_info':
      // only infos the player does not know yet; infos do not stack
      for (let i = 0; i < times; i++) {
        const candidates = catalog.infos.filter(
          (info) => inGroup(info.group, effect.group) && !player.knows(info.name),
        );
        if (candidates.length === 0) {
          println(out, `${player.name} has heard it all before.`);
        } else {
          const info = random.pick(candidates).copy();
          player.infos.push(info);
          println(out, `${player.name} learns: ${info.name} - ${info.description}`);
        }
      }
      break;
    case 'gain_weapon':
      for (let i = 0; i < times; i++) {
        const candidates = catalog.weapons.filter((weapon) => weapon.lootable);
        if (candidates.length > 0) {
          const weapon = random.pick(candidates).copy();
          player.addWeapon(weapon);
          println(out, `${player.name} finds a weapon: ${weapon.name}. Primary weapon: ${player.primaryWeapon.name}`);
        }
      }
      break;
    case 'gain_enchantment':
      for (let i = 0; i < times; i++) {
        if (catalog.enchantments.length > 0) {
          const owned = addOrStack(player.enchantments, random.pick(catalog.enchantments).copy());
          println(out, `${player.name} gains an enchantment: ${owned}`);
        }
      }
      break;
    default:
      throw new DataError(`Unknown effect '${effect.name}'`);
  }
}
