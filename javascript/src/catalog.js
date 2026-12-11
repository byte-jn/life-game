// @ts-check
/**
 * Loading and validation of the game data (the JSON files shared with the
 * Java version in `java/resources/data`).
 *
 * Every file is one entity. Unknown fields are errors, `null` lists are
 * empty lists, and all references between the files are checked when the
 * catalog is built; all problems are reported in one error.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DataError } from './errors.js';
import {
  addOrStack,
  Enchantment,
  Event,
  EventEffect,
  findByName,
  Info,
  Item,
  ItemValues,
  KNOWN_EFFECTS,
  Location,
  Mob,
  Player,
  Weapon,
} from './model.js';
import { DEFAULT_DIFFICULTY, FALLBACK_WEAPON } from './rules.js';

/** Sub folders of the data folder, in loading order. */
export const FOLDERS = Object.freeze([
  'mobs',
  'weapons',
  'enchantments',
  'items',
  'infos',
  'locations',
  'events',
  'initialPlayer',
]);

// ---------------------------------------------------------------------------
// JSON parsing with a small schema: unknown fields are errors, `null` is the
// same as a missing field (an empty list for lists).

/** A field of a JSON file has a wrong type or is unknown. */
class FieldError extends Error {
  /**
   * @param {string} message
   * @param {string} key name of the field, used to find its line
   */
  constructor(message, key) {
    super(message);
    this.key = key;
  }
}

/** @typedef {(value: unknown, key: string) => unknown} FieldReader */

const INT_MIN = -(2 ** 31);
const INT_MAX = 2 ** 31 - 1;

/**
 * @param {unknown} value
 * @returns {string}
 */
function describe(value) {
  if (Array.isArray(value)) {
    return 'a list';
  }
  if (typeof value === 'object') {
    return 'an object';
  }
  return JSON.stringify(value);
}

/**
 * @param {string} def
 * @returns {FieldReader}
 */
function string(def = '') {
  return (value, key) => {
    if (value === null || value === undefined) {
      return def;
    }
    if (typeof value !== 'string') {
      throw new FieldError(`field "${key}" must be a string, got ${describe(value)}`, key);
    }
    return value;
  };
}

/** @type {FieldReader} */
const optionalString = (value, key) => (value === null || value === undefined ? null : string()(value, key));

/**
 * @param {number} def
 * @param {number} min
 * @returns {FieldReader}
 */
function integer(def = 0, min = INT_MIN) {
  return (value, key) => {
    if (value === null || value === undefined) {
      return def;
    }
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > INT_MAX) {
      const kind = min === 0 ? 'a non-negative integer' : 'an integer';
      throw new FieldError(`field "${key}" must be ${kind}, got ${describe(value)}`, key);
    }
    return value;
  };
}

/** @type {FieldReader} */
const optionalInteger = (value, key) => (value === null || value === undefined ? null : integer()(value, key));

/**
 * @param {number} def
 * @returns {FieldReader}
 */
function number(def = 0) {
  return (value, key) => {
    if (value === null || value === undefined) {
      return def;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new FieldError(`field "${key}" must be a number, got ${describe(value)}`, key);
    }
    return value;
  };
}

/**
 * @param {boolean} def
 * @returns {FieldReader}
 */
function boolean(def = false) {
  return (value, key) => {
    if (value === null || value === undefined) {
      return def;
    }
    if (typeof value !== 'boolean') {
      throw new FieldError(`field "${key}" must be true or false, got ${describe(value)}`, key);
    }
    return value;
  };
}

/** List of names; `null` is an empty list. @type {FieldReader} */
const strings = (value, key) => {
  if (value === null || value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new FieldError(`field "${key}" must be a list of strings, got ${describe(value)}`, key);
  }
  return [...value];
};

/**
 * Reads an object with exactly the given fields (all optional).
 * @param {Record<string, FieldReader>} spec
 * @param {unknown} value
 * @param {string} key
 * @returns {Record<string, any>}
 */
function readObject(spec, value, key) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new FieldError(`${key ? `field "${key}"` : 'the file'} must be an object, got ${describe(value)}`, key);
  }
  const record = /** @type {Record<string, unknown>} */ (value);
  for (const field of Object.keys(record)) {
    if (!Object.hasOwn(spec, field)) {
      throw new FieldError(
        `unknown field "${field}"${key ? ` in "${key}"` : ''}, expected one of: ${Object.keys(spec).join(', ')}`,
        field,
      );
    }
  }
  /** @type {Record<string, any>} */
  const result = {};
  for (const [field, read] of Object.entries(spec)) {
    result[field] = read(record[field], field);
  }
  return result;
}

