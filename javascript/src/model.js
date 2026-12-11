// @ts-check
/**
 * Game entities: weapons, enchantments, items, infos, events, locations, mobs
 * and the player. Everything the player can own several of (items, infos,
 * enchantments, weapons) has a `name` and a `count` and can be stacked.
 */

import * as rules from './rules.js';

/**
 * @typedef {object} Stackable
 * @property {string} name
 * @property {number} count
 */

/**
 * First entry with the given name.
 * @template {Stackable} T
 * @param {readonly T[] | null | undefined} list
 * @param {string} name
 * @returns {T | undefined}
 */
export function findByName(list, name) {
  return list?.find((entry) => entry.name === name);
}

/**
 * Adds the entry to the list or, if an entry with the same name exists,
 * increases its count.
 * @template {Stackable} T
 * @param {T[]} list
 * @param {T} entry
 * @returns {T} the entry that is now in the list
 */
export function addOrStack(list, entry) {
  const owned = findByName(list, entry.name);
  if (owned) {
    owned.count += Math.max(0, entry.count);
    return owned;
  }
  list.push(entry);
  return entry;
}

/**
 * `name` or `name xN` for more than one.
 * @param {Stackable} entry
 * @returns {string}
 */
export function label(entry) {
  return entry.count === 1 ? entry.name : `${entry.name} x${entry.count}`;
}

/**
 * Joins the entries with ", ", or returns "-" for an empty list.
 * @param {readonly { toString(): string }[]} list
 * @returns {string}
 */
export function listOrNone(list) {
  return list.length === 0 ? '-' : list.map(String).join(', ');
}

/** Base class of items, infos, enchantments and weapons. */
class Countable {
  /**
   * @param {string} name
   * @param {number} count
   */
  constructor(name, count) {
    this.name = name;
    this.count = count;
  }

  /** @param {number} amount */
  increase(amount) {
    this.count += Math.max(0, amount);
  }

  /**
   * Lowers the count, never below zero.
   * @param {number} amount
   */
  decrease(amount) {
    this.count = Math.max(0, this.count - Math.max(0, amount));
  }

  /** @returns {boolean} true if nothing is left */
  isEmpty() {
    return this.count <= 0;
  }

  toString() {
    return label(this);
  }
}

/** An item, e.g. a treasure or a totem. */
export class Item extends Countable {
  /**
   * @param {{ name: string, count?: number, description?: string, group?: string | null }} data
   */
  constructor({ name, count = 1, description = '', group = null }) {
    super(name, count);
    this.description = description;
    /** @type {string | null} */
    this.group = group;
  }

  /** @returns {Item} independent copy */
  copy() {
    return new Item(this);
  }
}

/** A piece of knowledge, e.g. "Hidden Path". */
export class Info extends Countable {
  /**
   * @param {{ name: string, count?: number, description?: string, group?: string | null }} data
   */
  constructor({ name, count = 1, description = '', group = null }) {
    super(name, count);
    this.description = description;
    /** @type {string | null} */
    this.group = group;
  }

  /** @returns {Info} independent copy */
  copy() {
    return new Info(this);
  }
}

/** Change of an enchantment in percent, e.g. `damageIncrease: 15` means +15 %. */
export class ItemValues {
  /**
   * @param {{ durabilityIncrease?: number, damageIncrease?: number, coolDownIncrease?: number }} [data]
   */
  constructor({ durabilityIncrease = 0, damageIncrease = 0, coolDownIncrease = 0 } = {}) {
    this.durabilityIncrease = durabilityIncrease;
    this.damageIncrease = damageIncrease;
    this.coolDownIncrease = coolDownIncrease;
  }

  /** @returns {number} durability factor, e.g. 0.9 for -10 % */
  durabilityFactor() {
    return (this.durabilityIncrease + 100) / 100;
  }

  /** @returns {number} damage factor, e.g. 1.15 for +15 % */
  damageFactor() {
    return (this.damageIncrease + 100) / 100;
  }

  /** @returns {number} cool down factor, e.g. 1.1 for +10 % */
  coolDownFactor() {
    return (this.coolDownIncrease + 100) / 100;
  }
}

const NO_CHANGE = new ItemValues();

