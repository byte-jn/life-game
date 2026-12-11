// @ts-check
/** One game: the turn loop. All random numbers come from one {@link Random}. */

import { setTimeout as sleep } from 'node:timers/promises';

import * as battle from './battle.js';
import { Console } from './console.js';
import * as effects from './effects.js';
import { UsageError } from './errors.js';
import { DeathOutcome, listOrNone } from './model.js';
import { NULL_OUTPUT, println } from './output.js';
import { Random } from './rng.js';
import * as rules from './rules.js';

/**
 * Settings of one game.
 * @typedef {object} GameOptions
 * @property {bigint | null} seed random seed, null for a random game
 * @property {number} delayMs pause after each turn in milliseconds
 * @property {number | null} difficulty difficulty code, null to ask
 * @property {string | null} name hero name, null to use the difficulty's name or ask
 * @property {number} maxTurns turn limit, 0 for no limit
 * @property {string | null} data data folder, null to search it
 */

/**
 * @param {Partial<GameOptions>} [options]
 * @returns {GameOptions} the defaults, overridden by `options`
 */
export function gameOptions(options = {}) {
  return {
    seed: null,
    delayMs: rules.DEFAULT_DELAY_MS,
    difficulty: null,
    name: null,
    maxTurns: 0,
    data: null,
    ...options,
  };
}

/** How a game ended. */
export const GameOutcome = Object.freeze({
  VICTORY: 'VICTORY',
  DEFEAT: 'DEFEAT',
  TURN_LIMIT: 'TURN_LIMIT',
});

const OUTCOME_TEXT = Object.freeze({
  VICTORY: 'Victory - the final boss is defeated',
  DEFEAT: 'Defeat - the hero is dead for good',
  TURN_LIMIT: 'Turn limit reached - the journey ends here',
});

/**
 * @param {string} outcome one of {@link GameOutcome}
 * @returns {string} text for the summary
 */
export function outcomeText(outcome) {
  return OUTCOME_TEXT[/** @type {keyof typeof OUTCOME_TEXT} */ (outcome)];
}

/** Longest single timer of Node.js. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** State of one game. */
export class Game {
  /**
   * Use {@link Game.create}.
   * @param {import('./catalog.js').Catalog} catalog
   * @param {GameOptions} options
   * @param {import('./model.js').Player} player
   * @param {import('./rng.js').RandomSource} random
   * @param {import('./output.js').Output} out
   */
  constructor(catalog, options, player, random, out) {
    this.catalog = catalog;
    this.options = options;
    this.player = player;
    this.random = random;
    this.out = out;
    /** The location of the current turn. @type {import('./model.js').Location | null} */
    this.location = null;
    this.turn = 0;
    /** @type {string | null} one of {@link GameOutcome}, null while the game runs */
    this.outcome = null;
    /** Kills needed before the boss appears; grows after a lost boss fight. */
    this.bossKillsNeeded = rules.BOSS_AFTER_KILLS;
  }

  /**
   * Creates the game: chooses the difficulty and the hero name (from the
   * options or asked on the console).
   * @param {import('./catalog.js').Catalog} catalog
   * @param {Partial<GameOptions>} options
   * @param {Console} [console]
   * @param {import('./output.js').Output} [out]
   * @param {import('./rng.js').RandomSource} [random] generator to use instead of one from the seed
   *   (any object with nextDouble, nextInt and pick, e.g. to replay a game with
   *   the random numbers of another implementation)
   * @returns {Promise<Game>}
   */
  static async create(catalog, options, console = Console.empty(), out = NULL_OUTPUT, random = undefined) {
    const settings = gameOptions(options);
    random ??= settings.seed === null ? Random.fromEntropy() : new Random(settings.seed);
    const player = await chooseDifficulty(catalog, settings, console, out);
    await configureName(player, settings, console, out);
    return new Game(catalog, settings, player, random, out);
  }

