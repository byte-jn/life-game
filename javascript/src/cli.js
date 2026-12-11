// @ts-check
/** Command line: option parsing and the entry point of `bin/life-game.js`. */

import { loadCatalog } from './catalog.js';
import { Console } from './console.js';
import { DataError, UsageError } from './errors.js';
import { Game, gameOptions } from './game.js';

export const USAGE = `Usage: life-game [options]
       node bin/life-game.js [options]

life-game is an auto-battler: choose a difficulty and watch the hero.

Options:
  --seed N         random seed, the same seed replays the same game
  --delay MS       pause after each turn in milliseconds (default 300)
  --difficulty N   difficulty code 1-5, skips the question
  --name X         hero name, skips the question
  --max-turns N    end the game after N turns (default: no limit)
  --data DIR       data folder (default: ./resources/data, then resources/data
                   next to the program, then ./javascript/resources/data)
  --help           show this help
`;

const LONG_MIN = -(2n ** 63n);
const LONG_MAX = 2n ** 63n - 1n;
const INT_MAX = 2n ** 31n - 1n;

/**
 * @param {readonly string[]} args
 * @param {number} index
 * @param {string} option
 * @returns {string}
 */
function value(args, index, option) {
  if (index >= args.length || args[index].startsWith('--')) {
    throw new UsageError(`${option} needs a value`);
  }
  return args[index];
}

/**
 * Parses a whole number in the 64 bit signed range.
 * @param {string} option
 * @param {string} text
 * @returns {bigint}
 */
function parseLong(option, text) {
  const number = /^[+-]?\d+$/.test(text) ? BigInt(text) : null;
  if (number === null || number < LONG_MIN || number > LONG_MAX) {
    throw new UsageError(`${option} expects a number, got '${text}'`);
  }
  return number;
}

/**
 * @param {string} option
 * @param {bigint} number
 * @param {bigint} min
 * @returns {bigint}
 */
function atLeast(option, number, min) {
  if (number < min) {
    throw new UsageError(`${option} must be at least ${min}`);
  }
  return number;
}

/**
 * @param {string} option
 * @param {string} text
 * @param {bigint} min
 * @returns {number}
 */
function parseInt32(option, text, min) {
  const number = atLeast(option, parseLong(option, text), min);
  if (number > INT_MAX) {
    throw new UsageError(`${option} is too large: ${text}`);
  }
  return Number(number);
}

/**
 * Parses the command line arguments (without `node` and the script).
 * @param {readonly string[]} args
 * @returns {import('./game.js').GameOptions | null} the options, or null if --help was given
 * @throws {UsageError} for unknown options and invalid values
 */
export function parseArgs(args) {
  const options = gameOptions();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--help':
      case '-h':
        return null;
      case '--seed':
        options.seed = parseLong(arg, value(args, ++i, arg));
        break;
      case '--delay':
        options.delayMs = Number(atLeast(arg, parseLong(arg, value(args, ++i, arg)), 0n));
        break;
      case '--difficulty':
        options.difficulty = parseInt32(arg, value(args, ++i, arg), 1n);
        break;
      case '--name':
        options.name = value(args, ++i, arg);
        break;
      case '--max-turns':
        options.maxTurns = parseInt32(arg, value(args, ++i, arg), 0n);
        break;
      case '--data':
        options.data = value(args, ++i, arg);
        break;
      default:
        throw new UsageError(`Unknown option ${arg}`);
    }
  }
  return options;
}

/**
 * @typedef {object} Io
 * @property {import('./output.js').Output} stdout
 * @property {import('./output.js').Output} stderr
 * @property {() => Console} console creates the console for the questions
 */

/**
 * Runs the game with the given arguments.
 * @param {readonly string[]} args
 * @param {Partial<Io>} [io]
 * @returns {Promise<number>} the exit code
 */
export async function main(args, io = {}) {
  const { stdout = process.stdout, stderr = process.stderr, console: createConsole = Console.stdin } = io;
  let options;
  try {
    options = parseArgs(args);
  } catch (error) {
    if (error instanceof UsageError) {
      stderr.write(`Error: ${error.message}\nUse --help for the list of options.\n`);
      return 1;
    }
    throw error;
  }
  if (options === null) {
    stdout.write(USAGE);
    return 0;
  }
  try {
    const catalog = loadCatalog(options.data);
    const console = createConsole();
    let game;
    try {
      game = await Game.create(catalog, options, console, stdout);
    } finally {
      console.close();
    }
    await game.run();
    game.printSummary();
    return 0;
  } catch (error) {
    if (error instanceof DataError || error instanceof UsageError) {
      stderr.write(`Error: ${error.message}\n`);
      return 1;
    }
    throw error;
  }
}
