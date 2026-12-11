#!/usr/bin/env node
// @ts-check
// Plays 200 games per difficulty (seeds FIRST_SEED.., at most 200 turns, no
// delay) and prints the win rates as a Markdown table.
//
// Usage: node bin/simulate.js [FIRST_SEED] [--data DIR] [--reference-random]
//
// --reference-random draws the numbers with the reference random generator
// (a 48-bit linear congruential generator, src/reference-random.js) instead
// of the default generator, so the table is the stored reference table.
import { loadCatalog } from '../src/catalog.js';
import { Console } from '../src/console.js';
import { DataError } from '../src/errors.js';
import { Game, gameOptions, GameOutcome } from '../src/game.js';
import { ReferenceRandom } from '../src/reference-random.js';
import { NULL_OUTPUT } from '../src/output.js';
import { formatFixed } from '../src/rules.js';

const RUNS = 200;
const MAX_TURNS = 200;

/**
 * @param {import('../src/catalog.js').Catalog} catalog
 * @param {number} difficulty
 * @param {bigint} firstSeed
 * @param {boolean} referenceRandom
 */
async function play(catalog, difficulty, firstSeed, referenceRandom) {
  /** @type {Record<string, number>} */
  const outcomes = { [GameOutcome.VICTORY]: 0, [GameOutcome.DEFEAT]: 0, [GameOutcome.TURN_LIMIT]: 0 };
  let turns = 0;
  let deaths = 0;
  for (let seed = firstSeed; seed < firstSeed + BigInt(RUNS); seed++) {
    const options = gameOptions({ seed, delayMs: 0, difficulty, name: 'Sim', maxTurns: MAX_TURNS });
    const random = referenceRandom ? new ReferenceRandom(seed) : undefined;
    const game = await Game.create(catalog, options, Console.empty(), NULL_OUTPUT, random);
    const outcome = await game.run();
    outcomes[outcome]++;
    turns += game.turn;
    deaths += game.player.deaths;
  }
  return { outcomes, turns, deaths };
}

async function run() {
  const args = process.argv.slice(2);
  let firstSeed = 1n;
  let data = null;
  let referenceRandom = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--data' && i + 1 < args.length) {
      data = args[++i];
    } else if (args[i] === '--reference-random') {
      referenceRandom = true;
    } else if (/^[+-]?\d+$/.test(args[i])) {
      firstSeed = BigInt(args[i]);
    } else {
      process.stderr.write('Usage: simulate [FIRST_SEED] [--data DIR] [--reference-random]\n');
      return 1;
    }
  }
  const catalog = loadCatalog(data);
  console.log('| Difficulty | Wins | Defeats | Turn limit | Win rate | Avg turns | Avg deaths |');
  console.log('|---|---|---|---|---|---|---|');
  for (const template of catalog.players) {
    const { outcomes, turns, deaths } = await play(catalog, template.difficultyCode, firstSeed, referenceRandom);
    const wins = outcomes[GameOutcome.VICTORY];
    console.log(
      `| ${template.difficultyCode} ${template.difficultySlogan} | ${wins} | ${outcomes[GameOutcome.DEFEAT]} | ` +
        `${outcomes[GameOutcome.TURN_LIMIT]} | ${formatFixed((wins * 100) / RUNS, 1)} % | ` +
        `${formatFixed(turns / RUNS, 0)} | ${formatFixed(deaths / RUNS, 1)} |`,
    );
  }
  return 0;
}

try {
  process.exitCode = await run();
} catch (error) {
  if (error instanceof DataError) {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