/**
 * Optional nested object, `null` if missing.
 * @param {Record<string, FieldReader>} spec
 * @returns {FieldReader}
 */
function optionalObject(spec) {
  return (value, key) => (value === null || value === undefined ? null : readObject(spec, value, key));
}

const NAME_AND_COUNT = { name: string(), count: integer(1, 0) };

/** Field specs of the entity files, per folder. */
const SPECS = {
  weapons: {
    ...NAME_AND_COUNT,
    durability: number(),
    damage: number(),
    coolDown: number(),
    lootable: boolean(true),
  },
  enchantments: {
    ...NAME_AND_COUNT,
    description: string(),
    change: optionalObject({ durabilityIncrease: number(), damageIncrease: number(), coolDownIncrease: number() }),
  },
  items: { ...NAME_AND_COUNT, description: string(), group: optionalString },
  infos: { ...NAME_AND_COUNT, description: string(), group: optionalString },
  events: {
    name: string(),
    description: string(),
    effect: optionalObject({ name: string(), value: integer(), group: optionalString }),
  },
  locations: { name: string(), description: string(), possibleEvents: strings },
  mobs: {
    name: string(),
    health: integer(),
    regenerationRate: integer(),
    boss: boolean(),
    weapon: strings,
    enchantments: strings,
  },
  initialPlayer: {
    difficultySlogan: string(),
    difficulty: string(),
    difficultyCode: integer(),
    name: optionalString,
    health: integer(),
    regenerationRate: integer(),
    enemyDamageMultiplier: number(1),
    noRespawn: boolean(),
    respawns: optionalInteger,
    weapon: strings,
    enchantments: strings,
    items: strings,
    infos: strings,
  },
};

/**
 * Line and column (1 based) of a character offset.
 * @param {string} text
 * @param {number} offset
 * @returns {string}
 */
function lineAndColumn(text, offset) {
  const before = text.slice(0, Math.max(0, Math.min(offset, text.length)));
  const lines = before.split('\n');
  return ` (line ${lines.length}, column ${lines[lines.length - 1].length + 1})`;
}

/**
 * Parses one entity file.
 * @param {string} folder sub folder, one of {@link FOLDERS}
 * @param {string} file path, only used in error messages
 * @param {string} contents
 * @returns {any} the entity with all fields, defaults for missing ones
 */
export function parseEntity(folder, file, contents) {
  const spec = /** @type {Record<string, Record<string, FieldReader>>} */ (SPECS)[folder];
  if (!spec) {
    throw new DataError(`Data folder not found: ${folder} (unknown folder)`);
  }
  const text = contents.replace(/^﻿/, '');
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const position = /at position (\d+)/.exec(message);
    const where = lineAndColumn(text, position ? Number(position[1]) : text.length);
    const reason = message.replace(/ in JSON at position \d+.*$/, '').replace(/ \(line \d+ column \d+\)$/, '');
    throw new DataError(`Invalid JSON in ${file}${where}: ${reason}`, { cause: error });
  }
  if (value === null) {
    throw new DataError(`Empty JSON (null) in ${file}`);
  }
  try {
    return readObject(spec, value, '');
  } catch (error) {
    if (error instanceof FieldError) {
      const match = new RegExp(`"${error.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:`).exec(text);
      const where = match ? lineAndColumn(text, match.index) : '';
      throw new DataError(`Invalid JSON in ${file}${where}: ${error.message}`, { cause: error });
    }
    throw error;
  }
}

/** The raw content of all JSON files, before references are checked. */
export class CatalogData {
  constructor() {
    /** Parsed files per folder. @type {Record<string, any[]>} */
    this.files = Object.fromEntries(FOLDERS.map((folder) => [folder, []]));
  }

  /**
   * Parses one JSON file of the given sub folder.
   * @param {string} folder
   * @param {string} file path, only used in error messages
   * @param {string} contents
   * @returns {this}
   */
  addFile(folder, file, contents) {
    const entity = parseEntity(folder, file, contents);
    this.files[folder].push(entity);
    return this;
  }

  /**
   * Reads every `*.json` file of the sub folders of `dir`, sorted by file name.
   * @param {string} dir
   * @returns {CatalogData}
   */
  static readDir(dir) {
    const data = new CatalogData();
    for (const folder of FOLDERS) {
      for (const file of jsonFiles(path.join(dir, folder))) {
        let contents;
        try {
          contents = readFileSync(file, 'utf8');
        } catch (error) {
          throw new DataError(`Cannot read ${file}: ${error instanceof Error ? error.message : error}`, { cause: error });
        }
        data.addFile(folder, file, contents);
      }
    }
    return data;
  }
}