/** An enchantment; every copy applies its factors once more. */
export class Enchantment extends Countable {
  /**
   * @param {{ name: string, count?: number, description?: string, change?: ItemValues | null }} data
   */
  constructor({ name, count = 1, description = '', change = null }) {
    super(name, count);
    this.description = description;
    /** Missing in the JSON is reported by the catalog validation. @type {ItemValues | null} */
    this.change = change;
  }

  /** @returns {ItemValues} the change, or no change at all if missing */
  values() {
    return this.change ?? NO_CHANGE;
  }

  /** @returns {Enchantment} independent copy */
  copy() {
    return new Enchantment(this);
  }
}

/**
 * A weapon. A durability below zero means unbreakable. `count` is the number
 * of copies: when one breaks and more copies are left, the next copy is used.
 */
export class Weapon extends Countable {
  /**
   * @param {{ name: string, count?: number, durability?: number, maxDurability?: number,
   *   damage?: number, coolDown?: number, lootable?: boolean }} data
   */
  constructor({ name, count = 1, durability = 0, maxDurability = durability, damage = 0, coolDown = 0, lootable = true }) {
    super(name, count);
    this.durability = durability;
    this.maxDurability = maxDurability;
    this.damage = damage;
    this.coolDown = coolDown;
    /** false for weapons that can not be found (Hand, boss weapons). */
    this.lootable = lootable;
  }

  /** @returns {boolean} true for weapons with a negative durability */
  isUnbreakable() {
    return this.maxDurability < 0;
  }

  /**
   * Lowers the durability by the wear of one hit. A broken copy is replaced
   * by the next spare copy.
   * @param {number} amount
   * @returns {boolean} true if the last copy broke (the weapon is gone)
   */
  wear(amount) {
    if (this.isUnbreakable()) {
      return false;
    }
    this.durability -= amount;
    if (this.durability > 1e-9) {
      return false;
    }
    this.decrease(1);
    if (this.isEmpty()) {
      this.durability = 0;
      return true;
    }
    this.durability = this.maxDurability;
    return false;
  }

  /** @returns {number} damage per second of battle time, used to pick the best weapon */
  damagePerSecond() {
    return this.coolDown > 0 ? this.damage / this.coolDown : this.damage;
  }

  /** @returns {Weapon} independent copy */
  copy() {
    return new Weapon(this);
  }

  /** `Sword (87)`, `Sword x2 (87)` or `Hand` for unbreakable weapons. */
  toString() {
    const text = label(this);
    return this.isUnbreakable() ? text : `${text} (${rules.roundHalfUp(Math.max(0, this.durability))})`;
  }
}

/** Effect names the game understands, in the order of the Java version. */
export const KNOWN_EFFECTS = Object.freeze([
  'lose_health',
  'gain_item',
  'gain_info',
  'gain_weapon',
  'gain_enchantment',
  'heal',
]);

/** Effect of an event as written in the event JSON: `{name, value, group}`. */
export class EventEffect {
  /**
   * @param {{ name: string, value?: number, group?: string | null }} data
   */
  constructor({ name, value = 0, group = null }) {
    this.name = name;
    this.value = value;
    /** @type {string | null} */
    this.group = group;
  }

  /** @returns {number} how often a "gain" effect is applied (at least once) */
  times() {
    return Math.max(1, this.value);
  }
}

/** Something that can happen at a location. */
export class Event {
  /**
   * @param {{ name: string, description?: string, effect?: EventEffect | null }} data
   */
  constructor({ name, description = '', effect = null }) {
    this.name = name;
    this.description = description;
    /** @type {EventEffect | null} */
    this.effect = effect;
  }
}

/** A place the hero can visit. */
export class Location {
  /**
   * @param {{ name: string, description?: string, possibleEvents?: string[] }} data
   */
  constructor({ name, description = '', possibleEvents = [] }) {
    this.name = name;
    this.description = description;
    /** Event names. */
    this.possibleEvents = possibleEvents;
  }
}

/**
 * An enemy with resolved weapons and enchantments. The catalog holds one
 * template per mob, the game fights fresh copies from {@link Mob#spawn}.
 */