  /**
   * Plays until the game ends.
   * @returns {Promise<string>} one of {@link GameOutcome}
   */
  async run() {
    println(this.out, `${this.player.name} sets out on difficulty "${this.player.difficultySlogan}".`);
    while (this.outcome === null) {
      if (this.options.maxTurns > 0 && this.turn >= this.options.maxTurns) {
        this.outcome = GameOutcome.TURN_LIMIT;
        break;
      }
      this.playTurn();
      await this.pause();
    }
    return this.outcome;
  }

  /** Plays one turn: wander, event, encounter, regeneration. */
  playTurn() {
    this.turn++;
    println(this.out);
    println(this.out, `--- Turn ${this.turn} ---`);
    const location = this.wanderAround();
    if (!this.checkDeath()) {
      return;
    }
    if (this.random.nextDouble() < rules.ENCOUNTER_CHANCE) {
      this.encounter();
      if (this.outcome !== null || !this.checkDeath()) {
        return;
      }
    }
    this.player.heal(effects.regeneration(this.player, location.name));
    println(this.out, this.statusLine());
  }

  /**
   * @private
   * @returns {import('./model.js').Location}
   */
  wanderAround() {
    const location = this.random.pick(this.catalog.locations);
    this.location = location;
    println(this.out, `${this.player.name} arrives at the ${location.name}. ${location.description}`);
    const events = location.possibleEvents;
    if (events.length === 0 || this.random.nextDouble() >= rules.EVENT_CHANCE) {
      println(this.out, 'Nothing happens here.');
      return location;
    }
    // validated by the catalog: every possible event exists and has an effect
    const event = this.catalog.event(this.random.pick(events));
    if (event?.effect) {
      println(this.out, event.description);
      effects.apply(event.effect, this.player, this.catalog, this.random, this.out);
    }
    return location;
  }

  /** @private */
  encounter() {
    let template;
    if (this.player.kills >= this.bossKillsNeeded) {
      template = this.catalog.boss();
      println(this.out, `The sky turns black. The ${template.name} blocks the way!`);
    } else {
      template = this.random.pick(this.catalog.regularMobs());
    }
    const mob = template.spawn(this.player.level);
    const result = battle.fight(this.player, mob, this.catalog, this.random, this.out);
    if (result.outcome !== battle.Outcome.WON) {
      if (mob.boss) {
        this.bossKillsNeeded = this.player.kills + rules.KILLS_PER_LEVEL;
        println(
          this.out,
          `The ${mob.name} laughs and vanishes. He will return when ${this.player.name} has grown stronger.`,
        );
      }
      return;
    }
    if (mob.boss) {
      this.player.addKill();
      this.outcome = GameOutcome.VICTORY;
      println(this.out, `The ${mob.name} falls. The land is free, and songs about ${this.player.name} will be sung for ages.`);
      return;
    }
    this.dropLoot(template);
    if (this.player.addKill()) {
      println(this.out, `Level up! ${this.player.name} is now level ${this.player.level} (max HP ${this.player.maxHealth}).`);
    }
  }

  /**
   * With DROP_CHANCE the mob leaves its weapon (a fresh copy).
   * @private
   * @param {import('./model.js').Mob} template
   */
  dropLoot(template) {
    const names = template.weaponNames;
    if (names.length === 0 || this.random.nextDouble() >= rules.DROP_CHANCE) {
      return;
    }
    const name = this.random.pick(names);
    if (name === rules.FALLBACK_WEAPON) {
      return;
    }
    const weapon = this.catalog.weapon(name);
    if (weapon) {
      this.player.addWeapon(weapon);
      println(this.out, `${template.name} dropped ${name}. ${this.player.name} now wields ${this.player.primaryWeapon.name}.`);
    }
  }

  /**
   * @private
   * @returns {boolean} false if the game is over
   */
  checkDeath() {
    const name = this.player.name;
    switch (this.player.checkDeath()) {
      case DeathOutcome.TOTEM:
        println(this.out, `The Totem Of Undying shatters. ${name} rises with full health!`);
        break;
      case DeathOutcome.RESPAWN: {
        const left = this.player.respawnsLeft();
        println(this.out, `${name} died and respawns with half health${left === null ? '.' : ` (${left} respawns left).`}`);
        break;
      }
      case DeathOutcome.DEAD:
        this.outcome = GameOutcome.DEFEAT;
        println(this.out, `${name} died. There is no coming back. The darkness wins.`);
        break;
      default:
        break;
    }
    return this.player.isAlive();
  }