/**
 * `*.json` files of a folder, sorted by file name.
 * @param {string} folder
 * @returns {string[]}
 */
function jsonFiles(folder) {
  if (!isDirectory(folder)) {
    throw new DataError(`Data folder not found: ${folder}`);
  }
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.name.endsWith('.json') && isFile(path.join(folder, entry.name)))
    .map((entry) => entry.name)
    .sort()
    .map((name) => path.join(folder, name));
}

/** @param {string} file */
function isFile(file) {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

/** @param {string} dir */
function isDirectory(dir) {
  try {
    return statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Data folders tried when no `--data` is given, in this order:
 * `./resources/data`, `../java/resources/data`, then next to the script
 * (`resources/data` and `java/resources/data` in the folder of the program
 * and every folder above it).
 * @param {{ cwd?: string, scriptDir?: string }} [where]
 * @returns {string[]}
 */
export function defaultDataDirs({
  cwd = process.cwd(),
  scriptDir = path.dirname(fileURLToPath(import.meta.url)),
} = {}) {
  const dirs = [path.join(cwd, 'resources', 'data'), path.join(cwd, '..', 'java', 'resources', 'data')];
  let dir = path.resolve(scriptDir);
  for (;;) {
    dirs.push(path.join(dir, 'resources', 'data'), path.join(dir, 'java', 'resources', 'data'));
    const parent = path.dirname(dir);
    if (parent === dir) {
      return dirs;
    }
    dir = parent;
  }
}

/**
 * First existing folder of {@link defaultDataDirs}.
 * @param {{ cwd?: string, scriptDir?: string }} [where]
 * @returns {string | undefined}
 */
export function findDataDir(where) {
  return defaultDataDirs(where).find((dir) => existsSync(dir) && isDirectory(dir));
}

/**
 * Loads the catalog from `dataDir`, else from the first default folder that exists.
 * @param {string | null} [dataDir]
 * @returns {Catalog}
 */
export function loadCatalog(dataDir) {
  if (dataDir) {
    return Catalog.load(dataDir);
  }
  const found = findDataDir();
  if (!found) {
    throw new DataError(
      'Data folder not found: tried ./resources/data, ../java/resources/data and the folders of the program (use --data DIR)',
    );
  }
  return Catalog.load(found);
}

// ---------------------------------------------------------------------------
// The checked catalog.

/**
 * @typedef {object} Difficulty
 * A difficulty template from `initialPlayer/`, with resolved start equipment.
 * @property {string} difficultySlogan
 * @property {string} difficulty
 * @property {number} difficultyCode
 * @property {string} name
 * @property {number} health
 * @property {number} regenerationRate
 * @property {number} enemyDamageMultiplier
 * @property {boolean} noRespawn
 * @property {number | null} respawns
 * @property {Weapon[]} weapons
 * @property {Enchantment[]} enchantments
 * @property {Item[]} items
 * @property {Info[]} infos
 */

/**
 * All entities, checked and resolved. Lookups return copies, so the game
 * never changes the templates.
 */
export class Catalog {
  /**
   * Use {@link Catalog.load} or {@link Catalog.fromData}.
   * @param {object} parts
   * @param {Weapon[]} parts.weapons
   * @param {Enchantment[]} parts.enchantments
   * @param {Item[]} parts.items
   * @param {Info[]} parts.infos
   * @param {Location[]} parts.locations
   * @param {Event[]} parts.events
   * @param {Mob[]} parts.mobs
   * @param {Difficulty[]} parts.players
   */
  constructor({ weapons, enchantments, items, infos, locations, events, mobs, players }) {
    this.weapons = weapons;
    this.enchantments = enchantments;
    this.items = items;
    this.infos = infos;
    this.locations = locations;
    this.events = events;
    /** All mobs including the boss. */
    this.mobs = mobs;
    /** The difficulty templates, sorted by file name. */
    this.players = players;
    const fallback = findByName(weapons, FALLBACK_WEAPON);
    const boss = mobs.find((mob) => mob.boss);
    if (!fallback || !boss) {
      throw new DataError('Catalog without fallback weapon or boss');
    }
    /** @private */
    this.fallback = fallback;
    /** @private */
    this.bossMob = boss;
    /** @private */
    this.regular = mobs.filter((mob) => !mob.boss);
  }

  /**
   * Loads and validates the data folder.
   * @param {string} dir
   * @returns {Catalog}
   */
  static load(dir) {
    return Catalog.fromData(CatalogData.readDir(dir));
  }

  /**
   * Checks references between the files and resolves names. All problems
   * are collected and reported in one error.
   * @param {CatalogData} data
   * @returns {Catalog}
   */
  static fromData(data) {
    const { files } = data;
    /** @type {string[]} */
    const errors = [];
    const weapons = files.weapons.map(
      (w) => new Weapon({ ...w, maxDurability: w.durability }),
    );
    const enchantments = files.enchantments.map(
      (e) => new Enchantment({ ...e, change: e.change ? new ItemValues(e.change) : null }),
    );
    const items = files.items.map((i) => new Item(i));
    const infos = files.infos.map((i) => new Info(i));
    const locations = files.locations.map((l) => new Location(l));

    if (!findByName(weapons, FALLBACK_WEAPON)) {
      errors.push(`weapon '${FALLBACK_WEAPON}' (fallback) is missing`);
    }
    if (files.initialPlayer.length === 0) {
      errors.push('no difficulty in initialPlayer/');
    }
    checkUnique(errors, 'weapon', weapons);
    checkUnique(errors, 'enchantment', enchantments);
    checkUnique(errors, 'item', items);
    checkUnique(errors, 'info', infos);
    checkUnique(errors, 'mob', files.mobs);
    checkUnique(errors, 'location', locations);
    checkUnique(errors, 'event', files.events);
    checkDifficulties(errors, files.initialPlayer);
    for (const weapon of weapons) {
      if (weapon.damage < 0 || weapon.coolDown <= 0) {
        errors.push(`weapon '${weapon.name}' needs damage >= 0 and coolDown > 0`);
      }
      if (!weapon.isUnbreakable() && weapon.durability <= 0) {
        errors.push(`weapon '${weapon.name}' needs durability > 0 or -1 (unbreakable)`);
      }
    }
    for (const enchantment of enchantments) {
      if (enchantment.change === null) {
        errors.push(`enchantment '${enchantment.name}' has no change`);
      }
    }
    for (const mob of files.mobs) {
      if (mob.health <= 0 || mob.regenerationRate < 0) {
        errors.push(`mob '${mob.name}' needs health > 0 and regenerationRate >= 0`);
      }
    }
    const bosses = files.mobs.filter((mob) => mob.boss).length;
    if (bosses !== 1) {
      errors.push(`expected exactly one mob with "boss": true, found ${bosses}`);
    }
    if (files.mobs.length === bosses) {
      errors.push('no regular mob in mobs/');
    }
    if (locations.length === 0) {
      errors.push('no location in locations/');
    }

    /** @type {Event[]} */
    const events = [];
    for (const event of files.events) {
      const effect = event.effect;
      if (effect === null) {
        errors.push(`event '${event.name}' has no effect`);
      } else if (!KNOWN_EFFECTS.includes(effect.name)) {
        errors.push(
          `event '${event.name}' has unknown effect '${effect.name}', known: [${KNOWN_EFFECTS.join(', ')}]`,
        );
      } else {
        if (effect.value < 0) {
          errors.push(`event '${event.name}' has a negative effect value`);
        }
        checkGroup(errors, event.name, effect, items, infos);
        events.push(new Event({ ...event, effect: new EventEffect(effect) }));
      }
    }
    for (const location of locations) {
      for (const name of location.possibleEvents) {
        if (!files.events.some((event) => event.name === name)) {
          errors.push(`location '${location.name}' uses unknown event '${name}'`);
        }
      }
    }

    const mobs = files.mobs.map((mob) => {
      const owner = `mob '${mob.name}'`;
      return new Mob({
        name: mob.name,
        health: mob.health,
        regenerationRate: mob.regenerationRate,
        boss: mob.boss,
        weaponNames: mob.weapon,
        enchantmentNames: mob.enchantments,
        weapons: resolve(errors, owner, 'weapon', mob.weapon, weapons),
        enchantments: resolve(errors, owner, 'enchantment', mob.enchantments, enchantments),
      });
    });

    /** @type {Difficulty[]} */
    const players = files.initialPlayer.map((player) => {
      const owner = `difficulty ${player.difficultyCode}`;
      return {
        difficultySlogan: player.difficultySlogan,
        difficulty: player.difficulty,
        difficultyCode: player.difficultyCode,
        name: player.name ?? '',
        health: player.health,
        regenerationRate: player.regenerationRate,
        enemyDamageMultiplier: player.enemyDamageMultiplier,
        noRespawn: player.noRespawn,
        respawns: player.respawns,
        weapons: resolve(errors, owner, 'weapon', player.weapon, weapons),
        enchantments: resolve(errors, owner, 'enchantment', player.enchantments, enchantments),
        items: resolve(errors, owner, 'item', player.items, items),
        infos: resolve(errors, owner, 'info', player.infos, infos),
      };
    });

    if (errors.length > 0) {
      throw DataError.invalidData(errors);
    }
    return new Catalog({ weapons, enchantments, items, infos, locations, events, mobs, players });
  }

  /** @returns {Weapon} copy of the fallback weapon ("Hand") */
  fallbackWeapon() {
    return this.fallback.copy();
  }

  /**
   * @param {string} name
   * @returns {Weapon | undefined} copy of the weapon with the given name
   */
  weapon(name) {
    return findByName(this.weapons, name)?.copy();
  }

  /**
   * @param {string} name
   * @returns {Event | undefined}
   */
  event(name) {
    return this.events.find((event) => event.name === name);
  }

  /**
   * @param {number} difficultyCode
   * @returns {Player | undefined} new level 1 player for the difficulty
   */
  newPlayer(difficultyCode) {
    const template = this.players.find((player) => player.difficultyCode === difficultyCode);
    return template ? new Player(template, this.fallback) : undefined;
  }

  /** @returns {Mob[]} mobs for normal encounters (no boss) */
  regularMobs() {
    return this.regular;
  }

  /** @returns {Mob} the boss (validated to exist exactly once) */
  boss() {
    return this.bossMob;
  }
}

/**
 * Reports names that are blank or used twice.
 * @param {string[]} errors
 * @param {string} kind
 * @param {readonly { name: string }[]} list
 */
function checkUnique(errors, kind, list) {
  const seen = new Set();
  for (const { name } of list) {
    if (name.trim() === '') {
      errors.push(`${kind} without name`);
    } else if (seen.has(name)) {
      errors.push(`${kind} '${name}' exists twice`);
    } else {
      seen.add(name);
    }
  }
}

/**
 * Checks codes and numbers of the difficulties.
 * @param {string[]} errors
 * @param {any[]} players
 */
function checkDifficulties(errors, players) {
  const codes = new Set();
  for (const player of players) {
    const code = player.difficultyCode;
    if (codes.has(code)) {
      errors.push(`difficulty code ${code} is used twice`);
    }
    codes.add(code);
    if (player.health <= 0) {
      errors.push(`difficulty ${code} needs health > 0`);
    }
    if (player.regenerationRate < 0 || player.enemyDamageMultiplier < 0) {
      errors.push(`difficulty ${code} has a negative regenerationRate or enemyDamageMultiplier`);
    }
    if (player.respawns !== null && player.respawns < 0) {
      errors.push(`difficulty ${code} has negative respawns`);
    }
  }
  if (players.length > 0 && !codes.has(DEFAULT_DIFFICULTY)) {
    errors.push(`default difficulty ${DEFAULT_DIFFICULTY} is missing`);
  }
}

/**
 * A group filter of gain_item / gain_info must match at least one entry.
 * @param {string[]} errors
 * @param {string} event
 * @param {{ name: string, group: string | null }} effect
 * @param {Item[]} items
 * @param {Info[]} infos
 */
function checkGroup(errors, event, effect, items, infos) {
  const { group } = effect;
  if (group === null) {
    return;
  }
  let found = true;
  if (effect.name === 'gain_item') {
    found = items.some((item) => item.group === group);
  } else if (effect.name === 'gain_info') {
    found = infos.some((info) => info.group === group);
  }
  if (!found) {
    errors.push(`event '${event}' uses group '${group}', but nothing has this group`);
  }
}

/**
 * Resolves names to stacked copies; unknown names are reported in `errors`.
 * @template {Weapon | Enchantment | Item | Info} T
 * @param {string[]} errors
 * @param {string} owner
 * @param {string} kind
 * @param {string[]} names
 * @param {T[]} known
 * @returns {T[]}
 */
function resolve(errors, owner, kind, names, known) {
  /** @type {T[]} */
  const result = [];
  for (const name of names) {
    const entry = findByName(known, name);
    if (entry) {
      addOrStack(result, /** @type {T} */ (entry.copy()));
    } else {
      errors.push(`${owner} uses unknown ${kind} '${name}'`);
    }
  }
  return result;
}