export class Mob {
  /**
   * @param {{ name: string, health: number, maxHealth?: number, regenerationRate?: number, boss?: boolean,
   *   weaponNames?: string[], enchantmentNames?: string[], weapons?: Weapon[], enchantments?: Enchantment[] }} data
   */
  constructor({
    name,
    health,
    maxHealth = health,
    regenerationRate = 0,
    boss = false,
    weaponNames = [],
    enchantmentNames = [],
    weapons = [],
    enchantments = [],
  }) {
    this.name = name;
    this.health = health;
    this.maxHealth = maxHealth;
    this.regenerationRate = regenerationRate;
    /** The boss ends the game when defeated. */
    this.boss = boss;
    /** Weapon names as written in the JSON (used for drops). */
    this.weaponNames = weaponNames;
    this.enchantmentNames = enchantmentNames;
    this.weapons = weapons;
    this.enchantments = enchantments;
  }

  /**
   * Fresh copy for a fight. Health grows by MOB_LEVEL_SCALING per player
   * level above 1.
   * @param {number} [playerLevel]
   * @returns {Mob}
   */
  spawn(playerLevel = 1) {
    const health = rules.roundHalfUp(this.maxHealth * (1 + rules.MOB_LEVEL_SCALING * (playerLevel - 1)));
    return new Mob({
      ...this,
      health,
      maxHealth: health,
      weaponNames: [...this.weaponNames],
      enchantmentNames: [...this.enchantmentNames],
      weapons: this.weapons.map((weapon) => weapon.copy()),
      enchantments: this.enchantments.map((enchantment) => enchantment.copy()),
    });
  }
}

/** Result of {@link Player#checkDeath}. */
export const DeathOutcome = Object.freeze({
  /** Health is above zero. */
  ALIVE: 'ALIVE',
  /** A totem was used up, health is full again. */
  TOTEM: 'TOTEM',
  /** The player respawned with half health. */
  RESPAWN: 'RESPAWN',
  /** Dead for good. */
  DEAD: 'DEAD',
});

/**
 * @typedef {object} PlayerData
 * @property {string} [difficultySlogan]
 * @property {string} [difficulty]
 * @property {number} [difficultyCode]
 * @property {string} [name] empty if the difficulty names no hero
 * @property {number} health start health, also the start maxHealth
 * @property {number} [regenerationRate]
 * @property {number} [enemyDamageMultiplier]
 * @property {boolean} [noRespawn]
 * @property {number | null} [respawns] maximum number of respawns, null = unlimited
 * @property {Weapon[]} [weapons]
 * @property {Enchantment[]} [enchantments]
 * @property {Item[]} [items]
 * @property {Info[]} [infos]
 */

/** The hero with resolved weapons, enchantments, items and infos. */
export class Player {
  /**
   * New level 1 player. `weapons` falls back to `fallback` if empty.
   * @param {PlayerData} data
   * @param {Weapon} fallback
   */
  constructor(data, fallback) {
    this.difficultySlogan = data.difficultySlogan ?? '';
    this.difficulty = data.difficulty ?? '';
    this.difficultyCode = data.difficultyCode ?? 0;
    this.name = data.name ?? '';
    this.health = data.health;
    this.maxHealth = data.health;
    this.regenerationRate = data.regenerationRate ?? 0;
    this.enemyDamageMultiplier = data.enemyDamageMultiplier ?? 1;
    this.noRespawn = data.noRespawn ?? false;
    /** @type {number | null} */
    this.respawns = data.respawns ?? null;
    /** Never empty: holds at least the fallback weapon. */
    this.weapons = (data.weapons ?? []).map((weapon) => weapon.copy());
    this.enchantments = (data.enchantments ?? []).map((enchantment) => enchantment.copy());
    this.items = (data.items ?? []).map((item) => item.copy());
    this.infos = (data.infos ?? []).map((info) => info.copy());
    this.dead = false;
    this.deaths = 0;
    this.level = 1;
    this.kills = 0;
    if (this.weapons.length === 0) {
      this.weapons.push(fallback.copy());
    }
    /** The weapon the player fights with. @type {Weapon} */
    this.primaryWeapon = this.bestWeapon();
  }

  /**
   * Weapon with the highest damage per second (first wins on ties, empty
   * stacks are skipped).
   * @returns {Weapon}
   */
  bestWeapon() {
    /** @type {Weapon | undefined} */
    let best;
    for (const weapon of this.weapons) {
      if (!weapon.isEmpty() && (best === undefined || weapon.damagePerSecond() > best.damagePerSecond())) {
        best = weapon;
      }
    }
    return best ?? this.weapons[0];
  }