  /** @returns {string} status line printed after each turn */
  statusLine() {
    const p = this.player;
    return (
      `[Turn ${this.turn}] Lv ${p.level} | HP ${p.health}/${p.maxHealth} | ${p.primaryWeapon} | ` +
      `Kills ${p.kills} | Deaths ${p.deaths} | Loot ${p.lootCount()}`
    );
  }

  /** @returns {string} full report at the end of the game */
  summary() {
    const p = this.player;
    const line = '='.repeat(44);
    return [
      line,
      `Result:       ${this.outcome === null ? '-' : outcomeText(this.outcome)}`,
      `Name:         ${p.name}`,
      `Difficulty:   ${p.difficultySlogan} (${p.difficulty})`,
      `Turns:        ${this.turn}`,
      `Level:        ${p.level}`,
      `Kills:        ${p.kills}`,
      `Deaths:       ${p.deaths}`,
      `Loot:         ${p.lootCount()}`,
      `HP:           ${p.health}/${p.maxHealth}`,
      `Weapon:       ${p.primaryWeapon}`,
      `Weapons:      ${listOrNone(p.weapons)}`,
      `Enchantments: ${listOrNone(p.enchantments)}`,
      `Items:        ${listOrNone(p.items)}`,
      `Infos:        ${listOrNone(p.infos)}`,
      line,
    ].join('\n');
  }

  /** Prints an empty line and the summary. */
  printSummary() {
    println(this.out);
    println(this.out, this.summary());
  }

  /** @private */
  async pause() {
    let left = this.options.delayMs;
    while (left > 0) {
      const step = Math.min(left, MAX_TIMER_MS);
      await sleep(step);
      left -= step;
    }
  }
}

/**
 * Uses --difficulty, else asks until a known difficulty is chosen.
 * @param {import('./catalog.js').Catalog} catalog
 * @param {GameOptions} options
 * @param {Console} console
 * @param {import('./output.js').Output} out
 * @returns {Promise<import('./model.js').Player>}
 */
async function chooseDifficulty(catalog, options, console, out) {
  if (options.difficulty !== null) {
    const player = catalog.newPlayer(options.difficulty);
    if (!player) {
      throw new UsageError(`Unknown difficulty ${options.difficulty}`);
    }
    return player;
  }
  let message = 'Choose one of the difficulties:\n';
  for (const template of catalog.players) {
    message += ` ${template.difficultyCode} - ${template.difficultySlogan} (${template.difficulty})\n`;
  }
  for (;;) {
    const code = await console.readInt(message, out);
    if (code === null) {
      println(out, `No input, using difficulty ${rules.DEFAULT_DIFFICULTY}`);
      // the catalog validation makes sure the default difficulty exists
      const player = catalog.newPlayer(rules.DEFAULT_DIFFICULTY);
      if (!player) {
        throw new UsageError(`Unknown difficulty ${rules.DEFAULT_DIFFICULTY}`);
      }
      return player;
    }
    const player = catalog.newPlayer(code);
    if (player) {
      return player;
    }
    println(out, 'Unknown difficulty, try again');
  }
}

/**
 * Name from --name, else from the difficulty, else asked.
 * @param {import('./model.js').Player} player
 * @param {GameOptions} options
 * @param {Console} console
 * @param {import('./output.js').Output} out
 */
async function configureName(player, options, console, out) {
  if (options.name !== null && options.name.trim() !== '') {
    player.name = options.name;
    return;
  }
  if (player.name !== '') {
    return;
  }
  const name = await console.readLine('How would you like to be known under: ', out);
  player.name = name ? name : rules.DEFAULT_NAME;
}
