// The balance targets of java/test/Simulation.java, and the simulation program.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Catalog } from '../src/catalog.js';
import { Console } from '../src/console.js';
import { Game, gameOptions, GameOutcome } from '../src/game.js';
import { NULL_OUTPUT } from '../src/output.js';
import { DATA_DIR } from '../test-helpers/fixtures.js';

const RUNS = 200;
const SIMULATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'simulate.js');

async function winRate(catalog, difficulty) {
  let wins = 0;
  for (let seed = 1n; seed <= BigInt(RUNS); seed++) {
    const options = gameOptions({ seed, delayMs: 0, difficulty, name: 'Sim', maxTurns: 200 });
    const game = await Game.create(catalog, options, Console.empty(), NULL_OUTPUT);
    if ((await game.run()) === GameOutcome.VICTORY) {
      wins++;
    }
  }
  return (wins * 100) / RUNS;
}

test('the win rates meet the balance targets of the Java version', async () => {
  const catalog = Catalog.load(DATA_DIR);
  const rates = [];
  for (let difficulty = 1; difficulty <= 5; difficulty++) {
    rates.push(await winRate(catalog, difficulty));
  }
  const [daddy, dontHurt, doOrDie, terror, meinLeben] = rates;
  const table = rates.join(' / ');
  assert.ok(daddy >= 95, `Can I play, Daddy? almost always won: ${table}`);
  assert.ok(dontHurt >= 90, `Don't hurt me almost always won: ${table}`);
  assert.ok(doOrDie >= 55 && doOrDie < 90, `Do or die mostly won: ${table}`);
  assert.ok(terror >= 5 && terror <= 35, `Call me Terror rarely won: ${table}`);
  assert.ok(meinLeben <= 5, `Mein Leben hardly ever won: ${table}`);
});

test('the simulation with java.util.Random prints the table of the Java version', () => {
  const table = execFileSync(process.execPath, [SIMULATE, '--java-random', '--data', DATA_DIR], { encoding: 'utf8' });
  const rates = [...table.matchAll(/\| (\d+\.\d) % \|/g)].map((match) => match[1]);
  assert.deepEqual(rates, ['100.0', '98.0', '62.0', '13.5', '2.0'], table);
  assert.ok(table.startsWith('| Difficulty | Wins | Defeats | Turn limit | Win rate | Avg turns | Avg deaths |\n'));
});