  /**
   * Adds a weapon (stacking by name), drops the fallback weapon once a real
   * weapon is owned and makes the best weapon primary.
   * @param {Weapon} weapon
   * @returns {Weapon} the owned stack
   */
  addWeapon(weapon) {
    const owned = addOrStack(this.weapons, weapon);
    const hand = this.weapons.findIndex((entry) => entry.name === rules.FALLBACK_WEAPON);
    if (hand >= 0 && this.weapons.length > 1) {
      this.weapons.splice(hand, 1);
    }
    this.primaryWeapon = this.bestWeapon();
    return owned;
  }

  /**
   * Removes a broken weapon; the best remaining one or the fallback weapon
   * becomes primary.
   * @param {Weapon} broken
   * @param {Weapon} fallback
   */
  removeBrokenWeapon(broken, fallback) {
    const index = this.weapons.indexOf(broken);
    if (index >= 0) {
      this.weapons.splice(index, 1);
    }
    if (this.weapons.length === 0) {
      this.weapons.push(fallback.copy());
    }
    this.primaryWeapon = this.bestWeapon();
  }

  /** @returns {number} damage factor from the level: 1 + LEVEL_DAMAGE_BONUS per level above 1 */
  damageFactor() {
    return 1 + rules.LEVEL_DAMAGE_BONUS * (this.level - 1);
  }

  /**
   * Heals by the amount, never above maxHealth. Does nothing when dead.
   * @param {number} amount
   */
  heal(amount) {
    if (amount <= 0 || this.dead) {
      return;
    }
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  /**
   * Handles health <= 0: a totem is used up and heals to full health;
   * without totem the player respawns with half health (deaths + 1), unless
   * respawning is not possible, then the player is dead for good.
   * @returns {string} one of {@link DeathOutcome}
   */
  checkDeath() {
    if (this.dead) {
      return DeathOutcome.DEAD;
    }
    if (this.health > 0) {
      return DeathOutcome.ALIVE;
    }
    const totem = this.items.find((item) => item.group === rules.REVIVAL_GROUP && !item.isEmpty());
    if (totem) {
      totem.decrease(1);
      if (totem.isEmpty()) {
        this.items.splice(this.items.indexOf(totem), 1);
      }
      this.health = this.maxHealth;
      return DeathOutcome.TOTEM;
    }
    if (this.canRespawn()) {
      this.deaths++;
      this.health = Math.max(1, rules.roundHalfUp(this.maxHealth * rules.RESPAWN_HEALTH));
      return DeathOutcome.RESPAWN;
    }
    this.health = 0;
    this.dead = true;
    return DeathOutcome.DEAD;
  }

  /** @returns {boolean} true if the player may respawn once more */
  canRespawn() {
    return !this.noRespawn && (this.respawns === null || this.deaths < this.respawns);
  }

  /** @returns {number | null} respawns left, null for unlimited */
  respawnsLeft() {
    if (this.noRespawn) {
      return 0;
    }
    return this.respawns === null ? null : Math.max(0, this.respawns - this.deaths);
  }

  /** @returns {boolean} true until the player is dead for good */
  isAlive() {
    return !this.dead;
  }

  /**
   * Counts a kill. Every KILLS_PER_LEVEL kills the player levels up.
   * @returns {boolean} true on level up
   */
  addKill() {
    this.kills++;
    if (this.kills % rules.KILLS_PER_LEVEL === 0) {
      this.levelUp();
      return true;
    }
    return false;
  }

  /** maxHealth +LEVEL_HP_BONUS, heals LEVEL_UP_HEAL of maxHealth; the damage bonus comes from the level. */
  levelUp() {
    this.level++;
    this.maxHealth = rules.roundHalfUp(this.maxHealth * (1 + rules.LEVEL_HP_BONUS));
    this.heal(rules.roundHalfUp(this.maxHealth * rules.LEVEL_UP_HEAL));
  }

  /**
   * @param {string} info
   * @returns {boolean} true if the player knows the info
   */
  knows(info) {
    return findByName(this.infos, info) !== undefined;
  }

  /** @returns {number} number of treasure items (group "treasure") */
  lootCount() {
    return this.items
      .filter((item) => item.group === rules.TREASURE_GROUP)
      .reduce((sum, item) => sum + item.count, 0);
  }
}
